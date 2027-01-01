import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeActivityLimit, sanitizeCustomerSnapshot } from '../supabase/functions/midad_card_customer_api/domain.mjs';

test('customer snapshot exposes only the allowlisted customer fields', () => {
  const snapshot = sanitizeCustomerSnapshot({
    accounts: [{
      id: 'acct-1', funding_model: 'PREPAID', currency: 'EUR', status: 'PENDING_FUNDING',
      available_balance_minor: '7500', held_balance_minor: '1800',
      owner_user_id: 'must-not-leak', provider_account_ref: 'must-not-leak',
      cards: [{
        id: 'card-1', status: 'PENDING_ISSUANCE', expiry_month: null, expiry_year: null,
        provider_card_ref: 'must-not-leak', pan: 'must-not-leak',
      }],
    }],
    activity: [{
      id: 'auth-1', card_id: 'card-1', amount_minor: '2500', currency: 'EUR',
      decision: 'DECLINE', status: 'DECLINED', merchant_ref: 'Coffee Shop',
      merchant_category_code: '5814', reason_code: 'ACCOUNT_NOT_ACTIVE',
      occurred_at: '2027-01-01T00:00:00Z', provider_authorization_ref: 'must-not-leak',
      raw_payload: 'must-not-leak',
    }],
    internal_debug: 'must-not-leak',
  });
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('must-not-leak'), false);
  assert.equal(serialized.includes('owner_user_id'), false);
  assert.equal(serialized.includes('provider_card_ref'), false);
  assert.equal(snapshot.accounts[0].available_balance_minor, '7500');
  assert.equal(snapshot.accounts[0].cards[0].id, 'card-1');
  assert.equal(snapshot.activity[0].id, 'auth-1');
});

test('customer snapshot fails closed for malformed top-level data and balances', () => {
  assert.throws(() => sanitizeCustomerSnapshot(null), /invalid_customer_snapshot/);
  assert.throws(() => sanitizeCustomerSnapshot({ accounts: {}, activity: [] }), /invalid_customer_snapshot/);
  assert.throws(() => sanitizeCustomerSnapshot({
    accounts: [{ id:'acct', funding_model:'PREPAID', currency:'EUR', status:'ACTIVE', available_balance_minor:'1.2', held_balance_minor:'0', cards:[] }],
    activity: [],
  }), /invalid_customer_snapshot/);
});

test('activity limit is bounded to prevent unbounded customer reads', () => {
  assert.equal(normalizeActivityLimit('12'), 12);
  assert.equal(normalizeActivityLimit('500'), 50);
  assert.equal(normalizeActivityLimit('-1'), 1);
  assert.equal(normalizeActivityLimit('invalid'), 20);
});

test('the SQL snapshot is read-only and restricted to server-side execution', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270101025517_midad_card_customer_snapshot.sql', import.meta.url), 'utf8');
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /SET search_path TO ''/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.midad_card_customer_snapshot\(uuid, integer\) FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.midad_card_customer_snapshot\(uuid, integer\) TO service_role/i);
  assert.doesNotMatch(sql, /INSERT INTO public\.midad_card_(?:ledger|accounts|cards|authorizations)/i);
  assert.doesNotMatch(sql, /UPDATE public\.midad_card_/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.midad_card_/i);
});

test('the customer Edge Function authenticates a real user and derives ownership from that identity', () => {
  const source = readFileSync(new URL('../supabase/functions/midad_card_customer_api/index.ts', import.meta.url), 'utf8');
  assert.match(source, /verify_jwt/i);
  assert.match(source, /auth\.getUser\(match\[1\]\)/);
  assert.match(source, /p_owner_user_id:\s*user\.id/);
  assert.match(source, /midad_card_customer_snapshot/);
  assert.match(source, /req\.method\s*!==\s*"GET"/);
  assert.doesNotMatch(source, /req\.json\(|midad_card_(?:authorize|capture|reverse|post_journal)/);
  assert.doesNotMatch(source, /access-control-allow-origin["']?\s*:\s*["']\*["']/i);
});


test('active card proof and backing-account state are enforced on every write', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270101103000_midad_card_active_write_guards.sql', import.meta.url), 'utf8');
  assert.match(sql, /if new\.status = 'ACTIVE'/i);
  assert.match(sql, /new\.provider_state_verified_at is null/i);
  assert.match(sql, /nullif\(trim\(new\.provider_event_ref\), ''\) is null/i);
  assert.match(sql, /select a\.status into v_account_status[\s\S]*?where a\.id = new\.card_account_id/i);
  assert.match(sql, /v_account_status is distinct from 'ACTIVE'/i);
  assert.match(sql, /before insert or update on public\.midad_cards/i);
  assert.match(sql, /revoke all on function public\.midad_card_active_insert_guard\(\)[\s\S]*?from public, anon, authenticated/i);
});
