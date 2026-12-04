# MIDAD Hermes Connector — Architecture Contract v1

**Status:** Proposed contract; implementation and deployment are not yet claimed.
**Target:** Public ChatGPT MCP application with private, per-user access to an OnDev Hermes instance.
**Repository:** `Sirahwaz/Control-room`
**Branch:** `feat/midad-hermes-chatgpt-connector`

## 1. Product contract

A ChatGPT user invokes the public MIDAD Connector. The connector authenticates that user, routes an authorized task to the user's paired OnDev Hermes device, and returns Hermes execution evidence to the same user.

The public MCP service must never expose a device's local Hermes API, terminal, files, sessions, or credentials to unauthenticated callers or other users.

## 2. Existing assets to preserve

- OnDev Hermes Gateway already runs locally on the Android device.
- Hermes has a documented local API server interface, but the API server was not enabled in the last observed device check.
- MIDAD Control Room is the canonical control plane and audit owner.
- The existing `mobile/factory/x/continuity-ledger` Worker is now the selected relay foundation after source and contract-test audit. Reuse its `MidadContinuityLedger`, existing task/lease tables, owner-scoped node enrollment, heartbeat, wake outbox, Queue and WebSocket wake path; do not create a parallel Durable Object, task table or Queue for Hermes.
- A source-only `HERMES_TASK` workload has been added to that existing ledger. It requires `hermes-agent-execution` and `hermes-api-loopback`, is isolated from CPU/WebGPU/Browser Run/generic workloads, rejects unbounded or credential-bearing task envelopes, and forces one attempt with `HUMAN_RECONCILIATION` on uncertain outcomes.
- The Continuity Ledger source and tests exist in GitHub but the Worker, Queues and Vault secrets are not yet deployed. Reuse does not imply deployment or live device access.
- Existing browser-agent gateway and task queue remain unchanged and separate. Hermes uses the Continuity Ledger's own relay lane; no browser queue is repurposed.

## 3. Target topology

```
ChatGPT client
   | MCP Streamable HTTP + OAuth 2.1 (resource-bound access token)
   v
MIDAD Public Connector (Cloudflare Worker + workers-oauth-provider v1)
   | verified user subject + owner-scoped operation
   v
Existing MidadContinuityLedger (Durable Object / SQLite / Queue / wake)
   ^ outbound authenticated polling + task lease from Android
   |
OnDev Hermes relay agent
   | loopback only; authenticated local request
   v
Hermes API Server (127.0.0.1)
```

The Android device initiates all network connections. No inbound port forwarding, public tunnel to the phone, or public exposure of `127.0.0.1:8642` is permitted.

## 4. Authentication and pairing

### ChatGPT-facing authentication
- Implement the remote MCP OAuth flow with Cloudflare's maintained `@cloudflare/workers-oauth-provider` v1, using Authorization Code + PKCE, protected-resource metadata, and the RFC 8707 `resource` parameter in both authorization and token exchange.
- The Cloudflare authorization server issues its own short-lived MIDAD MCP access token whose audience is the exact canonical MCP resource. Do not pass a generic Supabase `aud=authenticated` token directly to ChatGPT.
- The Cloudflare OAuth provider requires a real upstream identity/login handler and a real consent screen. No static or demo user identity is permitted. The selected upstream identity provider is not yet approved/configured.
- Supabase `midad-core` remains a candidate upstream MIDAD account store, not the ChatGPT-facing OAuth authorization server. It is currently ACTIVE_HEALTHY but has 0 Auth users; the older `midad-ai` project has an existing email identity but remains a separate account/project and is not silently reused.
- Access tokens are short-lived, resource-bound and scoped to one MIDAD account. Refresh tokens, if issued, are rotated and revocable.
- Every MCP request resolves to a stable user subject from a verified token; caller-supplied user IDs are never trusted. The subject is mapped to the same owner ID used for the paired Continuity Ledger node.
- The MCP endpoint rejects missing, expired, wrong-issuer, wrong-resource, wrong-scope, malformed and unregistered-client tokens.

### Device pairing
- Pairing begins from the authenticated MIDAD owner subject produced by the Cloudflare OAuth login.
- Use the existing Continuity Ledger's admin-protected node-enrollment operation only through the trusted MIDAD Worker; the user ID is derived from the verified token, never supplied by the device.
- The user explicitly confirms device enrollment. A high-entropy one-time device bearer token is returned only to the authenticated pairing flow; the ledger stores only its SHA-256 digest.
- The node's enrolled capabilities are limited to `hermes-agent-execution` and `hermes-api-loopback`; heartbeat cannot elevate capabilities.
- Device identity is bound to the same owner subject; task claims are owner-scoped and require the fresh READY heartbeat.
- Revoke the device through the existing node-revocation operation independently of ChatGPT OAuth sessions.
- A user-facing pairing page must show and allow revocation of paired devices before broad task execution is enabled.

## 5. MCP tool surface — staged rollout

