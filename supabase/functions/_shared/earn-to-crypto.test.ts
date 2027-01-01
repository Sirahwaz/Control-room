import { assertEquals } from "jsr:@std/assert@1";
import {
  evaluatePersonalConversionEligibility,
  normalizeIncomePayout,
  planPersonalConversion,
  shouldReleaseBatch,
  validateConversionApproval,
  type IncomePayoutInput,
} from "./earn-to-crypto.ts";

const payout: IncomePayoutInput = {
  sourcePlatform: "upwork",
  sourceReference: "contract-123",
  grossAmount: 250,
  sourceFee: 5,
  currency: "EUR",
  payoutMethod: "bank_transfer",
  beneficiaryName: "Verified Beneficiary",
  beneficiaryCountry: "NL",
  accountCountry: "NL",
  physicalLocation: "SG",
  taxResidency: "NL",
  status: "received",
  receivedAt: "2027-01-01T10:00:00.000Z",
} as const;

Deno.test(
  "normalizes a received personal income payout without merchant semantics",
  () => {
  const result = normalizeIncomePayout(payout);
  assertEquals(result.netAmount, 245);
  assertEquals(result.fundsClass, "PERSONAL_INCOME");
  assertEquals(result.status, "FIAT_RECEIVED");
  assertEquals(result.sourcePlatform, "upwork");
});

Deno.test("rejects negative fees and invalid amount", () => {
  const result = normalizeIncomePayout({ ...payout, sourceFee: 300 });
  assertEquals(result.ok, false);
});

Deno.test(
  "does not treat travel from Netherlands to Singapore as account-country change",
  () => {
  const result = evaluatePersonalConversionEligibility({
    physicalLocation: "SG",
    accountCountry: "NL",
    beneficiaryCountry: "NL",
    providerServiceCountries: ["NL"],
    acceptedSourcePlatforms: ["upwork"],
    acceptedPayoutMethods: ["bank_transfer"],
    sourcePlatform: "upwork",
    payoutMethod: "bank_transfer",
    sourceOfFundsAccepted: true,
    kycVerified: true,
    beneficiaryVerified: true,
  });
  assertEquals(result.eligible, true);
  assertEquals(result.accountCountry, "NL");
  assertEquals(result.physicalLocation, "SG");
});

Deno.test(
  "blocks conversion when physical transaction location is outside provider service area",
  () => {
  const result = evaluatePersonalConversionEligibility({
    physicalLocation: "SG",
    accountCountry: "NL",
    beneficiaryCountry: "NL",
    providerServiceCountries: ["NL"],
    acceptedSourcePlatforms: ["upwork"],
    acceptedPayoutMethods: ["bank_transfer"],
    sourcePlatform: "upwork",
    payoutMethod: "bank_transfer",
    sourceOfFundsAccepted: true,
    kycVerified: true,
    beneficiaryVerified: true,
    physicalLocationMustBeSupported: true,
  });
  assertEquals(result.eligible, false);
  assertEquals(result.reasons.includes("PHYSICAL_LOCATION_UNSUPPORTED"), true);
});

Deno.test(
  "blocks unapproved source-of-funds even when provider supports country",
  () => {
  const result = evaluatePersonalConversionEligibility({
    physicalLocation: "NL",
    accountCountry: "NL",
    beneficiaryCountry: "NL",
    providerServiceCountries: ["NL"],
    acceptedSourcePlatforms: ["direct_client"],
    acceptedPayoutMethods: ["bank_transfer"],
    sourcePlatform: "upwork",
    payoutMethod: "bank_transfer",
    sourceOfFundsAccepted: false,
    kycVerified: true,
    beneficiaryVerified: true,
  });
  assertEquals(result.eligible, false);
  assertEquals(result.reasons.includes("SOURCE_OF_FUNDS_NOT_ACCEPTED"), true);
});

Deno.test(
  "requires funds received before payout is eligible for conversion",
  () => {
  const result = normalizeIncomePayout({
    ...payout,
    status: "sent",
    receivedAt: null,
  });
  assertEquals(result.ok, false);
});

Deno.test("batch policy releases only after threshold is reached", () => {
  assertEquals(
    shouldReleaseBatch({ settledAmount: 99, threshold: 100 }),
    false,
  );
  assertEquals(
    shouldReleaseBatch({ settledAmount: 100, threshold: 100 }),
    true,
  );
});


Deno.test(
  "immediate mode waits for explicit approval and never executes conversion",
  () => {
  const result = planPersonalConversion({
    payoutReceived: true,
    eligible: true,
    mode: "IMMEDIATE",
    settledBatchAmount: 245,
    batchThreshold: 500,
  });
  assertEquals(result.nextState, "APPROVAL_PENDING");
  assertEquals(result.requiresHumanApproval, true);
  assertEquals(result.executeConversion, false);
});

Deno.test(
  "batch mode accumulates until threshold then waits for approval",
  () => {
  const waiting = planPersonalConversion({
    payoutReceived: true,
    eligible: true,
    mode: "BATCH",
    settledBatchAmount: 245,
    batchThreshold: 500,
  });
  const ready = planPersonalConversion({
    payoutReceived: true,
    eligible: true,
    mode: "BATCH",
    settledBatchAmount: 500,
    batchThreshold: 500,
  });
  assertEquals(waiting.nextState, "BATCH_ACCUMULATING");
  assertEquals(ready.nextState, "APPROVAL_PENDING");
  assertEquals(ready.executeConversion, false);
});

Deno.test(
  "conversion approval binds quote, wallet, network, amount and fee ceiling",
  () => {
  const result = validateConversionApproval({
    quoteId: "quote-1",
    approvedQuoteId: "quote-1",
    destinationWallet: "wallet-1",
    approvedDestinationWallet: "wallet-1",
    network: "base",
    approvedNetwork: "base",
    amount: 100,
    approvedAmount: 100,
    fee: 1,
    maxFee: 2,
    quoteExpiresAt: "2027-01-01T12:00:00.000Z",
    now: "2027-01-01T11:00:00.000Z",
  });
  assertEquals(result.approved, true);
});

Deno.test("rejects changed wallet, expired quote and excessive fees", () => {
  const base = {
    quoteId: "quote-1",
    approvedQuoteId: "quote-1",
    destinationWallet: "wallet-2",
    approvedDestinationWallet: "wallet-1",
    network: "base",
    approvedNetwork: "base",
    amount: 100,
    approvedAmount: 100,
    fee: 3,
    maxFee: 2,
    quoteExpiresAt: "2027-01-01T10:00:00.000Z",
    now: "2027-01-01T11:00:00.000Z",
  };
  const result = validateConversionApproval(base);
  assertEquals(result.approved, false);
  assertEquals(result.reasons.includes("DESTINATION_CHANGED"), true);
  assertEquals(result.reasons.includes("QUOTE_EXPIRED"), true);
  assertEquals(result.reasons.includes("FEE_LIMIT_EXCEEDED"), true);
});
