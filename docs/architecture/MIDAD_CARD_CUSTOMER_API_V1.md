# MIDAD Card Customer API v1

**Status:** Edge Function v1 deployed to midad-core with `verify_jwt=true`; customer sign-in integration and unauthenticated HTTP smoke test remain pending.

## Purpose

Provide the standalone MIDAD Card customer application with a narrowly scoped, read-only snapshot from `midad-core`. The API is not the card-network authorization path and cannot move funds.

## Endpoint

`GET /functions/v1/midad_card_customer_api?limit=20`

- Supabase Edge Function `verify_jwt=true`.
- Requires `Authorization: Bearer <Supabase user access token>`.
- Handler independently validates the bearer token with `auth.getUser(token)`.
- The owner identifier is taken only from the verified Auth user. Browser-supplied owner/account identifiers are not accepted.
- CORS is exact-origin allowlisted by `MIDAD_CARD_ALLOWED_ORIGINS`; the current GitHub Pages origin is the development default.
- Only GET and OPTIONS are accepted. No mutation route exists.
- Responses use `Cache-Control: no-store`.

## Data contract

Returns:

- `accounts[]`: account id, funding model (PREPAID only), currency, status, created time, available and held balances as integer minor-unit strings, and safe card summaries.
- `cards[]`: opaque internal card id, lifecycle status and optional expiry month/year.
- `activity[]`: authorization id/card id, amount minor units, currency, decision, status, merchant reference/category, reason code and occurrence time.
- `read_only: true` and the bounded activity limit.

The SQL function calculates liability balances as credits minus debits and limits activity to 1–50 rows. All account, card and authorization records are scoped to the verified owner.

## Security boundary

- Card tables retain forced RLS and no direct `authenticated` table SELECT grants.
- The database snapshot RPC is `SECURITY DEFINER` with an empty search path and is executable only by `service_role`.
- The Edge Function uses the server-side secret key only. It prefers `SUPABASE_SECRET_KEYS.default` and supports the legacy service-role environment variable as a compatibility fallback. No key is included in the browser app.
- The RPC returns an explicit allowlist. It does not return provider account/card/authorization references, ledger account identifiers, owner user IDs, raw payloads or card credentials.
- No write RPC, funding action, authorization, capture, reversal, card issue or credit feature is reachable through this API.

## Current gates

1. CI domain/static contracts and Deno type-check pass on the current PR head.
2. Edge Function v1 is deployed and Supabase reports it ACTIVE with `verify_jwt=true`; CI confirms unauthenticated requests receive 401 without customer data.
3. Customer sign-in/session UI is implemented in the standalone app and calls this read-only endpoint; real-account sign-in verification remains pending.
4. Configure the eventual dedicated app origin and production CORS allowlist.
5. Add rate limiting, request telemetry without token/PII logging, browser E2E and cross-user isolation tests before production customer onboarding.

## Explicit non-goals

This endpoint is not a PCI cardholder-data environment, issuer adapter, payment API, ledger write API or authorization decision engine. Agents can analyze and monitor its read-only outputs, but cannot approve card authorizations or mutate the ledger.
