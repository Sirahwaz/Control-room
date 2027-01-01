# MIDAD Agent Gateway Audit — 2026-12-31

**Scope:** Source-level audit of existing agent and human-approval entry points in `Sirahwaz/Control-room`.  
**Branch baseline:** `main` at the Sentinel merge baseline used by PR #437.  
**Change type:** Read-only source audit. No deployed service, database, secret, policy or production setting was changed.  
**Status:** `PARTIAL` — source inspected; live configuration, database constraints/RLS, deployed revision and end-to-end behavior remain unverified.

## 1. Executive decision

**Do not create a second MIDAD Omni gateway. Do not wire the Agent Governor directly into production yet.**

The repository already has:
- `supabase/functions/midad_omni_agent_gateway/index.ts`: user-facing AI/planning gateway.
- `supabase/functions/midad_human_bridge/index.ts`: paired-device session and human-task bridge.
- `supabase/functions/midad_browser_agent_gateway/index.ts`: browser-specific execution gateway.
- `supabase/functions/midad_orchestrator`: model/agent orchestration path.
- `mobile/factory/x`: Factory Governor, agent registry, execution-fabric and Continuity Ledger source contracts.

These components have different responsibilities. The Omni gateway is not currently a generic tool-execution gateway. The Human Bridge is not a trusted approval-consumption service. The Browser Gateway has its own tool and session boundary. The Agent Governor should become a shared policy decision point composed into existing trusted execution paths, not a replacement for these components.

## 2. Source evidence

### 2.1 Omni Agent Gateway

File: `supabase/functions/midad_omni_agent_gateway/index.ts`  
Observed source characteristics:
- Uses a hashed `x-midad-bridge-token` / body bridge token to resolve an active, unexpired `midad_human_bridge_sessions` record.
- Derives the owner from the matched session's `owner_user_id`.
- Uses the Supabase service-role key server-side to access data and call `midad_orchestrator`.
- Exposes capability discovery and AI-oriented actions such as planning, automation planning, communication, profile snapshot, form planning, research, vision inspection, text and image generation.
- `automation_plan` returns a proposed allowlisted recipe; this source path does not itself execute browser steps.
- `form_plan` explicitly returns field mappings and does not submit the form.
- The communication path writes message/profile/lead signals to Supabase. Therefore the gateway is not purely read-only, even though its primary purpose is AI planning/assistance.
- The response headers currently include wildcard `access-control-allow-origin: *` and allow the bridge-token header. This needs a client-origin and threat-model review before using this function as a privileged tool gateway.
- No shared Agent Governor call or generic typed tool-execution dispatch is visible in the inspected source.

**Interpretation:** preserve this service as the existing Omni user-facing/control-plane gateway. Do not turn it into a broad arbitrary-tool executor. If a common enforcement point is needed, first define a narrow server-side policy/authorization module and compose it at each existing execution boundary.

### 2.2 Human Bridge

File: `supabase/functions/midad_human_bridge/index.ts`  
Observed source characteristics:
- Pairing codes are hashed, short-lived and marked used after a device session is created.
- Bridge tokens are random, stored as hashes, and associated with an owner and device.
- Session lookup checks ACTIVE state and expiry; the owner is derived from the session row.
- Task listing is owner-scoped.
- `ack_task` and `complete_task` update owner-scoped human tasks. Completing a task can resume a linked browser job through the existing Browser Gateway.
- Connection requests create idempotent human-gated tasks and explicitly instruct the user not to enter seed phrases/private keys into MIDAD.
- The function uses service-role access and wildcard CORS.
- The inspected completion path updates task status by task ID and owner but does not itself show an atomic one-use approval-token consume operation bound to operation + target + run ID.
- `approval_id` is included in task reads, but source inspection alone does not establish that the referenced approval is validated/consumed by the eventual executor.

**Interpretation:** preserve this as a human checkpoint/device bridge. Do not treat task completion as sufficient authorization for arbitrary tool execution or financial actions. A dedicated server-side approval-consumption contract is still required.

### 2.3 Browser Agent Gateway

File: `supabase/functions/midad_browser_agent_gateway/index.ts`  
A full source inspection was completed in this pass. See the detailed findings in section 2.3 below.

