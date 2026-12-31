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
Search and repository references confirm an existing browser-specific gateway with MCP-style tool dispatch and a separate browser execution policy. The complete source and its current deployed revision were not fully audited in this pass.

**Interpretation:** this is a likely enforcement integration point for browser operations, but must be inspected in full before any code change. Preserve browser-specific origin, host, session, human-gate and action restrictions.

### 2.4 Factory Governor and Continuity

Existing Factory X architecture documents describe:
- Agent registry and bounded parallelism.
- Existing Factory Governor planning and coordination.
- Runtime evidence and readiness checks.
- Continuity Ledger task envelopes, leases, checkpoints, idempotency and append-only execution evidence.

The architecture docs also state that some continuity worker/ledger sources are not deployed or connected. Do not infer live dispatch from source presence.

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
- Read the complete Browser Agent Gateway and its existing policy module/tests.
- Inspect `midad_orchestrator` and Factory Governor execution/dispatch call sites to distinguish model planning from tool execution.
- Inspect database migrations and current RLS/constraints for human tasks, approvals and bridge sessions. Do not infer schema guarantees from TypeScript alone.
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
| Generic execution enforcement | `PENDING` | No common Governor call visible in inspected Omni path |
| Atomic one-use approval consumption | `PENDING` | Not established by inspected Human Bridge source |
| Browser Gateway full audit | `PENDING` | Source and policy tests not yet fully inspected |
| Live runtime/deployment verification | `BLOCKED` | No current authorized runtime evidence in this audit |

**Next action:** complete the Browser Agent Gateway + policy audit, then inspect existing approval schema/functions before choosing the smallest safe integration seam.
