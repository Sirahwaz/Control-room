export type PayoutEvidenceType =
  | "provider_api"
  | "provider_webhook"
  | "bank_transaction"
  | "bank_statement"
  | "wallet_receipt"
  | "screenshot"
  | "email_notice"
  | "manual";

export interface PayoutEvidenceInput {
  sourcePlatform: string;
  sourceReference: string;
  payoutReference: string;
  expectedPayoutReference: string;
  evidenceReference: string;
  evidenceType: PayoutEvidenceType;
  evidenceStatus: string;
  receivedStatus: string;
  grossAmount: number;
  netAmount: number;
  currency: string;
  expectedSourceReference: string;
  expectedNetAmount: number;
  expectedCurrency: string;
  beneficiaryReference: string;
  expectedBeneficiaryReference: string;
  observedAt: string;
  signatureVerified?: boolean;
  authoritativeStatusVerified?: boolean;
  reviewedBy: string | null;
}

export type PayoutEvidenceDecision =
  | {
    accepted: true;
    status: "FIAT_RECEIVED";
    fundsClass: "PERSONAL_INCOME";
    sourcePlatform: string;
    sourceReference: string;
    payoutReference: string;
    evidenceReference: string;
    evidenceType: PayoutEvidenceType;
    grossAmount: number;
    netAmount: number;
    currency: string;
    beneficiaryReference: string;
    observedAt: string;
  }
  | { accepted: false; reason: string };

const ACCEPTED_EVIDENCE_TYPES = new Set<PayoutEvidenceType>([
  "provider_api",
  "provider_webhook",
  "bank_transaction",
  "bank_statement",
  "wallet_receipt",
]);

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Validates evidence of an already-received personal payout.
 * This is a policy boundary only; it does not fetch, persist, or verify
 * external records and must be paired with an authenticated evidence source.
 */
export function evaluatePayoutEvidence(
  input: PayoutEvidenceInput,
): PayoutEvidenceDecision {
  if (!input || typeof input !== "object") {
    return { accepted: false, reason: "INVALID_EVIDENCE" };
  }

  if (
    !ACCEPTED_EVIDENCE_TYPES.has(input.evidenceType) ||
    input.evidenceStatus !== "verified"
  ) {
    return { accepted: false, reason: "UNTRUSTED_EVIDENCE_TYPE_OR_STATUS" };
  }

  if (
    !nonEmpty(input.sourcePlatform) ||
    !nonEmpty(input.sourceReference) ||
    !nonEmpty(input.payoutReference) ||
    !nonEmpty(input.expectedPayoutReference) ||
    !nonEmpty(input.evidenceReference) ||
    !nonEmpty(input.expectedSourceReference) ||
    !nonEmpty(input.currency) ||
    !nonEmpty(input.expectedCurrency) ||
    !nonEmpty(input.beneficiaryReference) ||
    !nonEmpty(input.expectedBeneficiaryReference)
  ) {
    return { accepted: false, reason: "MISSING_EVIDENCE_BINDING" };
  }

  if (
    input.sourceReference.trim() !== input.expectedSourceReference.trim()
  ) {
    return { accepted: false, reason: "SOURCE_REFERENCE_MISMATCH" };
  }

  if (
    input.payoutReference.trim() !== input.expectedPayoutReference.trim()
  ) {
    return { accepted: false, reason: "PAYOUT_REFERENCE_MISMATCH" };
  }

  if (
    !Number.isFinite(input.grossAmount) || input.grossAmount <= 0 ||
    !Number.isFinite(input.netAmount) || input.netAmount <= 0 ||
    input.netAmount > input.grossAmount ||
    !Number.isFinite(input.expectedNetAmount) ||
    input.expectedNetAmount <= 0 ||
    input.netAmount !== input.expectedNetAmount
  ) {
    return { accepted: false, reason: "PAYOUT_AMOUNT_MISMATCH" };
  }

  if (
    !/^[A-Z]{3}$/i.test(input.currency) ||
    input.currency.toUpperCase() !== input.expectedCurrency.toUpperCase()
  ) {
    return { accepted: false, reason: "PAYOUT_CURRENCY_MISMATCH" };
  }

  if (
    input.beneficiaryReference.trim() !==
      input.expectedBeneficiaryReference.trim()
  ) {
    return { accepted: false, reason: "BENEFICIARY_MISMATCH" };
  }

  if (input.receivedStatus !== "received") {
    return { accepted: false, reason: "FIAT_NOT_RECEIVED" };
  }

  const observedAt = new Date(input.observedAt);
  if (!nonEmpty(input.observedAt) || !Number.isFinite(observedAt.getTime())) {
    return { accepted: false, reason: "INVALID_EVIDENCE_TIMESTAMP" };
  }

  if (
    input.evidenceType === "provider_webhook" &&
    (input.signatureVerified !== true ||
      input.authoritativeStatusVerified !== true)
  ) {
    return { accepted: false, reason: "PROVIDER_EVENT_NOT_AUTHENTICATED" };
  }

  if (
    (input.evidenceType === "bank_transaction" ||
      input.evidenceType === "bank_statement") &&
    !nonEmpty(input.reviewedBy)
  ) {
    return { accepted: false, reason: "BANK_EVIDENCE_REVIEW_REQUIRED" };
  }

  if (
    input.evidenceType === "provider_api" &&
    input.authoritativeStatusVerified !== true
  ) {
    return {
      accepted: false,
      reason: "AUTHORITATIVE_PROVIDER_STATUS_REQUIRED",
    };
  }

  return {
    accepted: true,
    status: "FIAT_RECEIVED",
    fundsClass: "PERSONAL_INCOME",
    sourcePlatform: input.sourcePlatform.trim(),
    sourceReference: input.sourceReference.trim(),
    payoutReference: input.payoutReference.trim(),
    evidenceReference: input.evidenceReference.trim(),
    evidenceType: input.evidenceType,
    grossAmount: input.grossAmount,
    netAmount: input.netAmount,
    currency: input.currency.toUpperCase(),
    beneficiaryReference: input.beneficiaryReference.trim(),
    observedAt: observedAt.toISOString(),
  };
}