### 2.4 Factory Governor and Continuity

Existing Factory X architecture documents describe:
- Agent registry and bounded parallelism.
- Existing Factory Governor planning and coordination.
- Runtime evidence and readiness checks.
- Continuity Ledger task envelopes, leases, checkpoints, idempotency and append-only execution evidence.

The architecture docs also state that some continuity worker/ledger sources are not deployed or connected. Do not infer live dispatch from source presence.



## 2.3 Browser Agent Gateway — completed source inspection

File: `supabase/functions/midad_browser_agent_gateway/index.ts`

Verified source-level controls:
- Owner-facing bridge requests resolve an active Control Room session by token hash and require an owner-bound session. Legacy sessions without trustworthy owner binding are deactivated and rejected.
- Browser user-origin requests are checked with `isAllowedBrowserUserOrigin`; MCP bridge requests additionally require a valid owner session.
- Browser jobs are owner-scoped in user-facing list/result paths. Read-only public jobs require HTTPS, safe URL parsing and exact host membership in a fixed allowlist.
- Public read-only job creation uses a stable idempotency key and records append-only evidence through `midad_browser_record_evidence_v1`.
- Operator worker operations use lease tokens hashed before validation; job, owner, worker and lease token are bound by the lease RPC.
- The GitHub ephemeral worker path verifies GitHub Actions OIDC claims against a fixed repository, branch, workflow and audience, then exposes only a narrow worker action set.
- Worker events validate job UUID, event/state enums, bounded attempt count, lease token, evidence size and allowlisted HTTPS URLs.
- Human gates are routed through the existing `midad_human_task_router`; completion resumes the browser job through a ledger event.
- The gateway contains hard-block capability declarations for CAPTCHA/KYC/2FA bypass, impersonation, credential theft, unauthorized access, live withdrawal/transfer and unverified paid state.

Important gaps / boundaries:
- The separate provider-neutral `tools/midad-browser-agent/action_policy.py` explicitly says it is wired into the public read-only collector preflight, **not** into the Supabase browser gateway or authenticated interactive runtime. The browser README repeats this limitation.
- The interactive browser gateway supports `command` / `queue_operator_hint` and delegates execution to a worker, but the inspected gateway does not invoke the Agent Governor policy module before queueing each operator command.
- Internal actions such as `create_job`, `queue_operator_hint`, `record_command_result`, `record_event` and `complete_human_gate` rely on the outer private service/ingest authorization boundary or their specific session/lease checks. They are not a general per-operation human approval service.
- `complete_human_gate` records that a human checkpoint was completed and resumes the browser job. It is not proof of a one-use approval bound to a specific external side effect.
- Some internal functions accept `owner_user_id` in the request body. Their safety depends on the private service/ingest caller boundary and the integrity of the caller; the browser-user path derives owner from a verified session. Do not expose internal actions to browser clients.
- The function response header object declares wildcard CORS, but the user-bridge route applies a separate origin allowlist. Review the full route matrix before changing CORS; do not infer every route is public from the header alone.
- Worker readiness and lease checks are separate from capability-policy decisions. A valid lease proves claim authority, not that the requested browser action is permitted by the Governor.

**Interpretation:** Browser Gateway is the best existing browser-specific enforcement seam, but it must retain its session, host, worker OIDC, lease, ledger and human-gate controls. The next integration should add Governor evaluation at the worker command-queue boundary and/or worker action boundary, with policy tests and negative integration tests. Do not add a second browser gateway or assume the existing action_policy already protects the interactive runtime.

## 3.1 P1 integration seam — decision

Preferred order:
1. Keep the Omni Gateway as planning/user control surface.
2. Keep Human Bridge as pairing and human checkpoint surface.
3. Keep Browser Gateway as browser execution and lease/evidence surface.
4. Add a typed Governor adapter at the trusted server-side command/worker boundary. Derive agent identity, owner and capabilities from server-controlled registry/session state; ignore caller-supplied capability claims.
5. For a first slice, permit only a low-risk read-only operation on an exact allowlisted public host in a test context. Keep interactive commands blocked until per-action policy is enforced by the actual worker.
6. Do not treat a successful policy decision as execution evidence; record and reconcile the worker result separately.



