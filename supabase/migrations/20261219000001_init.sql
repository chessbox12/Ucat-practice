-- UCAT Studio: initial schema for the Supabase backend.
--
-- Mirrors the local data model in js/ucat/studio/core.js (A.auth / A.db).
-- Every table has row level security; every policy compares against
-- (select auth.uid()) so the planner evaluates it once per statement.
-- Child rows (session_items, responses) are authorised through their parent
-- session's user_id.
--
-- Integrity model (see docs/supabase.md):
--   * Sessions are created through create_session() (security invoker, so RLS
--     still applies) so the row, its items and empty responses land in one
--     transaction.
--   * begin_session() and submit_session() are security definer RPCs: the
--     server sets started_at / deadline / submitted_at, and a submitted session
--     is frozen (RLS + the sessions_guard trigger).
--   * Marking is still computed in the browser (the question bank, including
--     answer keys, is generated client-side), so `result` is client-supplied.
--
-- Times are timestamptz; the browser converts to/from epoch milliseconds.

-- ============================================================== helpers
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 100),
  role        text not null default 'student' check (role in ('student', 'admin')),
  created_at  timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- ============================================================== tables
create table public.preferences (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  prefs       jsonb not null default '{}'::jsonb check (pg_column_size(prefs) < 65536),
  updated_at  timestamptz not null default now()
);

create table public.sessions (
  id                text primary key check (char_length(id) between 1 and 64),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind              text not null default 'practice' check (kind in ('practice', 'mock')),
  title             text check (char_length(title) <= 200),
  section           text,
  mode              text check (mode in ('tutor', 'untimed', 'timed')),
  status            text not null default 'ready' check (status in ('ready', 'active', 'submitted', 'abandoned')),
  source            text not null default 'cloud' check (source in ('cloud', 'import')),
  duration_sec      integer check (duration_sec is null or duration_sec between 1 and 86400),
  break_sec         integer not null default 0,
  retake            boolean not null default false,
  exam_config_id    text,
  config            jsonb not null default '{}'::jsonb,
  mock              jsonb,
  sections          jsonb,
  extra             jsonb not null default '{}'::jsonb,
  cur               integer not null default 0,
  item_count        integer not null default 0,
  answered          integer not null default 0,
  retry_of          text,
  mock_id           text,
  created_at        timestamptz not null default now(),
  started_at        timestamptz,
  deadline          timestamptz,
  submitted_at      timestamptz,
  abandoned_at      timestamptz,
  last_activity     timestamptz not null default now(),
  result            jsonb,
  result_summary    jsonb,
  client_submit_id  text,
  constraint sessions_client_submit_unique unique (user_id, client_submit_id),
  constraint sessions_small_json check (pg_column_size(config) + coalesce(pg_column_size(mock), 0) + coalesce(pg_column_size(sections), 0) + pg_column_size(extra) < 262144)
);
create index sessions_user_created_idx on public.sessions (user_id, created_at desc);
create index sessions_user_status_idx on public.sessions (user_id, status);

create table public.session_items (
  session_id        text not null references public.sessions (id) on delete cascade,
  position          integer not null check (position between 0 and 499),
  question_id       text not null,
  question_version  integer,
  stimulus_id       text,
  section           text,
  type              text,
  snapshot          jsonb not null default '{}'::jsonb check (pg_column_size(snapshot) < 131072),
  primary key (session_id, position)
);

create table public.responses (
  session_id      text not null references public.sessions (id) on delete cascade,
  position        integer not null,
  answer          jsonb,
  flagged         boolean not null default false,
  checked         boolean not null default false,
  checked_at      timestamptz,
  active_seconds  numeric not null default 0 check (active_seconds >= 0),
  seen            boolean not null default false,
  changed_at      timestamptz,
  extra           jsonb not null default '{}'::jsonb check (pg_column_size(extra) < 8192),
  primary key (session_id, position),
  foreign key (session_id, position) references public.session_items (session_id, position) on delete cascade
);

