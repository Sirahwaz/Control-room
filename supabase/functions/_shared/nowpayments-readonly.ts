export interface NowPaymentsReadOnlyConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string | null;
  reason?: "api_key_missing" | "invalid_base_url";
}

export interface NowPaymentsCapabilitySnapshot {
  provider: "nowpayments";
  capturedAt: string;
  providerStatus: { state: "verified" };
  generalCurrencies: { state: "verified"; values: string[] };
  merchantCurrencies: { state: "verified"; values: string[] };
  networks: { state: "unknown"; reason: "network_metadata_not_yet_integrated" };
  fiatOnRamp: { state: "unknown"; reason: "merchant_capability_not_confirmed" };
  fiatOffRamp: {
    state: "unknown";
    reason: "merchant_capability_not_confirmed";
  };
  sepaPayouts: {
    state: "unknown";
    reason: "merchant_capability_not_confirmed";
  };
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const DEFAULT_BASE_URL = "https://api.nowpayments.io";
const ALLOWED_HOSTS = new Set(["api.nowpayments.io"]);

export function loadNowPaymentsConfig(
  env: Record<string, string | undefined>,
): NowPaymentsReadOnlyConfig {
  const apiKey = String(env.NOWPAYMENTS_API_KEY || "").trim();
  const rawBaseUrl = String(env.NOWPAYMENTS_BASE_URL || DEFAULT_BASE_URL)
    .trim();

  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    return {
      enabled: false,
      baseUrl: DEFAULT_BASE_URL,
      apiKey: null,
      reason: "invalid_base_url",
    };
  }

  if (
    parsed.protocol !== "https:" ||
    !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase()) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    return {
      enabled: false,
      baseUrl: DEFAULT_BASE_URL,
      apiKey: null,
      reason: "invalid_base_url",
    };
  }

  if (!apiKey) {
    return {
      enabled: false,
      baseUrl: parsed.origin,
      apiKey: null,
      reason: "api_key_missing",
    };
  }

  return {
    enabled: true,
    baseUrl: parsed.origin,
    apiKey,
  };
}

export function normalizeNowPaymentsCurrencies(payload: unknown): string[] {
  if (
    !payload || typeof payload !== "object" || Array.isArray(payload) ||
    !Array.isArray((payload as Record<string, unknown>).currencies)
  ) {
    throw new Error("nowpayments_invalid_currencies_response");
  }

  const values = (payload as { currencies: unknown[] }).currencies;
  const normalized = values
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => /^[A-Z0-9]{2,20}$/.test(value));

  return [...new Set(normalized)].sort();
}

/**
 * Phase 1 provider transport.
 *
 * This client deliberately exposes GET-only operations. Payment creation,
 * conversion, refunds and payouts are not part of this interface.
 */
export class NowPaymentsReadOnlyClient {
  constructor(
    private readonly config: NowPaymentsReadOnlyConfig,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  private async get(
    path: "/v1/status" | "/v1/currencies" | "/v1/merchant/coins",
  ): Promise<unknown> {
    if (!this.config.enabled || !this.config.apiKey) {
      throw new Error(this.config.reason || "nowpayments_adapter_disabled");
    }

    const response = await this.fetcher(this.config.baseUrl + path, {
      method: "GET",
      headers: {
        "x-api-key": this.config.apiKey,
        accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error("nowpayments_http_" + response.status);
    }

    try {
      return await response.json();
    } catch {
      throw new Error("nowpayments_invalid_json_response");
    }
  }

  async getStatus(): Promise<{ available: boolean }> {
    const payload = await this.get("/v1/status");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("nowpayments_invalid_status_response");
    }
    const message = (payload as Record<string, unknown>).message;
    if (typeof message !== "string" || message.trim().toUpperCase() !== "OK") {
      throw new Error("nowpayments_provider_unhealthy");
    }
    return { available: true };
  }

  async getCurrencies(): Promise<string[]> {
    return normalizeNowPaymentsCurrencies(await this.get("/v1/currencies"));
  }

  async getMerchantCurrencies(): Promise<string[]> {
    return normalizeNowPaymentsCurrencies(await this.get("/v1/merchant/coins"));
  }

  /**
   * Builds a provider capability snapshot from independently meaningful
   * read-only endpoints. Unknown rails stay unknown; currency symbols do not
   * imply network, fiat, or payout support.
   */
  async getCapabilitySnapshot(): Promise<NowPaymentsCapabilitySnapshot> {
    const [providerStatus, generalCurrencies, merchantCurrencies] =
      await Promise.all([
        this.getStatus(),
        this.getCurrencies(),
        this.getMerchantCurrencies(),
      ]);

    if (!providerStatus.available) {
      throw new Error("nowpayments_provider_unavailable");
    }

    return {
      provider: "nowpayments",
      capturedAt: new Date().toISOString(),
      providerStatus: { state: "verified" },
      generalCurrencies: { state: "verified", values: generalCurrencies },
      merchantCurrencies: { state: "verified", values: merchantCurrencies },
      networks: {
        state: "unknown",
        reason: "network_metadata_not_yet_integrated",
      },
      fiatOnRamp: {
        state: "unknown",
        reason: "merchant_capability_not_confirmed",
      },
      fiatOffRamp: {
        state: "unknown",
        reason: "merchant_capability_not_confirmed",
      },
      sepaPayouts: {
        state: "unknown",
        reason: "merchant_capability_not_confirmed",
      },
    };
  }
}
