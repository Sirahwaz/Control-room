# MIDAD Hermes Connector — Architecture Contract v1

**Status:** Approved architecture; implementation remains source-only and release-blocked.
**Identity source selected by owner:** Supabase project `midad-core` (`btkxsrqjgriaafzsacei`, `eu-central-1`).
**Target:** ChatGPT MCP application connected to the owner's privately paired OnDev Hermes instance.

## 1. Product contract

A ChatGPT user authorizes the MIDAD Connector, pairs their own OnDev Hermes device, submits a bounded natural-language task, and receives its task state and redacted execution evidence. Each user can access only their own enrolled device and tasks.

The connector must not expose the Android loopback API, terminal, files, sessions, or credentials to unauthenticated callers or other users.

## 2. Existing assets to preserve

- OnDev Hermes Gateway runs locally on Android. Its API server was not responding on the last verified loopback check.
- MIDAD Control Room remains the canonical control plane and audit owner.
- Reuse the existing `mobile/factory/x/continuity-ledger` Worker, `MidadContinuityLedger`, SQLite task/lease tables, owner-scoped node enrollment, heartbeat, wake outbox, Queue and WebSocket wake path.
- The dedicated `HERMES_TASK` workload already exists in source and contract tests. It requires both `hermes-agent-execution` and `hermes-api-loopback`, is isolated from CPU/WebGPU/Browser Run/generic nodes, validates bounded task payloads, and uses one attempt with `HUMAN_RECONCILIATION` for uncertain outcomes.
- The Continuity Ledger Worker, Queues and Vault secrets are not deployed. Source code is not live device connectivity.
- Existing browser-agent gateway and queue remain unchanged. Do not build a parallel task database, Durable Object, Queue or second agent runtime.

## 3. Selected topology

```
ChatGPT client
   | MCP Streamable HTTP + OAuth 2.1
   | protected-resource metadata / resource-bound access token
   v
MIDAD MCP Resource Server (Cloudflare Worker)
   | verify Supabase JWT signature, issuer, audience, expiry and client_id
   | derive owner exclusively from verified sub
   v
Existing MidadContinuityLedger (Durable Object / SQLite / Queue / wake)
   ^ authenticated outbound polling + task lease
   |
OnDev Hermes relay agent (Android)
   | loopback-only authenticated API call
   v
Hermes API Server (127.0.0.1)
 
Supabase midad-core Auth
   | native OAuth 2.1 Authorization Code + PKCE, DCR, JWKS
   +---- login and explicit user consent UI
```

Supabase Auth is the selected OAuth Authorization Server. Cloudflare hosts the MCP resource server and relay boundary; a second Cloudflare OAuth authorization server is not part of this design. The phone initiates outbound connections only. No public tunnel or inbound port forwarding to Android is permitted.

## 4. Authentication and identity

### Canonical identity source

The owner approved Supabase project `btkxsrqjgriaafzsacei` (`midad-core`) as the canonical MIDAD identity source. The project is `ACTIVE_HEALTHY`; the verified inventory contained zero rows in `auth.users` and `auth.identities`. Existing migrations and Edge Functions were inspected; existing functions remain unchanged. The older `midad-ai` project is a separate identity domain and must not be silently reused.

### ChatGPT OAuth

Use Supabase Auth's native OAuth 2.1 authorization server, not a second OAuth broker:

- Discovery: `https://btkxsrqjgriaafzsacei.supabase.co/.well-known/oauth-authorization-server/auth/v1`
- Authorization/token endpoints and JWKS are discovered from that metadata. The expected JWKS URL is `https://btkxsrqjgriaafzsacei.supabase.co/auth/v1/.well-known/jwks.json`.
- Require Authorization Code + PKCE S256. Dynamic Client Registration is optional and must be enabled only with explicit user consent and a visible client/redirect URI consent page.
- Use asymmetric RS256 or ES256 signing. Do not export or share the Supabase JWT signing secret.
- Supabase OAuth Server is documented as Beta and currently free during its Beta period. This does not imply the hosting, worker or other services are already configured.
- Supabase's documented default OAuth access token uses `aud=authenticated`; OAuth tokens have a signed `client_id`. The current connector verifier intentionally requires the exact configured MCP resource audience, so a Custom Access Token Hook must set that audience only for authorized OAuth clients while leaving ordinary sessions unchanged. Verify the resulting JWT in a live token exchange before enabling task tools.
- Supabase currently documents only standard OAuth scopes (`openid`, `email`, `profile`, `phone`), not application-specific scopes. OAuth access tokens retain normal authenticated-user permissions. Therefore the MCP tool surface must remain narrow, must not become a general Supabase SQL/API proxy, and must enforce owner/device/task authorization independently.
- Verify ChatGPT's `resource` parameter behavior against the actual Supabase discovery and authorization endpoints. A successful JWT unit test is not proof of an interoperable ChatGPT OAuth handshake.

### Consent and user bootstrap

Supabase requires a real authorization UI at the configured Site URL + authorization path. The page must authenticate the user, call `getAuthorizationDetails`, show client identity, redirect URI and requested scopes, and require an explicit approve/deny decision. A real login method must be enabled. Because the selected project currently has no Auth users, the owner must complete first-user registration through the approved MIDAD login flow; no user or password is fabricated by automation.

### Resource-server verification

