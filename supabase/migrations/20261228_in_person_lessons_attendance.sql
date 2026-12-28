-- =====================================================================
-- Migration: Aulas Presenciais com Controle de Presença pelo Admin
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com aulas e progressos já existentes.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Adiciona colunas lesson_type ('online' | 'in_person'), session_at (data/hora) e session_location (local)
alter table public.lessons
  add column if not exists lesson_type text not null default 'online',
  add column if not exists session_at timestamptz,
  add column if not exists session_location text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'lessons_lesson_type_check'
       and conrelid = 'public.lessons'::regclass
  ) then
    alter table public.lessons
      add constraint lessons_lesson_type_check
      check (lesson_type in ('online', 'in_person'));
  end if;
end;
$$;

-- 2. Atualiza trigger handle_lesson_progress para impedir que alunos
--    marquem ou desmarquem conclusão/presença em aulas presenciais.
--    Apenas administradores (public.is_admin()) podem registrar presença.
create or replace function public.handle_lesson_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_useful integer;
  l record;
begin
  new.updated_at := now();

  select lesson_type, duration_seconds, start_seconds, end_seconds
    into l
    from public.lessons
   where id = new.lesson_id;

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

      -- Regra dos 50% aplicada apenas a aulas online concluídas pelo próprio aluno
      if coalesce(l.lesson_type, 'online') = 'online'
         and auth.uid() is not null
         and not public.is_admin() then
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

-- 3. Atualiza RPC get_course_lessons para expor lesson_type, session_at e session_location (sem expor link do vídeo)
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
