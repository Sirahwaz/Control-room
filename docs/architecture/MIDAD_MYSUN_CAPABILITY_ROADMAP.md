# MIDAD / DOTBHAI MYSUN Capability Roadmap

**Version:** 1.2  
**Updated:** 2026-12-31  
**Status:** Active engineering roadmap  
**Owner:** MIDAD ecosystem  
**Operating mode:** Audit → Preserve → Repair → Integrate → Upgrade

## Mission

Continuously raise MIDAD's practical operating capability across intelligence, engineering, security, simulation, orchestration, reliability and revenue delivery. The roadmap upgrades MIDAD's owned infrastructure and agent runtime; it does not claim to modify the underlying ChatGPT model or grant unrestricted access.

The target operating loop is:

`DISCOVER → AUTHORIZE → PLAN → EXECUTE → TEST → VERIFY → RECORD → LEARN → RECOVER`

Every operation ends with an evidence-backed state: `VERIFIED`, `INFERRED`, `PENDING`, `BLOCKED` or `FAILED`.

## Non-negotiable engineering rules

1. Audit existing repositories, services, contracts, data, logs and runtime before changing anything.
2. Preserve working components. No parallel queue, scheduler, database, orchestrator or replacement service without measured evidence and a migration plan.
3. Default to read-only inspection and zero-cost execution. No paid resource, subscription, top-up or external commitment without explicit approval.
4. Use least-privilege capability grants. Agents cannot self-escalate, mint approvals, change target scope or approve their own actions.
5. Require exact written authorization for active security testing. Production, financial, external-send, publish, delete, deploy and permission-changing actions require explicit human approval.
6. Level 4 remains dormant by default and synthetic-only. External network isolation must be enforced by the runner, not assumed from application code.
7. Preserve sanitized, append-only evidence with provenance, hashes, versions and replay information. Never log secrets.
8. Maximum three repair attempts per incident. Quarantine uncertain side effects rather than blindly replaying them.
9. Test before behavior changes; run repository-focused and full CI verification. Never claim runtime integration from unit tests alone.
10. Keep high-impact and irreversible operations behind a tested kill switch and human checkpoint.

## Architecture target

Use the existing MIDAD Distributed Runtime Fabric as the coordination substrate. Keep business mission ownership in the existing source systems (Forge, Revenue Runtime, Browser Gateway, human-task router and other domain services). The Fabric coordinates execution leases and evidence; it must not create duplicate mission state.

- **MYSUN Intelligence Core:** task decomposition, evidence reasoning, model/provider selection and learning.
- **Agent Gateway / Governor:** trusted policy decision point before tool execution; identity, scoped grants, approval verification and atomic one-use approval consumption.
- **Distributed Runtime Fabric:** node enrollment, capability matching, leases, idempotency, checkpoints, cancellation and recovery.
- **Engineering Agents:** repository audit, code changes, test generation, CI and release preparation.
- **Security / RedLab Agents:** defensive analysis, fraud-pattern simulation, static analysis and explicitly authorized validation.
- **Level 4 Simulation Vault:** deterministic synthetic scenarios in a disposable, externally isolated runner.
- **Multi-Agent Orchestrator:** task graph, role assignment, bounded parallelism, evidence packets, peer review and conflict resolution.
- **Recovery / Sentinel:** health, anomaly detection, quarantine, recovery coordination and explainable read-only control-room telemetry.
- **Revenue Intelligence:** evidence-backed opportunity qualification and delivery tracking; payment and payout remain separately authorized domains.

## Delivery phases and gates

### P0 — Baseline and architecture preservation
**Status: VERIFIED for existing repository artifacts; ongoing for live runtime.**

- [x] Agent Governor deterministic policy module and policy tests exist in PR #437.
- [x] Level 4 in-memory synthetic event simulator and deterministic replay tests exist in PR #437.
- [x] Sentinel isolated control-room UI exists; backend remains disconnected.
- [x] Distributed Runtime Fabric architecture documents existing state ownership and integration boundaries.
- [ ] Reconcile current repository contracts and live service state before any runtime wiring.
- [ ] Keep PR #437 draft and unmerged pending review/approval.

