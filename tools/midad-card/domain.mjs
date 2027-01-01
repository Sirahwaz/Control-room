const deny = (reason) => ({ decision: 'DECLINE', reason });

const CARD_TRANSITIONS = Object.freeze({
  PENDING_ISSUANCE: Object.freeze({ activate: 'ACTIVE', decline: 'DECLINED', close: 'CLOSED' }),
  ACTIVE: Object.freeze({ freeze: 'FROZEN', close: 'CLOSED' }),
  FROZEN: Object.freeze({ unfreeze: 'ACTIVE', close: 'CLOSED' }),
  DECLINED: Object.freeze({}),
  CLOSED: Object.freeze({}),
});

/**
 * Pure prepaid authorization policy. It does not reserve funds, post a ledger
 * entry, call an issuer, or send an authorization response to a card network.
 * Amounts are integer minor units to avoid floating-point currency arithmetic.
 */
export function authorizePrepaidTransaction({ card, account, transaction, now = new Date().toISOString() } = {}) {
  if (!card || !account || !transaction || typeof card !== 'object' || typeof account !== 'object' || typeof transaction !== 'object') {
    return deny('INVALID_AUTHORIZATION_INPUT');
  }
  if (card.status !== 'ACTIVE') return deny('CARD_NOT_ACTIVE');
  if (card.fundingModel !== 'PREPAID' || account.fundingModel !== 'PREPAID') return deny('FUNDING_MODEL_NOT_SUPPORTED');
  if (account.status !== 'ACTIVE') return deny('ACCOUNT_NOT_ACTIVE');

  const amount = transaction.amountMinor;
  if (!Number.isSafeInteger(amount) || amount <= 0) return deny('INVALID_AMOUNT_MINOR');
  if (!Number.isSafeInteger(account.availableBalanceMinor) || account.availableBalanceMinor < 0) {
    return deny('INVALID_AVAILABLE_BALANCE_MINOR');
  }

  const currency = typeof transaction.currency === 'string' ? transaction.currency.toUpperCase() : '';
  const cardCurrency = typeof card.currency === 'string' ? card.currency.toUpperCase() : '';
  const accountCurrency = typeof account.currency === 'string' ? account.currency.toUpperCase() : '';
  if (!currency || currency !== cardCurrency || currency !== accountCurrency) return deny('CURRENCY_MISMATCH');

  const nowMs = Date.parse(now);
  const expiryMs = Date.parse(card.expiresAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(expiryMs)) return deny('INVALID_CARD_EXPIRY');
  if (nowMs > expiryMs) return deny('CARD_EXPIRED');
  if (amount > account.availableBalanceMinor) return deny('INSUFFICIENT_AVAILABLE_BALANCE');

  return { decision: 'APPROVE', reason: 'ELIGIBLE_PREPAID_AUTHORIZATION', amountMinor: amount, currency };
}

const hasVerifiedActiveIssuerState = (evidence) =>
  evidence?.providerStatus === 'ACTIVE' &&
  typeof evidence.providerReference === 'string' && evidence.providerReference.trim().length > 0 &&
  Number.isFinite(Date.parse(evidence.verifiedAt));

/** Pure lifecycle transition validator; persistence and issuer actions belong to trusted services. */
export function transitionCardLifecycle(currentStatus, action, issuerEvidence = null) {
  const nextStatus = CARD_TRANSITIONS[currentStatus]?.[action];
  if (!nextStatus) return { ok: false, error: 'INVALID_CARD_TRANSITION' };
  if ((action === 'activate' || action === 'unfreeze') && !hasVerifiedActiveIssuerState(issuerEvidence)) {
    return { ok: false, error: 'ISSUER_CONFIRMATION_REQUIRED' };
  }
  return { ok: true, status: nextStatus };
}
