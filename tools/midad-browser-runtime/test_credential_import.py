"""Offline tests for safe multi-platform credential-file parsing.

The parser keeps password material in memory only. Tests never use live accounts or
send authentication attempts to external platforms.
"""
import io
import json
import unittest
import zipfile

from openpyxl import Workbook

from credential_import import (
    CredentialImportError,
    CredentialImportParser,
    preview_import,
)


class CredentialImportTests(unittest.TestCase):
    def setUp(self):
        self.parser = CredentialImportParser(
            allowed_hosts={"example.com", "accounts.example.net"},
            max_bytes=128 * 1024,
            max_records=10,
        )

    def test_csv_import_splits_multiple_platforms_and_keeps_secrets_out_of_preview(self):
        raw = (
            "platform,host,username,password\n"
            "Example,example.com,alice@example.invalid,first-secret\n"
            "Accounts,https://accounts.example.net/login,bob@example.invalid,second-secret\n"
        ).encode()
        batch = self.parser.parse("accounts.csv", raw)
        self.assertEqual(len(batch.records), 2)
        self.assertEqual({item.host for item in batch.records}, {
            "example.com", "accounts.example.net"
        })
        self.assertEqual(batch.records[0].password, "first-secret")
        safe = preview_import(batch)
        rendered = json.dumps(safe)
        self.assertNotIn("first-secret", rendered)
        self.assertNotIn("second-secret", rendered)
        self.assertEqual(safe["status"], "PARSED")
        self.assertEqual(safe["record_count"], 2)

    def test_json_import_accepts_accounts_envelope(self):
        raw = json.dumps({"accounts": [{
            "platform": "Example",
            "url": "https://example.com/login",
            "email": "alice@example.invalid",
            "pass": "secret-value",
        }]}).encode()
        batch = self.parser.parse("accounts.json", raw)
        self.assertEqual(batch.records[0].username, "alice@example.invalid")
        self.assertEqual(batch.records[0].password, "secret-value")

    def test_tab_separated_file_is_supported(self):
        raw = (
            "platform\thost\tusername\tpassword\n"
            "Example\texample.com\tuser\tsecret\n"
        ).encode()
        batch = self.parser.parse("accounts.tsv", raw)
        self.assertEqual(len(batch.records), 1)

    def test_xlsx_import_reads_first_sheet_without_evaluating_formulas(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(["platform", "host", "username", "password"])
        sheet.append(["Example", "example.com", "alice@example.invalid", "xlsx-secret"])
        stream = io.BytesIO()
        workbook.save(stream)
        workbook.close()
        batch = self.parser.parse("accounts.xlsx", stream.getvalue())
        self.assertEqual(len(batch.records), 1)
        self.assertEqual(batch.records[0].password, "xlsx-secret")

    def test_xlsx_rejects_non_zip_input(self):
        with self.assertRaisesRegex(CredentialImportError, "XLSX_CONTAINER_INVALID"):
            self.parser.parse("accounts.xlsx", b"not-an-xlsx")

    def test_xlsx_archive_expansion_limit_is_enforced(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("[Content_Types].xml", "x")
            archive.writestr("xl/workbook.xml", "x")
            archive.writestr("xl/worksheets/sheet1.xml", "A" * 10000)
        with self.assertRaisesRegex(CredentialImportError, "XLSX_CONTAINER_LIMIT_EXCEEDED"):
            self.parser.parse("accounts.xlsx", stream.getvalue())

    def test_semicolon_delimited_csv_is_supported(self):
        raw = (
            "platform;host;username;password\\n"
            "Example;example.com;user;secret\\n"
        ).encode()
        batch = self.parser.parse("accounts.csv", raw)
        self.assertEqual(len(batch.records), 1)

    def test_rejects_non_allowlisted_host(self):
        raw = (
            "platform,host,username,password\n"
            "Unknown,evil.example,alice,secret\n"
        ).encode()
        with self.assertRaisesRegex(CredentialImportError, "HOST_NOT_ALLOWLISTED"):
            self.parser.parse("accounts.csv", raw)

    def test_rejects_url_credentials_query_and_non_https(self):
        for host in (
            "https://alice:pw@example.com/login",
            "https://example.com/login?token=abc",
            "http://example.com/login",
        ):
            raw = f"platform,host,username,password\nExample,{host},alice,secret\n".encode()
            with self.subTest(host=host):
                with self.assertRaises(CredentialImportError):
                    self.parser.parse("accounts.csv", raw)

    def test_rejects_duplicate_platform_identity(self):
        raw = (
            "platform,host,username,password\n"
            "Example,example.com,alice,secret1\n"
            "Example,example.com,alice,secret2\n"
        ).encode()
        with self.assertRaisesRegex(CredentialImportError, "DUPLICATE_ACCOUNT_IDENTITY"):
            self.parser.parse("accounts.csv", raw)

    def test_rejects_missing_required_columns_and_empty_password(self):
        with self.assertRaisesRegex(CredentialImportError, "REQUIRED_COLUMNS_MISSING"):
            self.parser.parse("bad.csv", b"platform,username\nExample,alice\n")
        with self.assertRaisesRegex(CredentialImportError, "PASSWORD_REQUIRED"):
            self.parser.parse(
                "empty.csv",
                b"platform,host,username,password\nExample,example.com,alice,\n",
            )

    def test_rejects_oversized_file_and_record_count(self):
        tiny = CredentialImportParser({"example.com"}, max_bytes=8, max_records=1)
        with self.assertRaisesRegex(CredentialImportError, "FILE_TOO_LARGE"):
            tiny.parse("large.csv", b"platform,host,username,password")
        limited = CredentialImportParser({"example.com"}, max_bytes=4096, max_records=1)
        raw = (
            "platform,host,username,password\n"
            "Example,example.com,alice,one\n"
            "Example,example.com,bob,two\n"
        ).encode()
        with self.assertRaisesRegex(CredentialImportError, "RECORD_LIMIT_EXCEEDED"):
            limited.parse("many.csv", raw)

    def test_rejects_unsupported_extensions_and_malformed_json(self):
        with self.assertRaisesRegex(CredentialImportError, "FILE_TYPE_UNSUPPORTED"):
            self.parser.parse("accounts.exe", b"")
        with self.assertRaisesRegex(CredentialImportError, "JSON_INVALID"):
            self.parser.parse("accounts.json", b"{bad")

    def test_identifiers_are_generated_and_secret_repr_is_redacted(self):
        raw = b"platform,host,username,password\nExample,example.com,alice,do-not-print\n"
        batch = self.parser.parse("accounts.csv", raw)
        record = batch.records[0]
        self.assertTrue(record.binding_id)
        self.assertTrue(record.secret_ref.startswith("vault://accounts/"))
        self.assertNotIn("do-not-print", repr(record))
        self.assertNotIn("do-not-print", repr(batch))


if __name__ == "__main__":
    unittest.main()
