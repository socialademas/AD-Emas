-- =====================================================================
-- Migration: Novos campos de perfil no cadastro + flag interna "Membro da igreja"
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com registros antigos.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Novas colunas em public.profiles
alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists education_level text,
  add column if not exists computer_knowledge_level text,
  add column if not exists is_church_member boolean not null default false,
  add column if not exists preferred_course_id uuid references public.courses (id) on delete set null;

-- 2. Constraints idempotentes de validação
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'profiles_birth_date_check'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_birth_date_check
      check (birth_date is null or (birth_date >= date '1920-01-01' and birth_date <= current_date));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'profiles_education_level_check'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_education_level_check
      check (education_level is null or education_level in ('nenhum', 'fundamental', 'medio', 'superior'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'profiles_computer_knowledge_level_check'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_computer_knowledge_level_check
      check (
        computer_knowledge_level is null
        or computer_knowledge_level in ('nenhum', 'basico', 'intermediario', 'avancado')
      );
  end if;
end;
$$;

-- 3. Função auxiliar SECURITY DEFINER para validar UPDATE do próprio aluno no RLS
--    Impede que o aluno altere role, is_active ou is_church_member via RLS WITH CHECK
create or replace function public.can_student_update_own_profile(
  p_id uuid,
  p_role text,
  p_is_active boolean,
  p_is_church_member boolean
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_id = auth.uid()
     and exists (
       select 1
         from public.profiles cur
        where cur.id = auth.uid()
          and cur.role = p_role
          and cur.is_active = p_is_active
          and cur.is_church_member = p_is_church_member
     );
$$;

revoke all on function public.can_student_update_own_profile(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.can_student_update_own_profile(uuid, text, boolean, boolean) to authenticated;

-- 4. Política RLS de UPDATE do próprio aluno reforçada com bloqueio de is_church_member
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (
    public.is_admin()
    or public.can_student_update_own_profile(id, role, is_active, is_church_member)
  );

-- 5. Trigger de defesa em profundidade (bloqueia alteração de role, is_active e is_church_member)
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() nulo = SQL Editor / service_role: liberado
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Você não tem permissão para alterar o papel (role).';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Você não tem permissão para alterar o status da conta.';
    end if;
    if new.is_church_member is distinct from old.is_church_member then
      raise exception 'Você não tem permissão para alterar o campo Membro da igreja.';
    end if;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- 6. Trigger handle_new_user() atualizada para capturar birth_date, education_level e
--    computer_knowledge_level do signUp(), forçando is_church_member = false por padrão
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref_raw  text := new.raw_user_meta_data ->> 'preferred_course_id';
  v_pref_id   uuid := null;
  v_bdate_raw text := new.raw_user_meta_data ->> 'birth_date';
  v_bdate     date := null;
  v_edu_raw   text := new.raw_user_meta_data ->> 'education_level';
  v_edu       text := null;
  v_comp_raw  text := new.raw_user_meta_data ->> 'computer_knowledge_level';
  v_comp      text := null;
begin
  -- Verifica se a coluna preferred_course_id existe e se o curso é válido
  if v_pref_raw is not null
     and v_pref_raw ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and exists (select 1 from public.courses where id = v_pref_raw::uuid) then
    v_pref_id := v_pref_raw::uuid;
  end if;

  if v_bdate_raw is not null and v_bdate_raw ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      v_bdate := v_bdate_raw::date;
      if v_bdate < date '1920-01-01' or v_bdate > current_date then
        v_bdate := null;
      end if;
    exception when others then
      v_bdate := null;
    end;
  end if;

  if v_edu_raw in ('nenhum', 'fundamental', 'medio', 'superior') then
    v_edu := v_edu_raw;
  end if;

  if v_comp_raw in ('nenhum', 'basico', 'intermediario', 'avancado') then
    v_comp := v_comp_raw;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'profiles' and column_name = 'preferred_course_id'
  ) then
    insert into public.profiles (
      id,
      full_name,
      email,
      phone,
      birth_date,
      education_level,
      computer_knowledge_level,
      is_church_member,
      preferred_course_id
    )
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      new.email,
      new.raw_user_meta_data ->> 'phone',
      v_bdate,
      v_edu,
      v_comp,
      false,
      v_pref_id
    )
    on conflict (id) do nothing;
  else
    insert into public.profiles (
      id,
      full_name,
      email,
      phone,
      birth_date,
      education_level,
      computer_knowledge_level,
      is_church_member
    )
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      new.email,
      new.raw_user_meta_data ->> 'phone',
      v_bdate,
      v_edu,
      v_comp,
      false
    )
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
