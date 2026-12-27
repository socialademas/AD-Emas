-- =====================================================================
-- Plataforma de Cursos — Assembleia de Deus — Emas - PB
-- Schema completo e idempotente (pode ser executado várias vezes)
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. TABELAS
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id                       uuid primary key references auth.users (id) on delete cascade,
  full_name                text not null default '',
  email                    text,
  phone                    text,
  birth_date               date,
  education_level          text check (education_level is null or education_level in ('nenhum', 'fundamental', 'medio', 'superior')),
  computer_knowledge_level text check (computer_knowledge_level is null or computer_knowledge_level in ('nenhum', 'basico', 'intermediario', 'avancado')),
  course_goal              text check (course_goal is null or char_length(course_goal) <= 300),
  is_church_member         boolean not null default false,
  role                     text not null default 'student' check (role in ('student', 'admin')),
  is_active                boolean not null default true,
  created_at               timestamptz not null default now(),
  constraint profiles_birth_date_check check (
    birth_date is null or (birth_date >= date '1920-01-01' and birth_date <= current_date)
  )
);

-- (garante as colunas e constraints em instalações antigas)
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists education_level text;
alter table public.profiles add column if not exists computer_knowledge_level text;
alter table public.profiles add column if not exists is_church_member boolean not null default false;
alter table public.profiles add column if not exists course_goal text;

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

create table if not exists public.courses (
  id               uuid primary key default gen_random_uuid(),
  title            text not null,
  description      text,
  instructor_name  text,
  thumbnail_url    text,
  is_hidden        boolean not null default false,
  created_at       timestamptz not null default now()
);

alter table public.profiles
  add column if not exists preferred_course_id uuid references public.courses (id) on delete set null;

create table if not exists public.enrollments (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  course_id         uuid not null references public.courses (id) on delete cascade,
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at      timestamptz not null default now(),
  reviewed_at       timestamptz,
  reviewed_by       uuid references auth.users (id) on delete set null,
  rejection_reason  text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  created_at        timestamptz not null default now(),
  unique (user_id, course_id)
);

-- (garante as colunas de solicitação em instalações antigas preservando matrículas existentes como 'approved')
alter table public.enrollments add column if not exists status text not null default 'approved';
alter table public.enrollments add column if not exists requested_at timestamptz not null default now();
alter table public.enrollments add column if not exists reviewed_at timestamptz;
alter table public.enrollments add column if not exists reviewed_by uuid references auth.users (id) on delete set null;
alter table public.enrollments add column if not exists rejection_reason text;
alter table public.enrollments alter column status set default 'pending';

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

