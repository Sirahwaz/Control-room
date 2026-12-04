# MIDAD Hermes ↔ ChatGPT Connector

Security-first connector for a publicly reviewed ChatGPT app that reaches the owner's privately paired OnDev Hermes runtime on Android.

## Approved design

- **Identity source:** Supabase `midad-core` project `btkxsrqjgriaafzsacei`, selected by the owner.
- **ChatGPT-facing OAuth issuer:** Cloudflare `@cloudflare/workers-oauth-provider@1.4.0`, not Supabase's native OAuth server.
- **MCP endpoint:** Cloudflare Resource Worker secured by `OAuthResourceServer`.
- **OAuth standards:** MCP 2026-07-28, OAuth 2.1, PKCE S256, CIMD, RFC 8707 resource indicators/audience binding, RFC 9728 protected-resource metadata, RFC 8414 discovery.
- **Task plane:** existing MIDAD Continuity Ledger and its current HERMES_TASK workload.
- **Phone:** outbound Android relay adapter calling Hermes API at `127.0.0.1` only.

Cloudflare's OAuth Provider handles standards-compliant MCP resource tokens. The authorization UI authenticates the user against Supabase Auth and maps the verified Supabase `sub` to a Cloudflare grant. Never forward a Supabase bearer token to the MCP endpoint.

## Why this OAuth split is required

OpenAI requires the authorization server to preserve the `resource` parameter through authorization and token exchange and bind it to the access-token audience. Cloudflare's maintained OAuth Provider implements resource indicators, audience validation, PKCE, CIMD and current MCP authorization discovery. Supabase's native OAuth documentation does not document the required `resource` echo semantics, so it must not be assumed compatible as the direct ChatGPT token issuer.

## ChatGPT distribution constraint

Private custom MCP connections and full MCP are currently for Business and Enterprise/Edu on ChatGPT web. Pro custom MCP support is read/fetch only, and custom MCP connections are not supported on mobile. This repository therefore targets a public reviewed plugin/app directory listing. Submission requires an eligible publisher identity and `api.apps.write`, public HTTPS endpoint, app package and review materials. Directory publication does not guarantee availability on every plan, region or client surface. Verify Free + Android support after approval and publication.

## Existing implementation

- `policy.mjs`: bounded task validation, state validation, ownership checks and output secret redaction.
- `relay-protocol.mjs`: strict heartbeat, relay-task, idempotency, freshness, ownership and result normalization.
- `supabase-oauth.mjs`: Supabase discovery/JWKS URL helpers, protected-resource metadata and RS256/ES256 JWT signature/claim verification primitives.
- Node built-in policy/protocol tests.

These are tested primitives, not a live connector.

## Verified blockers

The selected Supabase project is `ACTIVE_HEALTHY`, but read-only inventory showed zero `auth.users` and zero `auth.identities`. First-user onboarding and upstream authentication are not set up.

The repository does not yet contain the Cloudflare OAuth Authorization Worker, MCP Resource Worker, login/consent UI, Supabase identity adapter, `OAUTH_KV` binding, deployed Worker routes, production MCP endpoint or Android outbound relay adapter. No device pairing or real ChatGPT→Hermes task has succeeded.

The Continuity Ledger and HERMES_TASK work remain on the existing architecture; source and CI dry-runs are not proof of production deployment.

## Mandatory security boundaries

1. Use Cloudflare OAuth Provider tokens bound to one exact MCP resource. Do not use raw Supabase session tokens as MCP bearer tokens.
2. Authenticate the user with Supabase; bind only the verified JWT subject to the Cloudflare grant.
3. Require explicit client + resource + scope consent, CSRF protection and safe HTML rendering.
4. Verify OAuth token issuer, signature, audience, expiry, client, owner, device, freshness and scope on every protected operation.
5. Use CIMD when supported; use DCR only as an explicit compatibility fallback with registration controls.
6. Keep Hermes API loopback-only. Android initiates outbound connections.
7. Reuse existing Continuity Ledger tables, DO, Queue, Vault and wake path; do not make a parallel relay.
8. Keep tasks bounded, zero-cost, one-attempt with reconciliation on ambiguity, redacted output and explicit approval for high-impact actions.
9. No paid resources, production secrets, Supabase migrations, phone configuration, or production deployments without explicit approval.

## Next implementation stages

1. Cloudflare OAuth Worker v1.4.0 + Supabase sign-in/identity mapping.
2. Cloudflare MCP Resource Worker over existing Continuity Ledger.
3. OAuth/PKCE/CIMD/resource-audience conformance tests.
4. Android outbound adapter + authenticated pairing.
5. Harmless end-to-end task round-trip.
6. Public plugin package, publisher verification, OpenAI review, publication, then Free/Android availability verification.

No production resources were created or changed by this PR update.