## 2.4 Persistent Operator Worker — policy enforcement inspection

Files:
- `tools/midad-browser-runtime/operator_worker.py`
- `tools/midad-browser-runtime/automation_policy.py`
- `tools/midad-browser-runtime/test_automation_policy.py`
- `tools/midad-browser-runtime/README-OPERATOR-MODE.md`

Verified source behavior:
- The worker imports `evaluate_action` from `automation_policy.py` and calls it in `_evaluate_command_policy` before session startup or command execution.
- It derives the owner from the worker's configured `MIDAD_OPERATOR_OWNER_USER_ID`, checks profile owner binding, and builds the policy request from the selected account profile, platform, target host/path and job ID.
- Legacy account profiles default to `read_only`; a profile must explicitly declare `scoped_autonomy` before reversible actions such as click/fill/update can pass.
- The worker calls `evaluate_action(..., approval=None)`. Therefore high-impact actions remain blocked by the policy, even if a queued job contains an approval-shaped object. This matches the README statement that the worker does not accept approval objects from job input.
- The policy validates owner, account, platform, exact host, path, allowed action, expiry and consumed state for an approval object. That is policy validation only; it does not perform atomic consumption.
- The worker's queue lease is validated and renewed before processing; results and evidence are written through the existing Browser Gateway.

Documentation reconciliation:
- `MIDAD_BROWSER_EXECUTION_FABRIC.md` contains an older statement that `automation_policy.py` is not wired into the worker. The current `main` source imports and invokes it. Treat that architecture statement as stale and update it in a later documentation-only correction after this audit is reviewed.
- The separate `tools/midad-browser-agent/action_policy.py` is the policy module that remains unwired into the interactive Supabase Browser Gateway; it must not be confused with the wired `automation_policy.py`.

**Interpretation:** the safest next step is not to weaken the worker or accept approvals from job payloads. The trusted gateway must resolve and atomically consume an owner approval, then pass a narrowly scoped, verifiable authorization result through a trusted channel. Until that exists, high-impact actions stay blocked.

## 2.5 Live Supabase target check

A read-only inspection was performed against the currently connected project:
- Project: `midad-core`
- Ref: `btkxsrqjgriaafzsacei`
- Region: `eu-central-1`
- Database: PostgreSQL 17.12
- Project state at inspection: `ACTIVE_HEALTHY`

Metadata queries returned no matching objects in this project:
- `public.midad_approvals`
- `public.midad_human_tasks`
- `public.midad_browser_jobs`
- `public.midad_human_bridge_sessions`
- `public.midad_create_payment_intent_from_approval(uuid,uuid)`

The source repository contains migrations and Edge Functions referencing these objects, but this currently connected `midad-core` project does not expose the corresponding tables/functions. The legacy project previously associated with those functions is not a valid writable target in the current operating context.

**Interpretation:** do not create a new approval schema in `midad-core` as a shortcut and do not attempt writes to the legacy project. First establish the intended production project mapping, deployment provenance and schema ownership. Until then, database-backed approval integration is `BLOCKED`; keep work limited to repository-level contracts and isolated tests.


## 3. Required target design

Use a **shared policy library / policy contract** plus **per-boundary enforcement adapters**, rather than a new central service by default.

1. **Identity adapter:** derive owner, agent and session from authenticated server-side context. Never trust owner IDs or capability lists supplied by task text.
2. **Policy decision:** evaluate operation, exact target, environment, data class, agent identity, grants and authorization. Default deny.
3. **Approval service:** create approvals only after explicit human consent; bind to owner, agent, operation, target, task/run ID, expiry and unique approval ID.
4. **Atomic consumption:** executor consumes approval exactly once in a transaction or equivalent compare-and-set operation before the side effect. Replays and concurrent second consumes must fail.
5. **Tool adapter:** preserve the existing browser, Supabase, GitHub, file, communication and financial-specific policies. A general capability does not override a narrower tool policy.
6. **Evidence:** record decision, policy version, grant reference, approval reference, operation/target hash, executor identity, result and timestamps. Never store bearer tokens or secrets in evidence.
7. **Failure behavior:** if identity, policy, approval, audit or revocation checks are unavailable, high-impact actions fail closed.

