-- =====================================================================
-- Migration: Suporte a múltiplos vídeos por aula (public.lessons.extra_videos)
-- Instituição: Assembleia de Deus — Emas - PB
-- Idempotente e 100% compatível com aulas existentes (padrão: '[]'::jsonb).
-- Execute no Supabase: Dashboard → SQL Editor → New query → Run
-- =====================================================================

-- 1. Adiciona coluna extra_videos (array JSONB) em public.lessons
--    Cada item: { id, title, url, duration_seconds, start_seconds, end_seconds }
alter table public.lessons
  add column if not exists extra_videos jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'lessons_extra_videos_array_check'
       and conrelid = 'public.lessons'::regclass
  ) then
    alter table public.lessons
      add constraint lessons_extra_videos_array_check
      check (jsonb_typeof(extra_videos) = 'array');
  end if;
end;
$$;

-- 2. Atualiza o cache do PostgREST imediatamente
notify pgrst, 'reload schema';
