-- Rollback for migrations/20261219000001_init.sql. DESTROYS all UCAT data.
-- Kept outside supabase/migrations/ so `supabase db push` never runs it.
-- Run in the Supabase SQL editor (or psql) only if you really mean it.
begin;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop function if exists public.import_session(jsonb, jsonb, jsonb);
drop function if exists public.submit_session(text, jsonb, jsonb, text, jsonb);
drop function if exists public.begin_session(text);
drop function if exists public.create_session(jsonb, jsonb);
drop table if exists public.responses;
drop table if exists public.session_items;
drop table if exists public.sessions;
drop table if exists public.reports;
drop table if exists public.tasks;
drop table if exists public.lessons;
drop table if exists public.bookmarks;
drop table if exists public.notes;
drop table if exists public.preferences;
drop table if exists public.profiles;
drop function if exists public.sessions_guard();
drop function if exists public.profiles_guard();
drop function if exists public.is_admin();
drop function if exists public.epoch_ms(timestamptz);
commit;
