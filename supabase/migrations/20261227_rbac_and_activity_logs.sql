-- =====================================================================
-- Migration: RBAC em 3 camadas (super_admin, admin, editor + student)
--            + Módulo de Logs de Atividade (public.activity_logs)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com contas existentes.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Atualiza CHECK constraint de public.profiles.role para suportar:
--    'student' | 'editor' | 'admin' | 'super_admin'
do $$
declare
  v_conname text;
begin
  for v_conname in
    select conname
      from pg_constraint
     where conrelid = 'public.profiles'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', v_conname);
  end loop;

  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('student', 'editor', 'admin', 'super_admin'));
end;
$$;

-- Promove dev.samuelpinho@gmail.com para super_admin (e, se ainda não existir, o primeiro admin ativo)
update public.profiles
   set role = 'super_admin'
 where lower(email) = 'dev.samuelpinho@gmail.com';

update public.profiles
   set role = 'super_admin'
 where id = (
   select id from public.profiles
    where role = 'admin' and is_active
    order by created_at asc
    limit 1
 )
   and not exists (select 1 from public.profiles where role = 'super_admin' and is_active);

-- 2. Funções auxiliares de RBAC (SECURITY DEFINER evita recursão no RLS)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.profiles where id = auth.uid() and is_active limit 1),
    'student'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and is_active
  );
$$;

-- Admin = 'admin' ou 'super_admin' (acesso completo exceto logs, que exige is_super_admin())
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'super_admin') and is_active
  );
$$;

-- Staff = 'editor', 'admin' ou 'super_admin' (acesso ao Dashboard e gestão de conteúdo de Cursos/Módulos/Aulas)
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('editor', 'admin', 'super_admin') and is_active
  );
$$;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;

-- 3. Reforça protect_profile_fields() para impedir escalação de privilégio
--    - student/editor: não alteram role, is_active nem is_church_member
--    - admin: não altera um super_admin e não promove ninguém para super_admin
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() nulo = SQL Editor / service_role: liberado
  if auth.uid() is not null then
    if not public.is_admin() then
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
    elsif not public.is_super_admin() then
      if old.role = 'super_admin' and (
        new.role is distinct from old.role
        or new.is_active is distinct from old.is_active
      ) then
        raise exception 'Apenas um Super Admin pode alterar a conta de outro Super Admin.';
      end if;
      if new.role = 'super_admin' and old.role is distinct from 'super_admin' then
        raise exception 'Apenas um Super Admin pode promover usuários para Super Admin.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Atualiza RPCs de gestão de usuários para proteger contas super_admin
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_target_role text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Você não pode excluir a sua própria conta.';
  end if;
  select role into v_target_role from public.profiles where id = p_user_id;
  if v_target_role = 'super_admin' and not public.is_super_admin() then
    raise exception 'Apenas um Super Admin pode excluir outro Super Admin.';
  end if;
  delete from auth.users where id = p_user_id;
end;
$$;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_target_role text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Você não pode desativar a sua própria conta.';
  end if;
  select role into v_target_role from public.profiles where id = p_user_id;
  if v_target_role = 'super_admin' and not public.is_super_admin() then
    raise exception 'Apenas um Super Admin pode desativar outro Super Admin.';
  end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  update auth.users
     set banned_until = case when p_active then null else 'infinity'::timestamptz end
   where id = p_user_id;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Não autenticado.';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role = 'super_admin')
     and (select count(*) from public.profiles where role = 'super_admin' and is_active) <= 1 then
    raise exception 'Não é possível excluir o único Super Admin ativo da plataforma. Promova outro Super Admin antes.';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role in ('admin', 'super_admin'))
     and (select count(*) from public.profiles where role in ('admin', 'super_admin') and is_active) <= 1 then
    raise exception 'Não é possível excluir o único administrador ativo da plataforma. Promova outro administrador antes.';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- 4. Atualiza RLS de cursos, módulos e aulas para liberar gestão de conteúdo ao Editor (is_staff)
