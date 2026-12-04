# Supabase OAuth Assessment for the MIDAD Hermes Connector

**Assessment date:** 2026-12-04  
**Project:** `midad-core` (`btkxsrqjgriaafzsacei`, `eu-central-1`)  
**Status:** Candidate identity provider; activation and end-to-end compatibility are not verified.

## 1. Decision

Use the existing MIDAD Supabase project as the candidate identity and OAuth authorization server. Do not create a second identity store or a new Supabase project.

Supabase Auth documents an OAuth 2.1 / OpenID Connect authorization server with Authorization Code + PKCE, refresh tokens, dynamic client registration, JWKS, and a dedicated MCP authentication guide. This provides a plausible no-new-provider-cost path. Authentication MAU quotas and any plan-specific limits still apply.

This decision is architectural, not proof that the project's OAuth feature is enabled or configured.

## 2. Observed project state

Read-only checks on 2026-12-04 found:

- Project `midad-core` is `ACTIVE_HEALTHY` in `eu-central-1`.
- `auth.users` contains 0 users and `auth.identities` contains 0 identities.
- OAuth-related Auth tables exist: `oauth_authorizations`, `oauth_client_states`, `oauth_clients`, and `oauth_consents`. Their existence alone does not establish that OAuth is configured or enabled.
- `public` has no application tables. Existing operational data lives in `midad_ops` and `midad_private`.
- Existing Edge Functions `midad_model_gateway_v3` and `midad-task-executor` are active, both with `verify_jwt=false`. Their inspected request paths use dedicated MIDAD header/Bearer keys. They are not a user-facing OAuth identity layer and must remain untouched by this connector work.
- No production configuration, migration, edge function, secret, domain, or deployment was changed as part of this assessment.

## 3. Supabase OAuth requirements

Official Supabase documentation:
- OAuth server overview: https://supabase.com/docs/guides/auth/oauth-server
- MCP authentication: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- OAuth flows: https://supabase.com/docs/guides/auth/oauth-server/oauth-flows
- Token security and signing: https://supabase.com/docs/guides/auth/oauth-server/token-security

The authorization server must be configured and exercised with a real user login and explicit consent. The client must use Authorization Code + PKCE (S256). The consent frontend must resolve the authorization request and approve/deny it through the documented Supabase Auth OAuth methods. A configured Site URL and authorization path are therefore prerequisites.

Supabase access tokens use a project issuer and a JWT signing key published through JWKS. The connector must validate the signature and the expected claims on every request. Use an asymmetric signing algorithm supported by the configured project (prefer RS256 or ES256) and rotate keys safely.

## 4. Resource-audience compatibility is a release blocker

Supabase documents the default JWT audience as `authenticated`. OpenAI's remote MCP authorization requirements bind an access token to the protected MCP resource; a generic Supabase `authenticated` audience must not be accepted as proof that a token was issued for this connector.

OpenAI authorization reference: https://developers.openai.com/plugins/build/auth

Before enabling an MCP endpoint:

1. Fix the canonical resource identifier, including the final MCP route.
2. Implement a Supabase Custom Access Token Hook (or another verified issuer mechanism) that binds the issued access token to that exact resource audience and preserves the stable user subject and OAuth client identity.
3. Confirm that the actual Supabase OAuth flow accepts and correctly propagates the OAuth `resource` parameter through authorization and token exchange. Do not assume this from generic OAuth support.
4. Perform a real ChatGPT-compatible OAuth authorization-code + PKCE exchange and verify the resulting token's `iss`, exact `aud`, `sub`, `exp`, and `client_id`.
5. Reject missing, expired, wrong-resource, wrong-issuer, unregistered-client, or malformed tokens. Keep a server-side allowlist of approved OAuth client identities where the platform flow permits it.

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
- RS256/ES256 JWT signature and claim-verification primitive with tests.

Not implemented:
- Supabase Auth configuration, OAuth client registration, consent/login frontend, or custom token hook.
- Production MCP server.
- Persistent relay queue/coordinator.
- Android outbound agent and one-time device pairing.
- Any live connection to the OnDev Hermes client.

No phone action is required at this stage. Keep the existing OnDev Hermes Gateway untouched until the connector and relay can be tested end to end.
