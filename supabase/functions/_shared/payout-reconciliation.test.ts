import { assertEquals } from "jsr:@std/assert@1";
import {
  evaluatePayoutReconciliation,
  type PayoutReconciliationInput,
} from "./payout-reconciliation.ts";

const base: PayoutReconciliationInput = {
  providerAccountReference: "merchant-account-1",
  providerEventId: "event-123",
  payloadSha256: "a".repeat(64),
  signatureVerified: true,
  authoritativeStatusVerified: true,
  providerPaymentReference: "payment-123",
  expectedProviderPaymentReference: "payment-123",
  providerPaymentStatus: "finished",
  expectedNetAmount: 95,
  expectedCurrency: "EUR",
  expectedBeneficiaryReference: "beneficiary-ref-1",
  settlementEvidence: {
    providerAccountReference: "merchant-account-1",
    settlementReference: "settlement-123",
    payoutReference: "payment-123",
    netAmount: 95,
    currency: "EUR",
    beneficiaryReference: "beneficiary-ref-1",
    status: "settled",
    observedAt: "2027-01-01T10:00:00.000Z",
  },
  ledgerDebitTotal: 95,
  ledgerCreditTotal: 95,
  priorEvent: null,
};

Deno.test("reconciles only when settlement evidence and ledger balance match", () => {
  assertEquals(evaluatePayoutReconciliation(base), {
    status: "RECONCILED",
    reason: "SETTLEMENT_AND_LEDGER_MATCHED",
  });
});

Deno.test("identical event replay is reevaluated when settlement evidence arrives later", () => {
  const priorEvent = {
    providerEventId: base.providerEventId,
    payloadSha256: base.payloadSha256,
  };
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      settlementEvidence: null,
      priorEvent,
    }),
    { status: "PAID_UNRECONCILED", reason: "SETTLEMENT_EVIDENCE_PENDING" },
  );
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      priorEvent,
    }),
    { status: "RECONCILED", reason: "SETTLEMENT_AND_LEDGER_MATCHED" },
  );
});

Deno.test("same provider event ID with a different payload is a conflict", () => {
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      priorEvent: {
        providerEventId: base.providerEventId,
        payloadSha256: "b".repeat(64),
      },
    }),
    { status: "REVIEW_REQUIRED", reason: "EVENT_PAYLOAD_CONFLICT" },
  );
});

Deno.test("provider finished status without settlement evidence is not reconciled", () => {
  assertEquals(
    evaluatePayoutReconciliation({ ...base, settlementEvidence: null }),
    { status: "PAID_UNRECONCILED", reason: "SETTLEMENT_EVIDENCE_PENDING" },
  );
});

Deno.test("unauthenticated or non-authoritative events cannot reconcile", () => {
  assertEquals(
    evaluatePayoutReconciliation({ ...base, signatureVerified: false }).status,
    "REVIEW_REQUIRED",
  );
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      authoritativeStatusVerified: false,
    }).status,
    "PENDING_VERIFICATION",
  );
});

Deno.test("settlement mismatch and unbalanced ledger require review", () => {
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      settlementEvidence: {
        ...base.settlementEvidence!,
        netAmount: 94,
      },
    }).reason,
    "SETTLEMENT_BINDING_MISMATCH",
  );
  assertEquals(
    evaluatePayoutReconciliation({ ...base, ledgerCreditTotal: 94 }).reason,
    "LEDGER_NOT_BALANCED",
  );
});

Deno.test("rejects balanced ledger totals that do not equal the settled amount", () => {
  assertEquals(
    evaluatePayoutReconciliation({
      ...base,
      ledgerDebitTotal: 1,
      ledgerCreditTotal: 1,
    }),
    {
      status: "REVIEW_REQUIRED",
      reason: "LEDGER_SETTLEMENT_AMOUNT_MISMATCH",
    },
  );
});
