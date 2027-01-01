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
- Normalize events into existing payment intent / receipt / reconciliation model.
- Test duplicate, delayed, invalid-signature, underpayment, overpayment, expiry, and provider-timeout cases.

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

## Decision

MIDAD Universal Payment & Crypto Settlement Gateway is a core MIDAD capability. NOWPayments is the first candidate provider adapter, not the owner of MIDAD's payment state, ledger, routing policy, or treasury logic.
