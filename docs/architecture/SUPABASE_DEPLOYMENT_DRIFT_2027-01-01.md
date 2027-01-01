# Supabase Deployment Drift Audit — 2027-01-01

## Scope and method

Read-only comparison of the tracked `supabase/migrations/` directory on branch `feat/midad-universal-payment-gateway` with the migration history reported by the connected Supabase project `midad-core` (`btkxsrqjgriaafzsacei`). Also inspected the live public table inventory and deployed Edge Function metadata/source. No SQL DDL, data writes, migration applications, or function deployments were performed.

## Migration history comparison

- Tracked timestamped migration files: **36** (37 files exist in the directory; one is non-timestamped)
- Live migration-history entries: **23**
- Matching version identifiers: **4** (20261124123058, 20270101022745, 20270101022832, 20270101025517)
- Live-only version identifiers: **19**
- Branch-only version identifiers: **32**
- Live history versions absent from this branch: **19**
- Branch migration versions absent from live history: **32**

### Live history entries absent from the branch

| Version | Migration name |
|---|---|
| 20261124161252 | add_readiness_run_recorder |
| 20261124162719 | midad_generic_task_dispatcher_v1 |
| 20261126140549 | midad_openrouter_model_runtime_foundation_v1 |
| 20261215012025 | create_private_contact_submissions |
| 20261219225857 | midad_encrypted_archive_v1 |
| 20261219232207 | midad_archive_activate_token_v1 |
| 20261219232546 | midad_archive_remove_unfinished_public_activation |
| 20261220001948 | add_payment_intent_public_token_hash |
| 20261220003712 | midad_paid_fulfillment_queue |
| 20261220004132 | midad_customer_intake_submissions |
| 20261220004347 | midad_fulfillment_admin_audit |
| 20261230035148 | atomic_checkout_rate_limit |
| 20261230071110 | serialize_fulfillment_intake |
| 20261230073349 | add_fulfillment_resume_action |
| 20261230080945 | fail_closed_payment_reconciliation |
| 20261230082854 | restrict_archive_ingest_execute |
| 20270101023429 | midad_card_atomic_prepaid_authorization |
| 20270101023703 | midad_card_authorization_state_guards |
| 20270101023822 | midad_card_verified_program_guard |

### Branch migration files absent from live history

| File |
|---|
| `20261015052441_control_room_dashboard_latency_indexes.sql` |
| `20261015091818_revenue_first_mover_query_indexes.sql` |
| `20261015093100_checkout_base_receipt_reconciliation.sql` |
| `20261021092715_midad_store_fulfillment_v1.sql` |
| `20261021101605_midad_store_fulfillment_sha256_guard_v1.sql` |
| `20261022080000_midad_browser_evidence_ledger_v1.sql` |
| `20261022100000_midad_browser_smoke_auth_v1.sql` |
| `20261023163042_midad_revenue_intel_fk_indexes.sql` |
| `20261029140000_midad_checkout_order_key_idempotency_v1.sql` |
| `20261102084500_midad_store_fulfillment_integrity_hardening.sql` |
| `20261107013803_secure_payment_intent_approval.sql` |
| `20261107013927_case_sensitive_solana_route_validation.sql` |
| `20261107014053_payment_approval_evidence_hardening.sql` |
| `20261107014255_customer_agreement_evidence.sql` |
| `20261107014316_require_explicit_crypto_quote.sql` |
| `20261108070000_midad_agentmail_events.sql` |
| `20261113090000_midad_outreach_suppressions.sql` |
| `20261113123000_midad_fee_wallet_approval_expiry_guard.sql` |
| `20261117110000_midad_control_room_owner_bound_sessions.sql` |
| `20261117140000_control_room_owner_session_binding.sql` |
| `20261119205535_midad_browser_worker_leases_v1.sql` |
| `20261119210004_midad_browser_readonly_claims_v1.sql` |
| `20261119213000_midad_browser_public_evidence_excerpt_v1.sql` |
| `20261119214000_midad_browser_readonly_claim_hardening_v1.sql` |
| `20261119215000_midad_public_readonly_platform_registry_v1.sql` |
| `20261121150000_midad_memory_authorization_registry_v1.sql` |
| `20261218230000_lead_recovery_manual_fulfillment_adapter.sql` |
| `20261230010000_atomic_checkout_rate_limit.sql` |
| `20261230040000_serialize_fulfillment_intake.sql` |
| `20261230080000_add_fulfillment_resume_action.sql` |
| `20261230100000_fail_closed_payment_reconciliation.sql` |
| `20261230103000_restrict_archive_ingest_execute.sql` |

