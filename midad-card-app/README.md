# MIDAD Card — standalone customer app

A dedicated customer-facing application surface for MIDAD Card. It is intentionally separate from the legacy MIDAD Control Room navigation, layout, assets and operator workflows.

## Current release

**v0.1 preview — DEMO ONLY**

- Responsive customer dashboard with Overview, Cards, Activity, Security and Settings.
- English / Arabic interface switch with RTL layout.
- EUR prepaid is the first programme shown.
- Credit is presented as a future programme and remains disabled until a verified, active licensed issuer programme exists.
- Demo values are synthetic UI fixtures; authenticated sessions use the read-only customer API.
- The authenticated read-only customer API v1 is deployed in `midad-core`.
- The UI includes email/password sign-in using the public Supabase publishable key and calls only the read-only customer API after a valid session is established.
- Live sign-in has not yet been verified with a real customer account; no issuer adapter, payment instruction or card-network operation is connected.
- No PAN, CVV, PIN or raw card credentials are collected or rendered.
- The sample card is a visual mock only. No card has been issued and no funds have moved.

## Source-of-truth boundary

`midad-core` is the canonical source for card accounts and the card ledger. The browser must never connect with a service-role key or write directly to ledger tables. The server-side customer API authenticates the user, enforces ownership and exposes a narrowly scoped read-only snapshot.

The UI must not participate in the authorization critical path. Card-network authorization and ledger posting remain server-side, atomic and idempotent. Agents may support monitoring, fraud intelligence and reconciliation, but cannot approve or mutate authorization outcomes.

## Separation boundary

The standalone frontend now lives in the **Private** GitHub repository [Sirahwaz/MIDAD-Card](https://github.com/Sirahwaz/MIDAD-Card). This monorepo copy is retained for integration and architecture governance checks; it is not the deployment source of the dedicated app. The standalone repository has its own frontend verification workflow. Deployment is still pending.

## Verification

Run the monorepo contract from the Control-room repository:

```sh
node --test tests/midad-card-ui-contract.test.mjs
```

The standalone repository runs:

```sh
node --test tests/customer-app.test.mjs
node --check app.js
```

## Release gates

1. Verify sign-in with a real test customer account and two-user ownership isolation.
2. Configure the dedicated HTTPS origin in Edge Function CORS and Supabase Auth redirect/site URL settings.
3. Add rate limiting and privacy-safe telemetry.
4. Complete accessibility, browser E2E, security and mobile runtime verification before deployment.
5. Connect a licensed issuer sandbox and signed webhook verification only after partner selection and explicit operational approval.
6. Implement customer commands only through approved server-side routes; no direct ledger mutation from the browser.
