-- =====================================================================
-- Migration: Campo opcional "Objetivo com o curso" (course_goal)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com registros antigos (coluna nullable).
-- Pré-requisito: 20261223_add_profile_fields_and_church_member.sql
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Nova coluna (nullable — registros antigos ficam como "Não informado")
alter table public.profiles
  add column if not exists course_goal text;

-- 2. Constraint idempotente: no máximo 300 caracteres
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'profiles_course_goal_length_check'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_course_goal_length_check
      check (course_goal is null or char_length(course_goal) <= 300);
  end if;
end;
$$;

-- 3. Trigger handle_new_user() atualizada: captura também course_goal
--    (string vazia/espaços => null; texto acima de 300 caracteres é truncado
--    para nunca bloquear o cadastro). is_church_member continua sempre false.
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
  v_goal      text := nullif(btrim(left(coalesce(new.raw_user_meta_data ->> 'course_goal', ''), 300)), '');
begin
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

  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    birth_date,
    education_level,
    computer_knowledge_level,
    course_goal,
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
    v_goal,
    false,
    v_pref_id
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

select 'Campo course_goal configurado com sucesso!' as status;
