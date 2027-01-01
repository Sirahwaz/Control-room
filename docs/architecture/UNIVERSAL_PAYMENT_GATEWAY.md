# MIDAD Universal Payment & Crypto Settlement Gateway

**Status:** ARCHITECTURE BASELINE — implementation not yet connected to a live provider  
**Owner:** MIDAD Core / MIDAD SENTINEL  
**Branch:** `feat/midad-universal-payment-gateway`

## Mission

Add a provider-independent payment orchestration layer to MIDAD. It accepts payment intents denominated in supported fiat or crypto assets, routes eligible payment methods to providers, records immutable financial events, reconciles settlement, and exposes a normalized ledger to MIDAD products.

This extends the existing MIDAD payment infrastructure. It does not replace the current Base USDC checkout, receipt monitor, verifier, or existing database tables.

## Existing components to preserve

The current Control Room repository already contains:
- `midad_payment_intents` — existing payment-intent and Base USDC checkout path.
- `midad_public_checkout` — public product checkout and settlement-route selection.
- `midad_payment_verifier` — receipt verification with exact asset/network/token and finality evidence.
- Base USDC receiving monitor and reconciliation migrations.

These remain the working crypto-native path. The gateway is an orchestration and adapter layer around existing capabilities; migration is incremental and backward-compatible.

## Target capabilities

### Customer payment methods
- Fiat: EUR and USD, only where the selected provider and merchant account are approved and enabled.
- Crypto: provider-reported supported assets and networks; never infer network from ticker or address format.
- Payment methods are returned dynamically from provider capability discovery and MIDAD policy.

### Merchant settlement preferences
- Crypto settlement: USDT / USDC on explicitly configured networks.
- Fiat settlement: EUR / USD only when the provider supports the merchant's verified payout rail and jurisdiction.
- Payment asset and settlement asset are separate fields. A customer paying EUR does not imply EUR settlement; a customer paying TRX does not imply TRX settlement.

### Provider strategy
- NOWPayments: candidate adapter for crypto checkout, supported conversion, and fiat on-ramp flows. Fiat on-ramp may use an external partner; it is not assumed to be the same as merchant fiat acquiring or fiat off-ramp.
- Existing MIDAD Base USDC: retained as the direct crypto checkout / settlement route.
- Additional providers: added through the same adapter contract, selected by capability, cost, geography, compliance status, and reliability.

No provider is treated as supporting a rail, asset, country, payout method, or conversion until its live account capability and official terms confirm it.

## Core architecture

```
MIDAD Products / Checkout / Agents
              |
      Payment Gateway API
              |
     Policy + Route Resolver
              |
       Provider Adapter Layer
       /                  \
NOWPayments           Native MIDAD
       \                  /
        Webhook / Polling Ingest
                  |
       Normalized Payment Events
                  |
       Immutable Ledger + Reconciliation
                  |
       Treasury / Payout Orchestrator
                  |
     USDT · USDC · EUR · USD (eligible rails)
```

## Provider adapter contract

Each adapter must implement the same logical operations:
- `getCapabilities(context)`: supported payment assets, networks, fiat currencies, regions, settlement assets, payout rails, limits, and required verification.
- `createPaymentIntent(input, idempotencyKey)`: create a provider-side payment and return a normalized checkout reference.
- `getPaymentStatus(providerReference)`: retrieve authoritative provider state.
- `verifyWebhook(headers, rawBody)`: verify signature/authenticity before parsing or trusting event data.
- `normalizeWebhook(event)`: map provider events into the internal event vocabulary.
- `requestRefund(input)`: optional capability, disabled unless explicitly enabled and approved.
- `getSettlementStatus(reference)`: retrieve payout/settlement state where supported.

Provider-specific fields stay inside the adapter. MIDAD APIs expose normalized, versioned contracts.

## Canonical payment intent

Required fields:
- `id`, `merchant_id`, `product/order_id`
- `requested_amount`, `requested_currency`
- `payment_asset`, `payment_network` (nullable until selected)
- `settlement_asset`, `settlement_network` or `settlement_currency`
- `provider`, `provider_reference`, `checkout_url`
- `quoted_amount`, `quote_currency`, `exchange_rate`, `fee_breakdown`, `quote_expires_at`
- `status`, `reconciliation_status`, `created_at`, `updated_at`

Persist quote source, quote timestamp, expiry, provider fees, network fees when available, and the exact customer-approved amount before payment.

## State model

Payment lifecycle:
`CREATED → QUOTED → PENDING_PAYMENT → PROCESSING → PAID_UNRECONCILED → RECONCILED`

