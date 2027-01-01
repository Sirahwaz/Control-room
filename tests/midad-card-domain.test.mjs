import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizePrepaidTransaction, transitionCardLifecycle } from '../tools/midad-card/domain.mjs';

const now = '2027-01-01T00:00:00.000Z';
const card = { id: 'card_test_01', status: 'ACTIVE', fundingModel: 'PREPAID', currency: 'EUR', expiresAt: '2028-12-31T23:59:59.000Z' };
const account = { id: 'acct_test_01', status: 'ACTIVE', fundingModel: 'PREPAID', currency: 'EUR', availableBalanceMinor: 12500 };
const transaction = { amountMinor: 2500, currency: 'EUR', merchantId: 'merchant_test_01' };
const issuerEvidence = { providerStatus: 'ACTIVE', providerReference: 'issuer-card-ref-test', verifiedAt: now };

test('approves a valid prepaid authorization without mutating account state', () => {
  const result = authorizePrepaidTransaction({ card, account, transaction, now });
  assert.deepEqual(result, { decision: 'APPROVE', reason: 'ELIGIBLE_PREPAID_AUTHORIZATION', amountMinor: 2500, currency: 'EUR' });
  assert.equal(account.availableBalanceMinor, 12500);
});
test('declines when the card is not active', () => {
  assert.equal(authorizePrepaidTransaction({ card: { ...card, status: 'FROZEN' }, account, transaction, now }).reason, 'CARD_NOT_ACTIVE');
});
test('declines when the prepaid account is not active', () => {
  assert.equal(authorizePrepaidTransaction({ card, account: { ...account, status: 'PENDING_FUNDING' }, transaction, now }).reason, 'ACCOUNT_NOT_ACTIVE');
});
test('declines credit-funded cards in the prepaid authorization path', () => {
  assert.equal(authorizePrepaidTransaction({ card: { ...card, fundingModel: 'CREDIT' }, account, transaction, now }).reason, 'FUNDING_MODEL_NOT_SUPPORTED');
});
test('declines when available prepaid balance is insufficient', () => {
  assert.equal(authorizePrepaidTransaction({ card, account: { ...account, availableBalanceMinor: 2499 }, transaction, now }).reason, 'INSUFFICIENT_AVAILABLE_BALANCE');
});
test('rejects non-integer or non-positive minor-unit amounts', () => {
  for (const amountMinor of [0, -1, 1.5, '2500', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(authorizePrepaidTransaction({ card, account, transaction: { ...transaction, amountMinor }, now }).reason, 'INVALID_AMOUNT_MINOR');
  }
});
test('declines currency mismatch and expired cards', () => {
  assert.equal(authorizePrepaidTransaction({ card, account, transaction: { ...transaction, currency: 'USD' }, now }).reason, 'CURRENCY_MISMATCH');
  assert.equal(authorizePrepaidTransaction({ card: { ...card, expiresAt: '2026-12-31T23:59:59.000Z' }, account, transaction, now }).reason, 'CARD_EXPIRED');
});
test('requires verified issuer evidence before activating or unfreezing a card', () => {
  assert.deepEqual(transitionCardLifecycle('PENDING_ISSUANCE', 'activate'), { ok: false, error: 'ISSUER_CONFIRMATION_REQUIRED' });
  assert.deepEqual(transitionCardLifecycle('PENDING_ISSUANCE', 'activate', issuerEvidence), { ok: true, status: 'ACTIVE' });
  assert.deepEqual(transitionCardLifecycle('FROZEN', 'unfreeze'), { ok: false, error: 'ISSUER_CONFIRMATION_REQUIRED' });
});
test('enforces only explicit lifecycle transitions', () => {
  assert.deepEqual(transitionCardLifecycle('ACTIVE', 'freeze'), { ok: true, status: 'FROZEN' });
  assert.deepEqual(transitionCardLifecycle('FROZEN', 'close'), { ok: true, status: 'CLOSED' });
  assert.deepEqual(transitionCardLifecycle('CLOSED', 'activate'), { ok: false, error: 'INVALID_CARD_TRANSITION' });
  assert.deepEqual(transitionCardLifecycle('PENDING_ISSUANCE', 'unfreeze'), { ok: false, error: 'INVALID_CARD_TRANSITION' });
});
