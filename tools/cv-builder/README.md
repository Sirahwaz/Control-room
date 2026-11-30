# MIDAD CV Builder — ClearCV integration

Status: registered integration; upstream source is pinned and documented. The upstream application is not vendored into this repository yet.

## Upstream

- Repository: https://github.com/tylerbuilds/clearcv
- Pinned upstream commit: 8c063396e5ac7e1438016fb78d31df6d13eaa444
- Upstream package version inspected: 0.8.0
- Licence: MIT (retain upstream LICENSE and copyright notice when vendoring)
- Static browser app: https://tylerbuilds.github.io/clearcv/

## Purpose

Provide a local-first CV workspace for MIDAD employment and direct-client workflows. ClearCV supports multiple role-specific CVs, master career history, reviewed job-tailored drafts, PDF/DOCX export, and workspace backups.

## Runtime and integration constraints

- Requires Node.js >=22.19 for self-hosting; upstream scripts: `npm ci`, `npm test`, `npm run build`.
- The public static demo runs in the browser; this integration does not add a MIDAD backend, database, webhook, AI provider, or secret.
- CVs, letters, job descriptions and application records are stored in browser localStorage. They are not synced between devices. Anyone with access to the same browser profile may be able to read them.
- Optional upstream AI and sharing features are disabled on the static demo and require separately configured server services. MIDAD must not enable these by default.
- Never store Sam Salman's personal CV, email, phone, or application records in this public MIDAD repository. Keep personal documents in the user's private device storage or an explicitly authorized private storage destination.
- Do not claim a CV is exported or submitted until the PDF file exists and the user has reviewed it.
- This is a document-preparation tool only; it does not submit job applications.

## Initial use for Sam Salman

Use the static app URL on the user's Android browser. Create separate CV versions for:
1. Agentic Workflow Engineer — Claude Code, Codex & MCP.
2. AI Trainer — Python & TypeScript.

Use only facts the user confirmed. Keep unknown employer history, education, city, dates, quantified achievements, and certifications out of the CV. Preview every page and export A4 PDF. Download a workspace backup after the CVs are complete.

## Upgrade path

To vendor as a Git submodule later, use the pinned commit above and retain the MIT licence:
`git submodule add https://github.com/tylerbuilds/clearcv.git tools/cv-builder/upstream`
Then checkout the pinned commit and run the upstream tests/build in an isolated CI job. Do not copy upstream source into the public repo through ad-hoc partial file uploads.