create table public.notes (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id  text not null,
  note         text not null default '' check (char_length(note) <= 20000),
  category     text,
  reviewed_at  timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.bookmarks (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id  text not null,
  created_at   timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.lessons (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id  text not null,
  status     text not null check (char_length(status) <= 40),
  at         timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.tasks (
  id          text not null check (char_length(id) between 1 and 64),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb not null default '{}'::jsonb check (pg_column_size(data) < 16384),
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.reports (
  id           text primary key default gen_random_uuid()::text,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id  text not null,
  version      integer,
  category     text not null,
  text         text not null default '' check (char_length(text) <= 5000),
  status       text not null default 'open' check (status in ('open', 'investigating', 'resolved')),
  history      jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now()
);
create index reports_user_idx on public.reports (user_id);
create index reports_created_idx on public.reports (created_at desc);

-- ============================================================== new-user trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 100))
  on conflict (id) do nothing;
  insert into public.preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================== guards
-- API callers run as role "authenticated" (or "anon"). Security definer RPCs
-- below run as the function owner, so these guards only bind API callers.

create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.role is distinct from old.role or new.id is distinct from old.id or new.created_at is distinct from old.created_at) then
    raise exception 'Only an administrator can change this.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.profiles_guard();

create or replace function public.sessions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.kind is distinct from old.kind
     or new.mode is distinct from old.mode
     or new.source is distinct from old.source
     or new.duration_sec is distinct from old.duration_sec
     or new.break_sec is distinct from old.break_sec
     or new.retake is distinct from old.retake
     or new.exam_config_id is distinct from old.exam_config_id
     or new.sections is distinct from old.sections
     or new.retry_of is distinct from old.retry_of
     or new.mock_id is distinct from old.mock_id
     or new.item_count is distinct from old.item_count
     or new.created_at is distinct from old.created_at
     or new.started_at is distinct from old.started_at
     or new.deadline is distinct from old.deadline
     or new.submitted_at is distinct from old.submitted_at
     or new.result is distinct from old.result
     or new.result_summary is distinct from old.result_summary
     or new.client_submit_id is distinct from old.client_submit_id then
    raise exception 'This field can only be set by the server.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if new.status <> 'abandoned' then
      raise exception 'Use begin_session() or submit_session() to change status.' using errcode = '42501';
    end if;
    new.abandoned_at := now();
  else
    new.abandoned_at := old.abandoned_at;
  end if;
  new.last_activity := now();
  return new;
end;
$$;

create trigger sessions_guard
  before update on public.sessions
  for each row execute function public.sessions_guard();

-- ============================================================== RPCs
create or replace function public.epoch_ms(t timestamptz)
returns bigint
language sql
immutable
set search_path = ''
as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

-- Create a session, its question snapshots and empty responses atomically.
-- p_session keys: id, kind, title, section, mode, duration_sec, break_sec,
--   retake, exam_config_id, config, sections, mock, retry_of, mock_id, extra
-- p_items: [{question_id, question_version, stimulus_id, section, type, snapshot}]
create or replace function public.create_session(p_session jsonb, p_items jsonb)
returns public.sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   integer;
  s     public.sessions;
begin
  if v_uid is null then
    raise exception 'Please sign in.' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'No questions match these settings.' using errcode = '22023';
  end if;
  v_n := jsonb_array_length(p_items);
  if v_n > 500 then
    raise exception 'Too many questions.' using errcode = '22023';
  end if;

  insert into public.sessions (id, user_id, kind, title, section, mode, duration_sec, break_sec, retake,
                               exam_config_id, config, sections, mock, retry_of, mock_id, item_count, extra)
  values (p_session ->> 'id', v_uid, coalesce(p_session ->> 'kind', 'practice'), p_session ->> 'title',
          p_session ->> 'section', p_session ->> 'mode', (p_session ->> 'duration_sec')::integer,
          coalesce((p_session ->> 'break_sec')::integer, 0), coalesce((p_session ->> 'retake')::boolean, false),
          p_session ->> 'exam_config_id', coalesce(p_session -> 'config', '{}'::jsonb),
          nullif(p_session -> 'sections', 'null'::jsonb), nullif(p_session -> 'mock', 'null'::jsonb),
          p_session ->> 'retry_of', p_session ->> 'mock_id', v_n, coalesce(p_session -> 'extra', '{}'::jsonb))
  returning * into s;

  insert into public.session_items (session_id, position, question_id, question_version, stimulus_id, section, type, snapshot)
  select s.id, (e.ord - 1)::integer, e.v ->> 'question_id', (e.v ->> 'question_version')::integer,
         e.v ->> 'stimulus_id', e.v ->> 'section', e.v ->> 'type', coalesce(e.v -> 'snapshot', '{}'::jsonb)
  from jsonb_array_elements(p_items) with ordinality as e(v, ord);

  insert into public.responses (session_id, position)
  select s.id, g from generate_series(0, v_n - 1) as g;

  return s;
end;
$$;

-- Start a session. Idempotent: the deadline is set once, by the server clock.
create or replace function public.begin_session(p_session_id text)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ms  bigint := public.epoch_ms(now());
  s     public.sessions;
begin
  if v_uid is null then
    raise exception 'Please sign in.' using errcode = '28000';
  end if;
  select * into s from public.sessions where id = p_session_id for update;
  if not found or s.user_id <> v_uid then
    raise exception 'We couldn''t find that session.' using errcode = 'P0002';
  end if;
  if s.status <> 'ready' then
    return s;
  end if;
  update public.sessions
     set status = 'active',
         started_at = now(),
         last_activity = now(),
         deadline = case when s.mode = 'timed' and s.duration_sec is not null
                         then now() + make_interval(secs => s.duration_sec) end,
         mock = case when s.kind = 'mock' and s.mock is not null
                     then s.mock || jsonb_build_object(
                            'phaseStartedAt', v_ms,
                            'phaseDeadline', v_ms + coalesce((s.sections -> 0 ->> 'instructionSec')::numeric, 0) * 1000)
                     else s.mock end
   where id = p_session_id
   returning * into s;
  update public.responses set seen = true where session_id = p_session_id and position = 0;
  return s;
end;
$$;

-- Submit a session atomically and idempotently.
-- p_responses: [{answer, flagged, checked, checkedAt, activeSeconds, seen, changedAt, ...}] in item order
--   (epoch-ms times); null leaves the stored responses as they are.
-- p_result: the client-computed result object (see core.js doSubmit).
-- p_client_submit_id: random id per submit attempt chain; unique per user.
-- p_state: optional {cur, mock, answered}.
create or replace function public.submit_session(
  p_session_id        text,
  p_responses         jsonb,
  p_result            jsonb,
  p_client_submit_id  text default null,
  p_state             jsonb default null
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  s     public.sessions;
begin
  if v_uid is null then
    raise exception 'Please sign in.' using errcode = '28000';
  end if;
  select * into s from public.sessions where id = p_session_id for update;
  if not found or s.user_id <> v_uid then
    raise exception 'We couldn''t find that session.' using errcode = 'P0002';
  end if;
  if s.status = 'submitted' then
    return s; -- idempotent: unchanged
  end if;
  if s.status = 'abandoned' then
    raise exception 'This session has already ended.' using errcode = 'UCLCK';
  end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then
    raise exception 'Missing result.' using errcode = '22023';
  end if;

  if p_responses is not null and jsonb_typeof(p_responses) = 'array' then
    insert into public.responses as r (session_id, position, answer, flagged, checked, checked_at, active_seconds, seen, changed_at, extra)
    select p_session_id, (e.ord - 1)::integer,
           nullif(e.v -> 'answer', 'null'::jsonb),
           coalesce((e.v ->> 'flagged')::boolean, false),
           coalesce((e.v ->> 'checked')::boolean, false),
           to_timestamp(((e.v ->> 'checkedAt')::numeric) / 1000),
           greatest(coalesce((e.v ->> 'activeSeconds')::numeric, 0), 0),
           coalesce((e.v ->> 'seen')::boolean, false),
           to_timestamp(((e.v ->> 'changedAt')::numeric) / 1000),
           coalesce(e.v -> 'extra', '{}'::jsonb)
    from jsonb_array_elements(p_responses) with ordinality as e(v, ord)
    where e.ord - 1 < s.item_count
    on conflict (session_id, position) do update
      set answer = excluded.answer, flagged = excluded.flagged, checked = excluded.checked,
          checked_at = excluded.checked_at, active_seconds = excluded.active_seconds,
          seen = excluded.seen, changed_at = excluded.changed_at, extra = excluded.extra;
  end if;

  update public.sessions
     set status = 'submitted',
         result = p_result,
         result_summary = jsonb_build_object('marks', p_result -> 'marks', 'max', p_result -> 'max',
                                             'correct', p_result -> 'correct', 'total', p_result -> 'total',
                                             'activeSeconds', p_result -> 'activeSeconds',
                                             'elapsedSeconds', p_result -> 'elapsedSeconds'),
         submitted_at = least(now(), coalesce(s.deadline, now())),
         last_activity = now(),
         client_submit_id = p_client_submit_id,
         cur = coalesce((p_state ->> 'cur')::integer, s.cur),
         mock = coalesce(nullif(p_state -> 'mock', 'null'::jsonb), s.mock),
         answered = coalesce((p_state ->> 'answered')::integer, s.answered)
   where id = p_session_id
   returning * into s;
  return s;
end;
$$;

-- Import an already-submitted session from this browser's local account.
-- Repeatable: an existing id is left untouched (returns false).
-- Imported rows are marked source = 'import' (their timings are client claims).
create or replace function public.import_session(p_session jsonb, p_items jsonb, p_responses jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  text := p_session ->> 'id';
  v_n   integer;
begin
  if v_uid is null then
    raise exception 'Please sign in.' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0
     or jsonb_typeof(p_responses) is distinct from 'array'
     or jsonb_array_length(p_responses) <> jsonb_array_length(p_items) then
    raise exception 'Invalid session.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_session -> 'result') is distinct from 'object' then
    raise exception 'Only submitted sessions can be imported.' using errcode = '22023';
  end if;
  v_n := jsonb_array_length(p_items);
  if v_n > 500 then
    raise exception 'Too many questions.' using errcode = '22023';
  end if;
  if exists (select 1 from public.sessions where id = v_id) then
    return false;
  end if;

  insert into public.sessions (id, user_id, kind, title, section, mode, status, source, duration_sec, break_sec, retake,
                               exam_config_id, config, sections, mock, retry_of, mock_id, item_count, answered, cur,
                               created_at, started_at, deadline, submitted_at, last_activity, result, result_summary, extra)
  values (v_id, v_uid, coalesce(p_session ->> 'kind', 'practice'), p_session ->> 'title', p_session ->> 'section',
          p_session ->> 'mode', 'submitted', 'import', (p_session ->> 'duration_sec')::integer,
          coalesce((p_session ->> 'break_sec')::integer, 0), coalesce((p_session ->> 'retake')::boolean, false),
          p_session ->> 'exam_config_id', coalesce(p_session -> 'config', '{}'::jsonb),
          nullif(p_session -> 'sections', 'null'::jsonb), nullif(p_session -> 'mock', 'null'::jsonb),
          p_session ->> 'retry_of', p_session ->> 'mock_id', v_n, coalesce((p_session ->> 'answered')::integer, 0),
          coalesce((p_session ->> 'cur')::integer, 0),
          coalesce((p_session ->> 'created_at')::timestamptz, now()), (p_session ->> 'started_at')::timestamptz,
          (p_session ->> 'deadline')::timestamptz, coalesce((p_session ->> 'submitted_at')::timestamptz, now()),
          coalesce((p_session ->> 'last_activity')::timestamptz, now()), p_session -> 'result',
          jsonb_build_object('marks', p_session -> 'result' -> 'marks', 'max', p_session -> 'result' -> 'max',
                             'correct', p_session -> 'result' -> 'correct', 'total', p_session -> 'result' -> 'total',
                             'activeSeconds', p_session -> 'result' -> 'activeSeconds',
                             'elapsedSeconds', p_session -> 'result' -> 'elapsedSeconds'),
          coalesce(p_session -> 'extra', '{}'::jsonb));

  insert into public.session_items (session_id, position, question_id, question_version, stimulus_id, section, type, snapshot)
  select v_id, (e.ord - 1)::integer, e.v ->> 'question_id', (e.v ->> 'question_version')::integer,
         e.v ->> 'stimulus_id', e.v ->> 'section', e.v ->> 'type', coalesce(e.v -> 'snapshot', '{}'::jsonb)
  from jsonb_array_elements(p_items) with ordinality as e(v, ord);

  insert into public.responses (session_id, position, answer, flagged, checked, checked_at, active_seconds, seen, changed_at, extra)
  select v_id, (e.ord - 1)::integer, nullif(e.v -> 'answer', 'null'::jsonb),
         coalesce((e.v ->> 'flagged')::boolean, false), coalesce((e.v ->> 'checked')::boolean, false),
         to_timestamp(((e.v ->> 'checkedAt')::numeric) / 1000),
         greatest(coalesce((e.v ->> 'activeSeconds')::numeric, 0), 0), coalesce((e.v ->> 'seen')::boolean, false),
         to_timestamp(((e.v ->> 'changedAt')::numeric) / 1000), coalesce(e.v -> 'extra', '{}'::jsonb)
  from jsonb_array_elements(p_responses) with ordinality as e(v, ord);

  return true;
end;
$$;

-- ============================================================== row level security
alter table public.profiles      enable row level security;
alter table public.preferences   enable row level security;
alter table public.sessions      enable row level security;
alter table public.session_items enable row level security;
alter table public.responses     enable row level security;
alter table public.notes         enable row level security;
alter table public.bookmarks     enable row level security;
alter table public.lessons       enable row level security;
alter table public.tasks         enable row level security;
alter table public.reports       enable row level security;

-- profiles: read own (admins read all); update own name only (column grant + guard).
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- preferences: own row only.
create policy preferences_select on public.preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy preferences_insert on public.preferences for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy preferences_update on public.preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- sessions: read own; insert only fresh "ready" rows; update only while live.
create policy sessions_select on public.sessions for select to authenticated
  using (user_id = (select auth.uid()));
create policy sessions_insert on public.sessions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'ready' and source = 'cloud'
              and result is null and result_summary is null and started_at is null and deadline is null
              and submitted_at is null and client_submit_id is null);
create policy sessions_update on public.sessions for update to authenticated
  using (user_id = (select auth.uid()) and status in ('ready', 'active'))
  with check (user_id = (select auth.uid()) and status in ('ready', 'active', 'abandoned'));

-- session_items: through the parent session; insert only while it is "ready".
create policy session_items_select on public.session_items for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy session_items_insert on public.session_items for insert to authenticated
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid()) and s.status = 'ready'));

