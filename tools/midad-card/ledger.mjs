const fail = (code) => { throw new TypeError(code); };

/**
 * Validates and freezes a double-entry journal proposal. This is not a ledger
 * write: persistence, unique event-key enforcement and atomic posting belong
 * to the trusted database transaction boundary.
 */
export function buildBalancedJournal({ journalId, eventType, currency, entries } = {}) {
  if (typeof journalId !== 'string' || !journalId.trim()) fail('INVALID_JOURNAL_ID');
  if (typeof eventType !== 'string' || !eventType.trim()) fail('INVALID_EVENT_TYPE');
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) fail('INVALID_JOURNAL_CURRENCY');
  if (!Array.isArray(entries) || entries.length < 2) fail('JOURNAL_REQUIRES_TWO_OR_MORE_ENTRIES');

  const seenAccounts = new Set();
  let debits = 0n;
  let credits = 0n;
  const normalized = entries.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('INVALID_JOURNAL_ENTRY');
    if (typeof entry.accountId !== 'string' || !entry.accountId.trim()) fail('INVALID_JOURNAL_ACCOUNT');
    if (seenAccounts.has(entry.accountId)) fail('DUPLICATE_JOURNAL_ACCOUNT');
    seenAccounts.add(entry.accountId);
    if (entry.side !== 'DEBIT' && entry.side !== 'CREDIT') fail('INVALID_JOURNAL_SIDE');
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0) fail('INVALID_AMOUNT_MINOR');
    if (entry.currency !== currency) fail('JOURNAL_CURRENCY_MISMATCH');
    if (entry.side === 'DEBIT') debits += BigInt(entry.amountMinor);
    else credits += BigInt(entry.amountMinor);
    return Object.freeze({ accountId: entry.accountId, side: entry.side, amountMinor: entry.amountMinor, currency });
  });

  if (debits !== credits) fail('UNBALANCED_JOURNAL');
  return Object.freeze({
    journalId: journalId.trim(), eventType: eventType.trim(), currency,
    status: 'VALIDATED_NOT_POSTED',
    totalDebitMinor: Number(debits), totalCreditMinor: Number(credits),
    entries: Object.freeze(normalized),
  });
}

export function buildPrepaidAuthorizationHoldJournal({ journalId, accountId, amountMinor, currency } = {}) {
  if (typeof accountId !== 'string' || !accountId.trim()) fail('INVALID_PREPAID_ACCOUNT_ID');
  return buildBalancedJournal({
    journalId, eventType: 'PREPAID_AUTHORIZATION_HOLD', currency,
    entries: [
      { accountId: `PREPAID_AVAILABLE:${accountId.trim()}`, side: 'DEBIT', amountMinor, currency },
      { accountId: `PREPAID_AUTH_HOLD:${accountId.trim()}`, side: 'CREDIT', amountMinor, currency },
    ],
  });
}

export function buildPrepaidReleaseJournal({ journalId, accountId, amountMinor, currency } = {}) {
  if (typeof accountId !== 'string' || !accountId.trim()) fail('INVALID_PREPAID_ACCOUNT_ID');
  return buildBalancedJournal({
    journalId, eventType: 'PREPAID_AUTHORIZATION_RELEASE', currency,
    entries: [
      { accountId: `PREPAID_AUTH_HOLD:${accountId.trim()}`, side: 'DEBIT', amountMinor, currency },
      { accountId: `PREPAID_AVAILABLE:${accountId.trim()}`, side: 'CREDIT', amountMinor, currency },
    ],
  });
}
