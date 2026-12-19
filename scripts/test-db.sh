#!/usr/bin/env bash
# Run the Supabase migrations and RLS tests against a throwaway local Postgres.
#
# This uses a STUB of Supabase's auth schema (supabase/tests/auth_stub.sql),
# not a real Supabase project. It proves the policies, grants and RPCs behave
# as intended on Postgres; it does not exercise GoTrue, PostgREST or the API.
#
# Usage: scripts/test-db.sh            (needs Postgres 16+ server binaries and psql)
#   PG_BIN=/path/to/bin scripts/test-db.sh
#   KEEP_DB=1 scripts/test-db.sh       (leave the cluster running for poking around)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  for d in /usr/lib/postgresql/*/bin /usr/local/opt/postgresql*/bin /opt/homebrew/opt/postgresql*/bin; do
    [ -x "$d/initdb" ] && PG_BIN="$d"
  done
fi
if [ -z "$PG_BIN" ] && command -v initdb >/dev/null 2>&1; then PG_BIN="$(dirname "$(command -v initdb)")"; fi
[ -x "${PG_BIN:-}/initdb" ] || { echo "initdb not found; set PG_BIN" >&2; exit 2; }
PSQL="$(command -v psql || echo "$PG_BIN/psql")"

PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d /tmp/ucat-pgtest.XXXXXX)"
DATA="$WORK/data"
LOG="$WORK/server.log"

# initdb/postgres refuse to run as root: run them as the "postgres" OS user.
RUN=()
if [ "$(id -u)" = "0" ]; then
  id postgres >/dev/null 2>&1 || { echo "running as root and no 'postgres' user exists" >&2; exit 2; }
  chown postgres "$WORK"
  chmod 755 "$WORK"
  RUN=(runuser -u postgres --)
fi
DBUSER="$("${RUN[@]+"${RUN[@]}"}" id -un)"

cleanup() {
  if [ -z "${KEEP_DB:-}" ]; then
    "${RUN[@]+"${RUN[@]}"}" "$PG_BIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$WORK"
  else
    echo "Cluster kept: psql -h $WORK -p $PORT -U $DBUSER ucat_test   (stop: pg_ctl -D $DATA stop)"
  fi
}
trap cleanup EXIT

"${RUN[@]+"${RUN[@]}"}" "$PG_BIN/initdb" -D "$DATA" -U "$DBUSER" --auth=trust -E UTF8 >/dev/null
"${RUN[@]+"${RUN[@]}"}" "$PG_BIN/pg_ctl" -D "$DATA" -l "$LOG" -w \
  -o "-c listen_addresses='' -c unix_socket_directories='$WORK' -p $PORT -c fsync=off" start >/dev/null

PSQL_ARGS=(-X -q -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U "$DBUSER")
"$PSQL" "${PSQL_ARGS[@]}" -d postgres -c "create database ucat_test" >/dev/null

echo "== auth stub"
"$PSQL" "${PSQL_ARGS[@]}" -d ucat_test -f "$ROOT/supabase/tests/auth_stub.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "== migration $(basename "$f")"
  "$PSQL" "${PSQL_ARGS[@]}" -d ucat_test -f "$f" >/dev/null
done

echo "== supabase/tests/rls.sql"
set +e
OUT="$("$PSQL" "${PSQL_ARGS[@]}" -o /dev/null -d ucat_test -f "$ROOT/supabase/tests/rls.sql" 2>&1)"
STATUS=$?
set -e
printf '%s\n' "$OUT" | sed -e 's/^psql:[^ ]* NOTICE:  //' -e 's/^NOTICE:  //'

FAILS="$(printf '%s\n' "$OUT" | grep -c 'FAIL ' || true)"
PASSES="$(printf '%s\n' "$OUT" | grep -c 'PASS ' || true)"
echo "== $PASSES passed, $FAILS failed"
if [ "$STATUS" -ne 0 ] || [ "$FAILS" -ne 0 ] || [ "$PASSES" -eq 0 ]; then
  echo "DB TESTS FAILED" >&2
  exit 1
fi

if [ -f "$ROOT/supabase/rollback/20261219000001_init_down.sql" ]; then
  echo "== rollback script"
  "$PSQL" "${PSQL_ARGS[@]}" -d ucat_test -f "$ROOT/supabase/rollback/20261219000001_init_down.sql" >/dev/null
  LEFT="$("$PSQL" "${PSQL_ARGS[@]}" -d ucat_test -At -c "select count(*) from pg_tables where schemaname = 'public'")"
  if [ "$LEFT" != "0" ]; then echo "rollback left $LEFT table(s) in public" >&2; exit 1; fi
  echo "PASS rollback removes every public table"
fi
echo "DB TESTS PASSED"
