# MIDAD Hermes Connector

Experimental foundation for a public ChatGPT MCP application connected to a privately paired OnDev Hermes device.

## Current implementation

- `policy.mjs`: bounded task validation, task-state validation, user/device ownership checks, and output secret redaction.
- `relay-protocol.mjs`: strict heartbeat, relay-task, idempotency, freshness, ownership, and result normalization.
- Node built-in tests; no runtime dependencies in the policy package.

## Security boundary

This repository currently contains protocol and policy primitives only. It does **not** yet contain a production MCP endpoint, OAuth identity provider, persistent task queue, device pairing service, or Android relay agent. No device is connected by this code.

Do not deploy a public endpoint or enable Hermes API exposure until all of these are implemented and verified:
1. Real user authentication integrated with the MIDAD identity source; never use demo/static identities.
2. OAuth 2.1 authorization-code + PKCE, protected-resource metadata, audience validation, expiry and scope checks.
3. Per-user device pairing and revocation; device credentials stored as hashes and never logged.
4. Authenticated outbound device channel with replay protection and idempotent task delivery.
5. Persistent task state, bounded outputs, redaction, audit records, rate limits and approval gates.
6. Cross-user isolation and offline/failure integration tests.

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

No production secrets, Supabase migrations, Cloudflare resources, phone settings, or deployments are part of this package.
