#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-postgres}"
export PGDATABASE="${PGDATABASE:-postgres}"

psql -v ON_ERROR_STOP=1 -f "$ROOT/tests/fixtures/fulfillment-intake-race-schema.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261230040000_serialize_fulfillment_intake.sql"

CALL="SELECT public.midad_submit_fulfillment_intake(repeat('a',64),'https://example.test/checkout','Concurrency test issue','One submission only','PostgreSQL 16','Synthetic CI evidence');"

PGAPPNAME=intake-first psql -v ON_ERROR_STOP=1 -c "BEGIN; $CALL SELECT pg_sleep(2); COMMIT;" > /tmp/intake-first.log 2>&1 &
FIRST_PID=$!

LOCK_HELD=false
for _ in $(seq 1 100); do
  ACTIVE="$(psql -Atqc "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name='intake-first' AND state='active' AND query ILIKE '%pg_sleep(2)%')")"
  if [[ "$ACTIVE" == "t" ]]; then LOCK_HELD=true; break; fi
  sleep 0.05
done

if [[ "$LOCK_HELD" != "true" ]]; then
  cat /tmp/intake-first.log
  echo "First transaction did not reach its lock-hold phase" >&2
  exit 1
fi

PGAPPNAME=intake-second psql -v ON_ERROR_STOP=1 -c "$CALL" > /tmp/intake-second.log 2>&1
wait "$FIRST_PID"

grep -q '"state": "submitted"' /tmp/intake-first.log
grep -q '"state": "already_submitted"' /tmp/intake-second.log

PGAPPNAME=intake-third psql -v ON_ERROR_STOP=1 -c "SELECT public.midad_submit_fulfillment_intake(repeat('a',64),'https://example.test/checkout','Different payload','Different result','PostgreSQL 16','Synthetic CI evidence');" > /tmp/intake-third.log 2>&1
grep -q '"error": "submission_locked"' /tmp/intake-third.log

SUBMISSIONS="$(psql -Atqc "SELECT count(*) FROM public.midad_fulfillment_submissions")"
JOB_STATUS="$(psql -Atqc "SELECT status FROM public.midad_fulfillment_jobs WHERE id='00000000-0000-4000-8000-000000000201'")"
[[ "$SUBMISSIONS" == "1" ]]
[[ "$JOB_STATUS" == "READY_FOR_REVIEW" ]]

echo "PASS: concurrent identical retry returned already_submitted; changed payload rejected; exactly one submission; job READY_FOR_REVIEW."
