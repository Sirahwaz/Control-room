# MIDAD Hermes Connector

Security-first connector foundation for a ChatGPT MCP application connected to a privately paired OnDev Hermes device.

## Selected identity architecture

The owner selected Supabase project `midad-core` (`btkxsrqjgriaafzsacei`) as MIDAD's canonical identity source. The intended OAuth authorization server is Supabase Auth's native OAuth 2.1 implementation (Authorization Code + PKCE, optional Dynamic Client Registration, JWKS, explicit login/consent UI). Cloudflare is reserved for the MCP resource server and the existing Continuity Ledger relay; a second OAuth broker is intentionally excluded.

The project is currently ACTIVE_HEALTHY but the verified Auth inventory has zero users and zero identities. OAuth Server activation, signing keys, DCR policy, Site URL, authorization path and consent UI are not yet verified. No identity has been fabricated and no auth settings have been changed.

## Current implementation

- `policy.mjs`: bounded task validation, task-state validation, user/device ownership checks and output secret redaction.
- `relay-protocol.mjs`: strict heartbeat, relay-task, idempotency, freshness, ownership and result normalization.
- `supabase-oauth.mjs`: canonical Supabase discovery/JWKS URL helpers, protected-resource metadata and strict RS256/ES256 JWT signature/claim verification.
- Node built-in tests; no new runtime dependencies in this package.

## Important implementation boundary

These modules are tested primitives, not a production connector. The repository does **not** yet contain a production MCP endpoint, a configured Supabase OAuth Server, first-user login, consent UI, custom access-token hook, Cloudflare Worker resource server, device pairing service or Android relay agent. No device is connected by this code.

Supabase's documented default OAuth access token has `aud=authenticated`, and OAuth tokens retain normal authenticated-user permissions. The connector verifier requires the exact MCP resource audience; a Custom Access Token Hook must set that audience only for authorized OAuth clients. Verify the actual token exchange and ChatGPT `resource` behavior before enabling tools. Supabase currently documents only standard OAuth scopes, so authorization must be enforced by the narrow MCP surface and owner/device checks, not by assumed custom scopes.

A token is accepted by the verifier only when its signature chains to the supplied JWKS and its issuer, exact resource audience, expiry, UUID subject, `sub`/`user_id`, `authenticated` role and allowlisted OAuth `client_id` all validate. The allowlisted client IDs and expected resource URI must come from trusted server configuration, never the caller.

## Security boundary

Do not deploy the public endpoint or enable Hermes API exposure until all of these are implemented and verified:

1. Supabase OAuth 2.1 enabled with a real user login and explicit consent UI.
2. Custom Access Token Hook binds the signed token to the exact MCP resource; ordinary sessions retain their normal audience.
3. OAuth issuer discovery, PKCE, token exchange, client identity, JWT signature and resource validation pass with the actual ChatGPT client.
4. Per-user device pairing and revocation; device credentials stored as hashes and never logged.
5. Authenticated outbound device channel with replay protection and idempotent task delivery.
6. Existing Continuity Ledger deployed and verified; no parallel Queue/DO/task database.
7. Bounded outputs, redaction, audit records, rate limits, zero-cost policy and human approval gates.
8. Cross-user isolation, offline/failure tests, and an end-to-end harmless Android task round-trip.

## Relay contract

The Android agent sends a heartbeat with only:
- `userId`, `deviceId`
- `gatewayState`, `apiState`
- `hermesVersion`, `sentAt`

A queued task carries:
- `taskId`, `deviceId`, `userId`
- `idempotencyKey`, bounded natural-language `task`, optional bounded object `context`
- `createdAt`

A result carries:
- `taskId`, state in `QUEUED | RUNNING | SUCCEEDED | FAILED | BLOCKED | UNKNOWN`
- bounded `result`, optional `completedAt`

All ownership decisions use the verified Supabase subject and the matching owner-enrolled Continuity Ledger node, never a caller-supplied user ID. The protocol helpers validate structure; they do not authenticate callers or devices.

## Local verification

```sh
npm test
```

The connector test workflow runs for pull requests and pushes to `main` or `feat/midad-hermes-chatgpt-connector`.

No production secrets, Supabase migrations, Cloudflare resources, phone settings or deployments are part of this package.
