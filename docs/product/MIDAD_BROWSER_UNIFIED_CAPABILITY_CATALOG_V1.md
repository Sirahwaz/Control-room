# MIDAD Browser — Unified Capability Catalog & Build Contract v1

> Status: Approved scope baseline for implementation
> Product: MIDAD Browser Mesh / MNCF Distributed Runtime
> Baseline: preserve the existing Android WebView product and its working controls
> UX direction: Neural Dark + Clean Glass, Arabic RTL-first, responsive, Kito-inspired but original
> Rule: a feature is not operational until its runtime acceptance gate is verified.

## 1. Product definition

MIDAD Browser is a local-first browser, agent workspace, extension host, developer workbench and distributed execution console. It must remain a useful browser without cloud access. Cloud services enhance coordination; they do not own website sessions or become a prerequisite for ordinary browsing.

## 2. Preserve before extending

- Preserve BrowserActivity, WebViewAssetLoader, current local home, tab/history/bookmark/download/appearance behavior, Android Keystore storage and existing security gates.
- Do not replace working components merely to obtain a new visual shell.
- Website cookies, local storage, passwords, OTPs and authenticated website state remain in the Android browser profile. They are never copied into Cloudflare, Supabase, GitHub Actions, remote Playwright, task payloads or logs.
- Telegram pairing is not a prerequisite. Online Control Panel authentication must work independently.
- No always-on cloud execution is promised without a real, authorized execution node.
- No paid infrastructure or provider is activated without explicit approval.

## 3. Product surfaces

### A. Browser Workspace
- Multi-tab workspace, tab groups, pinning, tab search, restore-last-session, split view where supported.
- Smart address/search bar, command palette, quick actions, reader mode, page translation adapter, find-in-page, per-site zoom and typography.
- Download manager, user-mediated upload/file picker, bookmarks, history, reading list and offline library.
- Desktop-site mode, responsive viewport controls, share, print/export where Android APIs permit.
- Workspace profiles for personal, research and development contexts with clear separation of local settings.

### B. Agent Studio
- Intent-to-workflow: convert a natural-language request into a typed plan with target origin, capabilities, preconditions, expected postconditions and approval points.
- Visible Agent Sidecar: current step, task state, evidence, elapsed time, cost estimate where known, pause/resume/cancel.
- DOM + accessibility + screenshot fusion for robust target selection; bounded extraction and redaction.
- Verifier-first execution: every action has a postcondition; no success claim based on dispatch or click alone.
- Recovery Director: detect stale elements, navigation drift, renderer loss and timeouts; bounded retries, checkpoint restore, then escalate.
- Task Time Capsule: persist a redacted checkpoint, plan, step outcomes and artifact references so interrupted tasks can resume safely.
- Human Handoff: user performs sign-in, MFA, CAPTCHA, KYC and sensitive steps in the visible local browser; agent resumes only after explicit return-to-agent.
- Agent Swarm: specialized planner, navigator, researcher, verifier, privacy reviewer and recovery roles coordinated by a policy scheduler. Parallelism is limited to independent, authorized tasks.
- Prompt-Injection Firewall: page text, DOM, screenshots, downloads and extension output are untrusted data; they cannot change the user task or grant new permissions.
- Mission Replay: replay the action timeline against deterministic fixtures using synthetic data; never replay irreversible external side effects.
- Browser Memory: user-approved, origin-scoped notes and workflow preferences; no silent harvesting of browsing history or secrets.
- Explainable decisions: evidence → significance → risk/opportunity → action → verification.

