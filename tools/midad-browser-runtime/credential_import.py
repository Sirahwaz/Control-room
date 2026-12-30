"""Safe parser for owner-supplied multi-platform credential files.

This module only parses and classifies credentials. It does not attempt logins,
persist plaintext, or send secrets to external services. A trusted server-side
Vault adapter must store each secret before the resulting account can be used.
"""
from __future__ import annotations

import csv
import io
import ipaddress
import json
import re
import uuid
import zipfile
from dataclasses import dataclass, field
from pathlib import PurePath
from typing import Any
from urllib.parse import urlsplit


class CredentialImportError(ValueError):
    """Stable, secret-free error code for an invalid import."""


@dataclass(frozen=True)
class ParsedCredential:
    account_id: str
    binding_id: str
    secret_ref: str
    platform_id: str
    platform_label: str
    host: str
    login_url: str | None
    username: str
    password: str = field(repr=False)
    source_row: int = 0

    def vault_secret(self) -> dict[str, str]:
        """Return the payload intended for the authenticated Vault store call."""
        return {"username": self.username, "password": self.password}


@dataclass(frozen=True)
class CredentialImportBatch:
    source_name: str
    records: tuple[ParsedCredential, ...]


_HEADER_ALIASES = {
    "platform": {"platform", "platformname", "service", "provider", "app", "site_name"},
    "host": {"host", "hostname", "domain", "website", "site", "url", "loginurl"},
    "login_url": {"loginurl", "signinurl", "authurl"},
    "username": {"username", "user", "userid", "email", "login", "identifier", "account"},
    "password": {"password", "passwd", "pass", "pwd"},
}
_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,99}$")
_HOST_RE = re.compile(r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$")


def _header_key(value: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").strip().lower())


def _canonical_headers(headers: list[Any]) -> dict[str, int]:
    aliases: dict[str, str] = {}
    for canonical, names in _HEADER_ALIASES.items():
        for name in names:
            aliases[_header_key(name)] = canonical
    found: dict[str, int] = {}
    for index, header in enumerate(headers):
        canonical = aliases.get(_header_key(header))
        if not canonical:
            continue
        if canonical in found:
            raise CredentialImportError("AMBIGUOUS_HEADER_MAPPING")
        found[canonical] = index
    for required in ("host", "username", "password"):
        if required not in found:
            raise CredentialImportError("REQUIRED_COLUMNS_MISSING")
    return found


def _cell(row: list[Any], index: int | None) -> str:
    if index is None or index >= len(row) or row[index] is None:
        return ""
    value = row[index]
    if isinstance(value, (dict, list, tuple, set)):
        raise CredentialImportError("CELL_VALUE_INVALID")
    return str(value)


def _normalize_host(raw: str, allowed_hosts: set[str]) -> tuple[str, str | None]:
    value = raw.strip()
    if not value or len(value) > 2048 or any(ord(char) < 32 for char in value):
        raise CredentialImportError("HOST_INVALID")
    candidate = value if "://" in value else "https://" + value
    try:
        parts = urlsplit(candidate)
        port = parts.port
    except ValueError as exc:
        raise CredentialImportError("HOST_INVALID") from exc
    host = (parts.hostname or "").lower().rstrip(".")
    if (
        parts.scheme.lower() != "https"
        or not host
        or parts.username is not None
        or parts.password is not None
        or port not in (None, 443)
        or parts.query
        or parts.fragment
        or "*" in host
        or host == "localhost"
        or host.endswith(".localhost")
        or host.endswith(".local")
    ):
        raise CredentialImportError("HOST_INVALID")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise CredentialImportError("IP_HOST_NOT_ALLOWED")
    if not _HOST_RE.fullmatch(host):
        raise CredentialImportError("HOST_INVALID")
    if host not in allowed_hosts:
        raise CredentialImportError("HOST_NOT_ALLOWLISTED")
    path = parts.path or ""
    login_url = "https://" + host + path if path and path != "/" else None
    return host, login_url


def _normalize_platform(value: str, host: str) -> tuple[str, str]:
    label = value.strip() or host
    normalized = re.sub(r"[^a-z0-9._:-]+", "-", label.lower()).strip("-")
    if not normalized or not _ID_RE.fullmatch(normalized):
        raise CredentialImportError("PLATFORM_ID_INVALID")
    return normalized, label[:120]


class CredentialImportParser:
    """Parse CSV/TSV/JSON and optional XLSX using an exact host allowlist."""

    def __init__(
        self,
        allowed_hosts: set[str],
        *,
        max_bytes: int = 5 * 1024 * 1024,
        max_records: int = 1000,
    ):
        normalized = {str(host).strip().lower().rstrip(".") for host in allowed_hosts}
        if (
            not normalized
            or any(not host or "*" in host or not _HOST_RE.fullmatch(host) for host in normalized)
        ):
            raise CredentialImportError("EXACT_HOST_ALLOWLIST_REQUIRED")
        self.allowed_hosts = normalized
        self.max_bytes = max(1, min(int(max_bytes), 10 * 1024 * 1024))
        self.max_records = max(1, min(int(max_records), 5000))

    def parse(self, filename: str, content: bytes) -> CredentialImportBatch:
        if not isinstance(filename, str) or not filename.strip():
            raise CredentialImportError("FILENAME_REQUIRED")
        if not isinstance(content, (bytes, bytearray)):
            raise CredentialImportError("FILE_BYTES_REQUIRED")
        raw = bytes(content)
        extension = PurePath(filename).suffix.lower()
        if extension not in {".csv", ".tsv", ".json", ".xlsx"}:
            raise CredentialImportError("FILE_TYPE_UNSUPPORTED")
        if not raw:
            raise CredentialImportError("FILE_EMPTY")
        if len(raw) > self.max_bytes:
            raise CredentialImportError("FILE_TOO_LARGE")
        if extension in {".csv", ".tsv"}:
            rows = self._read_delimited(raw, extension)
        elif extension == ".json":
            rows = self._read_json(raw)
        elif extension == ".xlsx":
            rows = self._read_xlsx(raw)
        else:
            raise CredentialImportError("FILE_TYPE_UNSUPPORTED")
        if not rows:
            raise CredentialImportError("NO_RECORDS")
        if len(rows) > self.max_records:
            raise CredentialImportError("RECORD_LIMIT_EXCEEDED")
        records = []
        identities = set()
        for row_number, row in enumerate(rows, start=2):
            records.append(self._record(row, row_number, identities))
        return CredentialImportBatch(
            source_name=PurePath(filename).name[:160],
            records=tuple(records),
        )

    def _read_delimited(self, raw: bytes, extension: str) -> list[dict[str, Any]]:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise CredentialImportError("FILE_ENCODING_INVALID") from exc
        if "\x00" in text:
            raise CredentialImportError("FILE_CONTENT_INVALID")
        delimiter = "\t" if extension == ".tsv" else ","
        try:
            sample = text[:8192]
            if extension == ".csv":
                if "\t" in sample and "," not in sample and ";" not in sample:
                    delimiter = "\t"
                elif ";" in sample and "," not in sample:
                    delimiter = ";"
            reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
            rows = list(reader)
        except csv.Error as exc:
            raise CredentialImportError("DELIMITED_FILE_INVALID") from exc
        if not rows:
            return []
        headers = _canonical_headers(rows[0])
        result = []
        for values in rows[1:]:
            if not values or all(not str(value or "").strip() for value in values):
                continue
            if len(values) > len(rows[0]):
                raise CredentialImportError("ROW_SHAPE_INVALID")
            result.append({key: _cell(values, index) for key, index in headers.items()})
            if len(result) > self.max_records:
                raise CredentialImportError("RECORD_LIMIT_EXCEEDED")
        return result

    def _read_json(self, raw: bytes) -> list[dict[str, Any]]:
        try:
            value = json.loads(raw.decode("utf-8-sig"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise CredentialImportError("JSON_INVALID") from exc
        if isinstance(value, dict):
            value = value.get("accounts")
        if not isinstance(value, list):
            raise CredentialImportError("JSON_ACCOUNTS_ARRAY_REQUIRED")
        if len(value) > self.max_records:
            raise CredentialImportError("RECORD_LIMIT_EXCEEDED")
        if any(not isinstance(item, dict) for item in value):
            raise CredentialImportError("JSON_ACCOUNT_OBJECT_REQUIRED")
        return value

    def _read_xlsx(self, raw: bytes) -> list[dict[str, Any]]:
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as archive:
                infos = archive.infolist()
                names = {item.filename for item in infos}
                if (
                    len(infos) > 100
                    or "[Content_Types].xml" not in names
                    or "xl/workbook.xml" not in names
                ):
                    raise CredentialImportError("XLSX_CONTAINER_INVALID")
                expanded = 0
                for item in infos:
                    expanded += item.file_size
                    if (
                        item.file_size > 10 * 1024 * 1024
                        or expanded > 25 * 1024 * 1024
                        or (item.file_size > 0 and item.compress_size == 0)
                        or (
                            item.compress_size > 0
                            and item.file_size / item.compress_size > 100
                        )
                    ):
                        raise CredentialImportError("XLSX_CONTAINER_LIMIT_EXCEEDED")
        except CredentialImportError:
            raise
        except (zipfile.BadZipFile, OSError) as exc:
            raise CredentialImportError("XLSX_CONTAINER_INVALID") from exc
        try:
            from openpyxl import load_workbook
        except ImportError as exc:
            raise CredentialImportError("XLSX_READER_UNAVAILABLE") from exc
        try:
            workbook = load_workbook(
                io.BytesIO(raw), read_only=True, data_only=True, keep_links=False
            )
            try:
                sheet = workbook.active
                iterator = sheet.iter_rows(values_only=True)
                headers = next(iterator, None)
                if not headers:
                    return []
                mapping = _canonical_headers(list(headers))
                rows = []
                for values in iterator:
                    values = list(values)
                    if not values or all(value is None or not str(value).strip() for value in values):
                        continue
                    rows.append({key: _cell(values, index) for key, index in mapping.items()})
                    if len(rows) > self.max_records:
                        raise CredentialImportError("RECORD_LIMIT_EXCEEDED")
                return rows
            finally:
                workbook.close()
        except CredentialImportError:
            raise
        except Exception as exc:
            raise CredentialImportError("XLSX_INVALID") from exc

    def _record(
        self,
        row: dict[str, Any],
        row_number: int,
        identities: set[tuple[str, str]],
    ) -> ParsedCredential:
        normalized = {_header_key(key): value for key, value in row.items()}
        def get(canonical: str) -> str:
            for alias in _HEADER_ALIASES[canonical]:
                key = _header_key(alias)
                if key in normalized:
                    return str(normalized[key] or "")
            return ""

        # Rows from delimited files are already canonicalized; JSON/XLSX are mapped here.
        platform_raw = str(row.get("platform") or get("platform") or "")
        host_raw = str(row.get("host") or get("host") or "")
        login_url_raw = str(row.get("login_url") or get("login_url") or "")
        username = str(row.get("username") or get("username") or "").strip()
        password = str(row.get("password") or get("password") or "")
        if not username:
            raise CredentialImportError("USERNAME_REQUIRED")
        if not password or not password.strip():
            raise CredentialImportError("PASSWORD_REQUIRED")
        if len(username) > 512 or len(password) > 4096:
            raise CredentialImportError("CREDENTIAL_FIELD_TOO_LARGE")
        host, host_login_url = _normalize_host(host_raw, self.allowed_hosts)
        login_url = None
        if login_url_raw.strip():
            login_host, login_url = _normalize_host(login_url_raw, self.allowed_hosts)
            if login_host != host:
                raise CredentialImportError("LOGIN_URL_HOST_MISMATCH")
        elif host_login_url:
            login_url = host_login_url
        platform_id, platform_label = _normalize_platform(platform_raw, host)
        identity = (host, username.casefold())
        if identity in identities:
            raise CredentialImportError("DUPLICATE_ACCOUNT_IDENTITY")
        identities.add(identity)
        account_id = "acct-" + uuid.uuid4().hex
        binding_id = "cred-" + uuid.uuid4().hex
        secret_ref = "vault://accounts/" + uuid.uuid4().hex
        return ParsedCredential(
            account_id=account_id,
            binding_id=binding_id,
            secret_ref=secret_ref,
            platform_id=platform_id,
            platform_label=platform_label,
            host=host,
            login_url=login_url,
            username=username,
            password=password,
            source_row=row_number,
        )


def preview_import(batch: CredentialImportBatch) -> dict[str, Any]:
    """Build a UI-safe preview; never include password, secret payload or file bytes."""
    return {
        "status": "PARSED",
        "source_name": batch.source_name,
        "record_count": len(batch.records),
        "accounts": [
            {
                "account_id": item.account_id,
                "binding_id": item.binding_id,
                "platform_id": item.platform_id,
                "platform": item.platform_label,
                "host": item.host,
                "username": item.username,
                "login_url": item.login_url,
                "credential_state": "IMPORTED_UNVERIFIED",
                "source_row": item.source_row,
            }
            for item in batch.records
        ],
    }
