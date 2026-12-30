-- =====================================================================
-- Jogo de Digitação Rápida (estilo ZType) — Pontuações e Ranking da Turma
-- =====================================================================

create table if not exists public.typing_scores (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score integer not null check (score >= 0 and score <= 1000000),
  wpm integer not null default 0 check (wpm >= 0 and wpm <= 300),
  accuracy integer not null default 0 check (accuracy >= 0 and accuracy <= 100),
  wave integer not null default 1 check (wave >= 1 and wave <= 200),
  words_destroyed integer not null default 0 check (words_destroyed >= 0 and words_destroyed <= 10000),
  created_at timestamptz not null default now()
);

create index if not exists idx_typing_scores_course_rank
  on public.typing_scores (course_id, score desc, wpm desc, created_at asc);

create index if not exists idx_typing_scores_user_course
  on public.typing_scores (user_id, course_id, score desc);

alter table public.typing_scores enable row level security;

grant select, insert on public.typing_scores to authenticated;

drop policy if exists "typing_scores_select_own_or_admin" on public.typing_scores;
create policy "typing_scores_select_own_or_admin"
  on public.typing_scores
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "typing_scores_insert_own" on public.typing_scores;
create policy "typing_scores_insert_own"
  on public.typing_scores
  for insert
  to authenticated
  with check (user_id = auth.uid());

-- RPC segura para retornar o ranking do curso (melhor partida de cada aluno)
-- sem expor e-mail ou dados sensíveis de outros alunos.
create or replace function public.get_course_typing_leaderboard(p_course_id uuid)
returns table (
  rank_position bigint,
  user_id uuid,
  student_name text,
  best_score integer,
  best_wpm integer,
  best_accuracy integer,
  best_wave integer,
  words_destroyed integer,
  games_played bigint,
  achieved_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  with allowed as (
    select 1
    where public.is_admin()
       or exists (
         select 1
         from public.enrollments e
         where e.course_id = p_course_id
           and e.user_id = auth.uid()
           and e.status = 'approved'
       )
  ),
  ranked_attempts as (
    select
      ts.user_id,
      ts.score,
      ts.wpm,
      ts.accuracy,
      ts.wave,
      ts.words_destroyed,
      ts.created_at,
      row_number() over (
        partition by ts.user_id
        order by ts.score desc, ts.wpm desc, ts.accuracy desc, ts.created_at asc
      ) as rn,
      count(*) over (partition by ts.user_id) as total_games
    from public.typing_scores ts
    where ts.course_id = p_course_id
      and exists (select 1 from allowed)
  )
  select
    dense_rank() over (order by ra.score desc, ra.wpm desc, ra.accuracy desc, ra.created_at asc) as rank_position,
    ra.user_id,
    coalesce(nullif(trim(p.full_name), ''), 'Aluno') as student_name,
    ra.score as best_score,
    ra.wpm as best_wpm,
    ra.accuracy as best_accuracy,
    ra.wave as best_wave,
    ra.words_destroyed,
    ra.total_games as games_played,
    ra.created_at as achieved_at
  from ranked_attempts ra
  left join public.profiles p on p.id = ra.user_id
  where ra.rn = 1
  order by rank_position asc, ra.created_at asc
  limit 50;
$$;

grant execute on function public.get_course_typing_leaderboard(uuid) to authenticated;