The MCP Worker must reject missing, expired, malformed, wrong-issuer, wrong-audience, wrong-signature, unsupported-algorithm, missing-client-id and unauthorized-client tokens. Verify against the project's JWKS with bounded caching and fail closed on key/issuer errors. Owner identity is the verified JWT `sub`; never accept an owner ID supplied in a tool argument. The existing `supabase-oauth.mjs` module provides tested RS256/ES256 signature and claim-verification primitives, not a complete server.

## 5. Device pairing

- Pair only after a verified Supabase subject is established.
- Use the existing Continuity Ledger owner-protected node-enrollment operation through the trusted MIDAD Worker.
- The user explicitly confirms enrollment. Issue a one-time high-entropy device bearer; persist only its SHA-256 digest.
- Enrolled capabilities are exactly `hermes-agent-execution` and `hermes-api-loopback`; heartbeat cannot elevate capabilities.
- Bind node and tasks to the same verified owner subject. Require a fresh READY heartbeat and the exact capability pair.
- Provide device status and independent revocation before enabling task dispatch.
- The Android adapter uses the loopback Hermes API only. No inbound access to the phone.

## 6. MCP tool surface — staged

Stage A, after OAuth and pairing are verified:
- `hermes_device_status`: paired-device connectivity, Hermes gateway/API health, version and last heartbeat; no secrets.
- `hermes_capabilities`: allowlisted capabilities only.
- `hermes_task_status`: status and bounded output for a task owned by the authenticated user.

Stage B, after the Android adapter round-trip passes:
- `hermes_run_task`: enqueue a bounded natural-language task with an optional bounded JSON context.
- `hermes_task_status`: poll the durable state; never hold an MCP request open indefinitely.

No arbitrary public shell, cross-user access, credential retrieval, wallet keys, financial transactions, trading, withdrawals, silent deletion/publication, or consequential security/account changes. High-impact actions require approval at execution time.

## 7. Execution, reliability and data policy

- Hermes is the execution engine; MCP is a transport/policy adapter.
- Use only the dedicated `HERMES_TASK` workload with a zero-cost ceiling.
- One attempt only. Expired leases or ambiguous outcomes become `RECONCILIATION_REQUIRED`, never an automatic duplicate.
- Bound request/output sizes, execution deadlines and per-user rates. Redact secrets before returning results.
- Persist task metadata and redacted summaries only; do not persist raw terminal output by default.
- Record actor, owner, device, task ID, capability, timestamps and redacted state transitions.
- Treat task content and device output as untrusted. Enforce idempotency and fail closed on authorization/heartbeat failures.

## 8. Required verification and release gates

1. Supabase OAuth 2.1 is enabled and discovery metadata is valid.
2. First owner identity is registered and can authenticate.
3. Consent/login UI is live at the configured Site URL and authorization path.
4. Custom Access Token Hook issues the exact MCP audience for authorized OAuth clients; ordinary sessions remain unchanged.
5. Live ChatGPT authorization, PKCE token exchange, resource metadata and JWKS verification succeed.
6. MCP initialize/list-tools/call-tool protocol tests pass, including expired token, wrong audience, wrong client, cross-owner and no-device cases.
7. Existing Continuity Ledger deployment is verified, not assumed.
8. Android outbound relay is installed/paired and a harmless task completes with evidence.
9. Privacy/support/demo requirements and public app submission are prepared; app-directory acceptance and plan availability are separately verified.
10. Production deploy requires a separate explicit release approval. No PR workflow may silently deploy production.

## 9. Current verified state and blockers

**VERIFIED**
- Canonical identity project selected and inspected: `btkxsrqjgriaafzsacei`, `ACTIVE_HEALTHY`.
- Auth inventory: zero users and zero identities.
- Four existing migrations and two existing Edge Functions inventoried; no existing Edge Function was modified.
- Supabase documentation supports native OAuth 2.1 with PKCE, dynamic client registration, JWKS and an explicit consent UI. OAuth Server is Beta and free during Beta.
- Connector unit tests and the prior CI contracts pass on the PR head recorded in GitHub Actions.

**PENDING / BLOCKED**
- OAuth Server activation, signing-key algorithm, DCR policy, Site URL, authorization path and redirect configuration are not verified; available Supabase tools do not expose these dashboard Auth settings.
- No Auth user exists yet. The owner's first identity must be created through the approved login UI.
- No consent/login UI, resource-server Worker, custom access-token hook, registered/approved ChatGPT OAuth client or live ChatGPT handshake exists.
- Resource-parameter compatibility with Supabase must be proven, not inferred from documentation alone.
- Continuity Worker/Queues/Vault are source-only and undeployed.
- No Android Hermes consumer, active pairing, local API key, or live device connection exists. The last device-side health check showed the API server was not listening on loopback.
- No current chat tool has direct access to the Android OnDev process.

No production secrets, Supabase migrations, Cloudflare resources, DNS, billing settings, device settings, or production deployments are changed by this PR.

## 10. Delivery sequence

1. Complete Supabase Auth control-plane setup and create the first owner identity.
2. Implement the login/consent UI and token hook; verify the exact JWT claims.
3. Implement and test the Cloudflare MCP resource server over the existing Continuity Ledger.
4. Implement the Android outbound Hermes adapter and one-time pairing.
5. Run the harmless end-to-end ChatGPT → MCP → Continuity Ledger → Android Hermes → evidence round-trip.
6. Complete security, privacy and app-directory readiness checks.
7. Deploy production only after a separate explicit approval.

No production secrets or service resources are required to develop and test the pure protocol modules. No production deployment is claimed by this contract.
