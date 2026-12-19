import unittest
from linked_accounts import AccountEvidence, OwnerExportProvider, audit_linked_accounts, parse_owner_export


class Provider:
    def __init__(self, rows=(), fail=False):
        self.rows, self.fail = rows, fail

    def collect_owner_accounts(self):
        if self.fail:
            raise RuntimeError("secret token must not leak")
        return self.rows


class LinkedAccountsTests(unittest.TestCase):
    def test_requires_both_user_initiation_and_owner_confirmation(self):
        self.assertEqual(audit_linked_accounts(user_initiated=True, owner_confirmed=False)["status"], "blocked")

    def test_no_provider_fails_closed_without_network(self):
        self.assertEqual(audit_linked_accounts(user_initiated=True, owner_confirmed=True)["status"], "provider_unconfigured")

    def test_verified_owner_authorized_evidence(self):
        row = AccountEvidence("Example", "sam@example.test", "official-oauth", True, True, "2026-12-19T00:00:00Z")
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider([row])])
        self.assertEqual(result["findings"][0]["status"], "VERIFIED")

    def test_unverified_evidence_is_only_possible(self):
        row = AccountEvidence("Example", "user", "user-export", False, True, "2026-12-19")
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider([row])])
        self.assertEqual(result["findings"][0]["status"], "POSSIBLE")

    def test_rejects_non_owner_authorized_evidence(self):
        row = AccountEvidence("Example", "someone", "unknown", True, False, "2026-12-19")
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider([row])])
        self.assertEqual(result["findings"], [])

    def test_provider_errors_are_redacted(self):
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider(fail=True)])
        self.assertEqual(result["status"], "failed")
        self.assertNotIn("secret token", str(result))

    def test_mixed_success_and_failure_is_partial(self):
        row = AccountEvidence("Example", "user", "official-api", True, True, "2026-12-19")
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider([row]), Provider(fail=True)])
        self.assertEqual(result["status"], "partial")

    def test_ignores_malformed_provider_records(self):
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider(["not evidence"])])
        self.assertEqual(result["provider_errors"], 1)

    def test_malformed_evidence_fields_do_not_discard_later_valid_records(self):
        malformed = AccountEvidence("Example", None, "official-api", True, True, "2026-12-19")
        valid = AccountEvidence("Example", "owned-account", "official-api", True, True, "2026-12-19")
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider([malformed, valid])])
        self.assertEqual(result["provider_errors"], 1)
        self.assertEqual([item["account_label"] for item in result["findings"]], ["owned-account"])


    def test_owner_json_export_is_possible_and_requires_confirmation(self):
        payload = '[{"service":"Example","account_label":"owned-user"}]'
        with self.assertRaises(PermissionError):
            parse_owner_export(payload, format="json", owner_confirmed=False, observed_at="2026-12-19")
        rows = parse_owner_export(payload, format="json", owner_confirmed=True, observed_at="2026-12-19")
        self.assertEqual(len(rows), 1)
        self.assertFalse(rows[0].verified)
        self.assertTrue(rows[0].owner_authorized)
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[Provider(rows)])
        self.assertEqual(result["findings"][0]["status"], "POSSIBLE")

    def test_owner_csv_export(self):
        payload = "service,account_label\nExample,owned-user\n"
        rows = parse_owner_export(payload, format="csv", owner_confirmed=True, observed_at="2026-12-19")
        self.assertEqual(rows[0].service, "Example")
        self.assertFalse(rows[0].verified)

    def test_owner_export_rejects_secret_fields(self):
        payload = '[{"service":"Example","account_label":"user","access_token":"do-not-keep"}]'
        with self.assertRaises(ValueError):
            parse_owner_export(payload, format="json", owner_confirmed=True, observed_at="2026-12-19")

    def test_owner_export_enforces_size_and_record_limits(self):
        with self.assertRaises(ValueError):
            parse_owner_export("x" * (2 * 1024 * 1024 + 1), format="json", owner_confirmed=True, observed_at="2026-12-19")

    def test_owner_export_rejects_nested_credential_fields(self):
        payload = '{"accounts":[{"service":"Example","account_label":"user","metadata":{"refresh_token":"sensitive"}}]}'
        with self.assertRaises(ValueError):
            parse_owner_export(payload, format="json", owner_confirmed=True, observed_at="2026-12-19")

    def test_owner_export_requires_boolean_confirmation(self):
        payload = '[{"service":"Example","account_label":"user"}]'
        with self.assertRaises(PermissionError):
            parse_owner_export(payload, format="json", owner_confirmed="yes", observed_at="2026-12-19")

    def test_owner_export_provider_integrates_with_audit(self):
        provider = OwnerExportProvider.from_content(
            '[{"service":"Example","account_label":"owned-user"}]',
            format="json",
            owner_confirmed=True,
            observed_at="2026-12-19",
        )
        result = audit_linked_accounts(user_initiated=True, owner_confirmed=True, providers=[provider])
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["findings"][0]["status"], "POSSIBLE")
        self.assertEqual(result["findings"][0]["source"], "user-export:json")

if __name__ == "__main__":
    unittest.main()
