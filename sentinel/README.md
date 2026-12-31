# MIDAD SENTINEL Control

Independent control room for MIDAD financial intelligence, fraud prevention, payment operations, card programme orchestration and authorised security research.

## Separation model

- This application owns its UI, navigation, module boundaries and future role presentation.
- MIDAD Control Room remains a peer application and is not imported, embedded or modified by this package.
- Shared Backend services are consumed through versioned API contracts under `/api/v1/sentinel`; no direct DOM imports, shared browser state, or cross-room UI dependencies.
- The Sentinel UI is isolated by path and module boundary. Its first hosting phase uses the repository's existing GitHub Pages deployment; a later extraction to a dedicated repository/host can provide a fully independent release lifecycle without changing the API contract.

## Current status

- UI shell: implemented as an isolated static page.
- Backend: `NOT_CONFIGURED`; the client intentionally makes no network requests.
- Authentication, API gateway, read scopes, RLS, audit correlation and service ownership: pending design and verification.
- No production schema migration, card issuance, payment execution, provider contact or external outreach is included.
- The legacy Control Room endpoint is not reused. Its historical Supabase project is not a valid backend target for this new room.

## Modules

1. Overview and governance
2. Fraud Intelligence Core
3. Revenue Operations / Revenue Leak Hunter
4. MIDAD Card
5. Payment Rails (SEPA and Fiat/Crypto partner routing)
6. Ledger and Reconciliation
7. RedLab / OSINT (authorised scope only)
8. Integration Registry

## Integration contract

Target API namespace: `/api/v1/sentinel`.

The API gateway must authenticate the Sentinel audience independently, enforce server-side roles/scopes, return bounded DTOs, attach request/correlation IDs, and emit append-only audit events. The UI must not connect directly to database tables or receive privileged database keys.

The first integration milestone is read-only health and module summaries. Mutations, financial actions, provider operations and security containment remain disabled until their individual contracts and human approval gates are implemented.

## Local smoke test

Run from the repository root:

```sh
node --test sentinel/tests/sentinel-shell.test.mjs
```

## Route

When the branch is merged and GitHub Pages deploys the repository, the room will be served at:

`https://sirahwaz.github.io/Control-room/sentinel/`

Until merge/deployment, this route is only present on the feature branch.
