# MIDAD Hermes ↔ ChatGPT Connector — Architecture Contract v1

**State:** Verified protocol foundation; production integration blocked by identity, hosting, publication and device gates.
**Owner-approved identity project:** Supabase `midad-core` (`btkxsrqjgriaafzsacei`, `eu-central-1`).
**OAuth implementation:** `@cloudflare/workers-oauth-provider` v1.4.0 (OAuth authorization server and token issuer).
**MCP distribution target:** Public ChatGPT Plugin Directory / Apps Directory review, not a private custom MCP connection.

## 1. Product outcome

From ChatGPT, the user invokes a MIDAD app, submits a natural-language task, and receives verified status and redacted results from the user's privately paired OnDev Hermes instance running on Android. ChatGPT is the supervisory interaction surface; Hermes is the user's execution runtime.

The Android device is never exposed through an inbound public port. Its agent connects outbound to MIDAD and calls Hermes API only over loopback. No Remote Desktop, Accessibility or hermes-android GUI driver is required for this architecture.

## 2. Confirmed platform constraint — distribution matters

The account in this conversation is ChatGPT Free and the client is Android. OpenAI's current documentation states:
- Private custom MCP connections and full MCP are for Business and Enterprise/Edu on ChatGPT web; Pro custom MCP is limited to read/fetch. Custom MCP connections are not supported on mobile.
- Consequently, a private custom MCP connection is not a viable route for this current account. The implementation target is a **publicly reviewed plugin/app with a remote MCP endpoint**.
- Public directory submission requires a stable public HTTPS MCP endpoint, individual or business publisher verification, `api.apps.write` permission, a plugin package, listing/privacy/review materials and OpenAI review. Approval and publication are not automatic. Public app availability still depends on plan, region, account and client surface; mobile/Free invocation must be confirmed after publication.
- OpenAI's submission documentation says projects configured with EU data residency cannot submit MCP plugins for review. This relates to the OpenAI platform project/organization's data-residency selection; it must not be confused with the Supabase project's `eu-central-1` region.

Do not build around a private-only custom connector and then discover it cannot be connected from this account or mobile app.

## 3. Selected identity and OAuth topology

Supabase remains the canonical MIDAD user identity system. It is **not** the ChatGPT-facing OAuth token issuer in this design.

```
ChatGPT (public directory app)
        | MCP Streamable HTTP + OAuth 2.1
        | resource indicator / PKCE S256 / CIMD
        v
Cloudflare MCP Resource Worker
        | OAuthResourceServer verifies token, audience and scopes
        | Service Binding to private authorization Worker
        v
Cloudflare OAuth Authorization Worker
        | @cloudflare/workers-oauth-provider v1.4.0
        | RFC 8707 resource-bound tokens / RFC 9728 metadata
        | CIMD preferred; DCR only compatibility fallback
        | OAUTH_KV for hashed tokens/codes and encrypted props
        |
        +---- Login / consent UI
                  |
                  v
          Supabase Auth (midad-core)
          authoritative MIDAD user subject
                  |
                  v
          existing MidadContinuityLedger
          owner-bound HERMES_TASK / leases / wake path
                  ^
                  | outbound authenticated relay + heartbeat
          OnDev Hermes adapter (Android)
                  |
                  v
          Hermes API at 127.0.0.1 only
```

Why this split:
- OpenAI requires the authorization server to preserve the `resource` parameter through authorization and token exchange and bind it to the issued token's audience. Cloudflare's maintained OAuth Provider implements RFC 8707 resource indicators, exact audience binding, PKCE, CIMD, issuer discovery and MCP protected-resource metadata.
- Supabase native OAuth issues normal Supabase access tokens and its Custom Access Token Hook does not expose a documented RFC 8707 `resource` input. It therefore must not be assumed to satisfy ChatGPT's resource-indicator flow directly.
- The Cloudflare OAuth Provider issues MCP-specific access and refresh tokens. Supabase is used to authenticate the MIDAD user; a verified Supabase subject is mapped into the Cloudflare grant's `userId` / encrypted `props`. A Supabase bearer token is never forwarded to the MCP endpoint or treated as an MCP resource token.

## 4. OAuth server requirements

