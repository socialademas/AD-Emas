-- =====================================================================
-- Migration: Bloco de Notas Privado por Aula (public.lesson_notes)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e compatível com a estrutura existente.
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Tabela de anotações individuais por aluno e por aula
create table if not exists public.lesson_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  lesson_id   uuid not null references public.lessons (id) on delete cascade,
  content     text not null default '' check (char_length(content) <= 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create index if not exists idx_lesson_notes_user_lesson
  on public.lesson_notes (user_id, lesson_id);

-- 2. Trigger para atualizar updated_at automaticamente
create or replace function public.handle_lesson_notes_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists handle_lesson_notes_updated_at on public.lesson_notes;
create trigger handle_lesson_notes_updated_at
  before update on public.lesson_notes
  for each row execute function public.handle_lesson_notes_updated_at();

-- 3. Permissões de tabela para usuários autenticados
grant select, insert, update, delete on public.lesson_notes to authenticated;

-- 4. RLS estritamente privado: cada aluno só lê, cria, edita e apaga as PRÓPRIAS anotações
alter table public.lesson_notes enable row level security;

drop policy if exists "lesson_notes_select_own" on public.lesson_notes;
create policy "lesson_notes_select_own"
  on public.lesson_notes
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "lesson_notes_insert_own" on public.lesson_notes;
create policy "lesson_notes_insert_own"
  on public.lesson_notes
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "lesson_notes_update_own" on public.lesson_notes;
create policy "lesson_notes_update_own"
  on public.lesson_notes
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "lesson_notes_delete_own" on public.lesson_notes;
create policy "lesson_notes_delete_own"
  on public.lesson_notes
  for delete
  to authenticated
  using (user_id = auth.uid());

-- 5. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
