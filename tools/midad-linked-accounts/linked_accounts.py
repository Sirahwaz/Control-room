"""Privacy-first inventory of accounts explicitly connected by their owner.

This module does not enumerate accounts on arbitrary services. Evidence must come
from an owner-authorized OAuth connection, an official provider API, or a
user-supplied export whose provenance is recorded by the caller.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import csv
import io
import json
from typing import Iterable, Protocol


@dataclass(frozen=True)
class AccountEvidence:
    service: str
    account_label: str
    source: str
    verified: bool
    owner_authorized: bool
    observed_at: str
    evidence_ref: str | None = None


@dataclass(frozen=True)
class AccountFinding:
    service: str
    account_label: str
    status: str
    source: str
    observed_at: str
    evidence_ref: str | None = None


class AccountEvidenceProvider(Protocol):
    def collect_owner_accounts(self) -> Iterable[AccountEvidence]: ...


def audit_linked_accounts(
    *,
    user_initiated: bool,
    owner_confirmed: bool,
    providers: Iterable[AccountEvidenceProvider] = (),
) -> dict:
    """Collect only explicitly owner-authorized account evidence; fail closed."""
    if not user_initiated or not owner_confirmed:
        return {"status": "blocked", "reason": "explicit_owner_consent_required", "findings": []}

    findings: list[AccountFinding] = []
    errors = 0
    configured = 0
    for provider in providers:
        configured += 1
        try:
            records = provider.collect_owner_accounts()
            for item in records:
                if not isinstance(item, AccountEvidence):
                    errors += 1
                    continue
                # Validate each provider record independently: malformed data must
                # not discard later valid evidence from the same provider.
                required_text = (
                    item.service, item.account_label, item.source, item.observed_at
                )
                if (
                    not all(isinstance(value, str) and value.strip() for value in required_text)
                    or not isinstance(item.verified, bool)
                    or not isinstance(item.owner_authorized, bool)
                    or (item.evidence_ref is not None and not isinstance(item.evidence_ref, str))
                ):
                    errors += 1
                    continue
                if not item.owner_authorized:
                    continue
                status = "VERIFIED" if item.verified else "POSSIBLE"
                findings.append(AccountFinding(
                    service=item.service.strip()[:80],
                    account_label=item.account_label.strip()[:120],
                    status=status,
                    source=item.source.strip()[:160],
                    observed_at=item.observed_at.strip()[:64],
                    evidence_ref=(item.evidence_ref[:200] if item.evidence_ref else None),
                ))
        except Exception:
            # Provider errors are intentionally not exposed; never leak tokens or PII.
            errors += 1

    payload = [asdict(x) for x in findings]
    if errors and payload:
        status = "partial"
    elif errors:
        status = "failed"
    elif not configured:
        status = "provider_unconfigured"
    else:
        status = "completed"
    return {"status": status, "findings": payload, "provider_errors": errors}


_MAX_EXPORT_BYTES = 2 * 1024 * 1024
_MAX_EXPORT_RECORDS = 5000
_SECRET_FIELD_MARKERS = ("password", "passwd", "token", "secret", "cookie", "session", "authorization", "credential")


def parse_owner_export(
    content: str | bytes,
    *,
    format: str,
    owner_confirmed: bool,
    observed_at: str,
) -> list[AccountEvidence]:
    """Parse a user-supplied JSON/CSV account inventory without retaining credentials.

    Imported rows are always POSSIBLE evidence. A file cannot self-assert that
    an account association is independently verified.
    """
    if owner_confirmed is not True:
        raise PermissionError("explicit_owner_confirmation_required")
    if not isinstance(observed_at, str) or not observed_at.strip() or len(observed_at) > 64:
        raise ValueError("invalid_observed_at")
    if isinstance(content, bytes):
        raw = content
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError("export_must_be_utf8") from exc
    elif isinstance(content, str):
        text = content
        raw = text.encode("utf-8")
    else:
        raise ValueError("export_content_must_be_text_or_bytes")
    if len(raw) > _MAX_EXPORT_BYTES:
        raise ValueError("export_size_limit_exceeded")

    kind = format.strip().lower() if isinstance(format, str) else ""
    if kind == "json":
        try:
            parsed = json.loads(text)
        except (json.JSONDecodeError, RecursionError) as exc:
            raise ValueError("invalid_json_export") from exc
        rows = parsed.get("accounts") if isinstance(parsed, dict) else parsed
        if not isinstance(rows, list):
            raise ValueError("json_export_must_be_list_or_accounts_object")
    elif kind == "csv":
        try:
            reader = csv.DictReader(io.StringIO(text, newline=""))
            headers = reader.fieldnames or []
            if not headers or len(headers) != len(set(headers)):
                raise ValueError("invalid_csv_headers")
            rows = list(reader)
        except csv.Error as exc:
            raise ValueError("invalid_csv_export") from exc
    else:
        raise ValueError("unsupported_export_format")

    if len(rows) > _MAX_EXPORT_RECORDS:
        raise ValueError("export_record_limit_exceeded")

    def contains_secret_field(value: object) -> bool:
        if isinstance(value, dict):
            for key, nested in value.items():
                if not isinstance(key, str):
                    return True
                if any(marker in key.lower() for marker in _SECRET_FIELD_MARKERS):
                    return True
                if contains_secret_field(nested):
                    return True
        elif isinstance(value, list):
            return any(contains_secret_field(item) for item in value)
        return False

    if contains_secret_field(parsed if kind == "json" else rows):
        raise ValueError("credential_fields_are_not_accepted")

    findings: list[AccountEvidence] = []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("invalid_export_record")
        if any(not isinstance(key, str) for key in row):
            raise ValueError("invalid_export_field")
        if any(any(marker in key.lower() for marker in _SECRET_FIELD_MARKERS) for key in row):
            raise ValueError("credential_fields_are_not_accepted")
        service = row.get("service")
        account_label = row.get("account_label")
        evidence_ref = row.get("evidence_ref")
        if not isinstance(service, str) or not service.strip() or len(service.strip()) > 80:
            raise ValueError("invalid_service_field")
        if not isinstance(account_label, str) or not account_label.strip() or len(account_label.strip()) > 120:
            raise ValueError("invalid_account_label_field")
        if evidence_ref is not None and (not isinstance(evidence_ref, str) or len(evidence_ref) > 200):
            raise ValueError("invalid_evidence_ref")
        findings.append(AccountEvidence(
            service=service.strip(),
            account_label=account_label.strip(),
            source=f"user-export:{kind}",
            verified=False,
            owner_authorized=True,
            observed_at=observed_at.strip(),
            evidence_ref=evidence_ref.strip() or None if isinstance(evidence_ref, str) else None,
        ))
    return findings


@dataclass(frozen=True)
class OwnerExportProvider:
    """In-memory provider containing normalized owner-export evidence only."""

    records: tuple[AccountEvidence, ...]

    @classmethod
    def from_content(
        cls,
        content: str | bytes,
        *,
        format: str,
        owner_confirmed: bool,
        observed_at: str,
    ) -> "OwnerExportProvider":
        records = parse_owner_export(
            content,
            format=format,
            owner_confirmed=owner_confirmed,
            observed_at=observed_at,
        )
        return cls(records=tuple(records))

    def collect_owner_accounts(self) -> Iterable[AccountEvidence]:
        return iter(self.records)
