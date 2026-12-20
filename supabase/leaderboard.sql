-- UCAT Mentor live leaderboard. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- One row per student (an anonymous Supabase user per browser). Everyone can
-- read; a student can only write their own row. Realtime pushes every change.

create table if not exists public.ucat_leaderboard (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name   text not null,
  answered       integer not null default 0,
  first_answered integer not null default 0,
  first_correct  integer not null default 0,
  week_key       date,
  week_answered  integer not null default 0,
  streak         integer not null default 0,
  best_streak    integer not null default 0,
  last_day       date,
  updated_at     timestamptz not null default now(),
  -- Sanity limits so a tampered browser can't post impossible numbers.
  constraint ucat_lb_name check (char_length(btrim(display_name)) between 1 and 24),
  constraint ucat_lb_counts check (answered between 0 and 200000 and first_answered between 0 and answered
    and first_correct between 0 and first_answered and week_answered between 0 and answered),
  constraint ucat_lb_streak check (streak between 0 and 3660 and best_streak between streak and 3660)
);

create index if not exists ucat_leaderboard_answered on public.ucat_leaderboard (answered desc);

create or replace function public.ucat_leaderboard_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists ucat_leaderboard_touch on public.ucat_leaderboard;
create trigger ucat_leaderboard_touch before insert or update on public.ucat_leaderboard
  for each row execute function public.ucat_leaderboard_touch();

alter table public.ucat_leaderboard enable row level security;

drop policy if exists "ucat_lb read" on public.ucat_leaderboard;
create policy "ucat_lb read" on public.ucat_leaderboard for select to anon, authenticated using (true);
drop policy if exists "ucat_lb insert own" on public.ucat_leaderboard;
create policy "ucat_lb insert own" on public.ucat_leaderboard for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "ucat_lb update own" on public.ucat_leaderboard;
create policy "ucat_lb update own" on public.ucat_leaderboard for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "ucat_lb delete own" on public.ucat_leaderboard;
create policy "ucat_lb delete own" on public.ucat_leaderboard for delete to authenticated using ((select auth.uid()) = user_id);

-- Live updates.
do $$ begin
  alter publication supabase_realtime add table public.ucat_leaderboard;
exception when duplicate_object then null; end $$;
