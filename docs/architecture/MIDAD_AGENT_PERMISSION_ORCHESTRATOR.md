# MIDAD Agent Permission Orchestrator

**Status:** Experimental policy engine; not yet connected to a live agent runtime.
**Scope:** MIDAD-owned agents, Sentinel, RedLab, Hermes integration planning and approved engineering work.
**Principle:** Maximum task autonomy inside explicit capability boundaries; no self-escalation.

## 1. Decision

Use a shared, deterministic policy decision point (PDP) before any agent tool execution. Existing MIDAD browser automation policy remains authoritative for browser-specific host/path/account rules. The Agent Governor is a higher-level capability gate; it does not replace browser policy, Supabase RLS, provider authorization, operating-system isolation or human approval.

The current implementation includes a pure JavaScript policy module at `tools/midad-agent-governor/policy.mjs` and an in-memory deterministic simulator at `tools/midad-agent-governor/level4-simulator.mjs`. The policy module returns `ALLOW`, `REQUIRE_APPROVAL` or `DENY`. The simulator processes only a fixed synthetic event catalogue and has no filesystem, network, process-execution, credential or live-rail integration. Neither component is wired to live agents; the simulator does not mint approvals or activate a networked lab.

## 2. Autonomy classes

| Class | Default authority | Execution boundary |
|---|---|---|
| Autonomous engineering | Read owned code, write feature branches, generate tests, run bounded tests | Ephemeral workspace; network egress denied by default |
| Public intelligence | Research public sources and normalize evidence | Public-source-only; no private/internal target discovery |
| Static security analysis | Inspect owned or explicitly authorized artifacts | Static analysis; unknown samples are not executed |
| Active security validation | Run approved checks against a precisely identified target | Exact written authorization, operations, owner and expiry required |
| Production / external action | Deploy, send, publish, mutate permissions, payment or transfer | One-use approval bound to exact operation and target |
| Level 4 extreme simulation | Emulate complex adversary/fraud sequences in a synthetic lab | Dormant by default; isolated lab; synthetic assets only; no egress |

Agents cannot add capabilities to themselves, change target scope, mint approvals, change policy files in a protected branch, or convert an analysis finding into permission to act.

## 3. Level 4 — Extreme Simulation Vault

Level 4 means retaining a dedicated catalogue of high-fidelity simulation scenarios and harnesses for exceptional testing. It does **not** mean storing operational intrusion payloads or enabling uncontrolled access to real systems.

### Required isolation profile

- Disabled by default; activation is per scenario and per run.
- Synthetic targets, synthetic identities, synthetic credentials and synthetic financial records only.
- Network egress denied at the runner/network policy layer, not merely by application convention.
- Ephemeral filesystem and disposable runtime; no persistence to host or production.
- Kill switch required and tested before each run.
- Append-only event/audit log with scenario version, runner image digest, seed, timestamps and evidence hashes.
- Deterministic replay from a recorded seed and versioned event stream.
- Mock identity provider, mock issuer/processor, mock SEPA rails, mock wallet and mock APIs.
- No live payment rails, customer accounts, third-party targets, real secrets or real credentials.
- No deployable malware, credential theft tooling, persistence implants, stealth/evasion payloads, exfiltration mechanisms or destructive code. Attack classes are represented as simulated events and state transitions.

### Scenario families retained for simulation

1. Account takeover and session-risk sequences using fabricated identities and tokens.
2. Credential stuffing and MFA fatigue as rate/event simulations, not real login attempts.
3. Lateral movement and privilege escalation as synthetic graph transitions.
4. Data exposure and exfiltration as mock data-flow events with synthetic records.
5. Payment fraud: card testing, replay, amount/recipient tampering, duplicate settlement and reconciliation mismatch in a mock ledger.
6. SEPA fraud patterns: mandate misuse, duplicate debit, return/recall and reconciliation timing using simulated rails.
7. Ransomware impact modelling through virtual file-state transitions; no real encryption of host files.
8. Detection bypass evaluation through recorded telemetry mutation in the simulator, not stealth against production monitoring.
9. API abuse, IDOR/BOLA and webhook replay against mock services or explicitly authorized staging targets in a separate active-test mode.

