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

Deployment evidence (2026-12-18): [connector deploy run #33](https://github.com/Sirahwaz/Control-room/actions/runs/50356534448) completed successfully on `main`. Its job installed pinned dependencies, ran connector and relay tests, validated the Worker bundle, published the OAuth/MCP Worker, set runtime secrets without printing their values, and verified both public OAuth metadata endpoints returned HTTP 200. This proves deployment and metadata availability only; it does not prove a completed browser authorization, PKCE token exchange, refresh/revocation, authenticated tool call, device pairing, or ChatGPT-to-Hermes task round-trip.

## Verified blockers

The selected Supabase project is `ACTIVE_HEALTHY`, but read-only inventory showed zero `auth.users` and zero `auth.identities`. First-user onboarding and upstream authentication are not set up.

The Cloudflare OAuth/MCP Worker, sign-in/consent UI and Supabase Auth adapter exist in source and the Worker has been deployed. `cloudflare/wrangler.jsonc` declares the existing `OAUTH_KV` namespace binding and the `CONTINUITY_LEDGER` service binding. Connector deploy run #33 succeeded; the workflow also verified both public OAuth metadata endpoints returned HTTP 200. Do not create a duplicate KV namespace or repeat deployment just because older notes said these were absent. Remaining blockers are live Supabase sign-in/consent validation, OAuth code/PKCE and token exchange/refresh/revocation tests, authenticated MCP tool invocation, and Android device pairing. Deployment and metadata responses do not prove a live Hermes task.

Continuity deployment evidence (2026-12-18): [Ledger deploy run #208](https://github.com/Sirahwaz/Control-room/actions/runs/50358743952) completed successfully. Its job created the configured Queues idempotently, deployed the Worker with Durable Object and Queue bindings, set Worker secrets without printing values, and verified the public Worker health endpoint. The connector configuration points to this Worker through the `CONTINUITY_LEDGER` service binding. The Node.js device relay source exists, but this deployment evidence does not establish that it is currently running on the phone, paired to the owner, or completing tasks. Authenticated device pairing and a harmless end-to-end task remain unverified.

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

1. Verify the already-declared `OAUTH_KV` and `CONTINUITY_LEDGER` bindings and confirm current Cloudflare usage/limits; do not provision duplicate resources. Runtime secrets were installed by connector deploy run #33 and must remain server-side.
2. Complete live Supabase sign-in/consent and OAuth authorization-code + PKCE exchange, refresh rotation, revocation, resource-audience and scope enforcement tests against the deployed Worker.
3. Recheck the current `midad-core` Auth user/identity state read-only, then validate owner identity mapping through the real sign-in flow; do not rely on an old inventory snapshot.
4. Complete one-time owner-approved device pairing and provision the node token to the relay without exposing it in chat; install/start `device/relay.mjs` in the authorized Android/Linux environment and keep Hermes API bound to `127.0.0.1` only.
5. Verify a harmless read-only task from the authenticated MCP client to the paired Hermes runtime and back, including ownership denial, timeout and reconciliation behavior. Do not submit a write/production task as a smoke test.
6. Package the public app, verify publisher eligibility and `api.apps.write`, submit for review, then verify Free/Android availability after approval.

No Cloudflare resource, production secret, Supabase setting, phone setting or production deployment was changed by this PR update.