## Same-name migrations with different live version IDs

Five live-only entries have a same-name counterpart in the branch under a different timestamp. This is a candidate lineage relationship only; it is not proof that the SQL bodies are identical or that the branch version was applied live.

| Live version | Live migration name | Branch version |
|---|---|---|
| 20261230035148 | atomic_checkout_rate_limit | 20261230010000 |
| 20261230071110 | serialize_fulfillment_intake | 20261230040000 |
| 20261230073349 | add_fulfillment_resume_action | 20261230080000 |
| 20261230080945 | fail_closed_payment_reconciliation | 20261230100000 |
| 20261230082854 | restrict_archive_ingest_execute | 20261230103000 |

These five pairs must be compared against authoritative SQL backups or deployed definitions before classification. The remaining 14 live-only entries have no same-name migration file in the inspected branch trees.

## Recovered migration source\n\n- `20270101022745_midad_card_prepaid_ledger_foundation.sql` restored byte-for-byte from repository commit `658f4e3d576caaac960897180e37740b215e21a3` (source blob `ae9719c34f7dfb08f903a11b5a69207605e2b767`).\n- `20270101022832_midad_card_service_role_least_privilege.sql` restored byte-for-byte from the same commit (source blob `f78eb0955d2ca4ab60997babdbf1cb883f0d9df9`).\n- These are source-control restorations only; neither migration was applied to the live database.\n\n## Payment-path findings

- Live `public.midad_payment_intents` is constrained to `asset = 'USDC'` and `network = 'base'`.
- Live `public.midad_wallet_receipts` is the native wallet receipt table and must remain distinct from provider-managed fiat/crypto payout evidence.
- No live `public.midad_payment_events` or personal payout evidence store was present in the inspected public table inventory.
- Card-specific provider events and card ledger tables exist, but are not a suitable store for personal earnings/payout events.
- Deployed Edge Function `midad_payment_verifier` is ACTIVE at version 1. Its deployed source calls `midad_authorize_base_monitor` and `midad_reconcile_base_usdc_receipts`; it does not match the newer repository branch implementation.
- Deployed `midad_payment_intents` is ACTIVE at version 10.

## Release decision

**BLOCKED — do not apply the branch migration directory wholesale and do not deploy the branch payment verifier to this project yet.**

The migration-history mismatch is too large to safely infer that the branch directory is a complete, ordered representation of the live database. Two exact migration files that were absent from this branch were recovered from repository commit `658f4e3d576caaac960897180e37740b215e21a3` and restored. They are also present in live migration history, reducing the live-only count from 21 to 19. The remaining 19 live-only versions are unresolved. Applying missing branch migrations could replay already-applied schema changes or fail on existing objects. Deploying a new verifier could replace the currently active Base USDC path with a different contract.

## Required recovery sequence

1. Recover and archive the exact SQL definitions for every live-only migration version from the authoritative source/backup; do not fabricate replacement SQL from migration names.
2. Identify why branch-only migrations are not recorded in the live history; classify each as unapplied, applied out-of-band, superseded, or belonging to another project/environment.
3. Build a verified baseline/reconciliation manifest and test it against a disposable database restored from the current project schema.
4. Only after parity is established, add the provider payout evidence schema as a separate additive migration with RLS enabled, service-role-only writes, idempotency uniqueness, payload-hash conflict handling, and minimal PII.
5. Deploy provider-specific ingestion separately. Preserve the native Base USDC verifier and prove its regression tests before any replacement.

## Safety boundary

This document records read-only observations, not proof of every table's data correctness or every function's runtime behavior. It does not authorize or perform migration application, function deployment, provider account connection, conversion, or funds movement.
