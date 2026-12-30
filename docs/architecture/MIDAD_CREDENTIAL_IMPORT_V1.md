# MIDAD Credential Intelligence — Import Contract v1

**Status:** source implementation in progress; parser and offline contract tests are the first isolated increment. This document does not claim that Vault storage, Browser Agent login, or the Online Control Panel import UI is live.

## User experience

1. The owner selects one file in MIDAD Browser / Online Control Panel.
2. The server parses supported records and returns a secret-free preview grouped by exact platform host.
3. The owner confirms one import action.
4. The trusted server-side import service stores each credential in the central encrypted Vault and writes only non-secret account metadata to the account registry.
5. The Browser Agent may use a credential only through a short-lived, owner-scoped Vault lease attached to an approved Browser Session task and exact host.
6. Login state is reported as `IMPORTED_UNVERIFIED`, `AUTHENTICATED`, `MFA_REQUIRED`, `LOCKED`, or `UNVERIFIED`. Import success is never represented as proof of successful authentication.

## Current parser increment

`tools/midad-browser-runtime/credential_import.py` implements a bounded, offline parser:

- CSV, TSV, JSON (`[...]` or `{"accounts":[...]}`), and optional XLSX through `openpyxl`.
- Header aliases for platform, host/domain/URL, login URL, username/email, and password.
- Exact hostname allowlist; HTTPS only; default port only; no URL credentials, query, fragment, wildcard, localhost, local suffix or IP literal.
- Maximum 5 MiB by default, maximum 1,000 records by default, bounded field lengths, duplicate identity rejection, and XLSX archive expansion limits.
- Random account/binding/reference IDs. Password values exist only in the parsed in-memory object and are excluded from object repr and UI preview.
- `preview_import()` returns metadata only. It never returns a password, secret payload, file bytes, or credential-derived password hash.

The parser does not perform network requests, login attempts, file writes, or Vault calls.

## Vault integration contract

The existing Continuity Ledger Vault source already defines:

- `POST /v1/vault/secrets/store` (admin/server-side only)
- AES-256-GCM encrypted secret storage with a per-secret DEK and versioned KEK wrapping.
- Owner, binding, secret reference, platform, exact host, purpose and scope bound as authenticated metadata.
- Metadata-only listing, revocation, key rewrap, and short-lived task/node/host-bound leases.

For imported login records, the intended binding is:

- `purpose: BROWSER_LOGIN`
- `scope: BROWSER`
- `secret_ref: vault://accounts/<opaque-id>`
- secret payload: username and password together, encrypted as one object.
- no secret values in browser UI, APK assets, Git, GitHub Actions inputs, task payloads, checkpoints, logs, analytics or audit events.

**Important integration gate:** the Vault admin bearer must remain on a trusted server. It must never be embedded in the Android app or exposed to the public control panel. The current Browser worker uses a host EnvironmentSecretProvider and has not yet been migrated to short-lived central Vault leases for login credentials. Do not store imports in the central Vault until the owner-authenticated import endpoint and the Browser worker lease adapter are both verified. The deployed Continuity Worker health check alone does not prove that the Vault keyring is configured or that Vault imports are ready.

## Login validation policy

- Only owner-controlled accounts or accounts with explicit authorization may be included.
- The default external-platform flow is owner-assisted sign-in or an official OAuth/API integration where available.
- Automated login testing is restricted to exact allowlisted hosts and approved test accounts/environments with rate limits, bounded retries, and account-lockout protection.
- Do not run credential lists against arbitrary third-party sites, enumerate accounts, rotate proxies to evade rate limits, or bypass CAPTCHA/MFA/anti-bot controls.
- MFA, CAPTCHA, suspicious-login, recovery, and account-lockout screens become a human gate. The agent does not try alternate passwords.
- No payment, purchase, withdrawal, transfer, wallet signing, destructive operation, publication, or submission is authorized by a successful login.

## Required acceptance gates before activation

1. Parser unit tests pass for supported formats, malformed inputs, host mismatch, duplicates, size limits and secret redaction.
2. Authenticated owner context is derived server-side; client-supplied owner IDs are not trusted.
3. Vault keyring readiness is checked without exposing key material.
4. Import endpoint validates every host and stores secrets only through the central Vault.
5. Account metadata registry stores only opaque Vault references and non-secret fields.
6. Browser worker obtains each secret through an active task lease bound to owner, node, task, binding, exact host, purpose and scope.
7. Login success is confirmed by a profile-specific post-login condition; otherwise the result remains unverified or a human gate.
8. Revocation prevents new leases; logs and evidence are tested for secret leakage.
9. UI displays a secret-free preview and requires one explicit owner action before importing.

## Deferred work

- Owner-authenticated import API and server-side Vault store adapter.
- Vault-backed AccountRegistry and Browser worker secret lease adapter.
- Android file picker / Online Control Panel upload and preview.
- Per-platform login profile templates and safe post-login evidence checks.
- Controlled integration tests against a dedicated owner-controlled test site.

No production Vault writes, login attempts, migrations, deployment changes, or external account actions are part of the parser increment.
