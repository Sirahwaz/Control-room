# MIDAD 2027 — Execution Autonomy and GitHub Codespaces Policy

**Effective date:** 2027-01-01  
**Applies to:** MIDAD / DOTBHAI / MYSUN repositories, connected engineering tools and authorized project workspaces.

## 1. Delegated operating authority

The project owner has explicitly authorized the assistant to create, edit, repair, extend and document project-owned assets on connected platforms, including GitHub, without requesting repetitive approval for each ordinary engineering change.

Within that authority, the assistant may:
- Inspect repositories, branches, workflows, source files, tests, logs and project configuration.
- Create project branches and commits; add or update source, tests, documentation, CI and development-environment configuration.
- Repair defects, improve maintainability, security, observability and reliability, and integrate compatible existing components.
- Run read-only audits, local tests, static checks and non-production synthetic experiments.
- Open or update pull requests and report exact commit, test and CI evidence.

This is standing authorization for ordinary project engineering, not permission to misrepresent results or bypass platform controls.

## 2. Reduced-friction approval model

Do not ask for approval again for routine, reversible, repository-scoped engineering work already covered above. Use the narrowest sufficient scope and preserve a reviewable diff.

A separate, specific approval remains required before:
- Spending money, consuming paid credits, creating billable resources or accepting financial commitments.
- Merging to a protected/default branch when that action bypasses normal review or changes production state.
- Deploying or publishing externally, sending messages or outreach, or making commercial commitments.
- Deleting or irreversibly overwriting data, changing account ownership/access, granting permissions, rotating/revoking credentials, or changing production security boundaries.
- Running intrusive security tests against live third-party systems.
- Accessing, exporting or disclosing secrets or private user/customer data beyond the minimum necessary authorized operation.

Never ask the agent to approve its own action. Preserve platform-native branch protection, review and authentication controls.

## 3. GitHub Codespaces is a first-class engineering environment

Codespaces must be considered alongside the existing local Hermes/Remote Desktop Commander environment for repository development, reproducible tests and mobile-independent engineering continuity.

Before creating or starting a Codespace:
1. Inspect the repository for an existing .devcontainer/devcontainer.json, Dockerfile, compose file, setup scripts, language manifests and CI toolchain. Reuse compatible configuration; do not introduce a parallel toolchain without evidence.
2. Check whether a Codespace already exists and whether it can be resumed. Prefer reuse over creating another.
3. Identify the selected branch/ref, machine type, region if exposed, lifecycle/idle timeout and any billing implications.
4. Do not create, resume or resize a potentially billable Codespace until its cost/entitlement implications are known and covered by explicit approval. Prefer local execution or a zero-cost path meanwhile.
5. Keep secrets out of devcontainer files, repository contents, logs and terminal output. Use Codespaces Secrets only where the user has configured them and the task needs them.
6. Apply least privilege to repository access and forwarded ports. Do not expose services publicly by default.
7. Run the same focused tests and checks used by CI; record environment, commit SHA, commands, exit status and relevant artifacts.
8. Stop or delete Codespaces only with care: stopping an idle workspace is operationally reversible, but deletion and storage effects require explicit confirmation unless the user has separately authorized that exact lifecycle action.

A devcontainer configuration is not proof that a Codespace exists, is running, is authenticated or has passed tests. Report each state separately.

## 4. Environment routing

Choose the environment based on verified capability:
- Remote Desktop Commander / Hermes: use when the device is online and the required local runtime exists. Keep privileged operations bounded and loopback services private.
- GitHub Codespaces: use for reproducible repository development when an existing authorized workspace is available or creation is explicitly covered.
- GitHub connector: use for repository-scoped changes when local execution is unavailable; follow with independent verification where possible.
- CI: use as the authoritative shared test signal for the exact commit. Do not infer success from a local test or documentation commit.

Do not claim direct Codespaces control if no connected tool or authenticated CLI/API path is available. If blocked, state the exact missing capability and continue with other authorized routes.

## 5. Engineering evidence and rollback

For behavior changes, follow test-first practice: reproduce the defect, add or identify a failing test, implement the smallest safe change, then run focused and relevant regression checks. Preserve existing behavior unless evidence supports changing it.

Every change should have:
- A clear purpose and repository/branch/ref.
- A minimal, reviewable diff and commit reference.
- Test and CI status tied to the exact commit.
- Sanitized evidence with no credentials or private data.
- A rollback path for changes with operational impact.

Maximum three repair attempts per incident. Stop and escalate if the failure mode remains unclear or the next attempt increases risk.

## 6. Status vocabulary

Use:
- VERIFIED — directly checked with reproducible evidence.
- PARTIAL — some required conditions are met, others remain unverified.
- PENDING — action or evidence is not yet available.
- BLOCKED — a specific prerequisite, permission, tool or safety gate prevents progress.
- FAILED — an attempted operation returned a confirmed failure.

Do not describe a Codespace, deployment, payment, integration or agent dispatch as active based only on configuration or intent.