**Progress:** Omni Gateway, Human Bridge, Browser Gateway and Persistent Operator Worker source have been inspected. The worker calls `automation_policy.py` before execution and passes `approval=None`, so high-impact actions remain blocked. The separate `action_policy.py` is not wired into the interactive gateway. A repository-only adapter now requires a trusted server context and turns high-impact `ALLOW` decisions into `PENDING_CONSUMPTION` until a matching atomic-consumption receipt is supplied. The connected `midad-core` project has no matching approvals/tasks/browser/session tables or payment-approval RPC; schema integration remains blocked pending project/migration provenance. See `MIDAD_AGENT_GATEWAY_AUDIT_20261231.md`.

**Progress:** repository-only trusted gateway adapter and contract tests are present. Latest verified PR head is `d9e7ad6c8d06b2330809b83c932288793a1a974e`; GitHub Actions run `52943300588` completed successfully. Adapter tests: 10/10; Level 4 simulator tests: 8/8. This is repository CI evidence only, not live enforcement.

**Live inventory (2026-12-31):** selected `midad-core` project is ACTIVE_HEALTHY, PostgreSQL 17; 15 tables were listed across inspected schemas, with only `midad_ops.tasks` and `midad_ops.task_runs` matching the approval/task/session/runtime inventory query. Seventeen migrations and eight active Edge Functions were listed; the current inventory did not include the expected agent approval/human-task/session service. See `docs/audits/MYSUN_RUNTIME_REUSE_AUDIT_20261231.md`. **Exit gate:** reconcile the authoritative human-approval owner and intended deployment/project before schema or function work.

### P1 — Trusted Agent Gateway (highest priority)
**Status: BLOCKED for live approval consumption — current midad-core inventory does not expose the approval/task/session contract required by the adapter.**

Build on the existing MIDAD gateway and auth components after audit. Do not introduce a second gateway if a suitable existing service can be extended.

Required capabilities:
- Authenticate agent and derive owner identity from trusted session/enrollment.
- Validate typed operation, exact target, environment and data classification.
- Evaluate Agent Governor policy before every tool call.
- Resolve scoped, short-lived grants server-side; reject missing, expired, revoked or mismatched grants.
- Create approvals only after explicit human consent and bind them to owner, agent, operation, target, run ID and expiry.
- Atomically consume one-use approvals before execution; prevent replay.
- Apply tool-specific policy and preserve existing browser, Supabase and provider controls.
- Emit append-only decision and execution evidence without secrets.
- Deny by default on policy, identity, audit or approval service failure.

**Tests / acceptance:** default-deny, identity spoofing, scope mismatch, expired/revoked grant, approval replay, concurrent approval consumption, target substitution, audit failure and tool-specific policy composition. Integration tests must prove the gateway—not an agent—creates and consumes approvals.

**Exit gate:** all tool execution paths under the selected runtime pass through the gateway; bypass tests fail closed. Until then, Governor remains advisory/experimental.

### P2 — Level 4 Disposable Simulation Runner
**Status: PARTIAL / BLOCKED — deterministic simulator and fail-closed admission contract are covered by CI; no infrastructure runner proves deny-all network isolation yet.**

Required controls:
- Disposable runtime and ephemeral filesystem/storage.
- Network egress denied at infrastructure level, with a test proving denial.
- Synthetic-only identities, credentials, targets, financial records and event streams.
- Resource/time/process limits; no host mounts or production credentials.
- Kill switch tested before each run.
- Versioned scenario manifest, runner image digest, seed, event trace, hashes and append-only audit sink.
- Deterministic replay and teardown attestation.
- No malware payloads, credential theft, persistence, stealth/evasion, exfiltration or destructive host actions.

Scenario families: account takeover, session abuse, MFA fatigue, synthetic privilege transitions, mock data exposure, payment replay and settlement mismatch, SEPA mandate/return/recall patterns, API authorization failures, webhook replay and virtual ransomware impact.

**Reuse audit:** existing MNCF worker provides bounded workspace and subprocess controls but does not prove network isolation; the Continuity GitHub runner intentionally makes an HTTPS request to `example.com`. Standard GitHub Actions contract CI is not a deny-egress sandbox. Reuse these for tests only. See `docs/audits/MYSUN_RUNTIME_REUSE_AUDIT_20261231.md`. The admission validator is a contract gate only: it does not create a sandbox, block egress or verify signatures itself; it must consume a server-verified infrastructure attestation. Its 10 tests are now wired into the MNCF contract workflow. **Exit gate:** infrastructure-enforced isolation, kill-switch, synthetic-data, replay and teardown tests pass. No live targets or financial rails.

### P3 — Multi-Agent Orchestrator
**Status: PARTIAL — repository inventory completed; live multi-agent delegation is not verified.**

