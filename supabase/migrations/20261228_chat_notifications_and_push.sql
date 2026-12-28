-- =====================================================================
-- Migration: Notificações do Chat de Dúvidas (Leitura + Realtime + Web Push)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com mensagens já existentes.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Colunas de controle de leitura em public.course_messages
alter table public.course_messages
  add column if not exists read_by_student_at timestamptz,
  add column if not exists read_by_admin_at timestamptz;

-- Mensagens já existentes: o próprio remetente já leu o que enviou
update public.course_messages
   set read_by_student_at = coalesce(read_by_student_at, created_at)
 where sender_role = 'student'
   and read_by_student_at is null;

update public.course_messages
   set read_by_admin_at = coalesce(read_by_admin_at, created_at)
 where sender_role = 'instructor'
   and read_by_admin_at is null;

-- Trigger para preencher automaticamente a leitura do próprio remetente em novas mensagens
create or replace function public.handle_course_message_read_defaults()
returns trigger
language plpgsql
as $$
begin
  if new.sender_role = 'student' then
    new.read_by_student_at := coalesce(new.read_by_student_at, now());
  elsif new.sender_role = 'instructor' then
    new.read_by_admin_at := coalesce(new.read_by_admin_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists handle_course_message_read_defaults on public.course_messages;
create trigger handle_course_message_read_defaults
  before insert on public.course_messages
  for each row execute function public.handle_course_message_read_defaults();

-- 2. RPC segura para marcar mensagens como lidas respeitando privacidade total
create or replace function public.mark_course_messages_read(
  p_student_id uuid,
  p_course_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
begin
  if auth.uid() is null then
    return 0;
  end if;

  -- Se o próprio aluno abriu a conversa, marca as respostas do instrutor como lidas
  if auth.uid() = p_student_id then
    update public.course_messages
       set read_by_student_at = now()
     where student_id = p_student_id
       and course_id = p_course_id
       and sender_role = 'instructor'
       and read_by_student_at is null;
    get diagnostics v_updated = row_count;
  end if;

  -- Se um admin/super_admin abriu a conversa, marca as perguntas do aluno como lidas
  if public.is_admin() then
    update public.course_messages
       set read_by_admin_at = now()
     where student_id = p_student_id
       and course_id = p_course_id
       and sender_role = 'student'
       and read_by_admin_at is null;
    get diagnostics v_updated = row_count;
  end if;

  return v_updated;
end;
$$;

grant execute on function public.mark_course_messages_read(uuid, uuid) to authenticated;

-- 3. Habilita Supabase Realtime para public.course_messages (idempotente)
do $$
begin
  alter publication supabase_realtime add table public.course_messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- 4. Tabela de inscrições Web Push (notificações fora da plataforma / PWA)
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user
  on public.push_subscriptions (user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions
  for delete
  to authenticated
  using (user_id = auth.uid());

-- 5. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
