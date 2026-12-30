import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../supabase/functions/midad_fulfillment_admin/index.ts', import.meta.url), 'utf8');
const consoleSource = await readFile(new URL('../supabase/functions/midad_fulfillment_console/index.ts', import.meta.url), 'utf8');

test('admin exposes a read-only receipt review view only after existing admin authentication', () => {
  const authGate = admin.indexOf('user.app_metadata?.midad_role !== "admin"');
  const receiptView = admin.indexOf('searchParams.get("view") === "receipts"');
  assert.ok(authGate >= 0, 'admin role gate exists');
  assert.ok(receiptView > authGate, 'receipt view is handled after the admin role gate');
  assert.match(admin, /midad_wallet_receipts/);
  assert.match(admin, /independently_verified/);
  assert.match(admin, /reconciliation_state/);
  assert.match(admin, /candidate_scan_may_be_truncated/);
  assert.match(admin, /String\(i\.expected_amount\) === String\(r\.amount\)/);
  assert.match(admin, /return reply\(\{ok:true,receipts:/);
});

test('receipt review view does not add payment-mutating actions', () => {
  assert.doesNotMatch(admin, /action === "mark_paid"|action === "approve_receipt"|action === "attach_receipt"/);
  assert.match(admin, /\["start","deliver","hold","resume"\]/);
});

test('console provides a receipt review tab and renders evidence as text', () => {
  assert.match(consoleSource, /Receipt review/);
  assert.match(consoleSource, /view=receipts/);
  assert.match(consoleSource, /textContent/);
  assert.match(consoleSource, /reconciliation_state/);
});