- Reuse existing `workforce-runtime.mjs`, `execution-fabric.mjs`, MIDAD model orchestrator, MNCF and source-owned queues; do not add a parallel scheduler or duplicate mission store.
- Build typed task DAGs with explicit dependencies, input/output schemas and evidence requirements.
- Assign specialist roles by capability and least privilege.
- Enforce bounded concurrency, budgets, deadlines, max-three retries and cancellation.
- Require independent evidence review for security findings and high-impact changes.
- Detect conflicting outputs; retain provenance and dissent rather than silently merging.
- Human checkpoint for high-impact decisions.
- Prevent agents from sharing credentials or inheriting each other's grants.

**Inventory finding:** `workforce-runtime.mjs` compiles agent plans and bounded parallel waves; `execution-fabric.mjs` selects adapters/substrates and plans waves; `midad_orchestrator` performs model/provider routing. These are separate responsibilities. Source presence does not prove end-to-end delegated execution. Local workforce/runtime-evidence/runtime-readiness tests passed 29/29, but the planner explicitly remains `PLAN_ONLY_NO_DISPATCH`. **Exit gate:** a harmless synthetic task completes through two or more agents with traceable delegation, isolated scopes, peer review and reconciled evidence.

### P4 — Hermes and distributed runtime integration
**Status: PARTIAL / BLOCKED — Desktop Commander is connected; Hermes gateway health is not reachable yet.**

- [x] Re-check Desktop Commander connectivity: `localhost` is Online (Desktop Commander 0.3.9, Linux/Docker, Node 22.23.3, Python 3.11.2).
- [x] Confirm the Hermes gateway process recorded by the local PID file is alive; its expected `127.0.0.1:8642/health` endpoint was not reachable during this audit.
- [x] Confirm the configured 9Router OpenAI-compatible `/v1/models` endpoint responds HTTP 200 and currently lists 1,161 model IDs; this does not prove any provider connection or successful inference.
- [ ] Reconcile the Hermes gateway process/listener and audit model provider connectivity, network exposure and secrets handling.
- Preserve current working installation; repair only confirmed defects.
- Enroll runtime as a Fabric node with owner-bound identity, fresh heartbeat and explicit capabilities.
- Route only harmless read/test tasks through the Agent Gateway first.
- Verify task claim, lease expiry, cancellation, recovery, evidence and revocation end to end.

**Exit gate:** one harmless task is completed and independently reconciled; no stale heartbeat or unverified provider state is accepted as READY.

### P5 — Sentinel read-only integration
**Status: PENDING — UI exists; backend disconnected.**

- Re-audit Supabase RLS, table exposure, Edge Function auth and existing gateway routes.
- Resolve security findings with table-by-table access intent; do not blindly add policies.
- Use the existing auth boundary and a dedicated read-only audience/scope.
- Expose health, overview, sanitized module summaries and cursor-based events only.
- No browser-to-database access, service-role key, raw secrets or unrestricted event payloads.
- Add correlation IDs, audit records, rate limits and contract tests.

**Exit gate:** authenticated read-only responses, RLS tests and negative authorization tests pass. UI must display NOT_CONFIGURED or DEGRADED when backend evidence is absent.

### P6 — Revenue and delivery intelligence
**Status: PARTIAL — existing Revenue Runtime and Revenue Leak Hunter assets require current audit.**

- Preserve existing no-paid-dependency MVP, JSONL audit ledger and outbound hard-block.
- Qualify opportunities with source evidence, confidence, expected effort, delivery criteria and payout constraints.
- Separate discovery, proposal drafting, outreach, delivery, invoicing and payment states.
- No external outreach, purchase, payment, transfer or commitment without the required approval.
- Measure actual conversion and delivered value; do not label views, clicks or unverified leads as revenue.

**Exit gate:** a traceable opportunity-to-delivery workflow with verified evidence and no unauthorized external side effects.

## Parallel work policy

Parallelize independent read-only audits and isolated test tasks. Do not parallelize writes to the same file, shared production state, approval consumption, financial actions or deployments. Assign one owner to each write surface and reconcile all results before advancing a dependent phase.

## Current execution queue

