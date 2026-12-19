import parsePhoneNumber from "npm:libphonenumber-js@1.13.18/max";

export type PhoneMetadataResult = {
  status: "valid" | "invalid" | "blocked";
  number_masked: string | null;
  region: string | null;
  number_type: string | null;
  reason: string | null;
};

const E164 = /^\+[1-9]\d{1,14}$/;
const TYPE_NAMES: Record<string, string> = {
  FIXED_LINE: "fixed_line",
  MOBILE: "mobile",
  FIXED_LINE_OR_MOBILE: "fixed_line_or_mobile",
  TOLL_FREE: "toll_free",
  PREMIUM_RATE: "premium_rate",
  SHARED_COST: "shared_cost",
  VOIP: "voip",
  PERSONAL_NUMBER: "personal_number",
  PAGER: "pager",
  UAN: "uan",
  VOICEMAIL: "voicemail",
  UNKNOWN: "unknown",
};

function maskE164(value: string): string {
  return value.slice(0, 3) + "*".repeat(Math.max(0, value.length - 5)) + value.slice(-2);
}

export function validatePhoneMetadata(value: unknown, userInitiated: boolean): PhoneMetadataResult {
  if (!userInitiated) {
    return {
      status: "blocked",
      number_masked: null,
      region: null,
      number_type: null,
      reason: "USER_INITIATED_CHECK_REQUIRED",
    };
  }

  if (typeof value !== "string" || !E164.test(value)) {
    return {
      status: "invalid",
      number_masked: null,
      region: null,
      number_type: null,
      reason: "E164_REQUIRED",
    };
  }

  const numberMasked = maskE164(value);
  try {
    const parsed = parsePhoneNumber(value, { extract: false });
    if (!parsed || !parsed.isValid()) {
      return {
        status: "invalid",
        number_masked: numberMasked,
        region: null,
        number_type: null,
        reason: "INVALID_OR_UNALLOCATED_NUMBER",
      };
    }

    const rawType = parsed.getType() || "UNKNOWN";
    return {
      status: "valid",
      number_masked: numberMasked,
      region: parsed.country || null,
      number_type: TYPE_NAMES[rawType] || "unknown",
      reason: null,
    };
  } catch {
    return {
      status: "invalid",
      number_masked: numberMasked,
      region: null,
      number_type: null,
      reason: "INVALID_OR_UNALLOCATED_NUMBER",
    };
  }
}
