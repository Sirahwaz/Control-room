import unittest

from phone_intelligence import lookup_number, normalize_e164, validate_number_metadata


class FakeProvider:
    def __init__(self, payload=None, error=None):
        self.payload = payload or {"spam": False, "source": "fixture"}
        self.error = error
        self.received = []

    def lookup_spam_status(self, e164_number):
        self.received.append(e164_number)
        if self.error:
            raise self.error
        return self.payload


class PhoneNormalizationTests(unittest.TestCase):
    def test_normalizes_international_formatting(self):
        self.assertEqual(normalize_e164("+1 (202) 555-0123"), "+12025550123")

    def test_rejects_national_number_without_country_code(self):
        with self.assertRaisesRegex(ValueError, "INTERNATIONAL_E164_NUMBER_REQUIRED"):
            normalize_e164("020 7946 0958")

    def test_rejects_invalid_e164_length_and_prefix(self):
        for value in ("+0123456789", "+1234567890123456", "123456789"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_e164(value)

    def test_requires_user_initiated_lookup_before_provider_access(self):
        provider = FakeProvider()
        with self.assertRaisesRegex(PermissionError, "USER_INITIATED_LOOKUP_REQUIRED"):
            lookup_number("+12025550123", user_initiated=False, provider=provider)
        self.assertEqual(provider.received, [])

    def test_missing_provider_fails_closed_without_network(self):
        result = lookup_number("+12025550123", user_initiated=True)
        self.assertEqual(result.status, "provider_unconfigured")
        self.assertIsNone(result.spam)
        self.assertEqual(result.number_masked, "+12*******23")

    def test_provider_receives_normalized_number_and_result_masks_it(self):
        provider = FakeProvider({"spam": True, "categories": ["telemarketing"], "confidence": 0.9, "source": "fixture"})
        result = lookup_number("+1 (202) 555-0123", user_initiated=True, provider=provider)
        self.assertEqual(provider.received, ["+12025550123"])
        self.assertEqual(result.status, "completed")
        self.assertTrue(result.spam)
        self.assertNotIn("+12025550123", repr(result))
        self.assertEqual(result.categories, ("telemarketing",))

    def test_private_person_name_is_never_returned(self):
        provider = FakeProvider({"spam": False, "name": "Private Person", "source": "fixture"})
        result = lookup_number("+12025550123", user_initiated=True, provider=provider)
        self.assertIsNone(result.public_business_name)

    def test_public_business_label_requires_provider_attestation(self):
        provider = FakeProvider({"spam": False, "public_business_name": "Example Clinic", "is_public_business": True})
        result = lookup_number("+12025550123", user_initiated=True, provider=provider)
        self.assertEqual(result.public_business_name, "Example Clinic")

    def test_provider_failure_is_bounded_and_does_not_leak_exception(self):
        provider = FakeProvider(error=RuntimeError("secret token leaked"))
        result = lookup_number("+12025550123", user_initiated=True, provider=provider)
        self.assertEqual(result.status, "failed")
        self.assertEqual(result.reason, "PROVIDER_LOOKUP_FAILED")
        self.assertNotIn("secret", repr(result))

    def test_invalid_provider_payload_is_partial(self):
        result = lookup_number("+12025550123", user_initiated=True, provider=FakeProvider({"spam": "unknown"}))
        self.assertEqual(result.status, "partial")
        self.assertIsNone(result.spam)


class OfflineMetadataValidationTests(unittest.TestCase):
    def test_validates_known_gb_number_without_network(self):
        result = validate_number_metadata("+442083661177", user_initiated=True)
        self.assertEqual(result.status, "valid")
        self.assertEqual(result.region, "GB")
        self.assertEqual(result.number_type, "fixed_line")
        self.assertEqual(result.number_masked, "+44********77")

    def test_rejects_unknown_country_code_without_exposing_input(self):
        result = validate_number_metadata("+999123456789", user_initiated=True)
        self.assertEqual(result.status, "invalid")
        self.assertEqual(result.reason, "INVALID_OR_UNALLOCATED_NUMBER")
        self.assertNotIn("+999123456789", repr(result))

    def test_requires_user_initiated_metadata_check(self):
        with self.assertRaisesRegex(PermissionError, "USER_INITIATED_LOOKUP_REQUIRED"):
            validate_number_metadata("+442083661177", user_initiated=False)


if __name__ == "__main__":
    unittest.main()
