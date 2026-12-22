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
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text,
  phone       text,
  role        text not null default 'student' check (role in ('student', 'admin')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- (garante a coluna em instalações antigas)
alter table public.profiles add column if not exists is_active boolean not null default true;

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
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  course_id   uuid not null references public.courses (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (user_id, course_id)
);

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
    where user_id = auth.uid() and course_id = p_course_id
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
  v_pref_raw text := new.raw_user_meta_data ->> 'preferred_course_id';
  v_pref_id  uuid := null;
begin
  if v_pref_raw is not null
     and v_pref_raw ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and exists (select 1 from public.courses where id = v_pref_raw::uuid) then
    v_pref_id := v_pref_raw::uuid;
  end if;

  insert into public.profiles (id, full_name, email, phone, preferred_course_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'phone',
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

-- 3.3 Impede que o aluno altere o próprio role / status / e-mail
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

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_enrolled(uuid) from public, anon;
revoke all on function public.can_view_module(uuid) from public, anon;
revoke all on function public.lesson_is_released(text, timestamptz) from public, anon;
revoke all on function public.get_course_lessons(uuid) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
revoke all on function public.admin_set_user_active(uuid, boolean) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_enrolled(uuid) to authenticated;
grant execute on function public.can_view_module(uuid) to authenticated;
grant execute on function public.lesson_is_released(text, timestamptz) to authenticated;
grant execute on function public.get_course_lessons(uuid) to authenticated;
grant execute on function public.get_public_module_lesson_counts(uuid) to anon, authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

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
  with check (id = auth.uid());
-- (a alteração de role/is_active é bloqueada pelo trigger protect_profile_fields)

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

create policy "enrollments_admin_all" on public.enrollments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "enrollments_select_own" on public.enrollments
  for select to authenticated
  using (user_id = auth.uid());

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
-- 6. SEED — Primeiro curso
-- ---------------------------------------------------------------------

insert into public.courses (title, description, instructor_name, thumbnail_url, is_hidden)
select 'Curso de Informática',
       'Capacitação para a comunidade com aulas práticas.',
       'Ednaldo',
       '/assets/banner-informatica-16x9.jpg',
       false
where not exists (
  select 1 from public.courses where title = 'Curso de Informática'
);

-- Se ainda não existir nenhum admin cadastrado, promove a primeira conta existente
update public.profiles
   set role = 'admin'
 where id = (select id from public.profiles order by created_at asc limit 1)
   and not exists (select 1 from public.profiles where role = 'admin');

select 'Banco configurado com sucesso!' as status;


-- =====================================================================
-- Seed Oficial — Curso de Informática
-- Instituição: Assembleia de Deus — Emas - PB
-- Arquivo idempotente: pode ser executado múltiplas vezes sem duplicar
-- cursos, módulos ou aulas.
-- Pré-requisito: ter executado supabase/schema.sql antes.
-- =====================================================================
-- Dados oficiais do curso (conforme docs/curso_de_informatica.md):
--   Título:      Curso de Informática
--   Subtítulo:   Aprenda, conecte-se e prepare-se para o futuro!
--   Descrição:   Capacitação para a comunidade com aulas práticas.
--   Instrutor:   Ednaldo
--   Local:       Templo Central da Assembleia de Deus — Emas - PB
--   Capa 16:9:   /assets/banner-informatica-16x9.jpg
--   Flyer 9:16:  /assets/flyer-informatica-9x16.jpg
--   Visível:     is_hidden = false
-- =====================================================================

do $$
declare
  v_course_id uuid;
  v_module_id uuid;
begin
  -- 1. Garante o cadastro oficial do Curso de Informática sem duplicar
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
      'Ednaldo',
      '/assets/banner-informatica-16x9.jpg',
      false
    )
    returning id into v_course_id;
  else
    update public.courses
       set description     = 'Capacitação para a comunidade com aulas práticas.',
           instructor_name = 'Ednaldo',
           thumbnail_url   = '/assets/banner-informatica-16x9.jpg',
           is_hidden       = false
     where id = v_course_id;
  end if;

  -- 2. Estrutura inicial enxuta de Módulo (cria apenas se o curso ainda não tiver módulos,
  --    preservando edições futuras feitas pelo Admin em /admin/cursos/:courseId)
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
      'Apresentação do Curso de Informática com o instrutor Ednaldo, funcionamento da plataforma e primeiros passos práticos.',
      0,
      false
    )
    returning id into v_module_id;
  end if;

  -- 3. Aulas iniciais placeholder (editáveis em /admin/cursos/:courseId):
  --    - Aula 01: apresentação liberada imediatamente (release_mode = 'unlocked')
  --    - Aula 02: exemplo bloqueada manualmente (release_mode = 'locked')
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
      'Boas-vindas ao Curso de Informática da Assembleia de Deus — Emas - PB com o instrutor Ednaldo. Nesta aula inicial você conhece a proposta de capacitação prática, o funcionamento dos módulos e como acompanhar sua evolução. (Edite o link de incorporação, duração e recorte no painel Admin).',
      null, -- Cole o link embed/YouTube em /admin/cursos/:courseId
      null, -- Link opcional de apostila/material complementar
      300,  -- Duração padrão (5 min) — ajustável no Admin
      null, -- start_seconds (opcional para recorte de trecho)
      null, -- end_seconds   (opcional para recorte de trecho)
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
      600,  -- Duração exemplo (10 min) — ajustável no Admin
      null,
      null,
      1,
      'locked',
      null
    );
  end if;
end;
$$;


select 'Plataforma AD Emas configurada com sucesso!' as resultado;