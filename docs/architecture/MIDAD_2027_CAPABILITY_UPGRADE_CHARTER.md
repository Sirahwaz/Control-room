# MIDAD 2027 Capability Upgrade Charter

**Effective date:** 2027-01-01  
**Scope:** MIDAD / DOTBHAI / MYSUN ecosystem  
**Operating principle:** Audit → Preserve → Repair → Integrate → Upgrade  
**Execution model:** Evidence-first, least privilege, zero-cost by default.

## Mission

Increase the practical intelligence, engineering quality, autonomy, security, resilience and revenue-delivery capability of the existing MIDAD ecosystem. This charter upgrades owned systems and workflows; it does not claim to change the underlying model or create unrestricted access.

`INTELLIGENCE → REASONING → ENGINEERING → AUTHORIZATION → EXECUTION → DELIVERY → PAYMENT → LEARNING`

## Capability levels and measurable gates

| Level | Capability | Acceptance evidence | Current gate |
|---|---|---|---|
| L0 — Observe | Read-only inventory, health, provenance and drift detection | Timestamped inventory, source/version, health checks and explicit unknowns | PARTIAL; remote Desktop Commander was offline at the 2027-01-01 check |
| L1 — Reason | Multi-step decomposition, evidence grading, contradiction detection and risk analysis | Reproducible task plans; claims linked to source evidence; confidence and uncertainty recorded | PARTIAL; existing model routing is not proof of provider reliability |
| L2 — Engineer | Repository-aware implementation, TDD, static checks, regression tests and CI | Failing reproduction test before fixes; focused/full tests; reviewable diffs and CI evidence | PARTIAL; repository components and test suites exist |
| L3 — Governed action | Trusted identity, scoped capability grants, policy checks and atomic human approval | Default-deny and bypass tests; replay protection; server-side approval consumption; append-only audit | BLOCKED for live approval consumption pending authoritative service/schema reconciliation |
| L4 — Isolated simulation | Disposable synthetic-only execution with infrastructure-enforced deny-egress | Signed runner attestation, no host mounts/secrets, resource limits, kill-switch test, replay and teardown proof | BLOCKED; application-level admission checks are not a sandbox |
| L5 — Multi-agent operation | Delegated task graph, bounded parallelism, isolated agent scopes, peer review and recovery | Harmless synthetic task completed by at least two agents through governed dispatch with reconciled evidence | PARTIAL; workforce planner remains plan-only, no live dispatch verified |
| L6 — Revenue delivery | Evidence-qualified opportunity, defined deliverable, acceptance and payout tracking | Verifiable customer need, scope, delivery proof, approval trail and actual payment evidence | PARTIAL; Revenue Leak Hunter MVP exists; current opportunity pipeline requires fresh audit |
| L7 — Continuous assurance | Health, drift, anomaly detection, rollback, incident learning and capability regression | Scheduled/triggered checks, tested recovery, no secret leakage, maximum three repair attempts per incident | PARTIAL; components exist but end-to-end coverage is not established |

## Cross-cutting controls

1. No rebuild where an existing component can be repaired or extended safely.
2. No paid resources, subscriptions, credits, purchases or financial commitments without explicit approval for that specific action.
3. No secrets in source, logs, evidence artifacts or model prompts; use existing secret stores and least privilege.
4. No agent may mint its own approval, widen its scope, impersonate an owner or consume another agent's grant.
5. External send, publish, deploy, delete, permission changes, security tests against live targets and financial actions require explicit human approval.
6. Level 4 accepts synthetic data only and stays dormant unless infrastructure isolation is independently attested.
7. Preserve sanitized append-only evidence: timestamp, actor, task/run ID, source/version, policy decision, test result and artifact hashes.
8. Limit automated repair to three attempts per incident; quarantine uncertain side effects and escalate.
9. Parallelize independent read-only audits and isolated tests only. Serialize writes to shared files, state, approvals and deployments.
10. Report `VERIFIED`, `PARTIAL`, `PENDING`, `BLOCKED` or `FAILED`; never equate a document, unit test or CI pass with live activation.

## Initial execution queue — 2027-01-01

### A. Re-establish trusted engineering access

- Reconnect Desktop Commander Remote and verify device freshness before any local mutation.
- Recheck Hermes API health, authenticated route and Gateway state; previous repair evidence exists, but today's live check is pending because the device is offline.
- Keep Hermes bound to loopback unless a separately reviewed, authenticated relay design is approved.

### B. Close the Agent Gateway authority gap

- Identify the authoritative human-approval service, owner identity source, deployment project and schema/migration provenance.
- Reconcile existing MIDAD Human Bridge / Browser Gateway / operator worker boundaries before changing anything.
- Implement only against the verified source of approval truth; test replay, concurrency, target substitution, expiry, revocation and audit failure.

### C. Establish real Level 4 infrastructure

- Evaluate available authorized infrastructure without spending or provisioning paid resources.
- Reject user-space container emulation as proof of kernel/network isolation.
- Require infrastructure-enforced egress denial, disposable filesystem, no host mounts, no production secrets, process/resource limits, kill switch and teardown evidence.
- If no compliant runtime exists, retain BLOCKED and run only deterministic in-process synthetic tests.

### D. Activate governed multi-agent execution

- Preserve Workforce Runtime, Execution Fabric and existing model orchestration responsibilities.
- Keep planning separate from dispatch.
- First live proof must be harmless and synthetic, with two or more isolated agents, explicit grants, traceable delegation, peer review, cancellation and reconciled evidence.

### E. Revenue delivery track

- Audit and preserve the existing Revenue Leak Hunter JSONL ledger and outbound hard-block.
- Qualify ecommerce opportunities using verifiable public evidence, estimated effort, a concrete deliverable and acceptance criteria.
- Do not send outreach or make commercial commitments without explicit approval.
- Track delivery and payment separately; leads, views and clicks are not revenue.

## First-cycle scorecard

The scorecard is evidence-based, not a claim of superhuman intelligence. Measure:

- Task success rate on a versioned benchmark set.
- Critical-claim evidence coverage and contradiction-detection rate.
- Regression escape rate and reproducible test coverage.
- Unauthorized-action denial rate, approval replay resistance and audit completeness.
- Recovery time, false-positive rate and repair attempts per incident.
- Multi-agent task completion with scope isolation and independent review.
- Qualified opportunities, accepted deliverables, conversion and verified receipts.
- Runtime cost per successful task; default target is zero incremental spend unless explicitly approved.

No numerical target is declared until a reproducible baseline is collected. Targets must be set from measured baselines and risk tolerance, not invented performance claims.

## Change control

This charter does not authorize production deployment, PR merge, schema mutation, external outreach, payment or infrastructure spend. Those remain separate approval gates. Update this document only when new evidence changes a capability state or an acceptance criterion.
