"""Privacy-minimizing phone-number intelligence primitives.

This module deliberately does not identify private individuals. Provider adapters
may return spam signals and independently verified public business identities only.
No provider is configured by default and no network request is made by this module.
"""
from __future__ import annotations

import re

import phonenumbers
from dataclasses import dataclass
from typing import Any, Protocol

_E164 = re.compile(r"^\+[1-9][0-9]{1,14}$")
_FORMATTING = re.compile(r"[\s().-]+")


class PhoneProvider(Protocol):
    """Adapter contract for a vetted provider; implementations own network I/O."""

    def lookup_spam_status(self, e164_number: str) -> dict[str, Any]:
        """Return spam metadata and, optionally, a verified public business label."""
        ...


@dataclass(frozen=True)
class PhoneIntelligenceResult:
    status: str
    number_masked: str
    spam: bool | None = None
    categories: tuple[str, ...] = ()
    public_business_name: str | None = None
    confidence: float | None = None
    source: str | None = None
    reason: str | None = None


def normalize_e164(value: str) -> str:
    """Normalize an explicitly international number; national numbers are ambiguous."""
    if not isinstance(value, str):
        raise ValueError("PHONE_NUMBER_MUST_BE_TEXT")
    candidate = _FORMATTING.sub("", value)
    if not _E164.fullmatch(candidate):
        raise ValueError("INTERNATIONAL_E164_NUMBER_REQUIRED")
    return candidate


def _mask_number(e164_number: str) -> str:
    return e164_number[:3] + ("*" * max(0, len(e164_number) - 5)) + e164_number[-2:]



@dataclass(frozen=True)
class PhoneNumberMetadata:
    """Offline numbering-plan metadata; not proof of reachability or ownership."""

    status: str
    number_masked: str
    region: str | None = None
    number_type: str | None = None
    reason: str | None = None


def validate_number_metadata(
    value: str,
    *,
    user_initiated: bool,
) -> PhoneNumberMetadata:
    """Validate an explicit E.164 number against bundled numbering-plan metadata.

    This operation is offline. It cannot establish that a number is assigned,
    active, reachable, controlled by a particular person, or reported as spam.
    """
    if not user_initiated:
        raise PermissionError("USER_INITIATED_LOOKUP_REQUIRED")

    e164_number = normalize_e164(value)
    masked = _mask_number(e164_number)
    try:
        parsed = phonenumbers.parse(e164_number, None)
    except phonenumbers.NumberParseException:
        return PhoneNumberMetadata(
            status="invalid",
            number_masked=masked,
            reason="INVALID_OR_UNALLOCATED_NUMBER",
        )

    if not phonenumbers.is_valid_number(parsed):
        return PhoneNumberMetadata(
            status="invalid",
            number_masked=masked,
            reason="INVALID_OR_UNALLOCATED_NUMBER",
        )

    type_names = {
        phonenumbers.PhoneNumberType.FIXED_LINE: "fixed_line",
        phonenumbers.PhoneNumberType.MOBILE: "mobile",
        phonenumbers.PhoneNumberType.FIXED_LINE_OR_MOBILE: "fixed_line_or_mobile",
        phonenumbers.PhoneNumberType.TOLL_FREE: "toll_free",
        phonenumbers.PhoneNumberType.PREMIUM_RATE: "premium_rate",
        phonenumbers.PhoneNumberType.SHARED_COST: "shared_cost",
        phonenumbers.PhoneNumberType.VOIP: "voip",
        phonenumbers.PhoneNumberType.PERSONAL_NUMBER: "personal_number",
        phonenumbers.PhoneNumberType.PAGER: "pager",
        phonenumbers.PhoneNumberType.UAN: "uan",
        phonenumbers.PhoneNumberType.VOICEMAIL: "voicemail",
        phonenumbers.PhoneNumberType.UNKNOWN: "unknown",
    }
    raw_type = phonenumbers.number_type(parsed)
    region = phonenumbers.region_code_for_number(parsed)
    return PhoneNumberMetadata(
        status="valid",
        number_masked=masked,
        region=region if region and region != "ZZ" else None,
        number_type=type_names.get(raw_type, "unknown"),
    )

def lookup_number(
    value: str,
    *,
    user_initiated: bool,
    provider: PhoneProvider | None = None,
) -> PhoneIntelligenceResult:
    """Check a user-submitted number for spam/public-business signals only.

    The raw number is passed to a provider only after the user initiates the lookup
    and a provider is explicitly supplied by the calling application.
    """
    if not user_initiated:
        raise PermissionError("USER_INITIATED_LOOKUP_REQUIRED")

    e164_number = normalize_e164(value)
    masked = _mask_number(e164_number)
    if provider is None:
        return PhoneIntelligenceResult(
            status="provider_unconfigured",
            number_masked=masked,
            reason="NO_PROVIDER_CONFIGURED",
        )

    try:
        payload = provider.lookup_spam_status(e164_number)
    except Exception:
        return PhoneIntelligenceResult(
            status="failed",
            number_masked=masked,
            reason="PROVIDER_LOOKUP_FAILED",
        )

    if not isinstance(payload, dict) or not isinstance(payload.get("spam"), bool):
        return PhoneIntelligenceResult(
            status="partial",
            number_masked=masked,
            reason="INVALID_PROVIDER_RESPONSE",
        )

    confidence = payload.get("confidence")
    if confidence is not None:
        if isinstance(confidence, bool) or not isinstance(confidence, (int, float)) or not 0 <= confidence <= 1:
            confidence = None

    categories = payload.get("categories", ())
    if not isinstance(categories, (list, tuple)):
        categories = ()
    safe_categories = tuple(
        item[:64] for item in categories
        if isinstance(item, str) and item.strip()
    )[:10]

    # Never surface a private person's name. Only accept a provider-verified
    # public business label, with an explicit positive assertion from the provider.
    business_name = payload.get("public_business_name")
    if payload.get("is_public_business") is not True or not isinstance(business_name, str):
        business_name = None
    else:
        business_name = business_name.strip()[:120] or None

    source = payload.get("source")
    if not isinstance(source, str) or not source.strip():
        source = None
    else:
        source = source.strip()[:80]

    return PhoneIntelligenceResult(
        status="completed",
        number_masked=masked,
        spam=payload["spam"],
        categories=safe_categories,
        public_business_name=business_name,
        confidence=float(confidence) if confidence is not None else None,
        source=source,
    )
