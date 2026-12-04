# Supabase OAuth Assessment for the MIDAD Hermes Connector

**Assessment date:** 2026-12-04  
**Project:** `midad-core` (`btkxsrqjgriaafzsacei`, `eu-central-1`)  
**Status:** Supabase is a candidate upstream MIDAD identity store; do not use its default access token directly as the ChatGPT MCP bearer token.

## Updated architecture decision — 2026-12-04

Cloudflare's maintained `@cloudflare/workers-oauth-provider` v1 is the preferred ChatGPT-facing authorization-server implementation. It supports the current remote MCP OAuth profile, including Authorization Code + PKCE, protected-resource metadata, and the RFC 8707 `resource` parameter in the authorization and token requests. It issues MIDAD connector access tokens that can be bound to the exact MCP resource audience.

This avoids weakening the MCP resource-audience check to accept Supabase's generic `aud=authenticated` token. Supabase can remain an upstream MIDAD account/login provider if the user approves that identity path; its Supabase access token must be verified server-side and must not be forwarded to ChatGPT as the connector access token.

The Cloudflare authorization provider is a software component, not a deployed service. A real login handler, consent UI, OAuth KV store, secure signing/secret configuration, MCP resource server, and a public HTTPS deployment are still required. No KV namespace, OAuth client, new secret, Worker deployment or production setting was created in this work.

## Verified identity separation

- `midad-core` (`btkxsrqjgriaafzsacei`) is ACTIVE_HEALTHY in `eu-central-1`, with 0 Auth users and 0 Auth identities. OAuth tables exist, but their existence does not prove that OAuth is configured or enabled.
- The independent older `midad-ai` project (`froegigfmpmvtecztfbf`) is ACTIVE_HEALTHY and has 1 Auth user with 1 `email` identity. It also has an existing owner-bound `control_room_sessions` workflow used by MIDAD's browser-agent bridge.
- These are separate Supabase projects/accounts. Do not copy users, merge identities, or silently reuse the older browser-bridge session for the new connector.
- The owner-bound MIDAD session implementation is a useful compatibility reference; it is not yet a standardized OAuth authorization server for the ChatGPT remote MCP connector.

## Cloudflare OAuth provider implementation requirements

Official references:
- https://developers.cloudflare.com/workers-oauth-provider/
- https://developers.cloudflare.com/agents/guides/remote-mcp-server/
- https://developers.cloudflare.com/workers-oauth-provider/guides/authorization-code-grant/

1. Use the supported `OAuthProvider` / `OAuthAuthorizationServer` / `OAuthResourceServer` interfaces; pin and test a compatible package version.
2. Keep the protected resource identifier canonical and stable, including the final MCP route. Validate the token audience against that exact URI.
3. Preserve the `resource` parameter across authorization and token exchange. Do not accept a missing or different resource.
4. Use Authorization Code + PKCE S256, state/CSRF protection, secure short-lived cookies, strict redirect URI validation, and an explicit consent page that displays the OAuth client, hostname and requested scopes.
5. The authorization handler must authenticate a real MIDAD user. No static subject, demo user, or trust in caller-provided user ID is permitted.
6. Mint connector tokens with a stable user subject, client binding, exact MCP resource audience, scopes, issue/expiry times, and revocation/rotation semantics.
7. Protect OAuth state/code/refresh-token storage with a dedicated KV binding and appropriate lifecycle limits. Enable CIMD only with the documented secure fetch compatibility setting.
8. Keep upstream identity secrets and signing material in Cloudflare Worker secrets; never commit them or print them in logs.
9. Add tests for PKCE, wrong resource, wrong audience, expired/revoked token, wrong issuer/client, CSRF, invalid redirect URI, consent denial, and cross-user isolation.

**Resource provisioning is a separate approval gate.** The current Continuity Ledger Worker does not have an OAuth KV binding. Creating a KV namespace and adding its binding is a Cloudflare resource/configuration change. Confirm the account's free quota and request approval before provisioning or deploying anything.

---


**Assessment date:** 2026-12-04  
**Project:** `midad-core` (`btkxsrqjgriaafzsacei`, `eu-central-1`)  
**Status:** Candidate identity provider; activation and end-to-end compatibility are not verified.

## 1. Decision

Use the existing MIDAD Supabase project as the candidate identity and OAuth authorization server. Do not create a second identity store or a new Supabase project.

Supabase Auth documents an OAuth 2.1 / OpenID Connect authorization server with Authorization Code + PKCE, refresh tokens, dynamic client registration, JWKS, and a guide for building third-party MCP servers that use Supabase Auth. This provides a plausible no-new-provider path. Authentication MAU quotas and any plan-specific limits still apply.

This decision is architectural, not proof that the project's OAuth feature is enabled or configured. Supabase explicitly describes this as an authorization server that an MCP developer integrates with their own MCP server; Supabase itself does not provide the MCP server runtime.

## 2. Observed project state

Read-only checks on 2026-12-04 found:

- Project `midad-core` is `ACTIVE_HEALTHY` in `eu-central-1`.
- `auth.users` contains 0 users and `auth.identities` contains 0 identities.
- OAuth-related Auth tables exist: `oauth_authorizations`, `oauth_client_states`, `oauth_clients`, and `oauth_consents`. Their existence alone does not establish that OAuth is configured or enabled.
- `public` has no application tables. Existing operational data lives in `midad_ops` and `midad_private`.
- Existing Edge Functions `midad_model_gateway_v3` and `midad-task-executor` are active, both with `verify_jwt=false`. Their inspected request paths use dedicated MIDAD header/Bearer keys. They are not a user-facing OAuth identity layer and must remain untouched by this connector work.
- No production configuration, migration, edge function, secret, domain, or deployment was changed as part of this assessment.