## 4. Priority source audit still required

Before implementing P1:
- Review the existing Browser Gateway policy and worker implementation at runtime; source audit confirms the action-policy module is not wired into the interactive gateway.
- Inspect `midad_orchestrator` and Factory Governor execution/dispatch call sites to distinguish model planning from tool execution.
- Reconcile source migrations and the intended writable Supabase project. The connected `midad-core` project lacks the referenced approval/task/browser/session objects; do not create them until ownership and target mapping are verified.
- Confirm deployed Edge Function revisions and configuration through authorized read-only service inspection.
- Map every tool execution entry point and identify bypass paths.
- Check whether any existing server-side approval function already supports atomic, one-use consumption; reuse it if suitable.
- Review CORS, token transport, session revocation, rate limits and audit completeness.

## 5. P1 implementation sequence

1. Add contract tests around the existing Agent Governor policy module for identity and approval-binding edge cases.
2. Build a small server-side adapter that accepts a typed operation envelope and trusted identity context; no tool execution in the first slice.
3. Add an atomic approval-consumption primitive only after the existing schema and transaction mechanisms are verified.
4. Integrate first with one low-risk internal tool path in a test environment.
5. Add negative integration tests proving scope mismatch, stale grants, replay and missing audit fail closed.
6. Integrate browser and other tools individually, preserving their own policies.
7. Keep Omni Gateway, Human Bridge and Browser Gateway responsibilities separate.

## 5.1 Repository-only trusted adapter contract — implemented

Files added:
- `tools/midad-agent-governor/trusted-gateway-adapter.mjs`
- `tests/midad-trusted-gateway-adapter.test.mjs`

The adapter accepts only separately resolved trusted context (agent identity, active grant, target, environment and optional server-resolved approval). It validates owner/agent binding, grant status/expiry/revocation, exact operation and target scope, then delegates to the existing Agent Governor. It does not execute tools, query Supabase, mint approvals or consume them.

For high-impact decisions, even a policy `ALLOW` is downgraded to `PENDING_CONSUMPTION`. `finalizeApprovedOperation` returns `ALLOW` only when supplied a matching trusted receipt proving that the approval was consumed atomically for the same owner, agent, operation, target and task. The receipt is a contract input and must be obtained from a trusted server-side transaction/RPC; it is not a signature or self-authenticating token.

TDD evidence: CI first failed at the new test because the adapter module did not exist (`ERR_MODULE_NOT_FOUND`); after implementation the adapter tests passed. Full repository CI passed at commit `da0825618b0a43e4b291138b0d5736fe5288a54f`. Governance registration and manifest contract were then updated; a new full CI run is pending.

**Status:** repository contract implemented and tested; not connected to any live gateway or database.

## 6. Explicit non-changes

- No Edge Function deployed or changed.
- No database migration, table, RLS policy or approval record changed.
- No new gateway, queue, scheduler or paid resource provisioned.
- No live agent dispatch or tool execution enabled.
- PR #437 remains draft and unmerged.

## 7. Current status

| Area | State | Evidence |
|---|---|---|
| Omni Gateway source reviewed | `VERIFIED` (source only) | Owner-bound bridge session and AI/planning action paths inspected |
| Human Bridge source reviewed | `VERIFIED` (source only) | Pairing, owner-scoped task list/update and browser resume path inspected |
| Trusted adapter contract | `VERIFIED` (repository CI) | New server-context adapter, pending-consumption state and receipt contract; no live wiring |
| Atomic one-use approval consumption | `BLOCKED` for current live target | Payment-specific RPC exists in source, but `midad-core` has no matching table/function; no generic action approval consume path established |
| Browser Gateway source audit | `VERIFIED` (source only) | Owner-bound sessions, worker OIDC, leases, allowlists and evidence ledger inspected; interactive action-policy gap documented |
| Live runtime/deployment verification | `BLOCKED` | Browser worker source is present; no current live worker evidence. Current `midad-core` schema does not match the source migration set |

**Next action:** resolve the intended writable project and migration provenance; then implement a server-side atomic consume function only after schema ownership is verified. Keep high-impact browser actions blocked.
