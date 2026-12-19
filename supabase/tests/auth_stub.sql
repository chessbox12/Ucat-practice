-- Minimal STUB of the parts of Supabase that the migrations rely on.
-- This is NOT Supabase: it only imitates the roles, the auth.users table,
-- auth.uid() and Supabase's default privileges so the RLS policies can be
-- exercised on a plain local Postgres. Used by scripts/test-db.sh.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create table auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text unique,
  raw_user_meta_data  jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);

-- Supabase's auth.uid() reads the JWT "sub" claim that PostgREST puts in
-- request.jwt.claim(s). The stub reads the setting the tests set directly.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase grants everything on new public objects to these roles by default;
-- the migration must revoke what it does not want, so reproduce that here.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