Pin `@cloudflare/workers-oauth-provider@1.4.0` and use the split Authorization Server / Resource Server API:
- One authorization Worker handles `/authorize`, token, revocation and authorization metadata.
- One MCP Resource Worker handles `/mcp`, protected-resource metadata and tool calls.
- Bind `OAUTH_KV` to the authorization Worker. This is a new resource and must not be provisioned until Cloudflare quota, free-tier limits and explicit release approval are confirmed.
- Enable CIMD with `clientIdMetadataDocumentEnabled: true` and Cloudflare's `global_fetch_strictly_public` compatibility flag. This is required for safe, public client metadata fetches.
- Prefer CIMD for ChatGPT's client identity. Enable DCR only when a tested compatibility requirement demands it; constrain client registration and redirect URIs.
- Require Authorization Code + PKCE S256. Keep implicit flow disabled. Bind every grant/token to exactly one canonical MCP resource and validate issuer, audience, expiration, scopes and client identity.
- Support refresh-token rotation and revocation. Keep refresh-token scope separate from resource scopes.
- Publish RFC 9728 protected resource metadata and RFC 8414 authorization-server metadata. The MCP Worker uses a private Cloudflare Service Binding to validate tokens without a public back-channel.
- Consent must display ChatGPT client identity, target hostname/resource and requested permissions. Require explicit Allow/Deny and CSRF protection. Never auto-approve, trust static/demo users, or render unescaped client metadata.

## 5. Supabase identity and onboarding

The owner selected project `btkxsrqjgriaafzsacei`. It is `ACTIVE_HEALTHY`; read-only inventory showed:
- `auth.users = 0`
- `auth.identities = 0`
- no public base tables were returned by the inventory query.

The existing project is the selected identity source, but it does not yet contain a registered user. The first MIDAD identity must be created through the real approved MIDAD sign-in path; no fake account or credentials are generated.

The Cloudflare authorization UI must authenticate against Supabase Auth using a supported upstream sign-in method, validate the resulting Supabase session/JWT signature and issuer through the project's JWKS, and obtain the immutable Supabase `sub`. Bind that subject to the Cloudflare OAuth grant. Do not accept a subject from query parameters or client-supplied JSON. Persist only the minimum identity metadata.

Supabase native OAuth Server activation is not a prerequisite for this brokered flow unless the final selected upstream login implementation specifically needs it. Do not enable a second OAuth server merely because it exists in Supabase.

## 6. Existing MIDAD assets — preserve

- Reuse `mobile/factory/x/continuity-ledger`, `MidadContinuityLedger`, existing SQLite task/lease tables, owner-scoped node enrollment, heartbeat, wake outbox, Queue and WebSocket wake path.
- Reuse the dedicated `HERMES_TASK` workload. It requires both `hermes-agent-execution` and `hermes-api-loopback`; it is isolated from CPU, WebGPU, Browser Run and generic nodes.
- Existing workload contract: bounded `{task, context}`; one attempt; zero-cost ceiling; expired/ambiguous outcomes move to `RECONCILIATION_REQUIRED`, never automatic duplicate execution.
- Preserve existing browser-agent gateway and queue. Do not create a parallel task database, Durable Object, Queue or second device runtime.
- The existing Continuity Worker, Queues and Vault are source-only until actual deployment is independently verified. A CI dry-run is not a production deployment.

## 7. Android device pairing and relay

- The adapter runs on Android and opens the Hermes API at `127.0.0.1` only. It never binds the Hermes API to `0.0.0.0` or exposes it through a public tunnel.
- Pairing requires an authenticated Supabase subject and explicit user approval. Enroll the node through the existing owner-protected Continuity Ledger API.
- Issue a one-time high-entropy device credential; store only its hash server-side. Support immediate device revocation and rotation.
- Capability set is fixed to `hermes-agent-execution` and `hermes-api-loopback`. Heartbeats cannot elevate capability.
- The adapter initiates outbound relay connections, heartbeats with bounded state, polls/receives leased tasks, and returns bounded redacted results.
- Require READY/fresh heartbeat before task dispatch. Revoke stale/offline nodes from task selection.
- Device identity, owner identity and task owner must match on every operation. Do not trust caller-supplied user IDs.

## 8. MCP tool surface — release stages