1. **P1-Approval ownership:** identify the authoritative human-approval service and deployment project; keep live consumption blocked until identity, schema and provenance match.
2. **P2-Runner enforcement:** supply and verify infrastructure-signed deny-egress attestation, disposable runtime, kill switch and teardown evidence; do not treat contract CI as a sandbox.
3. **P3-Dispatch seam:** extend the existing Workforce Runtime / Execution Fabric only after proving trusted dispatch, task ownership, isolated grants and reconciled evidence.
4. **P4-Hermes check:** wait for a fresh device/runtime connection, then perform a read-only audit.
5. **P5-Sentinel security:** inspect exact Supabase advisor findings and RLS/table exposure before proposing any changes.

## Decision and change log

| Date | Decision / evidence | State |
|---|---|---|
| 2026-12-31 | Agent Governor policy and Level 4 synthetic simulator are present in draft PR #437; CI checks reported green in the current PR snapshot. | VERIFIED (repository CI only) |
| 2026-12-31 | Level 4 disposable runner and live Agent Gateway enforcement are not connected. | PENDING |
| 2026-12-31 | Sentinel UI is deployed separately but backend integration remains disconnected. | PENDING |
| 2026-12-31 | Hermes runtime integration awaits fresh connectivity and audit. | BLOCKED |
| 2026-12-31 | Roadmap approved by user for ongoing maintenance and incremental implementation. | VERIFIED |
| 2026-12-31 | Omni Gateway, Human Bridge and Browser Gateway source audit completed; existing boundaries preserved and interactive browser policy gap documented. | VERIFIED (source only) |
| 2026-12-31 | Preferred P1 seam is Governor enforcement at the existing trusted browser command/worker boundary; no production wiring performed. | DECIDED / PENDING IMPLEMENTATION |
| 2026-12-31 | Operator Worker calls `automation_policy.py` before commands and supplies no approval object; high-impact operations remain fail-closed. | VERIFIED (source only) |
| 2026-12-31 | Connected `midad-core` project lacks `midad_approvals`, browser/human task/session tables and payment approval RPC. | VERIFIED (read-only metadata query); live approval integration BLOCKED |
| 2026-12-31 | Trusted gateway adapter contract and tests added; high-impact decisions require an atomic-consumption receipt before final ALLOW. | VERIFIED (PR CI run 52943300588 at d9e7ad6c) |
| 2026-12-31 | Live `midad-core` inventory reconciled: 15 tables, 17 migrations, 8 active Edge Functions; no matching approval/human-task/session runtime contract in the selected project. | VERIFIED (read-only inventory) |
| 2026-12-31 | Existing MNCF and GitHub runner inspected; neither proves deny-all network isolation for Level 4. | VERIFIED (source audit) |
| 2026-12-31 | Existing workforce planner and execution fabric identified as reuse seams; live multi-agent dispatch remains unverified. | VERIFIED (source audit) |
| 2026-12-31 | Level 4 runner admission contract and 10 fail-closed tests added; targeted test and syntax steps passed in PR #437 GitHub Actions run `52944065240` at code head `12162c535e91c243612ec118b0a6100e0c7a4834`. Full repository workflow was still in progress at last check. | VERIFIED (targeted CI steps) / PENDING (full CI) |

| 2026-12-31 | Desktop Commander `localhost` reconnected. Hermes PID-file process is alive but gateway health endpoint `127.0.0.1:8642/health` is unreachable; 9Router `/v1/models` returns HTTP 200 with 1,161 model IDs. No provider connection or end-to-end inference is claimed. | PARTIAL / BLOCKED (runtime audit) |

## Latest execution evidence

| 2026-12-31 | Local regression suite for Agent Governor, trusted gateway adapter, Level 4 simulator and Level 4 admission contract passed 38/38. | VERIFIED (local device test run) |
| 2026-12-31 | Workforce planner, plan integration, runtime evidence and runtime readiness suites passed 29/29; execution remains plan-only with no agent dispatch. | VERIFIED (local device test run) / PENDING (live delegation) |
| 2026-12-31 | MNCF Compute Fabric workflow watches the Level 4 admission module/test; admission contract tests and syntax validation both passed in GitHub Actions run `52968150260` on code/workflow commit `ec7fe6623648640da0d22f88cdbb720fcc5a863a`. | VERIFIED (CI success) |
| 2026-12-31 | Targeted local MNCF, Linux worker, Continuity runner and Level 4 admission suite passed 44/44; no live runner or production integration was performed. | VERIFIED (local device tests) |

## Definition of done

A capability is called **implemented** only when its source, tests, integration path, runtime behavior and evidence are verified. A document, passing unit test or successful CI run alone does not prove live activation. Every release must state what changed, what was preserved, what was tested, what remains blocked and whether any external side effect occurred.
