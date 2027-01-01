# Hermes API Server Recovery Audit — 2026-12-31

**Scope:** Recover the existing Hermes API Server adapter without reinstalling Hermes or replacing the Gateway.

## Outcome

**VERIFIED — adapter connected and authenticated API route responds.** The existing Hermes installation and Gateway were preserved. The PM-owned runtime environment was repaired through the official `hermes pm repair` workflow after the `api-server` extra was declared and locked.

## Evidence

- PM repair receipt: `outcome=ok`, `exit_code=0`, `feature_list=["api-server"]`, `venv_rebuild.ok=true`, no warnings.
- Selected PM facts now point to environment `3143e23e39af4f35bf2d787196d2e164` with `extras=["api-server"]`.
- Selected environment import check: `aiohttp 3.14.3`; `gateway.platforms.api_server` imported; `AIOHTTP_AVAILABLE=True`; `check_api_server_requirements()=True`.
- Gateway state: PID `13735`, `gateway_state=running`, `platforms.api_server.state=connected`, no adapter error code/message.
- Local health endpoint `http://127.0.0.1:8642/health`: HTTP 200; response reports `status=ok`.
- Authenticated `GET /v1/models` using the existing local `.env` key: HTTP 200, valid JSON, one model entry. The key was not printed or recorded.
- Unauthenticated `GET /v1/models`: HTTP 401. Authentication enforcement verified.
- Gateway log records `API server listening on http://127.0.0.1:8642` and `✓ api_server connected`.

## Preserved

- Existing Hermes installation, Gateway process model and local bind address.
- Existing API Server key; no secret values copied into evidence.
- Existing 9Router and other runtime components were not rebuilt or modified.
- No paid resources, image pulls, unrelated native toolchain upgrades or production configuration changes.

## Limitations

- The API Server is bound to loopback (`127.0.0.1`); this audit does not claim public reachability or external relay integration.
- The authenticated models route returned one model entry; this is not evidence of provider availability or successful inference through every listed model.
- The runtime is not yet enrolled and verified as an MNCF node through the Agent Gateway.
- Level 4 remains blocked: the host has no verified kernel/container isolation runtime with infrastructure-enforced deny-egress, disposable storage, kill-switch and teardown attestation. `udocker` is not accepted as a hardened sandbox.
- Live multi-agent dispatch remains `PLAN_ONLY_NO_DISPATCH` until trusted approval consumption and isolated dispatch are verified.

## Next gates

1. Reconcile the authoritative human-approval service/project and schema provenance before live Agent Gateway approval consumption.
2. Obtain a real disposable runner with infrastructure-enforced deny-egress, no host mounts/production credentials, tested kill-switch and teardown attestation.
3. Enroll Hermes as a Fabric node only after owner-bound identity, fresh heartbeat, capability scoping, lease expiry, cancellation, recovery, evidence and revocation tests pass.
4. Keep multi-agent execution plan-only until a harmless synthetic task traverses the trusted gateway and independently reconciles evidence.

**No production dispatch, external outreach, financial action or PR merge was performed.**