## 3. Supabase OAuth requirements and observed protocol

Official Supabase documentation:
- OAuth server overview: https://supabase.com/docs/guides/auth/oauth-server
- MCP authentication: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- OAuth flows: https://supabase.com/docs/guides/auth/oauth-server/oauth-flows
- Token security and signing: https://supabase.com/docs/guides/auth/oauth-server/token-security
- Custom Access Token Hook: https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook

Supabase documents Authorization Code + PKCE (S256), refresh tokens, an OAuth authorization/consent frontend, optional dynamic client registration, and project JWKS. The consent frontend must resolve the authorization request and approve/deny it through the documented Supabase Auth OAuth methods. A configured Site URL and authorization path are prerequisites.

The documented Supabase OAuth access-token example uses:
- issuer `https://<project-ref>.supabase.co/auth/v1`
- default audience `authenticated`
- `sub` as the user UUID
- `role=authenticated`
- OAuth-specific `client_id`

The example token does not require a separate `user_id` claim. The connector verifier therefore treats `sub` as the authoritative subject and only checks `user_id` for consistency when that optional claim is present.

## 4. Resource-audience compatibility is a release blocker

OpenAI's remote MCP authorization requirements:
https://developers.openai.com/plugins/build/auth

OpenAI requires the MCP resource server to publish protected-resource metadata, and the OAuth authorization flow must echo the canonical `resource` identifier in both authorization and token requests. The resulting access token must be bound to the exact MCP resource (commonly through the `aud` claim). Every request must validate signature, issuer, audience, expiry, and authorization policy.

Supabase's documented OAuth flow does not currently describe the RFC 8707 `resource` parameter in its authorization or token exchange instructions. Its documented default is `aud=authenticated`, which is not sufficient for this connector.

Supabase's Custom Access Token Hook receives `authentication_method` and the current `claims`; the OAuth token example includes `client_id`. A hook could potentially set a fixed MIDAD resource audience for an explicitly allowlisted OAuth client while preserving the original audience for other clients. However, that alone does **not** prove that Supabase accepts and echoes ChatGPT's `resource` parameter end to end. This compatibility remains unverified.

Before enabling an MCP endpoint:

1. Fix the canonical resource identifier, including the final MCP route.
2. Enable OAuth only after the authorization/consent frontend and client registration strategy are ready.
3. Prove with an actual authorization request and token exchange that Supabase accepts the same `resource` value at both stages and that the issued token is bound to that exact resource. Inspect metadata and token claims without exposing the token in logs.
4. If this cannot be proven, use a standards-compliant OAuth broker/identity provider that supports the required resource indicator. Do not weaken the audience check to accept `authenticated`.
5. Perform a real ChatGPT-compatible OAuth authorization-code + PKCE exchange and verify the resulting token's `iss`, exact `aud`, `sub`, `exp`, and `client_id`.
6. Reject missing, expired, wrong-resource, wrong-issuer, unregistered-client, or malformed tokens. Keep a server-side allowlist of approved OAuth client identities where the platform flow permits it.

The repository's `supabase-oauth.mjs` currently implements a local verifier primitive for RS256/ES256 and strict issuer/resource-audience/expiry/subject/client checks. It does not configure Supabase Auth, create OAuth clients, implement a token hook, or establish that the real ChatGPT resource-parameter flow works.

## 5. Required user/device workflow

- A MIDAD user account must be created or linked through the approved login method. The project currently has no Auth users.
- The user must authenticate and grant explicit consent to the ChatGPT client.
- Device pairing must be independent from OAuth sessions: a short-lived, single-use pairing code binds the OnDev device to the authenticated MIDAD subject.
- The Android bridge must initiate an authenticated outbound connection to the relay. The Hermes API remains bound to `127.0.0.1`; never expose the phone's local API publicly.
- Device credentials must be revocable and stored only as salted hashes at rest.
- High-impact actions remain blocked pending an explicit per-action user approval.

## 6. Release gates

No production release until all are true:

- OAuth issuer and consent UI are configured and manually verified.
- Custom audience/resource binding and the ChatGPT OAuth handshake pass integration tests.
- The MCP server implements protected-resource metadata, authorization discovery, per-tool security declarations, authenticated request validation, and rate limits.
- Relay persistence, per-user ownership, device pairing/revocation, heartbeat, idempotency, replay resistance, output redaction, and audit evidence pass unit and integration tests.
- The Android adapter successfully executes a harmless read-only task through the local Hermes API.
- Public endpoint review, secrets, privacy/support materials, and ChatGPT app submission eligibility have been verified.
- Production deployment and any persistent security/configuration changes receive separate explicit approval.

## 7. Current implementation state

Implemented in this branch:
- Bounded task and relay protocol validation.
- Device/task ownership primitives.
- Secret-redaction helpers.
- Supabase OAuth discovery/JWKS URL and protected-resource metadata helpers.
- RS256/ES256 JWT signature and claim-verification primitive with tests, including acceptance of the standard `sub` claim without requiring a redundant `user_id`.

Not implemented:
- Supabase Auth configuration, OAuth client registration, consent/login frontend, or custom token hook.
- Production MCP server.
- Persistent relay queue/coordinator.
- Android outbound agent and one-time device pairing.
- Any live connection to the OnDev Hermes client.

No phone action is required at this stage. Keep the existing OnDev Hermes Gateway untouched until the connector and relay can be tested end to end.
