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
- `supabase-oauth.mjs`: Supabase discovery/JWKS URL helpers, protected-resource metadata and RS256/ES256 JWT signature/claim verification primitives, including a separate Supabase user-session verifier.
- `cloudflare/index.mjs`: Cloudflare OAuth Authorization Server + MCP Resource Worker source, Supabase sign-in/sign-up and consent UI, resource-bound MCP token validation, owner-bound device/task status and task submission tools.
- `cloudflare/shared/contracts.mjs`: verified-owner binding, bounded task envelope, scope checks and JSON-RPC validation.
- `cloudflare/wrangler.jsonc`: Worker entrypoint and existing Continuity Ledger service binding.
- `mobile/factory/x/continuity-ledger/hermes-internal.mjs`: owner-scoped internal Hermes node status and enrollment contracts.
- `mobile/factory/x/continuity-ledger/worker.mjs`: authenticated internal Hermes node enrollment route; one-time node bearer token is returned only to the authenticated connector caller and stored only as a hash.
- `device/relay.mjs`: Node.js device relay that keeps Hermes bound to `127.0.0.1:8642`, heartbeats and claims only `HERMES_TASK`, renews leases during execution, and returns bounded results.
- Relay execution is fail-closed: without `MIDAD_RELAY_APPROVED_TASK_ID` it sends heartbeats only; with that variable it makes one claim scoped to that exact task UUID and never polls the general queue.
- `device-relay.test.mjs`: relay configuration, loopback and task-result contract tests.
- Node built-in policy/protocol/relay tests and a Wrangler bundle dry-run.

The Worker source and bundle are validated; the OAuth browser flow and real MCP token exchange have not yet been integration-tested against a deployed Cloudflare Worker.

## Verified blockers

The selected Supabase project is `ACTIVE_HEALTHY`, but read-only inventory showed zero `auth.users` and zero `auth.identities`. First-user onboarding and upstream authentication are not set up.

The Cloudflare OAuth Authorization Worker, MCP Resource Worker, login/consent UI and Supabase Auth adapter now exist in source. Remaining blockers: provision a Cloudflare KV namespace and bind it as `OAUTH_KV`; configure Worker runtime variables/secrets and deploy; integration-test OAuth/PKCE/token exchange; implement the Android outbound relay adapter and authenticated pairing. No production MCP endpoint, device pairing or real ChatGPT→Hermes task has succeeded.

The Continuity Ledger and HERMES_TASK work remain on the existing architecture. The device relay client source now exists, but it is not installed or running on the phone. The pairing UI/short-lived device claim flow, runtime secret provisioning, Worker deployment and live task round-trip are still not complete. Source and CI dry-runs are not proof of production deployment.

## Isolated bearer-authenticated write endpoint

The existing `/mcp` endpoint remains OAuth-protected and retains its current read/write scope model. A separate `/mcp-write` route is available for MCP clients that support a configured Bearer token but do not support OAuth scope step-up.

- The write endpoint exposes only `hermes_run_task`; it does not expose device or task status reads.
- It requires Cloudflare Worker secrets `MIDAD_HERMES_WRITE_TOKEN` (32–512 characters) and `MIDAD_HERMES_WRITE_OWNER_ID` (the verified owner's Supabase Auth UUID).
- The owner UUID is fixed in Worker configuration and is never accepted from tool arguments.
- Missing configuration fails closed with HTTP 503; an invalid or missing Bearer token returns HTTP 401.
- Task creation reuses the existing Continuity Ledger enqueue route. The Android relay still claims only the exact `MIDAD_RELAY_APPROVED_TASK_ID`; without that approval it remains heartbeat-only.
- Add both values to the `midad-cloudflare-production` GitHub Environment secrets before running the production deploy workflow. Never commit or paste the Bearer token into chat or source control.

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

## Remaining activation stages

1. Create a Cloudflare KV namespace and bind `OAUTH_KV`; configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `MIDAD_OAUTH_ISSUER`, `MIDAD_MCP_RESOURCE` and the separate `MIDAD_HERMES_INTERNAL_KEY` without committing secrets.
2. Deploy the OAuth/MCP Worker and verify health, protected-resource metadata, authorization-code + PKCE exchange, refresh and audience-bound MCP access tokens.
3. Create the first MIDAD Supabase Auth user and complete owner consent.
4. Complete one-time owner-approved device pairing and provision the node token to the relay without exposing it in chat; install/start `device/relay.mjs` on the Android Debian environment and keep the Hermes API on `127.0.0.1` only.
5. Verify a harmless task from ChatGPT to the paired Hermes runtime and back, including timeout/reconciliation behavior.
6. Package the public app, verify publisher eligibility and `api.apps.write`, submit for review, then verify Free/Android availability after approval.

No Cloudflare resource, production secret, Supabase setting, phone setting or production deployment was changed by this PR update.
