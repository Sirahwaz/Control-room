# MIDAD External Agent Tools — Integration Register

**Decision date:** 2026-11-30  
**Owner:** MIDAD Factory X  
**Decision:** Register DAIV, Friday and CLI-Anything as bounded candidates; preserve current Factory X orchestration and execution contracts.

## Integration decision

| Candidate | Intended role | Current state | Decision |
|---|---|---|---|
| [DAIV](https://github.com/srtab/daiv) | Self-hosted coding agent: issue → plan → approved patch → pull/merge request; API and MCP handoff | `PENDING` — no host or adapter verified | **P0 candidate** after a private worker host and sandbox pass preflight |
| [Friday](https://github.com/splashxmoon/friday) | Local team of coding CLIs, shared task board, agent messages, isolated Git worktrees and cross-agent review | `PENDING` — desktop workstation and MIDAD adapter absent | **P1 candidate** for an authorized workstation/remote-desktop node |
| [CLI-Anything](https://github.com/HKUDS/CLI-Anything) | CLI harness generation/installation to make selected desktop software agent-addressable | `PENDING` — no harness installed or audited | **P2 adapter layer**; enable per target application only |
| [LobsterAI](https://github.com/netease-youdao/LobsterAI) | Desktop personal agent for files, browser, office and media tasks | `DEFERRED` — desktop-first and overlaps existing MIDAD browser/agent surfaces | Do not add as another core runtime yet |

## Why this order

1. **DAIV first:** its GitHub/GitLab webhooks, Jobs API and MCP endpoint map cleanly to MIDAD's existing source-control workflows. The upstream project documents a Docker Compose stack with application, database, Redis, worker and scheduler, plus sandboxed command execution and configurable network egress. This is a host-dependent runtime, not a lightweight library.
2. **Friday second:** its multi-agent collaboration model is valuable for coding, but it expects a supported local desktop OS and existing authenticated coding CLI installations. Its local loopback service is not a public mobile service. Do not tunnel it publicly or expose local credentials.
3. **CLI-Anything third:** treat each CLI harness as an individual software adapter requiring provenance, license, dependency, command-scope and output validation. Installing the hub alone does not make every community harness trusted.
4. **LobsterAI deferred:** its current upstream release history includes a recent engine migration to DeepSeek Harness. Reassess after comparing its permissions, sandbox, integration surface and resource footprint against the DAIV/Friday path; do not install overlapping desktop runtimes merely to increase tool count.

## MIDAD integration boundary

- Factory X remains the only provider/capability planner.
- Existing `agent-orchestration`, `self-hosted-agent-runtime`, `GitHub Actions`, native host connectors and MIDAD control-plane modules remain authoritative.
- New capabilities: `code-agent-execution` and `agent-cli-adapters`.
- New provider candidates: `daiv` and `friday`; DAIV requires signed runtime evidence for code execution. Friday remains a local-host candidate until a trusted host adapter exists.
- New adapters: `daiv-code-agent-pending`, `friday-local-agent-pending`, and `cli-anything-harness-pending`.
- All three adapters explicitly use `execution: none`. No `agent-bindings.registry.json` entry points at them, so adding these records cannot make them dispatchable.
- No second queue, scheduler, task database, account registry, secret store or orchestrator is introduced.
- `midad-intelligence` remains a separate read-only opportunity-discovery workspace.

## Activation gates — DAIV

Before any real run:

1. Pin a reviewed upstream release/commit and complete license, dependency, SBOM and vulnerability checks.
2. Select an existing owner-approved private host. Verify CPU, RAM, disk, persistent database/Redis storage, TLS, backups and cost ceiling before installation.
3. Run DAIV in an isolated container/sandbox, not on the host's unrestricted filesystem. Deny outbound network by default and allowlist only required GitHub/GitLab, model and package endpoints.
4. Use least-privilege repository-specific GitHub App/webhook scopes. Do not use a broad personal access token or copy secrets into Git.
5. Put model credentials in the trusted server secret store. A model/provider account being connected elsewhere does not imply DAIV can access it.
6. Connect only a test repository and use a harmless issue. Require plan approval; allow draft pull requests only during the first validation.
7. Test negative authorization: unapproved repository, wrong owner, prohibited command, excessive network egress, missing approval, stale heartbeat and duplicate job must all fail closed.
8. Require signed runtime evidence, resource probe, capability handshake, authenticated task lease, idempotency and evidence capture before MIDAD enables dispatch.
9. Keep merge, release, production deployment, external messaging and financial actions behind separate explicit approvals.

**Current blocker:** no private persistent MIDAD coding-agent host/sandbox has been verified in this session. Therefore DAIV remains `PENDING`; do not install it into the public Control Room workflow or assume GitHub Actions is a persistent worker.

## Activation gates — Friday

1. Use only a host owned or explicitly authorized by the operator.
2. Verify the supported desktop OS, Node.js 22 requirement for the npm path, and the precise list of detected coding CLIs.
3. Keep the controller bound to loopback. Do not publish it, reverse-proxy it, or put it behind an unauthenticated tunnel.
4. Use separate Git worktrees, validate the target path, and prevent parallel agents from sharing writable checkout state.
5. Require a second-agent review and human diff review before commits or pull requests.
6. Add a MIDAD adapter only after local authentication, owner identity, task leases and evidence have a tested contract.

**Current blocker:** the current operating path is Android/phone-first and no authorized desktop host is connected here. Friday is therefore registered but not installed.

## Activation gates — CLI-Anything

- Pin the upstream commit and inspect the license for both the hub and each harness before use.
- Install only in a disposable, unprivileged worker image; never in a production gateway or mobile client.
- Allowlist target software, supported commands, input/output paths and expected side effects.
- Reject arbitrary shell composition, path traversal, credential scraping and network access not required by the task.
- Validate machine-readable output against a typed schema and retain provenance for each generated harness.
- Run a harmless file-generation smoke test in a disposable workspace before registering a harness as available.

**Current blocker:** no CLI-Anything package or harness has been installed or tested. This entry is a candidate record only.

## Evidence references

- DAIV upstream and license: https://github.com/srtab/daiv
- DAIV MCP endpoint documentation: https://docs.daivagent.com/dev/features/mcp-endpoint
- Friday upstream, platform support, Node.js 22 path and MIT license: https://github.com/splashxmoon/friday
- CLI-Anything upstream and CLI-Hub usage: https://github.com/HKUDS/CLI-Anything
- LobsterAI upstream and release notes: https://github.com/netease-youdao/LobsterAI/releases

## Status vocabulary

- `SOURCE_PRESENT`: upstream repository/documentation reviewed.
- `REGISTERED_PENDING`: MIDAD registry entry exists; no runtime connection is implied.
- `VERIFIED`: only after an exact runtime, adapter, policy, evidence and negative authorization test passes.

**Status at commit time:** `REGISTERED_PENDING` for DAIV, Friday and CLI-Anything; `DEFERRED` for LobsterAI. No external runtime was installed, launched, authenticated or deployed by this change.