Alternative terminal or exception states:
`EXPIRED`, `CANCELLED`, `FAILED`, `UNDERPAID`, `OVERPAID`, `REVIEW_REQUIRED`, `REFUND_PENDING`, `REFUNDED`.

Settlement lifecycle is separate:
`NOT_DUE → QUEUED → PROCESSING → SETTLED` or `FAILED / REVIEW_REQUIRED`.

A provider's `finished` or `confirmed` status alone must not mark an order reconciled. The verifier must match the expected amount, asset, network, recipient, transaction/reference, and required finality evidence. Fiat settlement requires provider settlement evidence and ledger reconciliation, not an on-chain receipt.

## Security and financial invariants

1. Never store provider secrets, API keys, signing keys, seed phrases, or private keys in source control or client code. Use managed secrets.
2. Verify webhook signatures against the raw request body before accepting events. Reject invalid signatures and replayed events.
3. Enforce idempotency atomically using a unique key and request hash. Same key + different payload is a conflict; concurrent duplicate requests must not create duplicate charges.
4. Treat provider API responses and webhooks as untrusted input; validate schemas and amounts at the boundary.
5. Keep payment status, settlement status, refunds, and ledger postings separate.
6. Use append-only financial events and balanced ledger entries; corrections use compensating entries, never destructive edits.
7. Do not mark revenue as earned from checkout creation, redirects, screenshots, or unverified provider status.
8. No automatic conversion, refund, payout, or withdrawal until explicit policy and owner approval authorize that exact action.
9. Keep PCI-sensitive card data out of MIDAD systems; use provider-hosted checkout/tokenization.
10. Enforce merchant/user ownership, least privilege, RLS, audit trails, rate limits, and a kill switch per provider.

## API boundary (proposed, additive)

- `POST /api/payments/intents` — create a payment intent; requires `Idempotency-Key`.
- `GET /api/payments/intents/:id` — retrieve normalized intent and status.
- `POST /api/payments/webhooks/:provider` — provider webhook ingress; signature verification required.
- `GET /api/payments/methods?currency=EUR|USD&region=...` — return eligible methods from capability + policy intersection.
- `GET /api/settlements/:id` — retrieve settlement state and evidence.
- `POST /api/settlements/:id/approve` — owner-authorized approval for high-impact payout/conversion operations.

Responses use one structured error envelope and never expose provider secrets or raw sensitive payloads.

## Rollout plan

### Phase 0 — Preserve and contract (current)
- Record this architecture baseline.
- Keep existing Base USDC flow unchanged.
- Define adapter contract, lifecycle, ledger invariants, and provider capability matrix.

### Phase 1 — NOWPayments read-only capability integration
- Store API credentials only in managed secrets after merchant account setup.
- Read provider status/capabilities and retrieve official supported currencies, networks, limits, fees, and fiat on-ramp eligibility.
- No payment creation, conversion, refund, or payout in this phase.

### Phase 2 — Crypto payment adapter
- Implement payment-intent creation and signed webhook ingestion for explicitly enabled crypto routes.
- Normalize provider events into the common payment-intent and financial-event vocabulary, but do not assume provider-managed receipts satisfy the native on-chain receipt verifier.
- Preserve the native MIDAD Base USDC verifier as a distinct evidence path. A provider-managed-address payment must use provider-specific evidence and reconciliation described below.
- Test duplicate, delayed, invalid-signature, underpayment, overpayment, expiry, and provider-timeout cases.


### Provider-managed receipt and settlement reconciliation

A provider may collect customer crypto at an address controlled by the provider rather than at a MIDAD receive wallet. Such a payment cannot produce the inbound `midad_wallet_receipts` evidence required by the existing `midad_payment_verifier`. Do not fabricate a wallet receipt, bypass the verifier, or mark the payment reconciled from a webhook status alone.

Use two explicitly separate evidence paths:
- **Native-wallet path:** retain the existing MIDAD receive-route, chain receipt, asset/network/token, recipient, amount, and finality verification. Continue using the existing verifier unchanged.
- **Provider-managed path:** verify the provider webhook signature over the raw body; validate the event schema; persist the provider event ID under a unique constraint and reject same-ID/different-payload conflicts; retrieve or independently confirm the authoritative provider payment status; bind the provider payment reference to the expected MIDAD intent, amount, currency/asset, fees, and merchant account; then record provider settlement evidence and reconcile against the provider's settlement report or balance/payout reference.

Provider-managed reconciliation must retain, at minimum, the provider account identity, provider payment reference, immutable event ID and payload hash, event and observation timestamps, gross amount, asset/currency, provider fees, net amount, settlement reference, settlement destination, and the source of each evidence item. A provider's `finished` event may advance the intent only to `PAID_UNRECONCILED`; it does not prove that funds have settled to MIDAD. The transition to `RECONCILED` requires the configured provider-specific settlement evidence and balanced ledger postings. Missing, delayed, contradictory, or non-unique evidence enters `REVIEW_REQUIRED` and must not trigger fulfillment or a second credit.

