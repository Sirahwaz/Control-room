#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-postgres}"
DB="payment_reconciliation_ci"
dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
cleanup(){ dropdb --if-exists "$DB" >/dev/null; }
trap cleanup EXIT
export PGDATABASE="$DB"
psql -v ON_ERROR_STOP=1 -f "$ROOT/tests/fixtures/payment-reconciliation-schema.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261230100000_fail_closed_payment_reconciliation.sql"
psql -v ON_ERROR_STOP=1 -c "select public.midad_reconcile_base_usdc_receipts();" > /tmp/payment-reconcile-result.log
psql -v ON_ERROR_STOP=1 -c "DO \\$test\\$
BEGIN
 IF (SELECT status FROM public.midad_payment_intents WHERE id='20000000-0000-4000-8000-000000000001') <> 'PAID' THEN RAISE EXCEPTION 'unique exact match was not marked PAID'; END IF;
 IF (SELECT receipt_id FROM public.midad_payment_intents WHERE id='20000000-0000-4000-8000-000000000001') <> '30000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'unique receipt was not linked'; END IF;
 IF (SELECT count(*) FROM public.midad_payment_intents WHERE id IN ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003') AND status='REVIEW') <> 2 THEN RAISE EXCEPTION 'ambiguous invoices were not both moved to REVIEW'; END IF;
 IF (SELECT receipt_id FROM public.midad_payment_intents WHERE id IN ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003') AND receipt_id IS NOT NULL) IS NOT NULL THEN RAISE EXCEPTION 'ambiguous receipt was assigned'; END IF;
 IF (SELECT evidence->>'reconciliation_state' FROM public.midad_wallet_receipts WHERE id='30000000-0000-4000-8000-000000000002') <> 'REVIEW' THEN RAISE EXCEPTION 'ambiguous receipt not marked for review'; END IF;
 IF (SELECT status FROM public.midad_payment_intents WHERE id='20000000-0000-4000-8000-000000000004') <> 'REVIEW' THEN RAISE EXCEPTION 'amount mismatch invoice not moved to REVIEW'; END IF;
 IF (SELECT evidence->>'reconciliation_state' FROM public.midad_wallet_receipts WHERE id='30000000-0000-4000-8000-000000000003') <> 'REVIEW' THEN RAISE EXCEPTION 'mismatched receipt not marked for review'; END IF;
 IF (SELECT status FROM public.midad_payment_intents WHERE id='20000000-0000-4000-8000-000000000001') <> 'PAID' THEN RAISE EXCEPTION 'unique PAID state regressed'; END IF;
 IF (SELECT evidence->>'reconciliation_state' FROM public.midad_wallet_receipts WHERE id='30000000-0000-4000-8000-000000000004') IS NOT NULL THEN RAISE EXCEPTION 'unmatched receipt should remain available for a later invoice'; END IF;
END
\\$test\\$;"
echo "PASS: unique exact match paid; ambiguous and mismatched receipts fail closed to REVIEW; unmatched receipt remains eligible for later reconciliation."
