-- =====================================================================
-- Migration: Modalidade da Matrícula (Presencial / Online / Híbrido)
-- Coluna: public.enrollments.study_modality
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com matrículas já existentes (NULL = Sem modalidade).
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Adiciona coluna study_modality em public.enrollments
alter table public.enrollments
  add column if not exists study_modality text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'enrollments_study_modality_check'
       and conrelid = 'public.enrollments'::regclass
  ) then
    alter table public.enrollments
      add constraint enrollments_study_modality_check
      check (study_modality is null or study_modality in ('presencial', 'online', 'hibrido'));
  end if;
end;
$$;

create index if not exists idx_enrollments_modality
  on public.enrollments (course_id, study_modality);

-- 2. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
