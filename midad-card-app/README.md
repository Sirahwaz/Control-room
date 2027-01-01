# MIDAD Card — standalone customer app

A dedicated customer-facing application surface for MIDAD Card. It is intentionally separate from the legacy MIDAD Control Room navigation, layout, assets and operator workflows.

## Current release

**v0.1 preview — DEMO ONLY**

- Responsive customer dashboard with Overview, Cards, Activity, Security and Settings.
- English / Arabic interface switch with RTL layout.
- EUR prepaid is the first programme shown.
- Credit is presented as a future programme and remains disabled until a verified, active licensed issuer programme exists.
- All displayed account/card/activity values are synthetic UI fixtures.
- The authenticated read-only customer API v1 is deployed in `midad-core`.
- The UI now includes email/password sign-in using the public Supabase publishable key and calls only the read-only customer API after a valid session is established.
- Live sign-in has not yet been verified with a real customer account; no issuer adapter, payment instruction or card-network operation is connected.
- No PAN, CVV, PIN or raw card credentials are collected or rendered.
- The sample card is a visual mock only. No card has been issued and no funds have moved.

## Source-of-truth boundary

The future trusted backend contract uses `midad-core` as the canonical source for card accounts and the card ledger. The browser must never connect with a service-role key or write directly to ledger tables. A server-side customer API must authenticate the user, enforce ownership and expose narrowly scoped read models and commands.

The UI must not participate in the authorization critical path. Card-network authorization and ledger posting remain server-side, atomic and idempotent. Agents may support monitoring, fraud intelligence and reconciliation, but cannot approve or mutate authorization outcomes.

## Separation boundary

This app lives under `midad-card-app/` with its own document, stylesheet and application script. It does not import Control Room bundles or Telegram Mini App assets. It can be moved to a dedicated repository and deployment target without changing the product UI contract. The current source host remains the MIDAD application monorepo; a dedicated GitHub repository/deployment has not yet been provisioned.

## Verification

Run:

```sh
node --test tests/midad-card-ui-contract.test.mjs
```

The CI contract checks standalone separation, demo-only state, disabled credit, absence of raw card credential fields, required navigation and JavaScript syntax.

## Release gates

1. Confirm customer identity/authentication and account ownership contract.
2. Build an authenticated server-side customer API backed by `midad-core`.
3. Add read-only account/card/ledger projections with pagination and consistent errors.
4. Add trusted funding verification and account activation.
5. Connect a licensed issuer sandbox and signed webhook verification.
6. Implement customer commands (freeze, unfreeze, limits, dispute/support) through approved server-side routes only.
7. Complete accessibility, browser E2E, security and mobile runtime verification before deployment.