-- responses: through the parent session; writable only while it is live.
create policy responses_select on public.responses for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy responses_insert on public.responses for insert to authenticated
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid()) and s.status in ('ready', 'active')));
create policy responses_update on public.responses for update to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid()) and s.status in ('ready', 'active')))
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid()) and s.status in ('ready', 'active')));

-- notes, bookmarks, lessons, tasks: own rows only.
create policy notes_all on public.notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy bookmarks_all on public.bookmarks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lessons_all on public.lessons for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_all on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- reports: students insert (status open) and read their own; admins read and update all.
create policy reports_insert on public.reports for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'open');
create policy reports_select on public.reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy reports_update on public.reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ============================================================== privileges
-- Supabase grants ALL on new public tables/functions to anon and authenticated
-- by default; take that back and grant only what the app uses.
revoke all on public.profiles, public.preferences, public.sessions, public.session_items, public.responses,
              public.notes, public.bookmarks, public.lessons, public.tasks, public.reports
  from anon, authenticated, public;

grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, update on public.preferences to authenticated;
grant select, insert, update on public.sessions to authenticated;
grant select, insert on public.session_items to authenticated;
grant select, insert, update on public.responses to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.lessons to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert on public.reports to authenticated;
grant update (status, history) on public.reports to authenticated;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.profiles_guard() from public, anon, authenticated;
revoke all on function public.sessions_guard() from public, anon, authenticated;
revoke all on function public.create_session(jsonb, jsonb) from public, anon;
revoke all on function public.begin_session(text) from public, anon;
revoke all on function public.submit_session(text, jsonb, jsonb, text, jsonb) from public, anon;
revoke all on function public.import_session(jsonb, jsonb, jsonb) from public, anon;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.epoch_ms(timestamptz) to authenticated;
grant execute on function public.create_session(jsonb, jsonb) to authenticated;
grant execute on function public.begin_session(text) to authenticated;
grant execute on function public.submit_session(text, jsonb, jsonb, text, jsonb) to authenticated;
grant execute on function public.import_session(jsonb, jsonb, jsonb) to authenticated;