create table if not exists public.modules (
  id           uuid primary key default gen_random_uuid(),
  course_id    uuid not null references public.courses (id) on delete cascade,
  title        text not null,
  description  text,
  order_index  integer not null default 0,
  is_hidden    boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.lessons (
  id                uuid primary key default gen_random_uuid(),
  module_id         uuid not null references public.modules (id) on delete cascade,
  title             text not null,
  description       text,
  video_embed_url   text,
  material_url      text,
  duration_seconds  integer not null default 0 check (duration_seconds >= 0),
  start_seconds     integer check (start_seconds is null or start_seconds >= 0),
  end_seconds       integer check (end_seconds is null or end_seconds >= 0),
  order_index       integer not null default 0,
  release_mode      text not null default 'locked' check (release_mode in ('locked', 'unlocked', 'scheduled')),
  release_at        timestamptz,
  created_at        timestamptz not null default now(),
  constraint lessons_clip_range check (
    start_seconds is null or end_seconds is null or end_seconds > start_seconds
  )
);

create table if not exists public.lesson_progress (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  lesson_id        uuid not null references public.lessons (id) on delete cascade,
  watched_seconds  integer not null default 0 check (watched_seconds >= 0),
  completed        boolean not null default false,
  completed_at     timestamptz,
  updated_at       timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create index if not exists idx_enrollments_user   on public.enrollments (user_id);
create index if not exists idx_enrollments_course on public.enrollments (course_id);
create index if not exists idx_enrollments_status on public.enrollments (status, requested_at desc);
create index if not exists idx_modules_course     on public.modules (course_id, order_index);
create index if not exists idx_lessons_module     on public.lessons (module_id, order_index);
create index if not exists idx_progress_user      on public.lesson_progress (user_id);
create index if not exists idx_progress_lesson    on public.lesson_progress (lesson_id);

-- ---------------------------------------------------------------------
-- 2. FUNÇÕES AUXILIARES (SECURITY DEFINER evita recursão no RLS)
-- ---------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create or replace function public.is_enrolled(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.enrollments
    where user_id = auth.uid() and course_id = p_course_id and status = 'approved'
  );
$$;

-- Aula disponível para o aluno (liberada ou agendada já vencida)
create or replace function public.lesson_is_released(p_mode text, p_release_at timestamptz)
returns boolean
language sql
stable
as $$
  select p_mode = 'unlocked'
      or (p_mode = 'scheduled' and p_release_at is not null and p_release_at <= now());
$$;

-- Aluno pode ver o módulo (curso e módulo visíveis + matrícula)
create or replace function public.can_view_module(p_module_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.modules m
    join public.courses c on c.id = m.course_id
    where m.id = p_module_id
      and not m.is_hidden
      and not c.is_hidden
      and public.is_enrolled(c.id)
  );
$$;

-- Aluno só pode atualizar o próprio perfil se mantiver role, is_active e is_church_member intactos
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

-- ---------------------------------------------------------------------
-- 3. TRIGGERS
-- ---------------------------------------------------------------------

-- 3.1 Cria o profile automaticamente no cadastro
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

-- Sincroniza contas que já tenham sido criadas antes de rodar este script
insert into public.profiles (id, full_name, email, phone)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', ''),
  u.email,
  u.raw_user_meta_data ->> 'phone'
from auth.users u
on conflict (id) do nothing;

-- 3.2 Mantém o e-mail do profile sincronizado com o auth
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- 3.3 Impede que o aluno altere o próprio role / status / is_church_member / e-mail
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

-- 3.4 Progresso: valida a regra dos 50% e carimba completed_at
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

  if new.completed then
    if tg_op = 'INSERT' or not coalesce(old.completed, false) then
      new.completed_at := coalesce(new.completed_at, now());

      if auth.uid() is not null and not public.is_admin() then
        select duration_seconds, start_seconds, end_seconds
          into l from public.lessons where id = new.lesson_id;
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

  -- aluno não pode diminuir o tempo assistido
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

-- ---------------------------------------------------------------------
-- 4. RPCs
-- ---------------------------------------------------------------------

-- 4.1 Lista as aulas de um curso (somente metadados, SEM link do vídeo),
--     permitindo ao aluno ver também as aulas bloqueadas/agendadas.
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
      public.is_admin()
      or (not c.is_hidden and not m.is_hidden and public.is_enrolled(c.id))
    )
  order by m.order_index, l.order_index;
$$;

-- 4.1.b Contagem pública de aulas por módulo (para /curso/:courseId, SEM expor aulas ou links de vídeo)
create or replace function public.get_public_module_lesson_counts(p_course_id uuid)
returns table (
  module_id uuid,
  lessons_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id as module_id, count(l.id)::integer as lessons_count
  from public.modules m
  join public.courses c on c.id = m.course_id
  left join public.lessons l on l.module_id = m.id
  where c.id = p_course_id
    and (
      public.is_admin()
      or (not c.is_hidden and not m.is_hidden)
    )
  group by m.id;
$$;

-- 4.2 Admin: excluir conta definitivamente (auth + profile em cascata)
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Você não pode excluir a sua própria conta.';
  end if;
  delete from auth.users where id = p_user_id;
end;
$$;

-- 4.3 Admin: desativar / reativar conta (bloqueia o login)
create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Você não pode desativar a sua própria conta.';
  end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  update auth.users
     set banned_until = case when p_active then null else 'infinity'::timestamptz end
   where id = p_user_id;
end;
$$;

-- 4.4 Usuário autenticado: excluir o próprio perfil e todos os seus dados (auth + profile + matrículas + progresso em cascata)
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
  if exists (select 1 from public.profiles where id = v_uid and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin' and is_active) <= 1 then
    raise exception 'Não é possível excluir o único administrador ativo da plataforma. Promova outro administrador antes.';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- 4.5 Aluno: reenviar solicitação recusada (sem conceder UPDATE geral em enrollments)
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
  if not exists (select 1 from public.courses c where c.id = p_course_id and not c.is_hidden) then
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

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_enrolled(uuid) from public, anon;
revoke all on function public.can_view_module(uuid) from public, anon;
revoke all on function public.can_student_update_own_profile(uuid, text, boolean, boolean) from public, anon;
revoke all on function public.lesson_is_released(text, timestamptz) from public, anon;
revoke all on function public.get_course_lessons(uuid) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
revoke all on function public.admin_set_user_active(uuid, boolean) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.resubmit_enrollment_request(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_enrolled(uuid) to authenticated;
grant execute on function public.can_view_module(uuid) to authenticated;
grant execute on function public.can_student_update_own_profile(uuid, text, boolean, boolean) to authenticated;
grant execute on function public.lesson_is_released(text, timestamptz) to authenticated;
grant execute on function public.get_course_lessons(uuid) to authenticated;
grant execute on function public.get_public_module_lesson_counts(uuid) to anon, authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.resubmit_enrollment_request(uuid) to authenticated;

-- Permissões de acesso da API (PostgREST) — o controle linha a linha é feito pelo RLS abaixo
grant usage on schema public to anon, authenticated;
grant select on public.courses, public.modules to anon;
grant select, insert, update, delete on
  public.profiles,
  public.courses,
  public.enrollments,
  public.modules,
  public.lessons,
  public.lesson_progress
to authenticated;

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.courses         enable row level security;
alter table public.enrollments     enable row level security;
alter table public.modules         enable row level security;
alter table public.lessons         enable row level security;
alter table public.lesson_progress enable row level security;

-- PROFILES ------------------------------------------------------------
drop policy if exists "profiles_admin_all"   on public.profiles;
drop policy if exists "profiles_select_own"  on public.profiles;
drop policy if exists "profiles_update_own"  on public.profiles;

create policy "profiles_admin_all" on public.profiles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (
    public.is_admin()
    or public.can_student_update_own_profile(id, role, is_active, is_church_member)
  );
-- (a alteração de role/is_active/is_church_member é bloqueada pelo trigger protect_profile_fields)

-- COURSES -------------------------------------------------------------
drop policy if exists "courses_admin_all"       on public.courses;
drop policy if exists "courses_select_enrolled" on public.courses;
drop policy if exists "courses_select_public"   on public.courses;

create policy "courses_admin_all" on public.courses
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "courses_select_public" on public.courses
  for select to anon, authenticated
  using (not is_hidden);

-- ENROLLMENTS ---------------------------------------------------------
drop policy if exists "enrollments_admin_all"  on public.enrollments;
drop policy if exists "enrollments_select_own" on public.enrollments;
drop policy if exists "enrollments_insert_own" on public.enrollments;

create policy "enrollments_admin_all" on public.enrollments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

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

-- MODULES -------------------------------------------------------------
drop policy if exists "modules_admin_all"       on public.modules;
drop policy if exists "modules_select_enrolled" on public.modules;
drop policy if exists "modules_select_public"   on public.modules;

create policy "modules_admin_all" on public.modules
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "modules_select_public" on public.modules
  for select to anon, authenticated
  using (
    not is_hidden
    and exists (
      select 1 from public.courses c
      where c.id = course_id and not c.is_hidden
    )
  );

-- LESSONS -------------------------------------------------------------
-- O aluno só lê a linha completa (com link do vídeo) de aulas liberadas.
-- A lista com aulas bloqueadas vem da RPC get_course_lessons (sem link).
drop policy if exists "lessons_admin_all"       on public.lessons;
drop policy if exists "lessons_select_released" on public.lessons;

create policy "lessons_admin_all" on public.lessons
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "lessons_select_released" on public.lessons
  for select to authenticated
  using (
    public.can_view_module(module_id)
    and public.lesson_is_released(release_mode, release_at)
  );

-- LESSON_PROGRESS -----------------------------------------------------
drop policy if exists "progress_admin_all"  on public.lesson_progress;
drop policy if exists "progress_select_own" on public.lesson_progress;
drop policy if exists "progress_insert_own" on public.lesson_progress;
drop policy if exists "progress_update_own" on public.lesson_progress;

create policy "progress_admin_all" on public.lesson_progress
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "progress_select_own" on public.lesson_progress
  for select to authenticated
  using (user_id = auth.uid());

create policy "progress_insert_own" on public.lesson_progress
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.lessons l where l.id = lesson_id) -- RLS: só aulas liberadas
  );

create policy "progress_update_own" on public.lesson_progress
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.lessons l where l.id = lesson_id)
  );