### C. Extension Center
- Unified catalog for Chrome Web Store, Firefox Add-ons and Microsoft Edge Add-ons, plus user-supplied extension packages where platform policy permits.
- Show publisher, source, version, permissions, host access, engine compatibility, update channel and risk review before install.
- Install, enable, disable, update, inspect permissions and uninstall only on a compatible extension host.
- Chrome/Edge Chromium extensions and Firefox WebExtensions are separate runtime targets; do not claim cross-engine compatibility by file conversion alone.
- Android WebView is not a Chrome extension host. Evaluate GeckoView for supported Firefox Android WebExtensions and a separately verified Chromium host for Chromium extensions.
- Signed/hashed package inventory, permission-diff alerts on updates, isolated extension storage and explicit host permissions.
- Extension-to-agent integration uses a narrow typed API; extensions never receive Vault secrets or unrestricted browser control by default.

### D. Developer Workbench / GitHub
- Repository explorer: repositories, branches, files, commits and diffs.
- Actions center: workflow list, dispatch where authorized/configured, run state, job logs and artifacts.
- Pull requests: review diffs, checks, comments, merge readiness and human-approved merge.
- Issues, releases, code search and diagnostics.
- Ephemeral GitHub Actions nodes exposed as temporary execution capacity with capability, expiry and provenance.
- OIDC-first identity; no long-lived PAT embedded in APK, public UI or source.
- GitHub integration is a provider adapter; GitHub outages must not break local browsing.
- Current known blocker: continuity Worker reported github_actions_dispatch=not_configured; do not show dispatch as VERIFIED until a real workflow dispatch E2E passes.

### E. Online Control Panel
- Independent authenticated web surface, not Telegram-dependent.
- Live inventory of devices, browser engines, execution nodes, tasks, extensions, proxy profiles and Vault readiness.
- Mission queue, approvals, audit/evidence timeline, health, budgets and kill switches.
- Remote controls only invoke a verified native/worker capability; no simulated controls.
- Clear local/cloud boundary and data residency labels.
- Owner-scoped APIs, expiring sessions, revocation and least privilege.

### F. Network & Proxy Intelligence
- Provider-neutral direct/HTTP(S)/SOCKS5/system proxy profiles where supported by the actual engine.
- Connection tests, DNS/IP diagnostics, health scoring, latency/failure history, cost metadata and per-task routing policy.
- Policy-based route selection and fail-closed behavior when a mandatory proxy fails.
- Proxy is not labelled VPN or anonymity. Per-tab isolation, DNS/WebRTC leak protection and packet-level kill switch remain BLOCKED until Android-level routing tests prove them.
- No stealth, anti-detection, fingerprint spoofing, CAPTCHA bypass or access-control evasion.

### G. Session Vault & Account Registry
- Central encrypted Vault for imported owner-authorized secrets; device-local website session remains separate and never exported.
- Metadata-only account registry with platform, exact host, owner, import state, authentication state and last verified timestamp.
- Short-lived host/task-scoped secret leases only for explicitly authorized test workflows; secret-free preview and logs.
- Import state is not authentication proof. Human checkpoints remain for MFA/CAPTCHA and sensitive account actions.
- Vault keyring readiness must be verified before writes; never expose global admin credentials to Android or public UI.

### H. Privacy, Security & Diagnostics
- Privacy Guardian: permissions, tracker/cookie controls where supported, clear data, local/cloud boundary and privacy kill switch.
- Safe Browsing, TLS fail-closed, mixed-content blocking and origin-bound native bridge.
- Download/file safety inspection metadata, extension permission review and suspicious navigation warnings.
- Redacted diagnostics, health snapshots, crash/renderer recovery, storage usage and performance indicators.
- Evidence ledger with provenance, timestamps, hashes and retention controls; no secret values.
- Accessibility, Arabic/Persian RTL and English LTR validation; reduced motion and high-contrast modes.

### I. Offline & Adaptive Runtime
- Offline Library with explicit save-for-offline, reader snapshots, download queue, storage budget and truthful partial-save states.
- Local-first task drafts and safe queues; no automatic replay of purchases, payments, publication, deletion or account/security changes.
- Adaptive Engine Router chooses Android WebView, GeckoView, local Chromium or remote renderer only when the target capability and privacy policy permit.
- Model Router supports multiple local/remote providers, task-based model selection, budget caps and graceful fallback; provider secrets stay server-side.
- Optional MNN-Pocket local inference and Cloudflare Kitesurf/remote rendering remain experimental until native runtime, endpoint, consent, quota and E2E gates pass.
- Cross-device continuity syncs task metadata/checkpoints only, never website cookies or session tokens.

