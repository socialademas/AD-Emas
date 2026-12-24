-- =====================================================================
-- Migration: Sistema de Provas por Curso (course_exams, exam_questions, exam_attempts)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente. Correção automática no servidor (anti-cola via RLS + RPC).
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Tabelas
create table if not exists public.course_exams (
  id                  uuid primary key default gen_random_uuid(),
  course_id           uuid not null unique references public.courses (id) on delete cascade,
  title               text not null default 'Prova Final',
  description         text,
  passing_score       integer not null default 70 check (passing_score >= 0 and passing_score <= 100),
  max_attempts        integer check (max_attempts is null or max_attempts >= 1),
  require_all_lessons boolean not null default false,
  is_published        boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.exam_questions (
  id                   uuid primary key default gen_random_uuid(),
  exam_id              uuid not null references public.course_exams (id) on delete cascade,
  question_text        text not null,
  options              jsonb not null default '[]'::jsonb,
  correct_option_index integer not null default 0 check (correct_option_index >= 0),
  order_index          integer not null default 0,
  created_at           timestamptz not null default now()
);

create table if not exists public.exam_attempts (
  id              uuid primary key default gen_random_uuid(),
  exam_id         uuid not null references public.course_exams (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  answers         jsonb not null default '{}'::jsonb,
  score_percent   integer not null default 0 check (score_percent >= 0 and score_percent <= 100),
  correct_count   integer not null default 0 check (correct_count >= 0),
  total_questions integer not null default 0 check (total_questions >= 0),
  passed          boolean not null default false,
  submitted_at    timestamptz not null default now()
);

create index if not exists idx_exam_questions_exam on public.exam_questions (exam_id, order_index);
create index if not exists idx_exam_attempts_exam  on public.exam_attempts (exam_id, submitted_at desc);
create index if not exists idx_exam_attempts_user  on public.exam_attempts (user_id, exam_id);

-- 2. RPC: Listar questões de uma prova SEM o gabarito (anti-cola)
create or replace function public.get_course_exam_questions(p_exam_id uuid)
returns table (
  id uuid,
  exam_id uuid,
  question_text text,
  options jsonb,
  order_index integer
)
language sql
stable
security definer
set search_path = public
as $$
  select q.id, q.exam_id, q.question_text, q.options, q.order_index
    from public.exam_questions q
    join public.course_exams e on e.id = q.exam_id
    join public.courses c on c.id = e.course_id
   where q.exam_id = p_exam_id
     and (
       public.is_admin()
       or (e.is_published and not c.is_hidden and public.is_enrolled(c.id))
     )
   order by q.order_index asc, q.created_at asc;
$$;

-- 3. RPC: Corrigir e registrar tentativa do aluno no servidor
create or replace function public.submit_exam_attempt(p_exam_id uuid, p_answers jsonb)
returns public.exam_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid           uuid := auth.uid();
  v_is_admin      boolean := public.is_admin();
  v_exam          public.course_exams%rowtype;
  v_attempts_used integer := 0;
  v_total_lessons integer := 0;
  v_done_lessons  integer := 0;
  v_total_q       integer := 0;
  v_correct_q     integer := 0;
  v_score         integer := 0;
  v_passed        boolean := false;
  v_selected_raw  text;
  v_attempt       public.exam_attempts;
  q               record;
begin
  if v_uid is null then
    raise exception 'Não autenticado.';
  end if;

  select * into v_exam from public.course_exams where id = p_exam_id;
  if v_exam.id is null then
    raise exception 'Prova não encontrada.';
  end if;

  if not v_is_admin then
    if not v_exam.is_published then
      raise exception 'Esta prova ainda não está publicada.';
    end if;

    if not public.is_enrolled(v_exam.course_id) then
      raise exception 'Você precisa estar matriculado e aprovado neste curso para fazer a prova.';
    end if;

    if v_exam.max_attempts is not null then
      select count(*) into v_attempts_used
        from public.exam_attempts
       where exam_id = p_exam_id and user_id = v_uid;
      if v_attempts_used >= v_exam.max_attempts then
        raise exception 'Você atingiu o limite máximo de tentativas para esta prova.';
      end if;
    end if;

    if v_exam.require_all_lessons then
      select count(l.id) into v_total_lessons
        from public.lessons l
        join public.modules m on m.id = l.module_id
       where m.course_id = v_exam.course_id
         and not m.is_hidden;

      select count(distinct lp.lesson_id) into v_done_lessons
        from public.lesson_progress lp
        join public.lessons l on l.id = lp.lesson_id
        join public.modules m on m.id = l.module_id
       where m.course_id = v_exam.course_id
         and not m.is_hidden
         and lp.user_id = v_uid
         and lp.completed = true;

      if v_total_lessons > 0 and v_done_lessons < v_total_lessons then
        raise exception 'Conclua todas as aulas do curso antes de realizar a prova.';
      end if;
    end if;
  end if;

  for q in
    select id, correct_option_index
      from public.exam_questions
     where exam_id = p_exam_id
     order by order_index asc, created_at asc
  loop
    v_total_q := v_total_q + 1;
    v_selected_raw := coalesce(p_answers, '{}'::jsonb) ->> q.id::text;
    if v_selected_raw is not null and v_selected_raw ~ '^\d+$' and v_selected_raw::integer = q.correct_option_index then
      v_correct_q := v_correct_q + 1;
    end if;
  end loop;

  if v_total_q = 0 then
    raise exception 'Esta prova ainda não possui questões cadastradas.';
  end if;

  v_score := round((v_correct_q::numeric * 100.0) / v_total_q::numeric)::integer;
  v_passed := v_score >= v_exam.passing_score;

  insert into public.exam_attempts (
    exam_id,
    user_id,
    answers,
    score_percent,
    correct_count,
    total_questions,
    passed
  )
  values (
    p_exam_id,
    v_uid,
    coalesce(p_answers, '{}'::jsonb),
    v_score,
    v_correct_q,
    v_total_q,
    v_passed
  )
  returning * into v_attempt;

  return v_attempt;
end;
$$;

revoke all on function public.get_course_exam_questions(uuid) from public, anon;
revoke all on function public.submit_exam_attempt(uuid, jsonb) from public, anon;
grant execute on function public.get_course_exam_questions(uuid) to authenticated;
grant execute on function public.submit_exam_attempt(uuid, jsonb) to authenticated;

grant select, insert, update, delete on
  public.course_exams,
  public.exam_questions,
  public.exam_attempts
to authenticated;

-- 4. Row Level Security
alter table public.course_exams   enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts  enable row level security;

-- COURSE_EXAMS
drop policy if exists "course_exams_admin_all"       on public.course_exams;
drop policy if exists "course_exams_select_enrolled" on public.course_exams;

create policy "course_exams_admin_all" on public.course_exams
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "course_exams_select_enrolled" on public.course_exams
  for select to authenticated
  using (
    is_published
    and public.is_enrolled(course_id)
    and exists (select 1 from public.courses c where c.id = course_id and not c.is_hidden)
  );

-- EXAM_QUESTIONS (somente admin lê diretamente; aluno usa get_course_exam_questions sem gabarito)
drop policy if exists "exam_questions_admin_all" on public.exam_questions;

create policy "exam_questions_admin_all" on public.exam_questions
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- EXAM_ATTEMPTS (aluno só lê as próprias tentativas; inserção é feita pela RPC submit_exam_attempt)
drop policy if exists "exam_attempts_admin_all"  on public.exam_attempts;
drop policy if exists "exam_attempts_select_own" on public.exam_attempts;

create policy "exam_attempts_admin_all" on public.exam_attempts
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "exam_attempts_select_own" on public.exam_attempts
  for select to authenticated
  using (user_id = auth.uid());

select 'Sistema de provas por curso configurado com sucesso!' as status;
