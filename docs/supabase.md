# Supabase backend (optional)

UCAT Studio runs local-only by default: accounts and progress live in the browser's
localStorage (`A.auth` / `A.db` in `js/ucat/studio/core.js`). This folder adds a
Supabase backend so that accounts and progress sync across devices, with each user's
data isolated by row level security (RLS).

> **Status: not verified against a live Supabase project.** The SQL has been run and
> tested on plain Postgres 16 with a *stub* of Supabase's auth schema, and the
> browser client has been tested against a hand-written fake of supabase-js. See
> [What has and hasn't been verified](#what-has-and-hasnt-been-verified).

## Files

| Path | Role |
|------|------|
| `supabase/migrations/20261219000001_init.sql` | Tables, RLS policies, grants, new-user trigger, RPCs |
| `supabase/rollback/20261219000001_init_down.sql` | Drops everything the migration created (destroys data) |
| `supabase/tests/auth_stub.sql` | Stub of Supabase's `auth` schema and roles, **for tests only** |
| `supabase/tests/rls.sql` | RLS / RPC checks (PASS/FAIL per check) |
| `scripts/test-db.sh` | Starts a throwaway Postgres, applies stub + migrations, runs `rls.sql` and the rollback |
| `supabase/tests/cloud-fake.test.mjs` | `node --test` checks of `cloud.js` against a fake supabase-js client |
| `js/ucat/studio/cloud.js` | `window.UCATCloud.create(config)` → `{ auth, db, importLocal }`, same API as the local layer |
| `js/ucat/config.example.js` | Template for `js/ucat/config.js` (`window.UCAT_CONFIG`) |

## Setup

### 1. Create the project

1. Create a project at <https://supabase.com/dashboard> (pick a region near your users, e.g. Sydney for ANZ).
2. In **Project Settings → API Keys**, copy the **Project URL** and the **publishable key**
   (`sb_publishable_...`; on older projects the legacy `anon` key works the same way).
   Never use the `service_role` / secret key (`sb_secret_...`) in the browser: it bypasses RLS.
   See <https://supabase.com/docs/guides/getting-started/api-keys>.

### 2. Run the migration

Either:

- **SQL editor:** open **SQL Editor → New query**, paste the whole of
  `supabase/migrations/20261219000001_init.sql`, and run it once.
- **Supabase CLI:**
  ```bash
  npx supabase login
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push        # applies supabase/migrations/*.sql
  ```

Then make yourself an admin (needed for the content admin's **Reports** tab). Sign up in
the app first, then run this in the SQL editor. Unlike the local mode, the first cloud
account does **not** become admin automatically.

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

### 3. Auth settings

In **Authentication**:

- **Sign In / Providers → Email**: enabled. **Confirm email**: on is recommended.
  With it on, `auth.signUp()` resolves to `{ pending: "confirm" }` and the user signs in
  after clicking the email link. With it off, sign-up signs the user in at once.
- **URL Configuration → Site URL**: `https://chessbox12.github.io/Ucat-practice/`
  (the path is case-sensitive on GitHub Pages).
- **URL Configuration → Redirect URLs** (allowlist), add:
  - `https://chessbox12.github.io/Ucat-practice/practice.html`
  - `http://localhost:3000/practice.html`
  - `http://localhost:3111/practice.html`

  The app should pass exactly one of these as `redirectTo` (for example
  `location.origin + location.pathname`). If you later need query strings on the
  redirect, use a wildcard entry such as `https://chessbox12.github.io/Ucat-practice/**`.
  See <https://supabase.com/docs/guides/auth/redirect-urls>.
- **Emails**: the default templates work. The client uses the PKCE flow, so email links
  come back as `practice.html?code=...`. PKCE links only work in the **same browser**
  that asked for them; in another browser `handleCallback()` returns an
  `expired_link` error that says so.
- **Rate limits / SMTP**: the built-in mailer is limited to a few emails per hour.
  Set up custom SMTP before real users sign up.

### 4. Supply the config on GitHub Pages

`cloud.js` needs `{ supabaseUrl, supabaseKey }`. Both values are public (RLS is the
security boundary), so either option is fine:

- **Commit it:** copy `js/ucat/config.example.js` to `js/ucat/config.js`, fill in the URL and
  publishable key, and commit. Simple; anyone can read it, which is expected.
- **Write it at deploy time:** keep `config.js` out of git and generate it in a Pages workflow
  from repository variables (Settings → Secrets and variables → Actions → *Variables*):
  ```yaml
  - name: Write config.js
    run: |
      printf 'window.UCAT_CONFIG = { supabaseUrl: "%s", supabaseKey: "%s" };\n' \
        "${{ vars.SUPABASE_URL }}" "${{ vars.SUPABASE_PUBLISHABLE_KEY }}" > js/ucat/config.js
  ```
  (This needs Pages to deploy from an Actions workflow rather than straight from a branch.)

With no config (or empty strings) the app stays local-only.

## Wiring it into the app (for the lead)

`cloud.js` does nothing when loaded. The intended switch, in `practice.html` / `app.js`:

1. Load `js/ucat/config.js` (optional; a missing file must not break the page) and
   `js/ucat/studio/cloud.js` after `core.js`.
2. If `window.UCAT_CONFIG && UCAT_CONFIG.supabaseUrl && UCAT_CONFIG.supabaseKey`:
   ```js
   const cloud = UCATCloud.create(UCAT_CONFIG);
   A.auth = cloud.auth; A.db = cloud.db; A.importLocal = cloud.importLocal;
   const cb = await A.auth.handleCallback();   // BEFORE the hash router reads location
   await A.auth.ready();                        // restores the session, loads profile + prefs
   // cb.type: "signup" → welcome/onboarding, "recovery" → show a "set new password" form
   // that calls A.auth.updatePassword(pw); cb.error → show cb.error.message.
   ```
   `A.auth.current()` and `A.db.prefsSync()` are synchronous and read the cache that
   `ready()` fills, so guards keep working.
3. `signUp(data, { redirectTo })` and `requestReset(email, { redirectTo })` take the redirect
   URL; pass `location.origin + location.pathname`.
4. `auth.onChange(cb)` fires on sign-in/sign-out (including from another tab's token refresh
   or sign-out); re-render or route to login there.
5. Import: if the browser has `ucatAccounts` (local accounts), offer an explicit
   "Copy this device's progress to your account" action:
   `await A.importLocal(localUserId, { dryRun: true })` → `{ sessions, notes, bookmarks, tasks, lessons }`
   for the preview, then `await A.importLocal(localUserId)`. It is repeatable (deduplicated
   by session id / question id / task id / lesson id), imports only **submitted** sessions,
   never uploads passwords and never deletes local data. Imported sessions are marked
   `source = 'import'` in the database.

Error codes thrown by `cloud.auth`: `bad_credentials`, `email_taken`, `email_unconfirmed`,
`weak_password`, `rate_limited`, `offline`, `expired_link`, `unavailable`, `auth`.
`cloud.db` uses the local codes (`auth`, `not_found`, `forbidden`, `locked`, `empty`,
`unavailable`) plus `offline`, `conflict`, `invalid`.

supabase-js v2 is loaded lazily from `https://esm.sh/@supabase/supabase-js@2` with a dynamic
`import()` on first use (works from a classic `<script>`). If you add a service worker or a
CSP, allow that origin plus your `*.supabase.co` project URL. The auth session is stored in
localStorage under `ucatSupabaseAuth` (merge-safe prefix).

## Data and security model

Tables (all in `public`, all with RLS enabled): `profiles`, `preferences`, `sessions`,
`session_items`, `responses`, `notes`, `bookmarks`, `lessons`, `tasks`, `reports`.
A trigger on `auth.users` creates the `profiles` and `preferences` rows on sign-up
(`security definer`, `set search_path = ''`). Times are `timestamptz`; `cloud.js`
converts to and from the epoch milliseconds the pages use.

RLS (see <https://supabase.com/docs/guides/database/postgres/row-level-security>):

- Every policy is `to authenticated` and compares with `(select auth.uid())`.
- `anon` has **no** table privileges; the migration revokes Supabase's default grants
  and grants `authenticated` only what the app uses.
- `session_items` and `responses` are checked through the parent session's `user_id`.
- `profiles`: users read their own row and may update only `name` (column grant), and a
  trigger also rejects role changes from API callers. Admins are made in the SQL editor.
- `reports`: students insert (status `open` only) and read their own; admins
  (`public.is_admin()`, security definer) read all and may update only `status`/`history`.
- No `delete` on sessions, items, responses or reports for API callers.

Session integrity:

- `create_session(p_session, p_items)` (security invoker, so RLS applies) creates the
  session, its question snapshots and empty responses in one transaction.
- `begin_session(id)` (security definer) is idempotent and sets `started_at` and
  `deadline` from the **server clock**.
- `submit_session(p_session_id, p_responses, p_result, p_client_submit_id, p_state)` checks
  ownership, locks the row, returns the existing row unchanged if it is already
  submitted, otherwise writes responses, result, `status = 'submitted'` and
  `submitted_at = least(now(), deadline)`. `client_submit_id` is unique per user and
  reused across retries, and `cloud.js` shares one in-flight call per session, so double
  clicks and retries cannot submit twice.
- A trigger stops API callers from changing server-owned columns (status other than
  `abandoned`, times, result, ids) by direct `update`; RLS freezes submitted sessions
  and their responses.

### Marking is still client-side (follow-up)

The question bank, **including the answer keys**, is generated in the browser
(`qr-bank.js`, `dm-bank.js`, `vr-bank.js`, built into the catalogue by `core.js`), and
each session stores a snapshot of its questions. So the `result` passed to
`submit_session` is computed by the browser with `UCATApp.marking`, exactly as in local
mode. A determined user can submit a fake score for themselves. This only affects their
own stats (there are no leaderboards), but it is not server-side marking.

Server-side marking would need:

1. Moving question generation server-side (or pre-generating the catalogue) and storing
   the keys in a `question_keys` table with **no** grants to `anon`/`authenticated`.
2. Session snapshots without `answer`/`answers`/`explanation`; explanations revealed only
   after submit (or after a tutor-mode "check" RPC).
3. A security definer `mark_session()` used by `submit_session` that reads
   `question_keys` and writes `result`, ignoring any client result.

## Running the database tests

```bash
scripts/test-db.sh            # needs Postgres 16+ server binaries (initdb, pg_ctl) and psql
KEEP_DB=1 scripts/test-db.sh  # leave the cluster running afterwards
node --test supabase/tests/cloud-fake.test.mjs
```

`test-db.sh` creates a cluster in `/tmp`, runs as the `postgres` OS user if started as
root, applies `supabase/tests/auth_stub.sql` (roles `anon`/`authenticated`/`service_role`,
`auth.users`, an `auth.uid()` that reads `request.jwt.claim.sub`, and Supabase-like default
grants), applies the migrations, runs `supabase/tests/rls.sql` as `authenticated` with
users A and B, an admin and `anon`, then runs the rollback script. It exits non-zero on
any FAIL. **This is a stub of Supabase auth, not a real Supabase project.**

## Rollback

`supabase/rollback/20261219000001_init_down.sql` drops the trigger on `auth.users`, every
function and every table the migration created. **It deletes all UCAT data.** It lives
outside `supabase/migrations/` so `supabase db push` never runs it. Paste it into the SQL
editor to undo the migration. Users in `auth.users` are left alone; delete them under
**Authentication → Users** if needed.

## What has and hasn't been verified

Verified (in this repo's sandbox, Dec 19 2026):

- The migration applies cleanly on Postgres 16 with the auth stub; 87 RLS/RPC checks pass;
  the rollback leaves no public tables. A deliberately weakened `notes` policy makes the
  suite fail (so the checks are not vacuous).
- `cloud.js` passes 10 `node --test` cases against a fake supabase-js client, loaded with
  the real banks + `core.js` marking and catalogue (error mapping, shapes identical to the
  local db, idempotent submit, expiry on load, import, callback URL handling, no secrets
  logged).

**Not verified against a live Supabase project** (the sandbox cannot reach supabase.co):

- Running the migration in the real SQL editor / `supabase db push` (e.g. that
  `auth.uid()` defaults, the `auth.users` trigger and the role ownerships behave as in the stub).
- Real GoTrue behaviour: error codes/messages, email confirmation, PKCE exchange,
  `redirectType` on recovery, redirect allowlist matching, rate limits.
- Real PostgREST behaviour: RPC composite return shape, upsert `onConflict`, `range()`
  paging (assumed default max rows 1000), custom SQLSTATE `UCLCK` passing through as
  `error.code`.
- Loading supabase-js from esm.sh in the browser, and any CSP/service-worker interaction.
- Clock skew: deadlines come from the server; the player compares them with the device
  clock, so a badly wrong device clock shifts the visible timer.
- Multi-device conflicts: two devices answering the same live session write
  last-wins per response; `listSessions` is cached for 30 s per tab.