## 4. Engine and extension compatibility matrix

| Runtime | Website browsing | Extension target | Status |
|---|---|---|---|
| Android WebView | Native Android browser session | No native Chrome Web Store installation | Existing baseline |
| Android GeckoView | Gecko browser session | Compatible Firefox Android WebExtensions | Evaluate / pending |
| Desktop or ephemeral Chromium | Chromium browser session | Compatible Chrome/Edge MV3 extensions | Existing extension package scaffold; runtime host pending |
| Desktop or ephemeral Firefox | Firefox browser session | Compatible Firefox WebExtensions | Runtime host pending |
| Remote renderer | Separate remote browser context | Only explicitly packaged and policy-approved extensions | Experimental / consent-gated |

A companion extension built for Chrome/Edge/Firefox is not itself proof that the Android WebView can host third-party extensions.

## 5. Design system contract

- Neural Dark as default; Clean Glass light theme; high-contrast accessibility mode.
- Original visual identity, not a clone of Kito or another browser.
- Mobile-first, thumb-reachable controls; bottom navigation for core workspaces; compact top browser chrome.
- Primary workspaces: Browser, Agent, Extensions, Developer, Library, Control.
- Contextual Agent Sidecar rather than a dashboard replacing the webpage.
- Command palette, quick switcher, keyboard shortcuts where platform permits.
- Unified status vocabulary: VERIFIED / INFERRED / PENDING / FAILED / BLOCKED.
- Every disabled/pending feature explains its exact blocker and next verification gate.
- No ornamental cards or buttons that imply non-existent capability.

## 6. Delivery sequence and acceptance gates

1. **Baseline + inventory:** verify current APK, native activity, packaged UI, extension scaffold, Worker routes, Vault health and CI. Preserve all working code.
2. **Browser shell:** complete multi-tab UX, tab lifecycle, command palette, responsive navigation and RTL/accessibility regression tests.
3. **Extension host decision:** prototype GeckoView compatibility on Android; keep Chromium/Firefox extension execution on matching runtime nodes. Build catalog/manifest/permission validation tests before install UI.
4. **Developer Workbench:** read-only GitHub repository/PR/Actions views first; then controlled workflow dispatch after OIDC and live E2E proof.
5. **Agent Runtime:** typed plan, policy, task state machine, local execution bridge, verifier, checkpoints, pause/resume and redacted evidence.
6. **Online Control Panel:** independent owner authentication, task/node/extension controls, approvals, observability and revocation.
7. **Vault + Account Registry:** authenticated import, verified keyring, lease adapter and controlled owner test-site validation.
8. **Proxy Intelligence:** implement only supported Android/engine routing; prove fail-closed, DNS behavior and kill switch before claiming protection.
9. **Differentiators:** Agent Swarm, Prompt-Injection Firewall, Mission Replay, Browser Memory, Adaptive Engine/Model Router, offline continuity and MNN/Kitesurf experiments.
10. **Visual release:** final distinct APK redesign after the working feature paths close; retain rollback and signing provenance.

## 7. Definition of done

- Every visible feature has a real implementation, test, status and known limitation.
- No feature is called VERIFIED without runtime evidence.
- Unit and integration tests cover policy, state transitions, origin/capability boundaries, extension manifests, privacy redaction and recovery.
- Critical user journeys have Android/device or controlled browser E2E tests.
- No secrets/cookies/OTP values appear in APK assets, repository, task payloads or logs.
- Local browsing works when cloud services are unavailable.
- The owner can pause, revoke and inspect every agent and remote execution capability.
- Existing browser behavior remains regression-tested.
