# MIDAD SENTINEL Control Plane — Architecture Boundary

**Status:** Initial implementation / backend integration pending  
**Branch:** `feat/midad-sentinel-control-plane-20261231`

## Objective

Create a separate named control room for financial intelligence and security domains without adding more navigation, tools or state to the existing MIDAD Control Room.

## Application boundary

| Concern | MIDAD Control Room | MIDAD SENTINEL Control |
|---|---|---|
| Product scope | General MIDAD cockpit and ecosystem overview | Financial intelligence, fraud, cards, payment rails, ledger, RedLab |
| UI / navigation | Existing implementation | Separate `/sentinel/` application |
| Browser state | Existing cockpit state | Independent local page state |
| Release lifecycle | Existing Pages release | Separate package path and later independent deployment option |
| Backend | Existing service contracts | Shared services only through explicit API gateway contracts |
| Authorization | Existing audience and scopes | Dedicated Sentinel audience and narrower scopes |

## Shared Backend without UI coupling

The applications may share domain services, but they must not share DOM bundles, browser globals, session storage, client-side state or direct table access. The integration boundary is a versioned gateway namespace:

- `GET /api/v1/sentinel/health`
- `GET /api/v1/sentinel/overview`
- `GET /api/v1/sentinel/modules/{moduleId}/summary`
- `GET /api/v1/sentinel/events?cursor={cursor}`

Future write endpoints must be defined individually, idempotent where appropriate, and gated by role/scope plus explicit human approval. Never expose a service-role key or provider secret to the browser.

## Identity and authorization

- Dedicated token audience: `midad-sentinel-control`.
- Short-lived session; server-side validation on every request.
- Read scopes first: `sentinel:read`, `sentinel:events:read`.
- Mutating scopes are not provisioned in the initial release.
- Every response and audit event carries a correlation ID.
- Origin allowlist and CORS policy must include only the final Sentinel origin.
- No credential persistence in localStorage/sessionStorage/cookies by the initial static client.

## Domain ownership

- Fraud Intelligence owns signal normalization, evidence provenance, confidence, alert lifecycle and explainable risk decisions.
- Revenue Operations owns opportunity evidence and delivery/payment state; expected revenue is distinct from collected funds.
- Card domain owns programme orchestration metadata; regulated issuer/processor owns authorisation, card data, safeguarding and settlement.
- Payment Rails owns provider adapter orchestration; regulated PSP/CASP executes regulated services.
- Ledger owns append-only double-entry records and reconciliation, not custody.
- RedLab owns authorised lab scopes, synthetic data and test evidence.

## Data and deployment constraints

- Existing Control Room routes, service worker, Telegram Mini App links and backend remain untouched.
- No production schema migration in this branch.
- Do not point the Sentinel client at the legacy Control Room Supabase project.
- Existing `midad-core` must be re-audited before any new Edge Function or schema is added.
- First integration release is read-only; mutations and money movement remain disabled.
- A separate GitHub repository and independent deployment can be extracted later without changing the API contract, if operational isolation requires it.

## Acceptance gates

1. Sentinel shell and navigation tests pass.
2. Legacy root entry and existing deployment workflow are unchanged.
3. No legacy UI bundle or old backend endpoint is imported.
4. API contract and authentication are reviewed before wiring.
5. Read-only integration passes RLS, origin, authorization and audit tests.
6. Each write action gets its own approval and idempotency tests.
