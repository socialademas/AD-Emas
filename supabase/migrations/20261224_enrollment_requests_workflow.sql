-- =====================================================================
-- Migration: Fluxo de Solicitação de Inscrição com Aprovação Administrativa
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com matrículas já existentes (preservadas como 'approved').
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Novas colunas na tabela public.enrollments
--    (registros antigos recebem 'approved' automaticamente; depois o default passa para 'pending')
alter table public.enrollments
  add column if not exists status text not null default 'approved',
  add column if not exists requested_at timestamptz not null default now(),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null,
  add column if not exists rejection_reason text;

alter table public.enrollments
  alter column status set default 'pending';

-- Backfill seguro de requested_at para matrículas antigas
update public.enrollments
   set requested_at = created_at
 where requested_at > created_at;

-- 2. Constraints e índice idempotentes
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'enrollments_status_check'
       and conrelid = 'public.enrollments'::regclass
  ) then
    alter table public.enrollments
      add constraint enrollments_status_check
      check (status in ('pending', 'approved', 'rejected'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'enrollments_rejection_reason_length_check'
       and conrelid = 'public.enrollments'::regclass
  ) then
    alter table public.enrollments
      add constraint enrollments_rejection_reason_length_check
      check (rejection_reason is null or char_length(rejection_reason) <= 500);
  end if;
end;
$$;

create index if not exists idx_enrollments_status
  on public.enrollments (status, requested_at desc);

-- 3. Atualiza is_enrolled() para exigir status = 'approved'
--    Garante que solicitações pendentes ou recusadas NÃO liberem módulos, aulas ou vídeos.
create or replace function public.is_enrolled(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.enrollments
    where user_id = auth.uid()
      and course_id = p_course_id
      and status = 'approved'
  );
$$;

-- 4. RPC segura para o aluno reenviar uma solicitação recusada (sem conceder UPDATE geral na tabela)
create or replace function public.resubmit_enrollment_request(p_course_id uuid)
returns public.enrollments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.enrollments;
begin
  if v_uid is null then
    raise exception 'Não autenticado.';
  end if;

  if not exists (
    select 1 from public.courses c
     where c.id = p_course_id and not c.is_hidden
  ) then
    raise exception 'Este curso não está disponível para solicitação de inscrição.';
  end if;

  update public.enrollments
     set status = 'pending',
         requested_at = now(),
         reviewed_at = null,
         reviewed_by = null,
         rejection_reason = null
   where user_id = v_uid
     and course_id = p_course_id
     and status = 'rejected'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Nenhuma solicitação recusada encontrada para reenvio.';
  end if;

  return v_row;
end;
$$;

revoke all on function public.resubmit_enrollment_request(uuid) from public, anon;
grant execute on function public.resubmit_enrollment_request(uuid) to authenticated;

-- 5. Políticas RLS em public.enrollments
--    - Admin: acesso total (ler todas, aprovar, recusar, matricular, remover)
--    - Aluno: lê apenas as próprias e só pode inserir com status = 'pending' para si mesmo
--             (sem permissão de UPDATE/DELETE — não pode alterar status nem reviewed_at)
drop policy if exists "enrollments_admin_all"  on public.enrollments;
drop policy if exists "enrollments_select_own" on public.enrollments;
drop policy if exists "enrollments_insert_own" on public.enrollments;

create policy "enrollments_admin_all" on public.enrollments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "enrollments_select_own" on public.enrollments
  for select to authenticated
  using (user_id = auth.uid());

create policy "enrollments_insert_own" on public.enrollments
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and rejection_reason is null
    and exists (
      select 1 from public.courses c
       where c.id = course_id and not c.is_hidden
    )
  );

select 'Fluxo de solicitações de inscrição configurado com sucesso!' as status;
