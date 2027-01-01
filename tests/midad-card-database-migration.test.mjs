import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../supabase/migrations/20270101023429_midad_card_atomic_prepaid_authorization.sql', import.meta.url), 'utf8');

test('prepaid authorization is serialized and idempotent at the database boundary', () => {
  assert.match(migration, /pg_advisory_xact_lock\(hashtextextended\(p_idempotency_key,0\)\)/);
  assert.match(migration, /for update of c,a/i);
  assert.match(migration, /MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT/);
  assert.match(migration, /INSUFFICIENT_AVAILABLE_BALANCE/);
});

test('authorization approval posts an atomic hold journal in integer minor units', () => {
  assert.match(migration, /PREPAID_AUTH_HOLD/);
  assert.match(migration, /available_ledger_account_id/);
  assert.match(migration, /hold_ledger_account_id/);
  assert.match(migration, /midad_card_post_journal/);
});

test('capture, reversal and expiry each require an open authorization and create a ledger event', () => {
  for (const fn of ['midad_card_capture_authorization','midad_card_reverse_authorization','midad_card_expire_authorization']) {
    assert.match(migration, new RegExp('function public\\.' + fn));
  }
  assert.match(migration, /MIDAD_CARD_AUTHORIZATION_NOT_OPEN/);
  assert.match(migration, /MIDAD_CARD_AUTHORIZATION_NOT_EXPIRED/);
  assert.match(migration, /midad_card_authorization_events/);
});

test('client roles cannot write authorization events or directly mutate authorization records', () => {
  assert.match(migration, /revoke all on table public\.midad_card_authorization_events from public,anon,authenticated,service_role/i);
  assert.match(migration, /revoke insert,update,delete on table public\.midad_card_authorizations from service_role/i);
  assert.match(migration, /grant execute on function public\.midad_card_authorize_prepaid[\s\S]*to service_role/i);
});

const guards = readFileSync(new URL('../supabase/migrations/20270101023703_midad_card_authorization_state_guards.sql', import.meta.url), 'utf8');

test('database guards prevent approved authorization for expired cards and activation without active funding', () => {
  assert.match(guards, /MIDAD_CARD_EXPIRED_AT_AUTHORIZATION/);
  assert.match(guards, /MIDAD_CARD_ISSUER_CONFIRMATION_REQUIRED/);
  assert.match(guards, /MIDAD_CARD_ACCOUNT_NOT_ACTIVE/);
  assert.match(guards, /before insert on public\.midad_card_authorizations/i);
  assert.match(guards, /before insert on public\.midad_cards/i);
});

const programGuard = readFileSync(new URL('../supabase/migrations/20270101023822_midad_card_verified_program_guard.sql', import.meta.url), 'utf8');

test('issuer program linkage requires verified active status and matching funding capability', () => {
  assert.match(programGuard, /MIDAD_CARD_ISSUER_PROGRAM_NOT_VERIFIED_ACTIVE/);
  assert.match(programGuard, /MIDAD_CARD_PROGRAM_DOES_NOT_SUPPORT_PREPAID/);
  assert.match(programGuard, /MIDAD_CARD_PROGRAM_DOES_NOT_SUPPORT_CREDIT/);
});
