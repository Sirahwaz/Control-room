# MIDAD Hermes Connector

Experimental foundation for a public ChatGPT MCP application connected to a privately paired OnDev Hermes device.

## Current implementation

- `policy.mjs`: bounded task validation, task-state validation, user/device ownership checks, and output secret redaction.
- `relay-protocol.mjs`: strict heartbeat, relay-task, idempotency, freshness, ownership, and result normalization.
- `supabase-oauth.mjs`: Supabase project discovery/JWKS URL helpers, protected-resource metadata construction, and strict RS256/ES256 JWT signature/claim verification primitives.
- Node built-in tests; no new runtime dependencies in this package.

## Important implementation boundary

The OAuth module is a verifier primitive, not a complete OAuth server integration. The repository still does **not** contain a production MCP endpoint, configured Supabase OAuth client, consent UI, custom access-token hook, persistent connector task queue, device pairing service, or Android relay agent. No device is connected by this code.

A token is accepted by the verifier only when its signature chains to the supplied JWKS and its issuer, exact resource audience, expiry, UUID subject, `sub`/`user_id`, `authenticated` role, and allowlisted OAuth `client_id` all validate. The allowlisted client IDs and the expected resource URI must be provisioned from trusted server configuration, never supplied by a caller.

## Security boundary

Do not deploy a public endpoint or enable Hermes API exposure until all of these are implemented and verified:

1. Real user authentication integrated with the selected MIDAD identity source; never use demo/static identities.
2. OAuth 2.1 authorization-code + PKCE, protected-resource and authorization-server metadata, exact audience validation, expiry, and client binding.
3. A verified Supabase custom access-token hook or equivalent that binds the token audience to the fixed MIDAD MCP resource. Supabase's default `aud=authenticated` is not sufficient evidence of resource binding.
4. Per-user device pairing and revocation; device credentials stored as hashes and never logged.
5. Authenticated outbound device channel with replay protection and idempotent task delivery.
6. Persistent task state, bounded outputs, redaction, audit records, rate limits, and approval gates.
7. Cross-user isolation and offline/failure integration tests, followed by an end-to-end ChatGPT OAuth/MCP handshake.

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

All ownership decisions must use the authenticated user subject from a verified token, never a caller-supplied user ID. The protocol helpers validate structure; they do not authenticate callers or devices.

## Local verification

```sh
npm test
```

The connector test workflow runs for pull requests and for pushes to `main` or `feat/midad-hermes-chatgpt-connector`.

No production secrets, Supabase migrations, Cloudflare resources, phone settings, or deployments are part of this package.
