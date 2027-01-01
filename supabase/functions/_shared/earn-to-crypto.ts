export type IncomeSourcePlatform =
  | "upwork"
  | "affiliate"
  | "direct_client"
  | "other";

export type IncomePayoutMethod =
  | "bank_transfer"
  | "paypal"
  | "payoneer"
  | "crypto_wallet";

export interface IncomePayoutInput {
  sourcePlatform: IncomeSourcePlatform;
  sourceReference: string;
  grossAmount: number;
  sourceFee: number;
  currency: string;
  payoutMethod: IncomePayoutMethod;
  beneficiaryName: string;
  beneficiaryCountry: string;
  accountCountry: string;
  physicalLocation: string;
  taxResidency: string | null;
  status: string;
  receivedAt: string | null;
}

export type NormalizedIncomePayout =
  | {
    ok: true;
    fundsClass: "PERSONAL_INCOME";
    sourcePlatform: IncomeSourcePlatform;
    sourceReference: string;
    grossAmount: number;
    sourceFee: number;
    netAmount: number;
    currency: string;
    payoutMethod: IncomePayoutMethod;
    beneficiaryName: string;
    beneficiaryCountry: string;
    accountCountry: string;
    physicalLocation: string;
    taxResidency: string | null;
    status: "FIAT_RECEIVED";
    receivedAt: string;
  }
  | { ok: false; reason: string };

const INCOME_SOURCE_PLATFORMS: readonly IncomeSourcePlatform[] = [
  "upwork",
  "affiliate",
  "direct_client",
  "other",
];

const INCOME_PAYOUT_METHODS: readonly IncomePayoutMethod[] = [
  "bank_transfer",
  "paypal",
  "payoneer",
  "crypto_wallet",
];