--    OBS: enrollments, profiles (gestão), course_exams, exam_questions e exam_attempts continuam
--         estritamente restritos a is_admin() (admin e super_admin). Editor NÃO tem acesso!
drop policy if exists "courses_admin_all" on public.courses;
create policy "courses_admin_all" on public.courses
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "modules_admin_all" on public.modules;
create policy "modules_admin_all" on public.modules
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "lessons_admin_all" on public.lessons;
create policy "lessons_admin_all" on public.lessons
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Permite ao Editor listar aulas de qualquer curso no preview via get_course_lessons
create or replace function public.get_course_lessons(p_course_id uuid)
returns table (
  id uuid,
  module_id uuid,
  title text,
  description text,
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
  select l.id, l.module_id, l.title, l.description, l.duration_seconds,
         l.start_seconds, l.end_seconds, l.order_index, l.release_mode, l.release_at,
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

-- 5. Tabela de Logs de Atividade (public.activity_logs) — acesso de leitura/exclusão EXCLUSIVO Super Admin
create table if not exists public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles (id) on delete set null,
  actor_name   text,
  actor_email  text,
  actor_role   text,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  entity_label text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create index if not exists idx_activity_logs_created on public.activity_logs (created_at desc);
create index if not exists idx_activity_logs_entity  on public.activity_logs (entity_type, created_at desc);
create index if not exists idx_activity_logs_actor   on public.activity_logs (actor_id, created_at desc);

grant select, delete on public.activity_logs to authenticated;

alter table public.activity_logs enable row level security;

drop policy if exists "activity_logs_super_admin_select" on public.activity_logs;
drop policy if exists "activity_logs_super_admin_delete" on public.activity_logs;

create policy "activity_logs_super_admin_select" on public.activity_logs
  for select to authenticated
  using (public.is_super_admin());

create policy "activity_logs_super_admin_delete" on public.activity_logs
  for delete to authenticated
  using (public.is_super_admin());

-- 6. RPC segura para gravar logs de auditoria (identidade do ator preenchida no servidor)
create or replace function public.log_activity(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_entity_label text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_actor record;
begin
  if v_uid is not null then
    select full_name, email, role into v_actor from public.profiles where id = v_uid;
  end if;

  insert into public.activity_logs (
    actor_id, actor_name, actor_email, actor_role,
    action, entity_type, entity_id, entity_label, details
  )
  values (
    v_uid,
    coalesce(v_actor.full_name, 'Sistema'),
    v_actor.email,
    coalesce(v_actor.role, 'system'),
    p_action,
    p_entity_type,
    p_entity_id,
    p_entity_label,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_activity(text, text, text, text, jsonb) from public, anon;
grant execute on function public.log_activity(text, text, text, text, jsonb) to authenticated;

-- 7. Triggers automáticos de auditoria nas tabelas críticas
create or replace function public.audit_table_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_entity_id text;
  v_label text;
  v_details jsonb := '{}'::jsonb;
begin
  -- Ignora operações internas sem usuário autenticado (ex.: seeds no SQL Editor)
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'courses' then
    v_entity_id := coalesce(new.id, old.id)::text;
    v_label := coalesce(new.title, old.title);
    v_action := 'course.' || lower(tg_op);
    if tg_op = 'UPDATE' then
      v_details := jsonb_build_object('is_hidden', new.is_hidden, 'instructor_name', new.instructor_name);
    end if;

  elsif tg_table_name = 'modules' then
    v_entity_id := coalesce(new.id, old.id)::text;
    v_label := coalesce(new.title, old.title);
    v_action := 'module.' || lower(tg_op);
    v_details := jsonb_build_object('course_id', coalesce(new.course_id, old.course_id));

  elsif tg_table_name = 'lessons' then
    v_entity_id := coalesce(new.id, old.id)::text;
    v_label := coalesce(new.title, old.title);
    v_action := 'lesson.' || lower(tg_op);
    v_details := jsonb_build_object(
      'module_id', coalesce(new.module_id, old.module_id),
      'release_mode', coalesce(new.release_mode, old.release_mode)
    );

  elsif tg_table_name = 'enrollments' then
    v_entity_id := coalesce(new.id, old.id)::text;
    v_label := coalesce(new.status, old.status);
    if tg_op = 'INSERT' then
      v_action := case when new.status = 'pending' then 'enrollment.request' else 'enrollment.approve' end;
    elsif tg_op = 'UPDATE' then
      if new.status = 'approved' and old.status is distinct from 'approved' then
        v_action := 'enrollment.approve';
      elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
        v_action := 'enrollment.reject';
      elsif new.status = 'pending' and old.status is distinct from 'pending' then
        v_action := 'enrollment.resubmit';
      else
        return new;
      end if;
    else
      v_action := 'enrollment.delete';
    end if;
    v_details := jsonb_build_object(
      'user_id', coalesce(new.user_id, old.user_id),
      'course_id', coalesce(new.course_id, old.course_id),
      'status', coalesce(new.status, old.status),
      'rejection_reason', coalesce(new.rejection_reason, old.rejection_reason)
    );

  elsif tg_table_name = 'course_exams' then
    v_entity_id := coalesce(new.id, old.id)::text;
    v_label := coalesce(new.title, old.title);
    v_action := 'exam.' || lower(tg_op);
    v_details := jsonb_build_object('course_id', coalesce(new.course_id, old.course_id), 'is_published', coalesce(new.is_published, old.is_published));

  elsif tg_table_name = 'profiles' then
    if tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        v_action := 'user.role_change';
        v_entity_id := new.id::text;
        v_label := coalesce(nullif(new.full_name, ''), new.email);
        v_details := jsonb_build_object('from_role', old.role, 'to_role', new.role);
      elsif new.is_active is distinct from old.is_active then
        v_action := case when new.is_active then 'user.activate' else 'user.deactivate' end;
        v_entity_id := new.id::text;
        v_label := coalesce(nullif(new.full_name, ''), new.email);
      elsif new.is_church_member is distinct from old.is_church_member then
        v_action := 'user.church_member_toggle';
        v_entity_id := new.id::text;
        v_label := coalesce(nullif(new.full_name, ''), new.email);
        v_details := jsonb_build_object('is_church_member', new.is_church_member);
      else
        return new;
      end if;
    else
      return coalesce(new, old);
    end if;
  else
    return coalesce(new, old);
  end if;

  perform public.log_activity(v_action, tg_table_name, v_entity_id, v_label, v_details);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_courses on public.courses;
create trigger trg_audit_courses
  after insert or update or delete on public.courses
  for each row execute function public.audit_table_change();

drop trigger if exists trg_audit_modules on public.modules;
create trigger trg_audit_modules
  after insert or update or delete on public.modules
  for each row execute function public.audit_table_change();

drop trigger if exists trg_audit_lessons on public.lessons;
create trigger trg_audit_lessons
  after insert or update or delete on public.lessons
  for each row execute function public.audit_table_change();

drop trigger if exists trg_audit_enrollments on public.enrollments;
create trigger trg_audit_enrollments
  after insert or update or delete on public.enrollments
  for each row execute function public.audit_table_change();

drop trigger if exists trg_audit_course_exams on public.course_exams;
create trigger trg_audit_course_exams
  after insert or update or delete on public.course_exams
  for each row execute function public.audit_table_change();

drop trigger if exists trg_audit_profiles on public.profiles;
create trigger trg_audit_profiles
  after update on public.profiles
  for each row execute function public.audit_table_change();

select 'RBAC em 3 camadas e Módulo de Logs configurados com sucesso!' as status;
