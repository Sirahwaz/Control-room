import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLedgerBalances,
  buildCustomerSnapshot,
  normalizeActivityLimit,
  validateOwnedLedgerAccounts,
} from '../supabase/functions/midad_card_customer_api/domain.mjs';

const account = {
  id: 'acct-1',
  funding_model: 'PREPAID',
  currency: 'EUR',
  status: 'PENDING_FUNDING',
  available_ledger_account_id: 'ledger-available-1',
  hold_ledger_account_id: 'ledger-hold-1',
};

test('prepaid available and held balances use liability credit-minus-debit convention', () => {
  const balances = calculateLedgerBalances(
    [account],
    [
      { ledger_account_id: 'ledger-available-1', side: 'CREDIT', amount_minor: '10000', currency: 'EUR' },
      { ledger_account_id: 'ledger-available-1', side: 'DEBIT', amount_minor: '2500', currency: 'EUR' },
      { ledger_account_id: 'ledger-hold-1', side: 'CREDIT', amount_minor: '1800', currency: 'EUR' },
    ],
  );
  assert.equal(balances.get('ledger-available-1'), 7500n);
  assert.equal(balances.get('ledger-hold-1'), 1800n);
});

test('balance calculation ignores ledger rows outside the owned account references', () => {
  const balances = calculateLedgerBalances(
    [account],
    [{ ledger_account_id: 'foreign-ledger', side: 'CREDIT', amount_minor: '999999', currency: 'EUR' }],
  );
  assert.equal(balances.get('ledger-available-1'), 0n);
  assert.equal(balances.get('ledger-hold-1'), 0n);
});

test('balance calculation fails closed on malformed amounts, sides and currencies', () => {
  assert.throws(() => calculateLedgerBalances([account], [
    { ledger_account_id: 'ledger-available-1', side: 'CREDIT', amount_minor: '-1', currency: 'EUR' },
  ]), /invalid_ledger_entry/);
  assert.throws(() => calculateLedgerBalances([account], [
    { ledger_account_id: 'ledger-available-1', side: 'UNKNOWN', amount_minor: '1', currency: 'EUR' },
  ]), /invalid_ledger_entry/);
  assert.throws(() => calculateLedgerBalances([account], [
    { ledger_account_id: 'ledger-available-1', side: 'CREDIT', amount_minor: '1', currency: 'USD' },
  ]), /ledger_currency_mismatch/);
});

test('ledger references must belong to the authenticated user and match account roles', () => {
  assert.equal(validateOwnedLedgerAccounts([account], [
    { id: 'ledger-available-1', owner_user_id: 'user-1', account_code: 'PREPAID_AVAILABLE', currency: 'EUR', status: 'ACTIVE' },
    { id: 'ledger-hold-1', owner_user_id: 'user-1', account_code: 'PREPAID_AUTH_HOLD', currency: 'EUR', status: 'ACTIVE' },
  ], 'user-1'), true);
  assert.throws(() => validateOwnedLedgerAccounts([account], [
    { id: 'ledger-available-1', owner_user_id: 'other-user', account_code: 'PREPAID_AVAILABLE', currency: 'EUR', status: 'ACTIVE' },
    { id: 'ledger-hold-1', owner_user_id: 'user-1', account_code: 'PREPAID_AUTH_HOLD', currency: 'EUR', status: 'ACTIVE' },
  ], 'user-1'), /ledger_ownership_mismatch/);
});

test('customer snapshot contains only customer-safe card, account and activity fields', () => {
  const snapshot = buildCustomerSnapshot(
    [account],
    [
      { id: 'card-1', card_account_id: 'acct-1', status: 'PENDING_ISSUANCE', expiry_month: null, expiry_year: null, provider_card_ref: 'must-not-leak' },
    ],
    [
      { id: 'auth-1', card_id: 'card-1', amount_minor: '2500', currency: 'EUR', decision: 'DECLINE', status: 'DECLINED', merchant_ref: 'Coffee Shop', merchant_category_code: '5814', reason_code: 'ACCOUNT_NOT_ACTIVE', occurred_at: '2027-01-01T00:00:00Z', provider_authorization_ref: 'must-not-leak' },
    ],
    [],
  );
  assert.equal(snapshot.accounts[0].available_balance_minor, '0');
  assert.equal(snapshot.accounts[0].held_balance_minor, '0');
  assert.equal(snapshot.accounts[0].cards[0].id, 'card-1');
  assert.equal(snapshot.activity[0].id, 'auth-1');
  assert.equal(JSON.stringify(snapshot).includes('must-not-leak'), false);
  assert.equal(JSON.stringify(snapshot).includes('owner_user_id'), false);
  assert.equal(JSON.stringify(snapshot).includes('provider_authorization_ref'), false);
});

test('activity limit is bounded to prevent unbounded customer reads', () => {
  assert.equal(normalizeActivityLimit('12'), 12);
  assert.equal(normalizeActivityLimit('500'), 50);
  assert.equal(normalizeActivityLimit('-1'), 1);
  assert.equal(normalizeActivityLimit('invalid'), 20);
});
