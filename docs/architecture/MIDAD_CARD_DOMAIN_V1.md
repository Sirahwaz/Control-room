# MIDAD Card Domain v1

**Status:** EXPERIMENTAL — EUR prepaid foundation only  
**Authority:** `midad-core` is the canonical source of truth for card accounts and the card ledger.

## Product boundaries

- Phase 1 is EUR-first prepaid/debit. Account opening creates a zero-balance account only.
- Phase 2 credit requires a verified, active licensed issuer program. MIDAD does not create its own credit book.
- Funding, card issuance, network authorization, clearing and settlement remain disabled until a provider contract, sandbox integration, security controls and operational approval are complete.
- Existing payment intake and wallet-receipt flows remain separate. A crypto receipt is not a card funding settlement.

## Database objects

The additive migration creates provider program metadata, card accounts, provider-token references, authorization records, ledger accounts, append-only journals and entries, and provider-event metadata. It stores no PAN, CVV, PIN, magnetic-stripe or raw webhook payload.

RLS is enabled and forced on all card tables. No client-facing policies are created. The `service_role` surface is least-privilege: account and ledger records are read-only directly; account opening and ledger posting use restricted SECURITY DEFINER RPCs.

## Atomic operations

- `midad_card_open_prepaid_account(user_id, 'EUR')` creates an empty account and separate PREPAID_AVAILABLE / PREPAID_AUTH_HOLD liability accounts. It does not fund or activate the account.
- `midad_card_post_journal(...)` validates account status, currency, funding-model separation, integer minor units, balanced debits/credits and unique idempotency keys inside one database transaction. A repeated identical key returns the original journal; reusing the key for different content is rejected.
- `midad_card_authorize_prepaid(...)` serializes authorization on the card-account row, calculates available value from posted ledger entries, records approval/decline and atomically transfers approved value into the authorization-hold liability account.
- `midad_card_capture_authorization(...)`, `midad_card_reverse_authorization(...)` and `midad_card_expire_authorization(...)` settle or release the full authorization hold through compensating double-entry journals. These v1 functions do not support partial capture.
- Ledger journals and entries reject UPDATE and DELETE. Corrections must be compensating journals.
- Card activation and unfreezing require provider-state evidence fields and an active funding account; authorization insertion also rechecks card expiry and approved-state invariants. Trusted webhook signature verification must be implemented in the provider adapter before those fields can be set.

## Current implementation limits

No issuer is connected and no card has been issued. The database authorization engine is internal only; it is not connected to a card network. No production funding, external authorization callback, SEPA mandate, clearing file or provider settlement movement is enabled. Account activation still requires a trusted funding-verification path. The local JavaScript authorization policy is a pure eligibility function; the database journal function is a posting primitive, not a complete authorization orchestration service.

## Next engineering gates

1. Build the trusted issuer adapter and signed-webhook verifier; never persist raw PAN/CVV or unredacted provider payloads.
2. Add atomic authorization hold / capture / reversal orchestration that calls the journal RPC and enforces per-account available-balance limits under concurrency.
3. Integrate MYSUN only as a research, monitoring and reconciliation plane; high-impact actions require server-owned human approval.
4. Select and contract a licensed issuer/program manager, confirm Netherlands/EEA eligibility, commercial terms, BIN sponsorship, 3DS/SCA, disputes and settlement reporting.
5. Run provider sandbox contract tests and a capped, explicitly approved pilot before any live card traffic.
