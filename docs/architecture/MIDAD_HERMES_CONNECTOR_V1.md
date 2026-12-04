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
- Existing Cloudflare Worker patterns and the Continuity Ledger/Vault code are reference implementations only; this connector must not reuse their production namespaces, Durable Objects, queues, or secrets without an explicit compatibility review.
- Existing browser-agent gateway and task queue remain separate; this connector does not create a competing browser queue.

## 3. Target topology

```
ChatGPT client
   | MCP Streamable HTTP + OAuth 2.1
   v
MIDAD Public Connector (stateless Cloudflare Worker)
   | authenticated, user-scoped task envelope
   v
Per-user relay/session coordinator (isolated Durable Object or equivalent)
   ^ outbound authenticated polling/stream from Android
   |
OnDev device agent
   | loopback only; authenticated local request
   v
Hermes API Server (127.0.0.1)
```

The Android device initiates all network connections. No inbound port forwarding, public tunnel to the phone, or public exposure of `127.0.0.1:8642` is permitted.

## 4. Authentication and pairing

### ChatGPT-facing authentication
- Implement the OAuth flow required by the ChatGPT public MCP app submission.
- Use authorization code flow with PKCE where supported/required by the platform contract.
- Access tokens are short-lived, audience-bound, and scoped to one MIDAD account.
- Refresh tokens, if issued, are rotated and revocable.
- Every MCP request resolves to a stable internal user subject; caller-supplied user IDs are never trusted.
- The MCP endpoint rejects missing, expired, wrong-audience, or wrong-scope tokens.

### Device pairing
- Pairing begins from an authenticated MIDAD account.
- Generate a high-entropy, short-lived, single-use pairing code.
- Pairing code is redeemed by the Android device agent and then invalidated.
- Store only a salted hash of device credentials at rest; never log the code or credential.
- Device identity is bound to the owning MIDAD user.
- Revoke device access independently of ChatGPT OAuth sessions.
- A user may inspect and revoke paired devices.

## 5. MCP tool surface — staged rollout

### Stage A: safe diagnostics
- `hermes_device_status`: paired device connectivity, Hermes gateway/API health, version, last heartbeat; no secrets.
- `hermes_capabilities`: allowlisted available Hermes capabilities and tool descriptions.
- `hermes_task_status`: status and bounded output for a task owned by the authenticated user.

### Stage B: task dispatch
- `hermes_run_task`: submit a natural-language task to the paired Hermes agent.
- Tool input includes task text, optional bounded context, and an idempotency key.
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
