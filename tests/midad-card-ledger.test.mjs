import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBalancedJournal, buildPrepaidAuthorizationHoldJournal, buildPrepaidReleaseJournal } from '../tools/midad-card/ledger.mjs';

test('builds a balanced prepaid authorization hold journal in integer minor units', () => {
  const journal = buildPrepaidAuthorizationHoldJournal({ journalId: 'evt_hold_001', accountId: 'acct_synthetic_01', amountMinor: 1250, currency: 'EUR' });
  assert.equal(journal.status, 'VALIDATED_NOT_POSTED');
  assert.equal(journal.currency, 'EUR');
  assert.deepEqual(journal.entries, [
    { accountId: 'PREPAID_AVAILABLE:acct_synthetic_01', side: 'DEBIT', amountMinor: 1250, currency: 'EUR' },
    { accountId: 'PREPAID_AUTH_HOLD:acct_synthetic_01', side: 'CREDIT', amountMinor: 1250, currency: 'EUR' },
  ]);
});
test('builds a balanced release journal that returns the held value to available funds', () => {
  const journal = buildPrepaidReleaseJournal({ journalId: 'evt_release_001', accountId: 'acct_synthetic_01', amountMinor: 1250, currency: 'EUR' });
  assert.equal(journal.status, 'VALIDATED_NOT_POSTED');
  assert.equal(journal.entries[0].accountId, 'PREPAID_AUTH_HOLD:acct_synthetic_01');
  assert.equal(journal.entries[0].side, 'DEBIT');
  assert.equal(journal.entries[1].accountId, 'PREPAID_AVAILABLE:acct_synthetic_01');
  assert.equal(journal.entries[1].side, 'CREDIT');
});
test('rejects unbalanced, mixed-currency, duplicate-account and malformed journals', () => {
  assert.throws(() => buildBalancedJournal({ journalId: 'evt_bad_01', eventType: 'TEST', currency: 'EUR', entries: [
    { accountId: 'A', side: 'DEBIT', amountMinor: 100, currency: 'EUR' },
    { accountId: 'B', side: 'CREDIT', amountMinor: 99, currency: 'EUR' },
  ] }), /UNBALANCED_JOURNAL/);
  assert.throws(() => buildBalancedJournal({ journalId: 'evt_bad_02', eventType: 'TEST', currency: 'EUR', entries: [
    { accountId: 'A', side: 'DEBIT', amountMinor: 100, currency: 'EUR' },
    { accountId: 'B', side: 'CREDIT', amountMinor: 100, currency: 'USD' },
  ] }), /JOURNAL_CURRENCY_MISMATCH/);
  assert.throws(() => buildBalancedJournal({ journalId: 'evt_bad_03', eventType: 'TEST', currency: 'EUR', entries: [
    { accountId: 'A', side: 'DEBIT', amountMinor: 100, currency: 'EUR' },
    { accountId: 'A', side: 'CREDIT', amountMinor: 100, currency: 'EUR' },
  ] }), /DUPLICATE_JOURNAL_ACCOUNT/);
  assert.throws(() => buildPrepaidAuthorizationHoldJournal({ journalId: '', accountId: 'acct_01', amountMinor: 1, currency: 'EUR' }), /INVALID_JOURNAL_ID/);
});
test('rejects floating-point, zero, negative and unsafe integer amounts', () => {
  for (const amountMinor of [0, -1, 1.25, '100', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => buildPrepaidAuthorizationHoldJournal({ journalId: 'evt_invalid_01', accountId: 'acct_01', amountMinor, currency: 'EUR' }), /INVALID_AMOUNT_MINOR/);
  }
});