function normalizedCountry(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeIncomePayout(
  input: IncomePayoutInput,
): NormalizedIncomePayout {
  if (
    !input || typeof input !== "object" ||
    !Number.isFinite(input.grossAmount) || input.grossAmount <= 0 ||
    !Number.isFinite(input.sourceFee) || input.sourceFee < 0 ||
    input.sourceFee >= input.grossAmount
  ) {
    return { ok: false, reason: "INVALID_AMOUNT_OR_FEE" };
  }

  if (
    typeof input.sourceReference !== "string" ||
    !input.sourceReference.trim() ||
    typeof input.beneficiaryName !== "string" ||
    !input.beneficiaryName.trim() ||
    typeof input.currency !== "string" ||
    !/^[A-Z]{3}$/i.test(input.currency) ||
    typeof input.accountCountry !== "string" ||
    !/^[A-Z]{2}$/i.test(input.accountCountry) ||
    typeof input.beneficiaryCountry !== "string" ||
    !/^[A-Z]{2}$/i.test(input.beneficiaryCountry) ||
    typeof input.physicalLocation !== "string" ||
    !/^[A-Z]{2}$/i.test(input.physicalLocation) ||
    !INCOME_SOURCE_PLATFORMS.includes(input.sourcePlatform) ||
    !INCOME_PAYOUT_METHODS.includes(input.payoutMethod) ||
    (input.taxResidency !== null &&
      (typeof input.taxResidency !== "string" ||
        !/^[A-Z]{2}$/i.test(input.taxResidency.trim())))
  ) {
    return { ok: false, reason: "INVALID_PAYOUT_METADATA" };
  }

  if (
    input.status !== "received" ||
    typeof input.receivedAt !== "string" ||
    !input.receivedAt.trim()
  ) {
    return { ok: false, reason: "FIAT_NOT_RECEIVED" };
  }

  const receivedAt = new Date(input.receivedAt);
  if (!Number.isFinite(receivedAt.getTime())) {
    return { ok: false, reason: "INVALID_RECEIVED_AT" };
  }

  return {
    ok: true,
    fundsClass: "PERSONAL_INCOME",
    sourcePlatform: input.sourcePlatform,
    sourceReference: input.sourceReference.trim(),
    grossAmount: input.grossAmount,
    sourceFee: input.sourceFee,
    netAmount: Number((input.grossAmount - input.sourceFee).toFixed(8)),
    currency: input.currency.toUpperCase(),
    payoutMethod: input.payoutMethod,
    beneficiaryName: input.beneficiaryName.trim(),
    beneficiaryCountry: normalizedCountry(input.beneficiaryCountry),
    accountCountry: normalizedCountry(input.accountCountry),
    physicalLocation: normalizedCountry(input.physicalLocation),
    taxResidency: input.taxResidency
      ? normalizedCountry(input.taxResidency)
      : null,
    status: "FIAT_RECEIVED",
    receivedAt: receivedAt.toISOString(),
  };
}

export interface PersonalConversionEligibilityInput {
  physicalLocation: string;
  accountCountry: string;
  beneficiaryCountry: string;
  providerServiceCountries: string[];
  acceptedSourcePlatforms: string[];
  acceptedPayoutMethods: string[];
  sourcePlatform: string;
  payoutMethod: string;
  sourceOfFundsAccepted: boolean;
  kycVerified: boolean;
  beneficiaryVerified: boolean;
  physicalLocationMustBeSupported?: boolean;
}

export interface PersonalConversionEligibility {
  eligible: boolean;
  reasons: string[];
  physicalLocation: string;
  accountCountry: string;
  beneficiaryCountry: string;
}

export function evaluatePersonalConversionEligibility(
  input: PersonalConversionEligibilityInput,
): PersonalConversionEligibility {
  const physicalLocation = normalizedCountry(input.physicalLocation);
  const accountCountry = normalizedCountry(input.accountCountry);
  const beneficiaryCountry = normalizedCountry(input.beneficiaryCountry);
  const supported = new Set(
    input.providerServiceCountries.map(normalizedCountry),
  );
  const acceptedSources = new Set(
    input.acceptedSourcePlatforms.map((value) => value.trim().toLowerCase()),
  );
  const acceptedMethods = new Set(
    input.acceptedPayoutMethods.map((value) => value.trim().toLowerCase()),
  );
  const reasons: string[] = [];

  if (!supported.has(accountCountry)) {
    reasons.push("ACCOUNT_COUNTRY_UNSUPPORTED");
  }
  if (!supported.has(beneficiaryCountry)) {
    reasons.push("BENEFICIARY_COUNTRY_UNSUPPORTED");
  }
  if (
    input.physicalLocationMustBeSupported === true &&
    !supported.has(physicalLocation)
  ) {
    reasons.push("PHYSICAL_LOCATION_UNSUPPORTED");
  }
  if (!acceptedSources.has(input.sourcePlatform.trim().toLowerCase())) {
    reasons.push("SOURCE_PLATFORM_NOT_ACCEPTED");
  }
  if (!acceptedMethods.has(input.payoutMethod.trim().toLowerCase())) {
    reasons.push("PAYOUT_METHOD_NOT_ACCEPTED");
  }
  if (!input.sourceOfFundsAccepted) {
    reasons.push("SOURCE_OF_FUNDS_NOT_ACCEPTED");
  }
  if (!input.kycVerified) reasons.push("KYC_REQUIRED");
  if (!input.beneficiaryVerified) reasons.push("BENEFICIARY_NOT_VERIFIED");

  return {
    eligible: reasons.length === 0,
    reasons,
    physicalLocation,
    accountCountry,
    beneficiaryCountry,
  };
}

export function shouldReleaseBatch(input: {
  settledAmount: number;
  threshold: number;
}): boolean {
  return Number.isFinite(input.settledAmount) &&
    Number.isFinite(input.threshold) &&
    input.threshold > 0 &&
    input.settledAmount >= input.threshold;
}

export function planPersonalConversion(input: {
  payoutReceived: boolean;
  eligible: boolean;
  mode: "IMMEDIATE" | "BATCH";
  settledBatchAmount: number;
  batchThreshold: number;
}): {
  nextState:
    | "FIAT_NOT_RECEIVED"
    | "PROVIDER_INELIGIBLE"
    | "BATCH_ACCUMULATING"
    | "APPROVAL_PENDING";
  requiresHumanApproval: boolean;
  executeConversion: false;
} {
  if (!input.payoutReceived) {
    return {
      nextState: "FIAT_NOT_RECEIVED",
      requiresHumanApproval: false,
      executeConversion: false,
    };
  }
  if (!input.eligible) {
    return {
      nextState: "PROVIDER_INELIGIBLE",
      requiresHumanApproval: false,
      executeConversion: false,
    };
  }
  if (
    input.mode === "BATCH" &&
    !shouldReleaseBatch({
      settledAmount: input.settledBatchAmount,
      threshold: input.batchThreshold,
    })
  ) {
    return {
      nextState: "BATCH_ACCUMULATING",
      requiresHumanApproval: false,
      executeConversion: false,
    };
  }
  return {
    nextState: "APPROVAL_PENDING",
    requiresHumanApproval: true,
    executeConversion: false,
  };
}

export function validateConversionApproval(input: {
  quoteId: string;
  approvedQuoteId: string;
  destinationWallet: string;
  approvedDestinationWallet: string;
  network: string;
  approvedNetwork: string;
  amount: number;
  approvedAmount: number;
  fee: number;
  maxFee: number;
  quoteExpiresAt: string;
  now: string;
}): { approved: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.quoteId || input.quoteId !== input.approvedQuoteId) {
    reasons.push("QUOTE_CHANGED");
  }
  if (
    !input.destinationWallet ||
    input.destinationWallet !== input.approvedDestinationWallet
  ) {
    reasons.push("DESTINATION_CHANGED");
  }
  if (
    !input.network ||
    input.network.toLowerCase() !== input.approvedNetwork.toLowerCase()
  ) {
    reasons.push("NETWORK_CHANGED");
  }
  if (
    !Number.isFinite(input.amount) || input.amount <= 0 ||
    input.amount !== input.approvedAmount
  ) {
    reasons.push("AMOUNT_CHANGED");
  }
  if (
    !Number.isFinite(input.fee) || input.fee < 0 ||
    !Number.isFinite(input.maxFee) || input.maxFee < 0 ||
    input.fee > input.maxFee
  ) {
    reasons.push("FEE_LIMIT_EXCEEDED");
  }

  const expiry = new Date(input.quoteExpiresAt).getTime();
  const now = new Date(input.now).getTime();
  if (
    !Number.isFinite(expiry) || !Number.isFinite(now) || now >= expiry
  ) {
    reasons.push("QUOTE_EXPIRED");
  }

  return { approved: reasons.length === 0, reasons };
}
