# MIDAD Phone Intelligence

**Status:** Offline metadata validation implemented; no live spam/reputation provider is configured.  
**Purpose:** User-initiated, privacy-minimizing spam classification and verified public-business caller labels.

## Current behavior

- Accepts explicitly international E.164 numbers; it does not guess national dialing plans.
- Validates numbering-plan structure, region, and number type locally using pinned `phonenumbers` metadata. This is offline and sends no number to a remote service.
- A metadata-valid number is not proof that it is currently assigned, active, reachable, owned by a person, or spam-reported.
- Requires a user-initiated lookup before any provider adapter can be called.
- Makes no network requests and sends no data anywhere when no provider is injected.
- Returns spam metadata and categories; a business label is exposed only when the provider explicitly attests that it is a public business.
- Never returns private-person names, address-book matches, subscriber records, or identity-enrichment data.
- Masks the phone number in the result and does not persist lookup inputs or responses.
- Provider exceptions are converted to bounded failure states without returning exception text.

## Provider integration gate

A provider adapter is intentionally not implemented until its official API, permitted use, data-processing terms, geographic availability, pricing/free tier, authentication model, retention policy and rate limits have been reviewed. Truecaller is a candidate only if an official, currently available product/API grants the required use; scraping its consumer app or bypassing access controls is not an integration path.

Secrets must be stored server-side in the approved secret store. Never put provider keys in Android clients, source control, logs or reports. Do not query or expose private individuals' identities from phone numbers.

## Tests

Run from the repository root:

```sh
python -m unittest discover -s tools/midad-phone-intelligence -p 'test_*.py' -v
```

The suite includes local fake-provider tests and offline numbering-metadata tests. No phone number is sent over the network.