Stage A after OAuth + device pairing:
- `hermes_device_status`: paired device, gateway/API health, Hermes version and heartbeat age; no secrets.
- `hermes_capabilities`: allowlisted capabilities only.
- `hermes_task_status`: owner-scoped task state and bounded redacted result.

Stage B after the harmless Android round-trip:
- `hermes_run_task`: enqueue a bounded natural-language task and optional bounded JSON context.
- `hermes_task_status`: poll durable state; never hold an MCP HTTP request open indefinitely.

Do not expose an unauthenticated arbitrary shell, cross-owner task listing, credential retrieval, wallet keys, financial transactions/trading/withdrawals, or silent destructive/publication/account/security actions. High-impact or irreversible actions require explicit confirmation at execution time.

## 9. Reliability and security

- Verify OpenAI's transport/client requirements and the OAuth bearer independently. Use mTLS validation for the OpenAI-managed client certificate when supported by the deployed hosting path; OAuth still authenticates the end user.
- Fail closed on issuer/audience/signature/expiry/client/owner/device mismatch, stale heartbeat, revoked device, malformed request or ambiguous relay state.
- Bound request/context/output size, timeouts, rate limits and tool concurrency. Redact secrets before persistence and before returning tool output.
- Store task metadata and redacted summaries only; no raw terminal stream by default.
- Record actor, owner, client, device, task, capability, timestamp and redacted transitions.
- Treat task text, external content and Hermes output as untrusted data.
- Enforce idempotency; no silent automatic replay after ambiguous completion.

## 10. Verified status and blockers

**VERIFIED**
- Canonical identity project selected by the owner: `btkxsrqjgriaafzsacei`, `ACTIVE_HEALTHY`.
- Read-only Auth inventory: zero users and zero identities.
- Existing migrations and Edge Functions inventoried; none were replaced.
- Existing policy/relay/OAuth helper tests passed on the PR branch.
- Updated PR documentation is committed and CI for `MIDAD Hermes Connector Policy Tests` passed (run #32).
- The PR-specific Control Room, FIX, Factory X Registry, Mobile Factory X, Compute Fabric, Architecture Governance, Continuity dry-run and Agentation E2E checks completed successfully at the last verification.

**PENDING / BLOCKED**
- The Cloudflare OAuth Authorization Worker and MCP Resource Worker are not implemented/deployed.
- Supabase upstream login, consent UI and first owner identity are not implemented/verified.
- Cloudflare KV namespace `OAUTH_KV`, Worker routes, service binding, secrets and deployment are absent.
- No public MCP HTTPS endpoint, public plugin package, publisher verification, `api.apps.write` confirmation, OpenAI submission or app approval exists.
- Public app availability on the user's Free plan, in their region and in the Android app must be checked after directory publication; private custom MCP is not available on the current client/plan.
- The Continuity Worker, Queue and Vault are not deployed.
- No Android outbound Hermes adapter, active pairing, or completed end-to-end task exists. The last OnDev local health check found no listening Hermes API on port 8642.
- This ChatGPT session has no direct access to the user's Android OnDev process.

## 11. Release gates

1. Confirm OpenAI Platform publisher verification, `api.apps.write`, data-residency eligibility and public-directory submission eligibility.
2. Implement and test the Cloudflare OAuth Provider v1.4.0 Authorization Worker, resource binding, CIMD, consent/login and Supabase identity resolution.
3. Implement and test the Cloudflare MCP Resource Worker and narrowly scoped tools over the existing Continuity Ledger.
4. Verify Supabase first-user onboarding and identity mapping.
5. Provision `OAUTH_KV` and Worker bindings only after checking no-cost limits and explicit approval.
6. Verify live OpenAI discovery, PKCE, CIMD, resource parameter, audience enforcement, refresh rotation and revocation.
7. Deploy and verify existing Continuity infrastructure without replacing it.
8. Install/pair the Android outbound adapter and complete a harmless end-to-end task with evidence.
9. Prepare the required plugin package, privacy policy, reviewer access and exactly five positive / three negative review cases; submit and await OpenAI review.
10. Confirm the published app can be invoked in the user's Free/Android ChatGPT client.

No production secrets, Supabase Auth settings, account, migration, Cloudflare resource, DNS record, billing setting, phone setting or production deployment were changed in this work session.