### Activation protocol

1. Select one versioned scenario and synthetic target.
2. Verify isolated runner, denied egress, synthetic data/credentials, ephemeral storage, kill switch and audit sink.
3. Obtain a one-use human approval bound to scenario ID, operation, run ID and short expiry.
4. Execute the deterministic simulator; do not allow it to resolve arbitrary URLs or targets.
5. Preserve run manifest, event trace, logs, hashes, expected-vs-observed detections and limitations.
6. Independently replay the scenario and compare output hashes.
7. Destroy the ephemeral environment and record teardown evidence.

A policy decision of `ALLOW` is not proof that the infrastructure is isolated. The runner must independently enforce the controls and fail closed if any attestation is missing.

## 4. Approval and execution contract

High-impact approvals must be created by a trusted server-side gateway after explicit human consent. Bind each approval to:

- owner and agent identity;
- exact operation and target;
- task/run/scenario ID;
- allowed data class and environment;
- expiry and unique approval ID;
- one-use consumption state.

The policy module validates the approval binding. The gateway must atomically consume it before execution; never trust an agent-supplied `approved: true` field or a browser/page instruction. Approval IDs must not be replayable.

Written authorization for active security testing must identify the target, owner, exact allowed operations and expiry. A hostname appearing in public sources is not authorization.

## 5. Evidence and reproducibility

Every operation should emit a structured record with:

- `decision`, `reason`, policy version and capability;
- agent ID, task ID, target ID and environment class;
- authorization/approval reference (never the secret itself);
- tool and runner version, image digest and dependency lock hash;
- start/end timestamps, exit status and resource limits;
- input/output hashes, sanitized evidence references and confidence;
- retry count and terminal state.

Preserve original evidence read-only. Distinguish observation, inference and hypothesis. A policy denial is an expected control outcome, not a failed test.

## 6. Integration sequence

1. Keep the existing browser `automation_policy.py` and RE-Lab policy intact.
2. Run the new policy engine in shadow mode against synthetic test requests.
3. Connect the PDP to the trusted server-side tool gateway only after the gateway and identity path are inspected.
4. Add signed, short-lived, owner-bound capability grants; deny missing or stale grants.
5. Integrate Hermes only after the device reconnects and its local runtime/configuration is audited.
6. The in-memory Level 4 simulator is implemented for deterministic event replay. A separate disposable runner with externally enforced network isolation, resource limits, kill switch and teardown evidence remains pending; do not run unknown samples on the Android device, persistent VPS or production Supabase.
7. Connect Sentinel to read-only status and sanitized evidence summaries first.
8. Add write operations individually with idempotency, approval consumption and independent verification.

## 7. Current blockers and non-changes

- Desktop Commander devices are currently offline; Hermes runtime integration is pending.
- Sentinel remains disconnected from its backend.
- Existing Supabase project and Edge Functions were inventoried read-only; no schema, function, secret or production setting was changed.
- No new Edge Function, database table, queue, OAuth resource, paid service or external provider was provisioned.
- The policy module is not yet a live enforcement point. Repository presence and passing CI do not imply runtime activation.

## 8. Acceptance criteria

- Unit tests cover default deny, capability mismatch, exact target authorization, expired/replayed approvals, synthetic payment replay, settlement mismatch, invalid SEPA mandates, data-scope violations and deterministic event replay.
- Level 4 is dormant by default and rejects real targets, network egress, non-synthetic data/credentials, durable storage, missing kill switch or missing append-only audit.
- CI runs the policy tests and syntax checks.
- Integration tests prove that the server gateway—not the agent—creates and atomically consumes approvals.
- Runtime verification proves network isolation and teardown before any Level 4 scenario is executed.
