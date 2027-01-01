import { assertEquals } from "jsr:@std/assert@1";
import {
  evaluatePayoutEvidence,
  type PayoutEvidenceInput,
} from "./payout-evidence.ts";

const evidence: PayoutEvidenceInput = {
  sourcePlatform: "upwork",
  sourceReference: "contract-123",
  payoutReference: "withdrawal-789",
  expectedPayoutReference: "withdrawal-789",
  evidenceReference: "bank-tx-456",
  evidenceType: "bank_transaction",
  evidenceStatus: "verified",
  receivedStatus: "received",
  grossAmount: 250,
  netAmount: 245,
  currency: "EUR",
  expectedSourceReference: "contract-123",
  expectedPayoutReference: "withdrawal-789",
  expectedNetAmount: 245,
  expectedCurrency: "EUR",
  beneficiaryReference: "beneficiary-1",
  expectedBeneficiaryReference: "beneficiary-1",
  observedAt: "2027-01-01T10:00:00.000Z",
  reviewedBy: "owner-1",
};

Deno.test("accepts verified bank transaction evidence with exact payout binding", () => {
  const result = evaluatePayoutEvidence(evidence);
  assertEquals(result.accepted, true);
  if (!result.accepted) throw new Error(result.reason);
  assertEquals(result.status, "FIAT_RECEIVED");
  assertEquals(result.netAmount, 245);
  assertEquals(result.sourcePlatform, "upwork");
});

Deno.test("rejects evidence bound to a different payout reference", () => {
  const result = evaluatePayoutEvidence({
    ...evidence,
    expectedPayoutReference: "another-withdrawal",
  });
  assertEquals(result, {
    accepted: false,
    reason: "PAYOUT_REFERENCE_MISMATCH",
  });
});

Deno.test("rejects screenshot and email notification as proof of receipt", () => {
  const screenshot = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "screenshot",
  });
  const email = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "email_notice",
  });
  assertEquals(screenshot.accepted, false);
  assertEquals(email.accepted, false);
});

Deno.test("rejects mismatched source, amount, currency or beneficiary", () => {
  for (
    const patch of [
      { expectedSourceReference: "another-contract" },
      { expectedNetAmount: 244 },
      { expectedCurrency: "USD" },
      { expectedBeneficiaryReference: "another-beneficiary" },
    ]
  ) {
    const result = evaluatePayoutEvidence({ ...evidence, ...patch });
    assertEquals(result.accepted, false);
  }
});

Deno.test("rejects provider webhook unless signature and authoritative status are verified", () => {
  const unsigned = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "provider_webhook",
    signatureVerified: false,
    authoritativeStatusVerified: true,
  });
  const unconfirmed = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "provider_webhook",
    signatureVerified: true,
    authoritativeStatusVerified: false,
  });
  const valid = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "provider_webhook",
    signatureVerified: true,
    authoritativeStatusVerified: true,
    reviewedBy: null,
  });
  assertEquals(unsigned.accepted, false);
  assertEquals(unconfirmed.accepted, false);
  assertEquals(valid.accepted, true);
});

Deno.test("requires independent reviewer identity for bank statement evidence", () => {
  const result = evaluatePayoutEvidence({
    ...evidence,
    evidenceType: "bank_statement",
    reviewedBy: null,
  });
  assertEquals(result.accepted, false);
});

Deno.test("rejects unreceived, malformed and non-finite payout evidence", () => {
  const notReceived = evaluatePayoutEvidence({
    ...evidence,
    receivedStatus: "pending",
  });
  const malformed = evaluatePayoutEvidence({
    ...evidence,
    observedAt: "not-a-date",
  });
  const invalidAmount = evaluatePayoutEvidence({
    ...evidence,
    netAmount: Number.NaN,
  });
  assertEquals(notReceived.accepted, false);
  assertEquals(malformed.accepted, false);
  assertEquals(invalidAmount.accepted, false);
});

Deno.test(
  "provider API evidence requires authoritative provider confirmation",
  () => {
    const unconfirmed = evaluatePayoutEvidence({
      ...evidence,
      evidenceType: "provider_api",
      authoritativeStatusVerified: false,
      reviewedBy: null,
    });
    const confirmed = evaluatePayoutEvidence({
      ...evidence,
      evidenceType: "provider_api",
      authoritativeStatusVerified: true,
      reviewedBy: null,
    });
    assertEquals(unconfirmed.accepted, false);
    assertEquals(confirmed.accepted, true);
  },
);