### Stage A: safe diagnostics
- `hermes_device_status`: paired device connectivity, Hermes gateway/API health, version, last heartbeat; no secrets.
- `hermes_capabilities`: allowlisted available Hermes capabilities and tool descriptions.
- `hermes_task_status`: status and bounded output for a task owned by the authenticated user.

### Stage B: task dispatch
- `hermes_run_task`: submit a natural-language task to the paired Hermes agent.
- Tool input includes task text and optional bounded object context. The MCP adapter generates a stable task ID and idempotency key from the initiating request; caller-supplied owner IDs are never used.
- The adapter enqueues only the dedicated `HERMES_TASK` workload through the existing Continuity Ledger with a zero-cost ceiling.
- The ledger requires `hermes-agent-execution` and `hermes-api-loopback`; generic CPU, WebGPU, Browser Run and SINGLE nodes cannot consume these tasks.
- Hermes tasks are forced to one attempt and `HUMAN_RECONCILIATION`. An expired lease becomes `RECONCILIATION_REQUIRED`, never an automatic duplicate execution.
- The relay returns a task ID and explicit state: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `BLOCKED`, or `UNKNOWN`.
- Long-running work is polled through `hermes_task_status`; do not hold an MCP request open indefinitely.
- Output is size-bounded, redacted, and associated with task evidence.

### Explicitly excluded from the public connector
- Arbitrary unauthenticated shell access.
- Access to another user's device, files, tasks, or logs.
- Secret, token, cookie, OTP, recovery-code, wallet-key or service-role-key retrieval.
- Financial transactions, trading, withdrawals, or transfer execution.
- Silent deletion, publication, account-security changes, or other consequential external actions without an explicit approval checkpoint.

## 6. Execution policy

- Hermes remains the execution engine; the connector is a transport and policy boundary, not a second agent runtime.
- The Android agent accepts work only from the authenticated relay and verifies task ownership and envelope integrity.
- Task payloads are treated as untrusted input.
- Enforce per-user rate limits, payload limits, execution deadlines, and output limits.
- Every task records actor, device, task ID, requested capability, timestamps, state transitions, and redacted result metadata.
- Retries use stable idempotency keys; uncertain outcomes become `UNKNOWN`, not automatic duplicate execution.
- High-impact actions require explicit user approval at execution time.
- Device disconnects must not cause tasks to be reassigned to another user's device.

## 7. Data minimization and retention

- Do not persist raw terminal output by default.
- Retain only task metadata and bounded, redacted result summaries unless the user explicitly requests an artifact.
- Never store Hermes API keys or device credentials in source control, ChatGPT messages, browser storage, or plaintext logs.
- Secrets are provisioned through Cloudflare secrets or an approved secret manager, never committed to Git.
- Define retention and deletion behavior before public submission.

## 8. Required verification

### Unit tests
- OAuth token validation and scope enforcement.
- User/device ownership isolation.
- Pairing expiry, one-time redemption, and revocation.
- Task schema validation and payload limits.
- Idempotency and duplicate task handling.
- Output redaction and truncation.
- High-impact action approval gates.
- Fail-closed behavior when the device is offline or authorization is missing.

### Integration tests
- ChatGPT-facing MCP initialize/list-tools/call-tool protocol.
- OAuth authorization and token exchange against the configured issuer.
- Device heartbeat and task relay over an outbound-only connection.
- Local Hermes API authentication and error mapping.
- Cross-user isolation and device revocation.

### Release gates
1. Local tests pass.
2. Worker bundle dry-run passes.
3. No secret scanning findings.
4. OAuth flow is verified with the actual ChatGPT app registration.
5. Device relay is verified on the Android OnDev installation.
6. Five positive and three negative MCP test cases pass.
7. Privacy, terms, support, and demo materials are ready.
8. Production deploy is manually approved; no automatic production deploy from a pull request.

## 9. Current blockers and assumptions

- The exact ChatGPT public-app OAuth registration and submission requirements must be verified against the current developer portal before implementation is coupled to an assumed flow.
- A Cloudflare account, deployment token, and workers.dev or custom domain availability must be confirmed before production deployment. Existing repository workflows reference Cloudflare secrets, but this contract does not assume that those secrets are present or authorized for this new Worker.
- The OnDev Hermes API server is not currently responding on the last tested local endpoint. It must be enabled only after the relay and consumer path are implemented and tested.
- No current chat tool has direct access to the Android OnDev process. Device-side pairing and local agent installation will require a one-time user-authorized action unless a verified existing device-management channel becomes available.

## 10. Delivery sequence

1. Confirm this contract and preserve existing MIDAD services.
2. Implement and test the MCP server's pure protocol/auth/policy layer.
3. Add isolated relay coordination and device pairing.
4. Add the Android outbound Hermes adapter with loopback-only API access.
5. Verify the complete round trip using a harmless diagnostic task.
6. Prepare public app submission assets and request review.
7. Deploy production only after explicit release approval.

No production secrets, Supabase migrations, paid services, DNS changes, device settings, or production deployments are changed by this contract.