-- ---------------------------------------------------------------------
-- 6. SEED — Curso de Informática + Módulos e Aulas Iniciais
-- ---------------------------------------------------------------------

do $$
declare
  v_course_id uuid;
  v_module_id uuid;
begin
  select id
    into v_course_id
    from public.courses
   where title = 'Curso de Informática'
   order by created_at asc
   limit 1;

  if v_course_id is null then
    insert into public.courses (
      title,
      description,
      instructor_name,
      thumbnail_url,
      is_hidden
    )
    values (
      'Curso de Informática',
      'Capacitação para a comunidade com aulas práticas.',
      'Edinaldo Rodrigues',
      '/assets/banner-informatica-16x9.jpg',
      false
    )
    returning id into v_course_id;
  else
    update public.courses
       set description     = 'Capacitação para a comunidade com aulas práticas.',
           instructor_name = 'Edinaldo Rodrigues',
           thumbnail_url   = '/assets/banner-informatica-16x9.jpg',
           is_hidden       = false
     where id = v_course_id;
  end if;

  select id
    into v_module_id
    from public.modules
   where course_id = v_course_id
   order by order_index asc, created_at asc
   limit 1;

  if v_module_id is null then
    insert into public.modules (
      course_id,
      title,
      description,
      order_index,
      is_hidden
    )
    values (
      v_course_id,
      'Módulo 01 — Boas-vindas e Introdução à Informática',
      'Apresentação do Curso de Informática com o instrutor Edinaldo Rodrigues, funcionamento da plataforma e primeiros passos práticos.',
      0,
      false
    )
    returning id into v_module_id;
  end if;

  if not exists (
    select 1
      from public.lessons
     where module_id = v_module_id
       and (order_index = 0 or title = 'Aula 01 — Boas-vindas e Apresentação do Curso')
  ) then
    insert into public.lessons (
      module_id,
      title,
      description,
      video_embed_url,
      material_url,
      duration_seconds,
      start_seconds,
      end_seconds,
      order_index,
      release_mode,
      release_at
    )
    values (
      v_module_id,
      'Aula 01 — Boas-vindas e Apresentação do Curso',
      'Boas-vindas ao Curso de Informática da Assembleia de Deus — Emas - PB com o instrutor Edinaldo Rodrigues. Nesta aula inicial você conhece a proposta de capacitação prática, o funcionamento dos módulos e como acompanhar sua evolução. (Edite o link de incorporação, duração e recorte no painel Admin).',
      null,
      null,
      300,
      null,
      null,
      0,
      'unlocked',
      null
    );
  end if;

  if not exists (
    select 1
      from public.lessons
     where module_id = v_module_id
       and (order_index = 1 or title = 'Aula 02 — Conhecendo o Computador na Prática')
  ) then
    insert into public.lessons (
      module_id,
      title,
      description,
      video_embed_url,
      material_url,
      duration_seconds,
      start_seconds,
      end_seconds,
      order_index,
      release_mode,
      release_at
    )
    values (
      v_module_id,
      'Aula 02 — Conhecendo o Computador na Prática',
      'Aula de exemplo cadastrada como bloqueada para demonstração do controle manual ou programado pelo administrador. Edite título, vídeo, duração, intervalo (start_seconds / end_seconds) e modo de liberação em /admin/cursos/:courseId.',
      null,
      null,
      600,
      null,
      null,
      1,
      'locked',
      null
    );
  end if;
end;
$$;

-- Se ainda não existir nenhum admin cadastrado, promove a primeira conta existente
update public.profiles
   set role = 'admin'
 where id = (select id from public.profiles order by created_at asc limit 1)
   and not exists (select 1 from public.profiles where role = 'admin');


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


select 'Banco configurado com sucesso!' as status;
