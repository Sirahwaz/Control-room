# MYSUN Runtime Reuse Audit — 2026-12-31

**Repository:** `Sirahwaz/Control-room`  
**Branch:** `feat/midad-agent-governor-level4-simulation-20261231`  
**Scope:** Existing orchestration, execution substrate, worker isolation and live `midad-core` inventory.  
**Method:** Source inspection plus read-only Supabase project, table, migration and Edge Function inventory. No database writes, deployments, paid resources or external actions.

## Executive result

**Decision: preserve and integrate; do not create a second orchestrator, queue or scheduler.**

The repository already contains several distinct orchestration/execution components. They are not interchangeable and do not establish that a single production-wide agent runtime is connected:

| Existing component | Verified source behavior | Boundary / limitation |
|---|---|---|
| `supabase/functions/midad_orchestrator/index.ts` | Model-role classification, provider/model routing, continuity context and inference calls | Intelligence/model orchestration; a model response is not proof of tool execution or a completed mission |
| `mobile/factory/x/workforce-runtime.mjs` | Compiles agent plans, validates agent/binding/adapter registries, checks sensitive payloads and constructs bounded parallel waves | Plan compilation only; current source returns `PLAN_ONLY_NO_DISPATCH` for blocked plans and is not evidence of live multi-agent delegation |
| `mobile/factory/x/execution-fabric.mjs` | Selects execution substrates from capability/resource/cost requirements and builds agent task waves | Dispatch planning; runtime evidence is required and no generic multi-agent execution should be inferred from the planner |
| `compute/mncf/runtime/worker.mjs` | Validates Forge manifests, constrains workspace paths/files, runs bounded lint/test/build commands and limits logs/time | Executes subprocesses. Source-level path/env limits do not prove network namespace isolation or deny-all egress |
| `compute/mncf/runtime/continuity-github-runner.mjs` | Authenticates node requests, validates owner-bound claims, lease tokens, attempts (1–3), and performs a bounded public probe | Explicitly performs an HTTPS request to `example.com`; it is not suitable as a no-egress Level 4 runner |
| Browser Gateway / Operator Worker | Existing browser-specific host/path/account policy and human checkpoints | Preserve browser-specific controls; do not bypass them with a generic agent policy |

## Live Supabase inventory

Read-only checks against project `midad-core` (`btkxsrqjgriaafzsacei`) returned:

- Project status: `ACTIVE_HEALTHY`; PostgreSQL 17.
- 15 tables across the inspected schemas.
- The only table names matching the approval/task/human/browser/agent/grant/session/runtime/orchestrator search were `midad_ops.tasks` and `midad_ops.task_runs`.
- 17 applied migrations were listed, including the private task registry and generic task dispatcher migrations.
- 8 active Edge Functions were listed. They include `midad-task-executor`, payment/fulfillment functions and model gateway; the live inventory did not list `midad_orchestrator`, `midad_omni_agent_gateway`, `midad_human_task_router` or a Continuity Ledger function.

This differs from older repository architecture notes that refer to broader historical project inventories. The current live inventory is the evidence to use for this integration decision. It does not prove that similarly named services do not exist elsewhere; it proves they were not present in this selected project's current inventory.

## Consequences for the roadmap

### P1 — Trusted Agent Gateway
**BLOCKED for live approval consumption.** The current project inventory does not expose the approval/task/session schema expected by the repository adapter. Do not create a new approval table or RPC until project ownership, migration provenance and the intended authoritative human-approval service are reconciled. Keep the repository adapter fail-closed and unconnected.

### P2 — Level 4 runner
**PARTIAL; no isolated runner yet.** Existing MNCF workers provide useful bounded execution patterns, but the inspected worker contract does not prove network isolation. The Continuity GitHub runner deliberately performs a public HTTPS probe. GitHub Actions contract CI has `contents: read` and a short timeout, but a normal hosted runner is not proof of deny-all egress. Reuse those components for safe contract testing only; do not run Level 4 scenarios there until an externally enforced isolation boundary and independent egress-denial test exist.

Required runner evidence before activation:
1. Disposable VM/container or equivalent isolation with no host mounts or production credentials.
2. Infrastructure-enforced deny-all egress, verified by attempted outbound connections failing.
3. Ephemeral storage, CPU/memory/process/time limits and no privileged host access.
4. Synthetic-only manifest and input validation.
5. Tested kill switch, append-only evidence and teardown attestation.
6. Deterministic replay with matching trace/output hashes.

### P3 — Multi-Agent Orchestrator
**PARTIAL — inventory completed; runtime delegation not verified.** Extend the existing workforce planner and execution fabric only after the dispatch seam, task ownership and evidence store are confirmed. Keep model routing, mission state, execution leases and domain queues separate. A synthetic two-agent integration test must prove delegated execution, isolated grants, peer review and reconciled evidence before claiming activation.

## Next safe implementation sequence

1. Keep PR #437 draft and unmerged.
2. Add no new production schema or service until approval ownership is established.
3. Specify the Level 4 runner contract and test its manifest, isolation-attestation, kill-switch and teardown interfaces in repository-only tests.
4. Audit the existing workforce planner's dispatch boundary and its test suite before changing behavior.
5. Wire the Agent Governor only at an identified trusted server-side tool boundary; preserve Browser Gateway and Supabase authorization as independent controls.

## Evidence and non-changes

- Source refs inspected: `MIDAD_DISTRIBUTED_RUNTIME_FABRIC.md`, `MIDAD_AGENT_PERMISSION_ORCHESTRATOR.md`, `midad_orchestrator/index.ts`, `workforce-runtime.mjs`, `execution-fabric.mjs`, MNCF worker and Continuity GitHub runner.
- Supabase project, table, migration and Edge Function inventories were read-only.
- No SQL, migration, Edge Function, secret, RLS policy, deployment or external side effect was performed.
- This audit verifies source and metadata only; it does not establish live end-to-end runtime behavior.
