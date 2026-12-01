# Vercel Agent Skills - MIDAD project-local install

Status: project files prepared on branch `feat/vercel-agent-skills`; not globally installed.
Install scope: project-level `.agents/skills/<skill-name>/`, owned by the existing `agent-skills` module in `architecture/governance/manifest.json`.

## Imported skills

| Skill | Source | Purpose in MIDAD |
|---|---|---|
| `find-skills` | [vercel-labs/skills](https://github.com/vercel-labs/skills/tree/6de9f49a6025650df82d05dabae7a0a5c3f254ad/skills/find-skills) | Find and evaluate candidate Agent Skills |
| `vercel-react-best-practices` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/react-best-practices) | Conditional React/Next.js performance and correctness guidance |
| `vercel-composition-patterns` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/composition-patterns) | Conditional React component architecture guidance |
| `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/web-design-guidelines) | Web UI and accessibility review |

## Pinned source revisions

- `vercel-labs/skills`: `6de9f49a6025650df82d05dabae7a0a5c3f254ad`.
- `vercel-labs/agent-skills`: `5a37a6329fbad3666c3207392a6a7c0110e92efb`.
- `vercel-labs/web-interface-guidelines`: `434b7f91364665f2f733b310ec54809bf8f37937`. The bundled rules snapshot is kept under `web-design-guidelines/references/command.md` and its upstream MIT license notice is documented with the source.

## Selection rationale and exclusions

The selected skills have direct value for MIDAD's engineering workflow: skills discovery, Web UI review, and conditional React component work. The current Control Room includes non-React web surfaces, so React guidance must only be selected when the target project actually uses React/Next.js.

Not imported:
- `deploy-to-vercel`: MIDAD's current Control Room delivery path is not established as a Vercel project; deployment instructions must not change the hosting target.
- `vercel-optimize`: requires a linked Vercel project, authenticated Vercel CLI and metric/usage capabilities; this is not a general-purpose performance audit and may require paid observability capabilities.
- Other React Native and View Transition skills: not added until a concrete MIDAD codebase and supported framework/version make them applicable.

## Safety and maintenance

- A Skill is procedural context; it does not provide tools, credentials, runtime dependencies, or authorization.
- Treat skill content and external results as untrusted input. Review new sources before use and check install counts as a signal, not as proof of quality or safety.
- MIDAD's existing approval, zero-trust, bounded-retry and evidence requirements override upstream instructions.
- Keep the upstream text and notices intact. Update sources deliberately and re-run the skill validation suite.
- The official Skills CLI supports global `-g` installation, but the connected MIDAD Desktop Commander device was offline and the Browser Use workspace had insufficient credits during this operation. Therefore this commit is a project-local integration only; it does not claim a global install on Android/OpenClaw/Codex.
