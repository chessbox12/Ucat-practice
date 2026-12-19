-- RLS / RPC tests for the UCAT Studio schema.
-- Runs against a throwaway Postgres with supabase/tests/auth_stub.sql and the
-- migrations applied (see scripts/test-db.sh). Prints PASS/FAIL per check.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

-- ------------------------------------------------------------ harness
create schema tests;
create table tests.results (n serial, name text, ok boolean, detail text);
grant usage on schema tests to anon, authenticated;
grant insert, select on tests.results to anon, authenticated;
grant usage on sequence tests.results_n_seq to anon, authenticated;

create function tests.record(p_name text, p_ok boolean, p_detail text default null) returns void
language plpgsql as $$
begin
  insert into tests.results (name, ok, detail) values (p_name, p_ok, p_detail);
  raise notice '%', (case when p_ok then 'PASS ' else 'FAIL ' end) || p_name
    || (case when p_detail is null then '' else '  (' || p_detail || ')' end);
end $$;

create function tests.check(p_name text, p_cond boolean) returns void
language plpgsql as $$
begin perform tests.record(p_name, coalesce(p_cond, false), case when p_cond is null then 'condition was null' end); end $$;

-- Passes if the statement raises an error other than a broken-test error.
create function tests.throws(p_name text, p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  perform tests.record(p_name, false, 'no error raised');
exception when others then
  if sqlstate in ('42601', '42703', '42P01', '42883') then
    perform tests.record(p_name, false, 'broken test: ' || sqlerrm);
  else
    perform tests.record(p_name, true, sqlstate || ' ' || sqlerrm);
  end if;
end $$;

-- Passes if the statement affects no rows or is refused with 42501.
create function tests.no_rows(p_name text, p_sql text) returns void
language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  perform tests.record(p_name, n = 0, n || ' row(s) affected');
exception when insufficient_privilege then
  perform tests.record(p_name, true, 'denied: ' || sqlerrm);
when others then
  perform tests.record(p_name, false, sqlstate || ' ' || sqlerrm);
end $$;

-- Count rows visible to the current role (0 if access is denied).
create function tests.visible(p_sql text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') q' into n;
  return n;
exception when insufficient_privilege then
  return 0;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

-- ------------------------------------------------------------ users
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'a@example.test', '{"name":"Alice"}'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'b@example.test', '{"name":"Bob"}'),
  ('cccccccc-0000-4000-8000-00000000000c', 'c@example.test', '{"name":"Cara"}');
update public.profiles set role = 'admin' where id = 'cccccccc-0000-4000-8000-00000000000c';

select tests.check('trigger created a profile for each new user', (select count(*) from public.profiles) = 3);
select tests.check('trigger copied the name from user metadata', (select name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-00000000000a') = 'Alice');
select tests.check('trigger created a preferences row for each new user', (select count(*) from public.preferences) = 3);
select tests.check('new profiles default to role student', (select role from public.profiles where id = 'bbbbbbbb-0000-4000-8000-00000000000b') = 'student');

-- ------------------------------------------------------------ user A creates data
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-00000000000a', false);

select (public.create_session(
  '{"id":"sA1","kind":"practice","title":"QR practice","section":"qr","mode":"tutor","config":{"n":2}}',
  '[{"question_id":"qr-a-1-q1","question_version":1,"stimulus_id":"qr-a-1","section":"qr","type":"a","snapshot":{"q":{"format":"single","answer":1}}},
    {"question_id":"qr-a-1-q2","question_version":1,"stimulus_id":"qr-a-1","section":"qr","type":"a","snapshot":{"q":{"format":"single","answer":0}}}]'
)).id \gset
select (public.create_session(
  '{"id":"sA2","kind":"practice","title":"Timed","section":"vr","mode":"timed","duration_sec":600}',
  '[{"question_id":"vr-x-q1","question_version":1,"section":"vr","type":"tf","snapshot":{}}]'
)).id \gset
select (public.create_session(
  '{"id":"sA3","kind":"practice","title":"Expired","section":"vr","mode":"timed","duration_sec":60}',
  '[{"question_id":"vr-y-q1","question_version":1,"section":"vr","type":"tf","snapshot":{}}]'
)).id \gset

select tests.check('A: create_session made the session, items and empty responses',
  (select count(*) from public.sessions where id = 'sA1') = 1
  and (select count(*) from public.session_items where session_id = 'sA1') = 2
  and (select count(*) from public.responses where session_id = 'sA1') = 2);

select public.begin_session('sA1') \gset b1_
select public.begin_session('sA2') \gset
select public.begin_session('sA3') \gset
select tests.check('A: begin_session sets active and marks Q1 seen',
  (select status from public.sessions where id = 'sA1') = 'active'
  and (select seen from public.responses where session_id = 'sA1' and position = 0));
select tests.check('A: begin_session sets a server deadline for timed sessions',
  (select deadline - started_at from public.sessions where id = 'sA2') = interval '600 seconds');
select started_at as a2_started from public.sessions where id = 'sA2' \gset
select public.begin_session('sA2') \gset
select tests.check('A: begin_session is idempotent (start time kept)',
  (select started_at from public.sessions where id = 'sA2') = :'a2_started'::timestamptz);

update public.responses set answer = '1', active_seconds = 12.5, flagged = true where session_id = 'sA1' and position = 0;
select tests.check('A: can save answers on a live session', (select answer from public.responses where session_id = 'sA1' and position = 0) = '1'::jsonb);
update public.sessions set cur = 1, mock = null where id = 'sA1';
select tests.check('A: can save position on a live session', (select cur from public.sessions where id = 'sA1') = 1);

insert into public.notes (user_id, question_id, note) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'qr-a-1-q1', 'A note');
insert into public.bookmarks (user_id, question_id) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'qr-a-1-q1');
insert into public.lessons (user_id, lesson_id, status) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'vr-tfc', 'complete');
insert into public.tasks (id, user_id, data) values ('tA1', 'aaaaaaaa-0000-4000-8000-00000000000a', '{"title":"Do QR"}');
insert into public.reports (id, user_id, question_id, version, category, text) values ('rA1', 'aaaaaaaa-0000-4000-8000-00000000000a', 'qr-a-1-q1', 1, 'answer', 'Looks wrong');
update public.preferences set prefs = '{"theme":"dark"}' where user_id = 'aaaaaaaa-0000-4000-8000-00000000000a';