The provider-specific reconciler is additive and isolated behind its own adapter. It must not insert synthetic rows into `midad_wallet_receipts` or weaken the native verifier's evidence requirements. Tests must cover invalid signatures, duplicate/replayed event IDs, same-ID/different-payload conflicts, mismatched intent/amount/asset/account, delayed settlement, contradictory provider status, and idempotent reconciliation.

### Phase 3 — Fiat on-ramp and settlement
- Integrate eligible EUR/USD fiat on-ramp through the provider/partner flow.
- Distinguish customer fiat purchase from merchant acquiring and merchant payout.
- Add KYB/KYC, sanctions, chargeback, refund, regional availability, and consumer-disclosure gates as applicable.
- Enable only after provider approval and an owner-approved test plan.

### Phase 4 — Treasury and payout orchestration
- Add settlement preferences, conversion quotes, payout queue, reconciliation, and human approval.
- Add fiat off-ramp / SEPA only through an eligible regulated provider and verified merchant account.
- Keep automatic movement disabled by default.

## Acceptance criteria

- Existing Base USDC checkout and reconciliation continue unchanged.
- Provider capabilities are explicit, time-stamped, and region-aware.
- EUR/USD are never offered unless the account is eligible for the exact flow.
- Payment asset and settlement asset/network are never conflated.
- Webhooks are authenticated, replay-safe, and idempotent.
- Every successful payment and settlement has auditable evidence and balanced ledger postings.
- Duplicate requests cannot double-charge or double-credit.
- Refunds and payouts require the appropriate authorization.
- No secrets or cardholder data enter the repository.
- Automated tests cover normal and failure paths before live transactions are enabled.

## Current blockers

- NOWPayments merchant API credentials and approved account capabilities are not connected to MIDAD.
- Fiat on-ramp partner eligibility, supported customer regions, fees, limits, KYC/KYB and final settlement behavior must be confirmed for the actual merchant account.
- Fiat off-ramp / SEPA payout support is not established by the current checkout integration.
- Live payment creation, conversion, refunds and payouts are intentionally not enabled by this architecture document.


## Earn-to-Crypto: personal income payout conversion (separate capability)

This is distinct from customer checkout and MIDAD merchant settlement. It serves an individual who earns from third-party platforms (for example, freelance marketplaces, affiliate networks, or direct clients), receives proceeds through a payout method supported by that source account, and then converts personally owned funds into crypto through an eligible provider.

### Non-negotiable fund separation
- Personal earnings belong to the individual beneficiary. They must never be represented as MIDAD merchant revenue, customer purchases, donations, or invoice payments.
- Do not route personal Upwork, PayPal, or bank proceeds through a MIDAD merchant on-ramp unless the provider has explicitly approved that exact use case and the account structure permits it.
- Keep personal-income records and MIDAD business/customer funds in separate ledgers, accounts, provider profiles, and reconciliation scopes.
- MIDAD should orchestrate quotes and user-authorized instructions; it must not custody user fiat, private keys, or crypto unless a separately approved and legally supported custody model is established.

### Location-agnostic routing, jurisdiction-aware eligibility
Physical travel is not a payout-method switch. The router must distinguish:
- physical_location: current country of presence, used only where a provider requires it for access, transaction controls, or local restrictions.
- account_country: country registered and verified with the income platform and payout account.
- tax_residency: user-declared/verified tax-residence context where relevant.
- beneficiary_country and beneficiary_name: verified payout beneficiary details.
- provider_service_region: provider's currently approved service territory for the specific product and flow.

Never infer a change of account country, legal residence, or tax residence from travel, IP address, device locale, or GPS. Never use VPN/location spoofing or mismatched beneficiary details to bypass provider controls. Re-evaluate provider eligibility at transaction time using the actual verified profile and provider rules.

### Earn-to-Crypto flow
Income Platform (e.g. Upwork)
→ Source Payout Adapter (available balance + payout method + evidence)
→ User-owned bank / PayPal / Payoneer / supported wallet
→ Fiat Conversion Orchestrator (eligibility + quote + fees + limits)
→ Approved conversion provider / exchange
→ User-controlled crypto wallet
→ Settlement evidence + personal-income ledger reconciliation

The source platform remains the authority for earnings availability and payout execution. MIDAD does not claim that a platform supports direct crypto payouts unless that exact option is enabled for the user's verified account. If the source only offers bank, PayPal, or Payoneer payout, conversion occurs after funds arrive through an independently eligible provider route.

