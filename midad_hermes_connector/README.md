# MIDAD Hermes ↔ ChatGPT Connector

Security-first connector for a publicly reviewed ChatGPT app that reaches the owner's privately paired OnDev Hermes runtime on Android.

## Architecture

- **Identity source:** Supabase `midad-core` project `btkxsrqjgriaafzsacei`.
- **ChatGPT-facing OAuth issuer:** Cloudflare Worker using `@cloudflare/workers-oauth-provider`.
- **MCP endpoint:** Cloudflare Resource Worker secured by OAuth resource-server validation.
- **Task plane:** existing MIDAD Continuity Ledger and its `HERMES_TASK` workload.
- **Phone:** outbound Android relay adapter calling Hermes API at `127.0.0.1:8642` only.

Cloudflare OAuth Provider issues resource-bound MCP tokens. The authorization UI authenticates users against Supabase Auth and maps the verified Supabase subject to a Cloudflare grant. Never forward a Supabase bearer token to the MCP endpoint.

## ChatGPT distribution constraints

Private custom MCP connections with full MCP support are limited by ChatGPT plan and client surface. Pro custom MCP support is read/fetch only; custom MCP connection setup is not supported on mobile. The public reviewed app directory is the intended distribution path, but publication does not guarantee availability on every plan, region or client. Verify actual Free + Android availability only after approval and publication.

## Implemented components

- `policy.mjs`: bounded task validation, state validation, ownership checks and output secret redaction.
- `relay-protocol.mjs`: strict heartbeat, relay-task, idempotency, freshness, ownership and result normalization.
- `supabase-oauth.mjs`: Supabase discovery/JWKS helpers and JWT verification primitives.
- `cloudflare/index.mjs`: OAuth Authorization Server + MCP Resource Worker, Supabase sign-in/sign-up and consent UI, resource-bound MCP token validation, owner-bound device/task status and task submission tools.
- `cloudflare/shared/contracts.mjs`: verified-owner binding, bounded task envelope, scope checks and JSON-RPC validation.
- `cloudflare/tool-definitions.mjs`: MCP tool definitions and safety annotations.
- `cloudflare/wrangler.jsonc`: Worker entrypoint, OAuth KV binding and Continuity Ledger service binding.
- `mobile/factory/x/continuity-ledger/hermes-internal.mjs`: owner-scoped internal Hermes node status and enrollment contracts.
- `mobile/factory/x/continuity-ledger/worker.mjs`: authenticated internal Hermes node enrollment route; node bearer tokens are stored as hashes.
- `device/relay.mjs`: Node.js device relay that keeps Hermes bound to loopback, heartbeats, claims only `HERMES_TASK`, renews leases and returns bounded results.
- Tests cover policy, protocol, relay contracts, MCP tool definitions and related shared contracts.

## Current verified deployment state

The following states reflect deployment and runtime evidence available on 2026-12-05. They are not a claim that the complete ChatGPT-to-Hermes workflow has been proven.

| Component | State | Evidence / boundary |
|---|---|---|
| Connector Worker | **DEPLOYED** | Cloudflare deployment workflow run [#5](https://github.com/Sirahwaz/Control-room/actions/runs/47502800448) succeeded, including Worker secrets setup and OAuth/MCP metadata HTTP checks. |
| Continuity Ledger Worker | **DEPLOYED / HEALTHY** | Workflow run [#204](https://github.com/Sirahwaz/Control-room/actions/runs/47506853548) completed deployment, queue/DO setup, secrets configuration and health check HTTP 200 (schema 2). |
| Android node enrollment | **VERIFIED** | Node `06f30fb6-ce99-4c18-a464-18c40ac36ba8` enrolled; token stored locally with file permission 0600. |
| Hermes local API | **VERIFIED** | Local API at `127.0.0.1:8642` returned HTTP 200 with Bearer authentication. |
| Android relay source | **VERIFIED** | Installed relay source blob matches repository source; relay environment file permission 0600. |
| Relay to Continuity connection | **CONNECTED** | Runtime reported: `MIDAD Hermes relay connected` for the enrolled node. This proves connection establishment, not task execution. |
| CI for MCP tool metadata | **PASSED** | PR #388 merged; deploy, policy, verify and contract checks all succeeded. |
| OAuth interactive browser flow | **PENDING** | Not yet proven end-to-end with a real authorization-code + PKCE exchange. |
| MCP client connection and tool scan | **PENDING** | Not yet completed in the OpenAI submission portal. |
| ChatGPT → queued task → Hermes execution → result retrieval | **PENDING** | No complete harmless-task round-trip has been evidenced yet. |
| GitHub Actions dispatch wake path | **NOT CONFIGURED** | Continuity deployment logs reported GitHub App dispatch is not configured; queue/pull-claim path remains the configured dispatch path. |

## MCP tools

- `hermes_device_status`: read device state.
- `hermes_task_status`: read task status and available result.
- `hermes_run_task`: enqueue a bounded task (maximum 4,000 characters); returns a task identifier and queued state. Enqueue success is not execution success. High-impact or irreversible work remains subject to device-side approval.

The tools carry MCP safety annotations. Read operations are marked read-only; task submission is marked non-read-only and non-destructive because it enqueues work rather than directly performing a destructive action.

## Security boundaries

1. Bind OAuth access tokens to the exact MCP resource and validate issuer, audience, expiry, client, owner and scope.
2. Authenticate users with Supabase; bind only the verified JWT subject to the Cloudflare grant.
3. Keep Hermes API loopback-only. Android initiates outbound connections.
4. Store device bearer tokens and runtime secrets locally with restrictive file permissions; never commit or print secrets.
5. Keep tasks bounded, enforce ownership and idempotency, redact sensitive output, and require explicit approval for high-impact or irreversible actions.
6. Reuse the existing Continuity Ledger, Durable Object, Queue, Vault and wake path; do not create a parallel task plane.
7. Do not incur paid resources or alter production secrets, Supabase settings, phone settings or deployments without explicit authorization.

## Public submission readiness

The code foundation and Cloudflare deployments exist, but the public app package is not yet ready for submission.

Still required:
- Verified publisher identity in OpenAI Platform (individual or business). The public brand name `MIDAD AI` is not itself proof of publisher identity.
- Publicly accessible website, support, privacy-policy and terms-of-service pages with content that matches implemented behavior.
- Listing metadata and actual icon assets.
- Five positive and three negative review cases based on the real tools.
- A real, accessible demo recording of the running app.
- Dedicated reviewer access if authentication is required.
- OpenAI portal connection, domain verification, tool scan and review attestations.

Privacy commitments supplied by the owner: task data is sent to the MIDAD server and paired Hermes device; data is retained only as needed for execution and status retrieval; data is not sold or used for advertising; users may request deletion. These are owner-approved intended commitments, not proof that a complete deletion workflow or a defined retention period is implemented. Do not publish a specific retention period or claim deletion is technically implemented until verified.

No in-app purchase or payment flow was found in the audited MCP implementation.

## Historical activation and deployment notes

The deployment workflows are maintained in `.github/workflows/midad-hermes-cloudflare-deploy.yml` and `.github/workflows/midad-continuity-cloudflare-deploy.yml`. Production deployment evidence is recorded above. Do not repeat initial provisioning steps unless a new failure or configuration change requires them.

For the next technical milestone, verify a harmless task from the MCP endpoint through the Continuity Ledger to the connected Android relay, then confirm Hermes execution and result retrieval. Separately, complete the OAuth browser flow before attempting the OpenAI portal connection.