select tests.check('A: sees own rows in every table',
  tests.visible('select * from public.sessions') = 3 and tests.visible('select * from public.session_items') = 4
  and tests.visible('select * from public.responses') = 4 and tests.visible('select * from public.notes') = 1
  and tests.visible('select * from public.bookmarks') = 1 and tests.visible('select * from public.lessons') = 1
  and tests.visible('select * from public.tasks') = 1 and tests.visible('select * from public.reports') = 1
  and tests.visible('select * from public.preferences') = 1 and tests.visible('select * from public.profiles') = 1);

-- integrity rules for A's own data
select tests.throws('A: cannot set role = admin on own profile', $$update public.profiles set role = 'admin' where id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$);
select tests.throws('A: cannot insert a profile row', $$insert into public.profiles (id, role) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'admin')$$);
update public.profiles set name = 'Alice Smith' where id = 'aaaaaaaa-0000-4000-8000-00000000000a';
select tests.check('A: can change own name', (select name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-00000000000a') = 'Alice Smith');
select tests.check('A: is_admin() is false for a student', not public.is_admin());
select tests.throws('A: cannot mark a session submitted by direct update', $$update public.sessions set status = 'submitted' where id = 'sA1'$$);
select tests.throws('A: cannot write a result by direct update', $$update public.sessions set result = '{"marks":99}' where id = 'sA1'$$);
select tests.throws('A: cannot move a deadline', $$update public.sessions set deadline = now() + interval '1 day' where id = 'sA2'$$);
select tests.throws('A: cannot insert a pre-submitted session', $$insert into public.sessions (id, user_id, status, result) values ('sFake', 'aaaaaaaa-0000-4000-8000-00000000000a', 'submitted', '{"marks":1}')$$);
select tests.throws('A: cannot file a report already resolved', $$insert into public.reports (id, user_id, question_id, category, status) values ('rA2', 'aaaaaaaa-0000-4000-8000-00000000000a', 'q', 'other', 'resolved')$$);
select tests.no_rows('A: cannot change the status of own report', $$update public.reports set status = 'resolved' where id = 'rA1'$$);

-- ------------------------------------------------------------ submit_session
select (public.submit_session('sA1',
  '[{"answer":1,"flagged":true,"activeSeconds":20,"seen":true,"changedAt":1766100000000},{"answer":0,"activeSeconds":5,"seen":true}]',
  '{"marks":2,"max":2,"correct":2,"total":2,"items":[]}', 'submit-1', '{"cur":1,"answered":2}')).status as st1 \gset
select tests.check('A: submit_session submits', :'st1' = 'submitted');
select submitted_at as a1_sub, result::text as a1_res from public.sessions where id = 'sA1' \gset
select (public.submit_session('sA1', '[{"answer":3},{"answer":3}]', '{"marks":0,"max":2}', 'submit-2')).result ->> 'marks' as again \gset
select tests.check('A: second submit returns the first result unchanged', :'again' = '2');
select tests.check('A: second submit did not change result, time or responses',
  (select result::text from public.sessions where id = 'sA1') = :'a1_res'
  and (select submitted_at from public.sessions where id = 'sA1') = :'a1_sub'::timestamptz
  and (select answer from public.responses where session_id = 'sA1' and position = 0) = '1'::jsonb
  and (select client_submit_id from public.sessions where id = 'sA1') = 'submit-1');
select tests.no_rows('A: submitted session is frozen (direct update)', $$update public.sessions set cur = 0, title = title where id = 'sA1'$$);
select tests.no_rows('A: submitted responses are frozen', $$update public.responses set answer = '3' where session_id = 'sA1'$$);
select tests.throws('A: cannot add items to a started session', $$insert into public.session_items (session_id, position, question_id) values ('sA2', 5, 'x')$$);
select tests.throws('A: client_submit_id is unique per user', $$select public.submit_session('sA2', null, '{"marks":0}', 'submit-1')$$);
update public.sessions set status = 'abandoned' where id = 'sA3';
select tests.check('A: can abandon a live session (abandoned_at set by server)', (select status = 'abandoned' and abandoned_at is not null from public.sessions where id = 'sA3'));
select tests.throws('A: cannot submit an abandoned session', $$select public.submit_session('sA3', null, '{"marks":0}')$$);

-- deadline cap: make sA2 overdue (as the server would see it), then submit
reset role;
update public.sessions set started_at = now() - interval '20 minutes', deadline = now() - interval '10 minutes' where id = 'sA2';
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-00000000000a', false);
select public.submit_session('sA2', null, '{"marks":0,"max":1}', 'submit-3') \gset
select tests.check('A: submitted_at = least(now(), deadline)',
  (select submitted_at = deadline from public.sessions where id = 'sA2'));

-- import_session
select public.import_session(
  '{"id":"sLocal1","title":"Imported","section":"dm","mode":"untimed","created_at":"2026-12-01T00:00:00Z","submitted_at":"2026-12-01T00:10:00Z","result":{"marks":1,"max":1,"correct":1,"total":1}}',
  '[{"question_id":"dm-v-1-q1","section":"dm","type":"venn","snapshot":{}}]',
  '[{"answer":2,"activeSeconds":30,"seen":true}]') as imp1 \gset
select public.import_session(
  '{"id":"sLocal1","title":"Changed","result":{"marks":0}}',
  '[{"question_id":"x"}]', '[{"answer":0}]') as imp2 \gset
select tests.check('A: import_session imports once, then is a no-op',
  :'imp1'::boolean and not :'imp2'::boolean
  and (select title from public.sessions where id = 'sLocal1') = 'Imported'
  and (select source from public.sessions where id = 'sLocal1') = 'import');
select tests.throws('A: import_session refuses unsubmitted sessions', $$select public.import_session('{"id":"sLocal2"}', '[{"question_id":"x"}]', '[{}]')$$);

-- ------------------------------------------------------------ user B
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-4000-8000-00000000000b', false);

select tests.check('B: sees none of A''s sessions', tests.visible($$select * from public.sessions where user_id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$) = 0);
select tests.check('B: sees none of A''s session items', tests.visible($$select * from public.session_items where session_id in ('sA1','sA2','sA3','sLocal1')$$) = 0);
select tests.check('B: sees none of A''s responses', tests.visible($$select * from public.responses where session_id in ('sA1','sA2','sA3','sLocal1')$$) = 0);
select tests.check('B: sees none of A''s notes', tests.visible('select * from public.notes') = 0);
select tests.check('B: sees none of A''s bookmarks', tests.visible('select * from public.bookmarks') = 0);
select tests.check('B: sees none of A''s lessons', tests.visible('select * from public.lessons') = 0);
select tests.check('B: sees none of A''s tasks', tests.visible('select * from public.tasks') = 0);
select tests.check('B: sees none of A''s reports', tests.visible('select * from public.reports') = 0);
select tests.check('B: sees only own preferences', tests.visible('select * from public.preferences') = 1
  and tests.visible($$select * from public.preferences where user_id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$) = 0);
select tests.check('B: sees only own profile', tests.visible('select * from public.profiles') = 1);

select tests.no_rows('B: cannot update A''s session', $$update public.sessions set title = 'hacked' where id = 'sA3'$$);
select tests.no_rows('B: cannot update A''s responses', $$update public.responses set answer = '0' where session_id in ('sA1','sA2','sA3')$$);
select tests.no_rows('B: cannot update A''s notes', $$update public.notes set note = 'x'$$);
select tests.no_rows('B: cannot update A''s lessons', $$update public.lessons set status = 'x'$$);
select tests.no_rows('B: cannot update A''s tasks', $$update public.tasks set data = '{}'$$);
select tests.no_rows('B: cannot update A''s reports', $$update public.reports set status = 'resolved'$$);
select tests.no_rows('B: cannot update A''s preferences', $$update public.preferences set prefs = '{}' where user_id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$);
select tests.no_rows('B: cannot update A''s profile name', $$update public.profiles set name = 'x' where id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$);

select tests.no_rows('B: cannot delete A''s sessions', $$delete from public.sessions where id in ('sA1','sA2','sA3')$$);
select tests.no_rows('B: cannot delete A''s session items', $$delete from public.session_items where session_id = 'sA1'$$);
select tests.no_rows('B: cannot delete A''s responses', $$delete from public.responses where session_id = 'sA1'$$);
select tests.no_rows('B: cannot delete A''s notes', $$delete from public.notes$$);
select tests.no_rows('B: cannot delete A''s bookmarks', $$delete from public.bookmarks$$);
select tests.no_rows('B: cannot delete A''s lessons', $$delete from public.lessons$$);
select tests.no_rows('B: cannot delete A''s tasks', $$delete from public.tasks$$);
select tests.no_rows('B: cannot delete A''s reports', $$delete from public.reports$$);

select tests.throws('B: cannot insert a session owned by A', $$insert into public.sessions (id, user_id) values ('sB-as-A', 'aaaaaaaa-0000-4000-8000-00000000000a')$$);
select tests.throws('B: cannot insert a note owned by A', $$insert into public.notes (user_id, question_id) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'q')$$);
select tests.throws('B: cannot insert a bookmark owned by A', $$insert into public.bookmarks (user_id, question_id) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'q')$$);
select tests.throws('B: cannot insert a lesson owned by A', $$insert into public.lessons (user_id, lesson_id, status) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'l', 'x')$$);
select tests.throws('B: cannot insert a task owned by A', $$insert into public.tasks (id, user_id) values ('tB', 'aaaaaaaa-0000-4000-8000-00000000000a')$$);
select tests.throws('B: cannot insert a report owned by A', $$insert into public.reports (user_id, question_id, category) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'q', 'other')$$);
select tests.throws('B: cannot insert preferences for A', $$insert into public.preferences (user_id) values ('aaaaaaaa-0000-4000-8000-00000000000a')$$);
select tests.throws('B: cannot upsert over A''s preferences', $$insert into public.preferences (user_id, prefs) values ('aaaaaaaa-0000-4000-8000-00000000000a', '{}') on conflict (user_id) do update set prefs = excluded.prefs$$);
select tests.throws('B: cannot insert items into A''s session', $$insert into public.session_items (session_id, position, question_id) values ('sA3', 7, 'x')$$);
select tests.throws('B: cannot insert responses into A''s session', $$insert into public.responses (session_id, position) values ('sA3', 0) on conflict (session_id, position) do update set answer = '9'$$);
select tests.throws('B: cannot take over A''s session id via create_session', $$select public.create_session('{"id":"sA1"}', '[{"question_id":"x"}]')$$);
select tests.throws('B: cannot begin A''s session', $$select public.begin_session('sA1')$$);
select tests.throws('B: submit_session refuses A''s session', $$select public.submit_session('sA1', null, '{"marks":0}')$$);
select tests.throws('B: submit_session refuses A''s unsubmitted session', $$select public.submit_session('sA3', null, '{"marks":0}')$$);
select tests.check('B: import_session cannot overwrite A''s session',
  public.import_session('{"id":"sA1","result":{"marks":0}}', '[{"question_id":"x"}]', '[{}]') = false);

