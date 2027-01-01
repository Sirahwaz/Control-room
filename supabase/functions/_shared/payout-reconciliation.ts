export interface PayoutSettlementEvidence {
  providerAccountReference: string;
  settlementReference: string;
  payoutReference: string;
  netAmount: number;
  currency: string;
  beneficiaryReference: string;
  status: string;
  observedAt: string;
}

export interface PayoutReconciliationInput {
  providerAccountReference: string;
  providerEventId: string;
  payloadSha256: string;
  signatureVerified: boolean;
  authoritativeStatusVerified: boolean;
  providerPaymentReference: string;
  expectedProviderPaymentReference: string;
  providerPaymentStatus: string;
  expectedNetAmount: number;
  expectedCurrency: string;
  expectedBeneficiaryReference: string;
  settlementEvidence: PayoutSettlementEvidence | null;
  ledgerDebitTotal: number;
  ledgerCreditTotal: number;
  priorEvent: { providerEventId: string; payloadSha256: string } | null;
}

export type PayoutReconciliationDecision =
  | { status: "DUPLICATE_NOOP"; reason: "IDENTICAL_EVENT_ALREADY_RECORDED" }
  | { status: "PENDING_VERIFICATION"; reason: string }
  | { status: "PAID_UNRECONCILED"; reason: "SETTLEMENT_EVIDENCE_PENDING" }
  | { status: "REVIEW_REQUIRED"; reason: string }
  | { status: "RECONCILED"; reason: "SETTLEMENT_AND_LEDGER_MATCHED" };

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Pure policy gate. It does not persist events, verify external APIs, or post
 * ledger entries. Call only after authenticating the provider event and
 * obtaining independently authoritative status and settlement evidence.
 */
export function evaluatePayoutReconciliation(
  input: PayoutReconciliationInput,
): PayoutReconciliationDecision {
  if (!input || typeof input !== "object") {
    return { status: "REVIEW_REQUIRED", reason: "INVALID_INPUT" };
  }

  if (
    !nonEmpty(input.providerAccountReference) ||
    !nonEmpty(input.providerEventId) ||
    !/^[a-f0-9]{64}$/i.test(input.payloadSha256)
  ) {
    return { status: "REVIEW_REQUIRED", reason: "EVENT_IDENTITY_INVALID" };
  }

  if (
    input.priorEvent &&
    input.priorEvent.providerEventId === input.providerEventId &&
    input.priorEvent.payloadSha256.toLowerCase() !==
      input.payloadSha256.toLowerCase()
  ) {
    return { status: "REVIEW_REQUIRED", reason: "EVENT_PAYLOAD_CONFLICT" };
  }

  // An identical event must not be inserted again by the ingestion layer,
  // but reconciliation is deliberately reevaluated: settlement evidence may
  // arrive after the original provider event.

  if (input.signatureVerified !== true) {
    return { status: "REVIEW_REQUIRED", reason: "SIGNATURE_NOT_VERIFIED" };
  }

  if (input.authoritativeStatusVerified !== true) {
    return {
      status: "PENDING_VERIFICATION",
      reason: "AUTHORITATIVE_PROVIDER_STATUS_PENDING",
    };
  }

  if (
    !nonEmpty(input.providerPaymentReference) ||
    input.providerPaymentReference !== input.expectedProviderPaymentReference
  ) {
    return { status: "REVIEW_REQUIRED", reason: "PAYMENT_REFERENCE_MISMATCH" };
  }

  if (input.providerPaymentStatus !== "finished") {
    return { status: "PENDING_VERIFICATION", reason: "PAYMENT_NOT_FINISHED" };
  }

  const settlement = input.settlementEvidence;
  if (!settlement) {
    return {
      status: "PAID_UNRECONCILED",
      reason: "SETTLEMENT_EVIDENCE_PENDING",
    };
  }

  if (
    settlement.status !== "settled" ||
    !nonEmpty(settlement.settlementReference) ||
    !nonEmpty(settlement.payoutReference) ||
    !nonEmpty(settlement.currency) ||
    !nonEmpty(settlement.beneficiaryReference) ||
    !nonEmpty(settlement.observedAt) ||
    !Number.isFinite(Date.parse(settlement.observedAt))
  ) {
    return { status: "REVIEW_REQUIRED", reason: "SETTLEMENT_EVIDENCE_INVALID" };
  }

  if (
    settlement.providerAccountReference !== input.providerAccountReference ||
    settlement.payoutReference !== input.providerPaymentReference ||
    !Number.isFinite(settlement.netAmount) ||
    settlement.netAmount !== input.expectedNetAmount ||
    settlement.currency.toUpperCase() !==
      input.expectedCurrency.toUpperCase() ||
    settlement.beneficiaryReference !== input.expectedBeneficiaryReference
  ) {
    return { status: "REVIEW_REQUIRED", reason: "SETTLEMENT_BINDING_MISMATCH" };
  }

  if (
    !Number.isFinite(input.ledgerDebitTotal) ||
    !Number.isFinite(input.ledgerCreditTotal) ||
    input.ledgerDebitTotal <= 0 ||
    input.ledgerCreditTotal <= 0 ||
    input.ledgerDebitTotal !== input.ledgerCreditTotal
  ) {
    return { status: "REVIEW_REQUIRED", reason: "LEDGER_NOT_BALANCED" };
  }

  if (
    !Number.isFinite(input.expectedNetAmount) ||
    input.expectedNetAmount <= 0 ||
    input.ledgerDebitTotal !== input.expectedNetAmount ||
    input.ledgerCreditTotal !== input.expectedNetAmount
  ) {
    return {
      status: "REVIEW_REQUIRED",
      reason: "LEDGER_SETTLEMENT_AMOUNT_MISMATCH",
    };
  }

  return { status: "RECONCILED", reason: "SETTLEMENT_AND_LEDGER_MATCHED" };
}
