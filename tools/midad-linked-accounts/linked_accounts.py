"""Privacy-first inventory of accounts explicitly connected by their owner.

This module does not enumerate accounts on arbitrary services. Evidence must come
from an owner-authorized OAuth connection, an official provider API, or a
user-supplied export whose provenance is recorded by the caller.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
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