-- B's own work is fine and isolated
select public.create_session('{"id":"sB1","mode":"untimed"}', '[{"question_id":"q1"}]') \gset
insert into public.reports (id, user_id, question_id, category) values ('rB1', 'bbbbbbbb-0000-4000-8000-00000000000b', 'q1', 'other');
select tests.check('B: can create own session and report', tests.visible('select * from public.sessions') = 1 and tests.visible('select * from public.reports') = 1);

-- ------------------------------------------------------------ admin C
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-00000000000c', false);
select tests.check('admin: is_admin() is true', public.is_admin());
select tests.check('admin: sees every report', tests.visible('select * from public.reports') = 2);
update public.reports set status = 'investigating', history = history || '[{"status":"investigating"}]' where id = 'rA1';
select tests.check('admin: can update report status', (select status from public.reports where id = 'rA1') = 'investigating');
select tests.no_rows('admin: cannot change report text', $$update public.reports set text = 'x' where id = 'rA1'$$);
select tests.check('admin: still cannot see students'' sessions', tests.visible('select * from public.sessions') = 0);

-- ------------------------------------------------------------ anon
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select tests.check('anon: sees nothing in any table',
  tests.visible('select * from public.profiles') + tests.visible('select * from public.preferences')
  + tests.visible('select * from public.sessions') + tests.visible('select * from public.session_items')
  + tests.visible('select * from public.responses') + tests.visible('select * from public.notes')
  + tests.visible('select * from public.bookmarks') + tests.visible('select * from public.lessons')
  + tests.visible('select * from public.tasks') + tests.visible('select * from public.reports') = 0);
select tests.throws('anon: cannot insert a note', $$insert into public.notes (user_id, question_id) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'q')$$);
select tests.throws('anon: cannot call submit_session', $$select public.submit_session('sA3', null, '{"marks":0}')$$);
select tests.throws('anon: cannot call create_session', $$select public.create_session('{"id":"sX"}', '[{"question_id":"x"}]')$$);
select tests.throws('anon: cannot call is_admin', $$select public.is_admin()$$);

-- ------------------------------------------------------------ authenticated with no user id
set role authenticated;
select tests.throws('signed-out caller: submit_session refuses', $$select public.submit_session('sA3', null, '{"marks":0}')$$);
select tests.check('signed-out caller: sees no sessions', tests.visible('select * from public.sessions') = 0);

-- ------------------------------------------------------------ summary
reset role;
\unset QUIET
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from tests.results;
select count(*) filter (where not ok) = 0 as all_ok from tests.results \gset
\if :all_ok
  \echo 'ALL CHECKS PASSED'
\else
  do $$ begin raise exception 'SOME CHECKS FAILED'; end $$;
\endif
