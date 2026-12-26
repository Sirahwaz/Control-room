# MIDAD Hermes ↔ ChatGPT Connector — Architecture Contract v1

**State:** OAuth/MCP Worker and Continuity Worker deployment verified on 2026-12-18; end-to-end identity, token exchange, device pairing and public app distribution remain pending.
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
- `cloudflare/wrangler.jsonc` now declares the `OAUTH_KV` namespace binding. Connector deployment run #33 succeeded with this configuration; verify the binding and current free-tier usage through non-disclosing runtime checks, and do not create a duplicate namespace.
- Enable CIMD with `clientIdMetadataDocumentEnabled: true` and Cloudflare's `global_fetch_strictly_public` compatibility flag. This is required for safe, public client metadata fetches.
- Prefer CIMD for ChatGPT's client identity. Enable DCR only when a tested compatibility requirement demands it; constrain client registration and redirect URIs.
- Require Authorization Code + PKCE S256. Keep implicit flow disabled. Bind every grant/token to exactly one canonical MCP resource and validate issuer, audience, expiration, scopes and client identity.
- Support refresh-token rotation and revocation. Keep refresh-token scope separate from resource scopes.
- Publish RFC 9728 protected resource metadata and RFC 8414 authorization-server metadata. The MCP Worker uses a private Cloudflare Service Binding to validate tokens without a public back-channel.
- Consent must display ChatGPT client identity, target hostname/resource and requested permissions. Require explicit Allow/Deny and CSRF protection. Never auto-approve, trust static/demo users, or render unescaped client metadata.

## 5. Supabase identity and onboarding

The owner selected project `midad-core` (`btkxsrqjgriaafzsacei`) as the canonical identity source. The counts recorded in earlier architecture notes are historical and conflict with later inventory context; they must not be treated as the current account state. Recheck `auth.users` and `auth.identities` read-only immediately before accepting the OAuth onboarding gate. Any owner identity must be created or linked only through the real approved MIDAD sign-in path; do not synthesize accounts or credentials.

The Cloudflare authorization UI must authenticate against Supabase Auth using a supported upstream sign-in method, validate the resulting Supabase session/JWT signature and issuer through the project's JWKS, and obtain the immutable Supabase `sub`. Bind that subject to the Cloudflare OAuth grant. Do not accept a subject from query parameters or client-supplied JSON. Persist only the minimum identity metadata.

Supabase native OAuth Server activation is not a prerequisite for this brokered flow unless the final selected upstream login implementation specifically needs it. Do not enable a second OAuth server merely because it exists in Supabase.

## 6. Existing MIDAD assets — preserve

- Reuse `mobile/factory/x/continuity-ledger`, `MidadContinuityLedger`, existing SQLite task/lease tables, owner-scoped node enrollment, heartbeat, wake outbox, Queue and WebSocket wake path.
- Reuse the dedicated `HERMES_TASK` workload. It requires both `hermes-agent-execution` and `hermes-api-loopback`; it is isolated from CPU, WebGPU, Browser Run and generic nodes.
- Existing workload contract: bounded `{task, context}`; one attempt; zero-cost ceiling; expired/ambiguous outcomes move to `RECONCILIATION_REQUIRED`, never automatic duplicate execution.
- Preserve existing browser-agent gateway and queue. Do not create a parallel task database, Durable Object, Queue or second device runtime.
- Continuity deployment run #208 completed successfully on 2026-12-18: idempotent Queue creation, Worker deployment with Durable Object/Queue bindings, Worker secret installation and public `/health` verification all passed. The connector's `CONTINUITY_LEDGER` service binding targets `midad-continuity-ledger`. Vault state is not independently established by that run and must not be inferred.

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
- Canonical identity project selected by the owner: `midad-core` (`btkxsrqjgriaafzsacei`). Current Auth user/identity counts are intentionally marked for fresh read-only verification because prior notes conflict.
- Connector deployment run [#33](https://github.com/Sirahwaz/Control-room/actions/runs/50356534448) completed successfully on 2026-12-18 from `main` at commit `afce3c3e861d8c7f8138bbcad65da3e9e46b0c47`. Connector tests, relay tests, Worker bundle validation, OAuth/MCP Worker publication and runtime secret installation all passed.
- The connector deployment workflow verified both public authorization-server and protected-resource metadata endpoints returned HTTP 200.
- `cloudflare/wrangler.jsonc` declares the `OAUTH_KV` binding and `CONTINUITY_LEDGER` service binding; the deployed Worker accepted this configuration.
- Continuity deployment run [#208](https://github.com/Sirahwaz/Control-room/actions/runs/50358743952) completed successfully on 2026-12-18 from the same commit. Queue creation, Worker + Durable Object + Queue binding deployment, Worker secret installation and public `/health` verification passed.
- Existing policy, OAuth helper, relay and Worker bundle tests ran successfully in connector deployment run #33.

**PENDING / BLOCKED**
- Live Supabase sign-in/consent and current owner identity mapping have not been independently accepted through a browser session; recheck current Auth inventory before proceeding.
- OAuth authorization-code + PKCE exchange, token refresh/revocation, exact resource-audience enforcement and authenticated MCP tool calls have not been proven by the deployment metadata checks.
- The public Workers endpoint and OAuth metadata are deployed, but no public app package submission, publisher verification, `api.apps.write` confirmation, OpenAI review or approval exists.
- Public app availability on the user's Free plan, in the user's region and in Android must be checked after publication; private custom MCP is not available on the current client/plan.
- Continuity Worker and Queues are deployed; Vault state was not proven by run #208 and remains to be independently checked if required by the final relay design.
- The Node.js outbound relay source exists, but no evidence in runs #33/#208 proves current phone installation, authenticated device pairing, fresh heartbeat, or a completed end-to-end Hermes task.
- This ChatGPT session has no direct process access to the Android OnDev environment; device-side status must be obtained through the approved relay or a user-visible local health check.

## 11. Release gates

1. Confirm OpenAI Platform publisher verification, `api.apps.write`, data-residency eligibility and public-directory submission eligibility.
2. Run live Supabase sign-in/consent and OAuth authorization-code + PKCE, refresh, revocation, resource-audience and scope-enforcement tests against the already-deployed Worker.
3. Verify `tools/list` and the read-only `hermes_device_status` / `hermes_task_status` MCP calls after OAuth; keep `hermes_run_task` disabled until pairing and authorization tests pass.
4. Recheck current Supabase Auth user/identity inventory and validate the verified owner subject mapping.
5. Verify the existing `OAUTH_KV` binding and Cloudflare quota without creating a duplicate namespace or paid resource.
6. Verify deployed metadata/discovery from an independent client; deployment workflow checks already returned HTTP 200.
7. Preserve the existing Continuity deployment; run #208 already verified Worker, Durable Object, Queues and `/health`.
8. Install/pair the Node.js outbound relay in the authorized Android/Linux environment and complete a harmless read-only end-to-end task with evidence.
9. Prepare the public app package, privacy policy, reviewer access, exactly five positive and three negative review cases; submit only after publisher eligibility is verified.
10. Confirm published-app availability in the user's Free plan, region and Android client after approval.

No production secrets, Supabase Auth settings, account, migration, Cloudflare resource, DNS record, billing setting, phone setting or production deployment were changed in this work session.
