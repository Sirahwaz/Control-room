# MIDAD Linked Accounts Intelligence

Privacy-first account inventory for accounts the user owns or is explicitly authorized to audit.

## Evidence sources
- Owner-authorized OAuth/API integrations with documented scopes.
- Official account-data exports supplied by the owner.
- Other provider evidence only after API terms, privacy, retention and security review.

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
