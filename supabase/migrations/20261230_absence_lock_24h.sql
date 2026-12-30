-- =====================================================================
-- Migration: Regra de Bloqueio por Ausência (24h após lançamento + cascata)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com aulas e matrículas já existentes.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Timestamp de lançamento efetivo da aula (quando foi liberada ou agendada)
alter table public.lessons
  add column if not exists launched_at timestamptz;

-- Preenche launched_at para aulas já existentes
update public.lessons
   set launched_at = case
     when release_mode = 'scheduled' and release_at is not null then release_at
     when release_mode = 'unlocked' then coalesce(launched_at, created_at, now())
     else null
   end
 where launched_at is null
   and release_mode in ('unlocked', 'scheduled');

-- Trigger para manter launched_at sincronizado ao criar/liberar/agendar aulas
create or replace function public.handle_lesson_launched_at()
returns trigger
language plpgsql
as $$
begin
  if new.release_mode = 'unlocked' then
    if tg_op = 'INSERT' then
      new.launched_at := coalesce(new.launched_at, now());
    elsif old.release_mode is distinct from 'unlocked' then
      new.launched_at := now();
    else
      new.launched_at := coalesce(new.launched_at, old.launched_at, now());
    end if;
  elsif new.release_mode = 'scheduled' then
    new.launched_at := new.release_at;
  else
    new.launched_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists handle_lesson_launched_at on public.lessons;
create trigger handle_lesson_launched_at
  before insert or update on public.lessons
  for each row execute function public.handle_lesson_launched_at();

-- 2. Janela opcional de desbloqueio concedida pelo professor/admin (+24h)
alter table public.enrollments
  add column if not exists absence_unlocked_until timestamptz;

-- 3. Atualiza RPC get_course_lessons para expor launched_at
drop function if exists public.get_course_lessons(uuid);

create or replace function public.get_course_lessons(p_course_id uuid)
returns table (
  id uuid,
  module_id uuid,
  title text,
  description text,
  lesson_type text,
  session_at timestamptz,
  session_location text,
  duration_seconds integer,
  start_seconds integer,
  end_seconds integer,
  order_index integer,
  release_mode text,
  release_at timestamptz,
  launched_at timestamptz,
  is_available boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.module_id, l.title, l.description,
         coalesce(l.lesson_type, 'online') as lesson_type,
         l.session_at,
         l.session_location,
         l.duration_seconds, l.start_seconds, l.end_seconds,
         l.order_index, l.release_mode, l.release_at,
         coalesce(
           l.launched_at,
           case
             when l.release_mode = 'scheduled' then l.release_at
             when l.release_mode = 'unlocked' then l.created_at
             else null
           end
         ) as launched_at,
         public.lesson_is_released(l.release_mode, l.release_at) as is_available
  from public.lessons l
  join public.modules m on m.id = l.module_id
  join public.courses c on c.id = m.course_id
  where c.id = p_course_id
    and (
      public.is_staff()
      or (not c.is_hidden and not m.is_hidden and public.is_enrolled(c.id))
    )
  order by m.order_index, l.order_index;
$$;

grant execute on function public.get_course_lessons(uuid) to authenticated;

-- 4. Atualiza trigger handle_lesson_progress para reforçar o bloqueio por ausência (24h + cascata) no servidor
create or replace function public.handle_lesson_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_useful integer;
  v_course_id uuid;
  v_mod_order integer;
  v_enr_start timestamptz;
  v_unlocked_until timestamptz;
  v_has_absence_lock boolean := false;
  l record;
begin
  new.updated_at := now();

  select ls.lesson_type, ls.duration_seconds, ls.start_seconds, ls.end_seconds,
         ls.order_index, ls.module_id, m.course_id, m.order_index as mod_order
    into l
    from public.lessons ls
    join public.modules m on m.id = ls.module_id
   where ls.id = new.lesson_id;

  -- Regra de segurança para aulas presenciais: aluno nunca pode marcar nem desmarcar presença
  if coalesce(l.lesson_type, 'online') = 'in_person'
     and auth.uid() is not null
     and not public.is_admin() then
    if tg_op = 'INSERT' and coalesce(new.completed, false) then
      raise exception 'Aulas presenciais só podem ter a presença confirmada por um administrador.';
    end if;
    if tg_op = 'UPDATE' and new.completed is distinct from old.completed then
      raise exception 'Aulas presenciais só podem ter a presença alterada por um administrador.';
    end if;
  end if;

  if new.completed then
    if tg_op = 'INSERT' or not coalesce(old.completed, false) then
      new.completed_at := coalesce(new.completed_at, now());

      if auth.uid() is not null and not public.is_admin() then
        -- Verifica bloqueio por ausência (24h após lançamento) nesta aula ou em qualquer aula anterior (cascata)
        v_course_id := l.course_id;
        v_mod_order := l.mod_order;

        select coalesce(e.reviewed_at, e.created_at), e.absence_unlocked_until
          into v_enr_start, v_unlocked_until
          from public.enrollments e
         where e.user_id = new.user_id
           and e.course_id = v_course_id
           and e.status = 'approved'
         limit 1;

        if v_unlocked_until is null or v_unlocked_until <= now() then
          select exists (
            select 1
              from public.lessons prev_l
              join public.modules prev_m on prev_m.id = prev_l.module_id
              left join public.lesson_progress prev_p
                on prev_p.lesson_id = prev_l.id and prev_p.user_id = new.user_id
             where prev_m.course_id = v_course_id
               and not prev_m.is_hidden
               and (
                 prev_m.order_index < v_mod_order
                 or (prev_m.order_index = v_mod_order and prev_l.order_index <= l.order_index)
               )
               and public.lesson_is_released(prev_l.release_mode, prev_l.release_at)
               and not coalesce(prev_p.completed, false)
               and greatest(
                 coalesce(
                   prev_l.launched_at,
                   case
                     when prev_l.release_mode = 'scheduled' then prev_l.release_at
                     when prev_l.release_mode = 'unlocked' then prev_l.created_at
                     else null
                   end
                 ),
                 coalesce(v_enr_start, to_timestamp(0))
               ) + interval '24 hours' < now()
          ) into v_has_absence_lock;

          if v_has_absence_lock then
            raise exception 'Bloqueio por ausência, entre em contato com o professor';
          end if;
        end if;

        -- Regra dos 50% aplicada apenas a aulas online concluídas pelo próprio aluno
        if coalesce(l.lesson_type, 'online') = 'online' then
          if l.start_seconds is not null and l.end_seconds is not null then
            v_useful := l.end_seconds - l.start_seconds;
          else
            v_useful := coalesce(l.duration_seconds, 0);
          end if;
          if new.watched_seconds < floor(v_useful * 0.5) then
            raise exception 'É necessário assistir pelo menos 50%% da aula para concluí-la.';
          end if;
        end if;
      end if;
    end if;
  else
    new.completed_at := null;
  end if;

  -- Aluno não pode diminuir o tempo assistido
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_admin() then
    new.watched_seconds := greatest(new.watched_seconds, old.watched_seconds);
  end if;

  return new;
end;
$$;

drop trigger if exists handle_lesson_progress on public.lesson_progress;
create trigger handle_lesson_progress
  before insert or update on public.lesson_progress
  for each row execute function public.handle_lesson_progress();

-- 5. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
