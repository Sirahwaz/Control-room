# MIDAD External Agent Tools — Integration Register

**Decision date:** 2026-12-12  
**Owner:** MIDAD Factory X  
**Decision:** Register DAIV, Friday Code, Chat On Steroids and CLI-Anything as bounded candidates; preserve current Factory X orchestration and execution contracts.

## Integration decision

| Candidate | Intended role | Current state | Decision |
|---|---|---|---|
| [DAIV 3.0.0](https://github.com/srtab/daiv/tree/32d36761eb3d04069114e3b57f71ed464cc66c21) | Self-hosted coding agent: issue → plan → approved patch → pull request; Jobs API and MCP | `REGISTERED_PENDING`; core-only CI smoke added | **P0 candidate** after a dedicated Linux host and sandbox pass security preflight |
| [Friday Code 0.4.6](https://github.com/splashxmoon/friday-code/tree/d170fa282b7775b60a673dcd29b42cc855272c37) | Local multi-agent coding orchestration, shared board, agent messages, isolated Git worktrees and cross-review | `REGISTERED_PENDING`; upstream tests run in CI only | **P1 candidate** for an authorized workstation/remote-desktop node |
| [Chat On Steroids 2.1.59](https://github.com/totec448-spec/chat-on-steroids) | Desktop ChatGPT workspace with Core MCP, approved-folder tools, task workers and Chromium companion | `REGISTERED_PENDING`; source and security model reviewed; no connected desktop host | **P1 optional local development workspace**; not a hosted MIDAD worker or Android runtime |
| [CLI-Anything](https://github.com/HKUDS/CLI-Anything/tree/8a78b5420911eff5e7cc219bf1ecb2a12b562874) | CLI-Hub and generated CLI harnesses for selected desktop software | `REGISTERED_PENDING`; manager preflight only | **P2 adapter layer**; enable per target application only |
| [LobsterAI](https://github.com/netease-youdao/LobsterAI) | Desktop personal agent for files, browser, office and media tasks | `DEFERRED` | Do not add as another core runtime yet |

## Verified upstream requirements

### DAIV 3.0.0

- Upstream source reviewed at commit `32d36761eb3d04069114e3b57f71ed464cc66c21`; license Apache-2.0.
- The container runtime requires Python `>=3.14,<3.15`; deployment requirements include Docker Compose `>=2.17.0`, PostgreSQL `>=15`, Redis `>=8`, and `daiv-sandbox >=0.6.0`.
- GitHub integration uses a GitHub App and per-repository installation tokens. The optional GitHub Workflows permission can expose repository Actions secrets to code the agent changes; do not grant it by default.
- Coding jobs run through `daiv-sandbox`. Its service mounts `/var/run/docker.sock`; that is a privileged host boundary. It must not be added to a shared public application host or exposed over the network. Use a dedicated host/daemon, gVisor where supported, default-deny egress and explicit allowlists.
- Agent runs require a real model-provider credential. The MIDAD CI smoke uses a dummy placeholder, makes no model request, does not connect GitHub, and does not start workers or the sandbox.
- Webhook-driven Git platform events require a public HTTPS `DAIV_EXTERNAL_URL`; the MIDAD core-only smoke does not claim webhook readiness.

### Friday Code 0.4.6

- Upstream source reviewed at commit `d170fa282b7775b60a673dcd29b42cc855272c37`; MIT license.
- Requires Node.js 22+ and Git on macOS, Windows or Linux.
- It drives coding CLIs already installed and authenticated on the same host; it is not a hosted API, Android service or MIDAD server runtime.
- The current upstream in-memory test and typecheck commands run in CI without real coding CLI credentials. The server defaults to loopback; do not reverse-proxy it publicly.


### Chat On Steroids 2.1.59

- Upstream release [v2.1.59](https://github.com/totec448-spec/chat-on-steroids/releases/tag/v2.1.59) was published 2026-12-09; its signed release commit is pinned at `7546c4337409f1f174e1ee95056b78eceb87b009`. Repository license: MIT.
- It is a standalone Electron desktop application with separate Core, Desktop and Plugins MCP connectors. Core exposes approved-folder file operations, patching, terminal commands, plans and workers. A Chromium companion extension is used for browser-linked chat, worker and Goal/Loop features.
- It is not a server-side orchestration package, a hosted task queue, or an Android runtime. It must not replace Factory X, Hermes, the MIDAD Continuity Ledger or the existing browser gateway.
- The upstream security policy explicitly states that `exec_command` runs with the logged-in OS user's privileges and is **not confined to approved folders**. External plugin processes also run with the OS user's permissions. The browser companion observes/automates ChatGPT browser UI and records conversation content locally.
- Start only on a dedicated, low-privilege desktop account with one approved project folder and read-only mode. Keep desktop-control permission, Local Control API, external plugins and message actions disabled until separately audited. Never install on a production server or point it at production secrets.
- Verify the exact published SHA-256 for the selected release asset before installation. The upstream release notes specifically state that macOS artifacts are publisher-unsigned and unnotarized; that caveat does not apply universally to every OS asset.
- **ChatGPT client boundary:** OpenAI's current help page says custom MCP server connections are for Business and Enterprise/Edu on ChatGPT web and explicitly says they are not supported on mobile. Local MCP plugins are a separate ChatGPT Desktop path; their availability must be tested independently. The current MIDAD operator environment has no connected Desktop Commander host, and its active ChatGPT client is Android/Free. Do not promise this integration from that mobile client or treat source registration as a working connection. See [OpenAI custom MCP availability](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) and [Plugins in ChatGPT](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt).
- **Current blocker:** no authorized desktop device is online in this session. The application has therefore **not been installed or launched**. The MIDAD adapter is deliberately `PENDING` with `execution: none`, and no agent binding points to it.

**Activation gates**
1. Reconnect an owner-authorized Windows/macOS/desktop-Linux host; verify OS, architecture, keyring, disk and available resources.
2. Download only the selected official 2.1.59 release asset and verify its published SHA-256 before installation.
3. Install under a dedicated low-privilege OS account; approve only a disposable MIDAD development worktree.
4. Keep read-only mode enabled initially. Confirm that file scope and shell privileges are separate; do not assume approved-folder settings sandbox shell commands.
5. Connect only a loopback or authenticated MCP tunnel. Do not publish a local MCP port or secret path.
6. Verify Core and Chromium companion pairing with a harmless read-only task, then test denied paths, denied commands, stale sessions and disconnected extension behavior.
7. Keep production credentials, deployment, merge, external messaging and financial actions outside this workspace and behind MIDAD's existing approval boundaries.
8. Enable the adapter only after all runtime and negative-authorization tests pass; until then it remains non-dispatchable.

### CLI-Anything and CLI-Hub

- CLI-Anything source reviewed at commit `8a78b5420911eff5e7cc219bf1ecb2a12b562874`; repository license Apache-2.0.
- Its separate `cli-anything-hub` PyPI manager is pinned to 0.4.1, supports Python 3.10+, and declares MIT metadata. Its wheel SHA-256 is `95c46b6121c4b784fdf71f5524003b0fa063291397d6b2614995215138b2534b`; PyPI records a Trusted Publishing attestation to source commit `b04a4ebe26fd354334c186d572d817550c045eba`.
- MIDAD's preflight may install the pinned manager in an ephemeral runner with analytics disabled and query its catalog in read-only mode. It must not install a harness or target application automatically.
- Treat each generated/community harness as a separate software supply-chain review: target application provenance, license, dependency tree, command allowlist, input/output path boundaries and network policy must pass before use.

## MIDAD integration boundary

- Factory X remains the only provider/capability planner.
- Existing `agent-orchestration`, `self-hosted-agent-runtime`, `GitHub Actions`, native host connectors and MIDAD control-plane modules remain authoritative.
- New capabilities: `code-agent-execution` and `agent-cli-adapters`.
- New providers: `daiv` and `friday`; DAIV requires fresh signed runtime evidence for code execution. Friday requires a trusted local-host adapter.
- New adapters: `daiv-code-agent-pending`, `friday-local-agent-pending`, and `cli-anything-harness-pending`.
- All three adapters explicitly use `execution: none`. No `agent-bindings.registry.json` entry points at them, so adding these records cannot make them dispatchable.
- No second queue, scheduler, task database, account registry, secret store or orchestrator is introduced.
- `midad-intelligence` remains a separate read-only opportunity-discovery workspace.

## Implemented qualification tests

1. **DAIV core smoke:** ephemeral GitHub-hosted runner starts only DAIV app + PostgreSQL + Redis, waits for app health, then submits an unauthenticated POST to `/api/jobs` and requires HTTP 401. It uses generated database/Django values and a dummy LLM placeholder. No worker, sandbox, GitHub App, webhook, actual LLM call or code execution is enabled.
2. **Friday upstream tests:** checks out the pinned upstream commit, installs its lockfile dependencies under Node.js 22, runs `npm run typecheck` and the upstream in-memory `npm test`. No coding CLI login or repository write is available.
3. **CLI-Hub smoke:** downloads the pinned `cli-anything-hub==0.4.1` wheel, verifies its SHA-256, installs it in an ephemeral Python environment, disables analytics, and validates read-only catalog JSON. No generated harness or desktop application is installed.

A passing qualification workflow proves only the exact checks above. It does not mark the candidate adapter READY or prove a production worker, webhook, model provider, sandbox, GitHub App or persistent session is connected.

## Activation gates — DAIV

Before any real run:

1. Pin and review the deployed DAIV image plus the matching `daiv-sandbox` release; complete license, dependency, SBOM and vulnerability checks.
2. Select an owner-approved dedicated Linux host/daemon. Verify CPU, RAM, disk, Docker/Compose versions, persistent PostgreSQL/Redis volumes, TLS, backups and cost ceiling.
3. Install and test the gVisor runtime where supported. The sandbox's Docker-socket access must be restricted to the dedicated host and never shared with an unrelated production workload.
4. Deny sandbox outbound network by default; allowlist only the exact Git, model and package hosts through the sandbox egress proxy. Verify proxy failure causes a hard stop, not direct-network fallback.
5. Create a least-privilege GitHub App and install it only on a disposable test repository. Do not grant the optional Workflows permission in the initial test.
6. Place the model key and GitHub App private key only in the trusted server-side secret store; never reuse a credential from another integration by copying it into logs, chat or source.
7. Connect a test repository and create a harmless issue. The first run must create a plan only; approve explicitly; then allow a draft PR only.
8. Test negative authorization: unapproved repository, wrong owner, prohibited command, excessive egress, missing approval, stale heartbeat and duplicate job must all fail closed.
9. Require signed runtime evidence, resource probe, capability handshake, authenticated task lease, idempotency and evidence capture before MIDAD enables dispatch.
10. Keep merge, release, production deployment, external messages and financial actions behind separate explicit approvals.

**Current blocker:** no dedicated persistent MIDAD Linux host/sandbox is verified in this session. The connected Remote Desktop device is offline. Therefore the core-only CI smoke is the furthest safe runtime test; DAIV remains `PENDING`.

## Activation gates — Friday

1. Use only a host owned or explicitly authorized by the operator.
2. Verify Node.js 22+, Git and the exact installed coding CLIs. The CI test does not prove a workstation has any of them.
3. Keep the controller bound to loopback. Do not publish it, reverse-proxy it or put it behind an unauthenticated tunnel.
4. Use separate Git worktrees, validate target paths, and prevent parallel agents from sharing writable checkout state.
5. Require a second-agent review and human diff review before commits or pull requests.
6. Add a MIDAD adapter only after local authentication, owner identity, task leases and evidence have a tested contract.

**Current blocker:** no authorized desktop host is connected; Friday remains registered but not installed in the user's environment.

## Activation gates — CLI-Anything

- Keep the preflight limited to the read-only CLI-Hub manager; do not auto-install community harnesses.
- Pin each harness and inspect its license, source, dependencies, signatures/provenance, commands and filesystem permissions.
- Install only in a disposable, unprivileged worker image. Never install a generated harness in a production gateway or mobile client.
- Allowlist target software, supported commands, input/output paths and expected side effects.
- Reject arbitrary shell composition, path traversal, credential scraping and network access not required by the task.
- Validate machine-readable output against a typed schema and retain provenance for each generated harness.
- Run a harmless file-generation smoke test in a disposable workspace before registering any harness as available.

**Current blocker:** no CLI-Anything harness or underlying target application has been installed or tested. Only a pinned, read-only CLI-Hub catalog check is eligible for CI.

## Evidence references

- DAIV upstream: https://github.com/srtab/daiv/tree/32d36761eb3d04069114e3b57f71ed464cc66c21
- DAIV deployment: https://docs.daivagent.com/latest/getting-started/deployment/
- DAIV platform setup: https://docs.daivagent.com/latest/getting-started/platform-setup/
- DAIV Jobs API: https://docs.daivagent.com/latest/features/jobs-api/
- DAIV Sandbox: https://github.com/srtab/daiv-sandbox
- Friday Code upstream: https://github.com/splashxmoon/friday-code/tree/d170fa282b7775b60a673dcd29b42cc855272c37
- CLI-Anything upstream: https://github.com/HKUDS/CLI-Anything/tree/8a78b5420911eff5e7cc219bf1ecb2a12b562874
- CLI-Hub PyPI package and provenance: https://pypi.org/project/cli-anything-hub/0.4.1/

## Status vocabulary

- `SOURCE_PRESENT`: upstream repository/documentation reviewed.
- `REGISTERED_PENDING`: MIDAD registry entry exists; no runtime connection is implied.
- `CORE_SMOKE_VERIFIED`: only the DAIV local core health and anonymous API-rejection test passes.
- `VERIFIED`: only after an exact runtime, adapter, policy, evidence and negative authorization test passes.

**Status at commit time:** `REGISTERED_PENDING` for DAIV, Friday Code and CLI-Anything; `DEFERRED` for LobsterAI. The qualification workflow does not deploy any external service or execute a coding task.