### Configuration and lifecycle
Support both user-selectable policies:
- IMMEDIATE: request conversion after the source payout has settled and fiat funds are confirmed available.
- BATCH: accumulate settled proceeds to a user-defined threshold or schedule, then request one conversion quote and approval.

Default to MANUAL_APPROVAL. Automatic execution may be enabled only after explicit user opt-in, provider permission for the exact source/use case, successful KYC/KYB and jurisdiction checks, configured quote/fee/slippage limits, and per-transaction and daily limits. Any material change in beneficiary, source, country eligibility, provider, asset, network, quote, or fee requires re-approval.

Suggested separate lifecycle:
SOURCE_EARNED → SOURCE_AVAILABLE → PAYOUT_REQUESTED → FIAT_RECEIVED → CONVERSION_ELIGIBILITY_CHECKED → QUOTED → APPROVAL_PENDING → CONVERSION_PENDING → CONVERTED → WALLET_SETTLED → RECONCILED

Exception states:
SOURCE_HOLD, PAYOUT_FAILED, FIAT_NOT_RECEIVED, PROVIDER_INELIGIBLE, KYC_REQUIRED, JURISDICTION_BLOCKED, QUOTE_EXPIRED, LIMIT_EXCEEDED, CONVERSION_FAILED, SETTLEMENT_UNCONFIRMED, REVIEW_REQUIRED.


### Current code delivered in this PR
The shared module `supabase/functions/_shared/earn-to-crypto.ts` currently provides deterministic policy primitives:
- Normalize only confirmed, received personal-income payouts; calculate net proceeds and preserve source/account/beneficiary/physical-location fields separately.
- Evaluate provider eligibility against verified account country, beneficiary country, optionally physical location, accepted source platform, accepted payout method, source-of-funds acceptance, KYC, and beneficiary verification.
- Support immediate and batch decision modes while always returning `executeConversion: false`; both modes stop at explicit human approval.
- Bind approval to the exact quote, destination wallet, network, amount, fee ceiling, and quote expiry.

Unit scenarios are in `supabase/functions/_shared/earn-to-crypto.test.ts` and are included in the payment-adapter CI workflow. These are policy and simulation primitives, not a connected Upwork API, bank/PayPal/Payoneer connector, live exchange adapter, custody service, or executable conversion endpoint. No live credentials, provider calls, or funds movement are enabled.

### Provider adapter contract additions
A separate IncomePayoutSourceAdapter must expose:
- getAvailablePayoutMethods(verifiedSourceAccount)
- getEarningsAvailability(sourceReference)
- getPayoutStatus(sourcePayoutReference)
- normalizePayoutEvidence(sourceResponse)

A separate PersonalFiatConversionAdapter must expose:
- getEligibility(beneficiaryProfile, sourceOfFunds, physicalLocation)
- quoteConversion(amount, fiatCurrency, cryptoAsset, network, destinationWallet)
- executeApprovedConversion(quoteId, idempotencyKey, approvalReference)
- getConversionStatus(providerReference)
- getSettlementEvidence(providerReference)

These interfaces must not reuse merchant checkout semantics. The conversion provider must explicitly accept the user's source of funds and personal-use/business classification; generic fiat-on-ramp availability is not sufficient evidence.

### Evidence and controls
Record source platform, contract/reference, gross earnings, source fees, net payout, payout method, beneficiary, payout timestamp, fiat receipt evidence, provider eligibility decision, quote timestamp/expiry, exchange rate, all fees, approved destination wallet/network, transaction hash or provider settlement reference, and reconciliation result. Keep sensitive source documents and account identifiers outside source control and restrict access by least privilege.

Acceptance criteria:
- A user travelling between countries can continue only through methods eligible for their verified source account, beneficiary, actual transaction location where relevant, and applicable residency/compliance profile.
- Netherlands and Singapore are separate routing contexts, not mechanisms to rewrite the user's Upwork country or unlock unsupported payout rails.
- Personal proceeds can never be posted to the MIDAD merchant/customer ledger.
- A source payout is not considered received merely because the source platform marks it requested or sent.
- No conversion occurs on an expired quote, changed destination, failed eligibility check, or missing approval.
- Immediate and batch modes are both supported; manual approval is the default.
- All retries are idempotent and uncertain provider outcomes enter reconciliation rather than triggering a duplicate conversion.

## Decision

MIDAD Universal Payment & Crypto Settlement Gateway is a core MIDAD capability. NOWPayments is the first candidate provider adapter, not the owner of MIDAD's payment state, ledger, routing policy, or treasury logic.
