-- =====================================================================
-- Migration: Status de Inscrição dos Cursos
-- Valores: 'open' (Inscrições Abertas) | 'soon' (Inscrições em Breve) | 'closed' (Inscrições Encerradas)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com cursos já existentes (padrão: 'open').
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Adiciona coluna enrollment_status em public.courses
alter table public.courses
  add column if not exists enrollment_status text not null default 'open';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'courses_enrollment_status_check'
       and conrelid = 'public.courses'::regclass
  ) then
    alter table public.courses
      add constraint courses_enrollment_status_check
      check (enrollment_status in ('open', 'soon', 'closed'));
  end if;
end;
$$;

-- 2. Garante no servidor que alunos só possam solicitar inscrição em cursos com status 'open'
--    (Administradores continuam podendo matricular alunos manualmente em qualquer status)
create or replace function public.enforce_course_enrollment_open()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if auth.uid() is not null and not public.is_admin() then
    select enrollment_status
      into v_status
      from public.courses
     where id = new.course_id;

    if coalesce(v_status, 'open') = 'closed' then
      raise exception 'As inscrições para este curso estão encerradas.';
    end if;
    if coalesce(v_status, 'open') = 'soon' then
      raise exception 'As inscrições para este curso abrirão em breve.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_course_enrollment_open on public.enrollments;
create trigger enforce_course_enrollment_open
  before insert on public.enrollments
  for each row execute function public.enforce_course_enrollment_open();

-- 3. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
