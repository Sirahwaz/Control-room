# MIDAD Linked Accounts Intelligence

Privacy-first account inventory for accounts the user owns or is explicitly authorized to audit.

## Evidence sources
- Owner-authorized OAuth/API integrations with documented scopes.
- Official account-data exports supplied by the owner.
- Other provider evidence only after API terms, privacy, retention and security review.

## Owner export adapter

The foundation accepts owner-supplied JSON or CSV inventories through
`OwnerExportProvider.from_content(..., owner_confirmed=True, observed_at=...)` or\n`parse_owner_export(..., owner_confirmed=True, observed_at=...)`. The provider stores\nonly normalized evidence records in memory; it does not retain the original export bytes.

Required fields: `service` and `account_label`. Optional field: `evidence_ref`.
JSON may be a list of records or an object containing an `accounts` list.
CSV uses the same column names. Imports are always classified as `POSSIBLE`;
a file cannot mark its own contents as independently verified.

Safety limits: UTF-8 only, 2 MiB maximum, 5,000 records maximum. Credential-like
fields (passwords, tokens, secrets, cookies, sessions, authorization and
credentials) are rejected. The parser performs no network access and does not
write files or persist imported content.

## Hard boundaries
- No probing login, registration, password-reset, recovery, invitation or contact-discovery endpoints to infer whether a phone number/email belongs to an account.
- No password collection, credential stuffing, session extraction, private-person identity lookup or third-party account enumeration.
- No default provider, network request, secret, persistence or paid API.
- Provider adapters must return provenance and explicit owner authorization.

## Result states
- VERIFIED: provider attests the account association.
- POSSIBLE: owner-supplied evidence exists but is not independently verified.
- NOT_FOUND is intentionally not emitted: absence from connected sources is not proof of absence.
- BLOCKED: owner consent is missing.
- provider_unconfigured / partial / failed: operational states.

Run tests:
```sh
python -m unittest -v
```
