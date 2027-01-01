import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  loadNowPaymentsConfig,
  normalizeNowPaymentsCurrencies,
  NowPaymentsReadOnlyClient,
} from "./nowpayments-readonly.ts";

Deno.test("disables the adapter when the merchant API key is absent", () => {
  const result = loadNowPaymentsConfig({});
  assertEquals(result.enabled, false);
  assertEquals(result.reason, "api_key_missing");
});

Deno.test("rejects non-HTTPS provider base URLs", () => {
  const result = loadNowPaymentsConfig({
    NOWPAYMENTS_API_KEY: "test-key",
    NOWPAYMENTS_BASE_URL: "http://api.nowpayments.io",
  });
  assertEquals(result.enabled, false);
  assertEquals(result.reason, "invalid_base_url");
});

Deno.test("normalizes currency symbols without inventing network support", () => {
  assertEquals(
    normalizeNowPaymentsCurrencies({
      currencies: ["btc", "USDT", "usdc", " bad value "],
    }),
    ["BTC", "USDC", "USDT"],
  );
});

Deno.test("rejects malformed currency payloads", () => {
  let rejected = false;
  try {
    normalizeNowPaymentsCurrencies({ currencies: "USDT" });
  } catch {
    rejected = true;
  }
  assertEquals(rejected, true);
});

Deno.test("read-only client fetches status and currencies using x-api-key", async () => {
  const config = loadNowPaymentsConfig({
    NOWPAYMENTS_API_KEY: "test-key",
    NOWPAYMENTS_BASE_URL: "https://api.nowpayments.io",
  });
  assertEquals(config.enabled, true);
  const seen: Array<{ url: string; method: string; apiKey: string | null }> =
    [];
  const client = new NowPaymentsReadOnlyClient(config, async (input, init) => {
    seen.push({
      url: String(input),
      method: String(init?.method || "GET"),
      apiKey: new Headers(init?.headers).get("x-api-key"),
    });
    if (String(input).endsWith("/v1/status")) {
      return new Response(JSON.stringify({ message: "OK" }), { status: 200 });
    }
    return new Response(JSON.stringify({ currencies: ["btc", "usdt"] }), {
      status: 200,
    });
  });

  assertEquals(await client.getStatus(), { available: true });
  assertEquals(await client.getCurrencies(), ["BTC", "USDT"]);
  assertEquals(seen.length, 2);
  assertEquals(seen.every((request) => request.method === "GET"), true);
  assertEquals(seen.every((request) => request.apiKey === "test-key"), true);
});

Deno.test("fails closed on provider errors and malformed JSON", async () => {
  const config = loadNowPaymentsConfig({ NOWPAYMENTS_API_KEY: "test-key" });
  const providerError = new NowPaymentsReadOnlyClient(
    config,
    async () => new Response("upstream unavailable", { status: 503 }),
  );
  await assertRejects(() => providerError.getStatus(), Error);

  const malformed = new NowPaymentsReadOnlyClient(
    config,
    async () => new Response("{not-json", { status: 200 }),
  );
  await assertRejects(() => malformed.getCurrencies(), Error);
});

Deno.test(
  "normalizes merchant-enabled currencies separately from general currencies",
  async () => {
    const config = loadNowPaymentsConfig({ NOWPAYMENTS_API_KEY: "test-key" });
    const client = new NowPaymentsReadOnlyClient(
      config,
      async (input, init) => {
        assertEquals(init?.method, "GET");
        assertEquals(
          String(input),
          "https://api.nowpayments.io/v1/merchant/coins",
        );
        return new Response(
          JSON.stringify({ currencies: ["usdt", "btc", "USDT"] }),
          { status: 200 },
        );
      },
    );
    assertEquals(await client.getMerchantCurrencies(), ["BTC", "USDT"]);
  },
);

Deno.test("rejects malformed merchant currency payloads", async () => {
  const config = loadNowPaymentsConfig({ NOWPAYMENTS_API_KEY: "test-key" });
  const client = new NowPaymentsReadOnlyClient(
    config,
    async () =>
      new Response(JSON.stringify({ coins: ["btc"] }), { status: 200 }),
  );
  await assertRejects(() => client.getMerchantCurrencies(), Error);
});

Deno.test(
  "capability snapshot keeps network and fiat rails explicitly unknown",
  async () => {
    const config = loadNowPaymentsConfig({ NOWPAYMENTS_API_KEY: "test-key" });
    const client = new NowPaymentsReadOnlyClient(config, async (input) => {
      const url = String(input);
      if (url.endsWith("/v1/status")) {
        return new Response(JSON.stringify({ message: "OK" }), {
          status: 200,
        });
      }
      if (url.endsWith("/v1/merchant/coins")) {
        return new Response(JSON.stringify({ currencies: ["usdt"] }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ currencies: ["btc", "usdt"] }), {
        status: 200,
      });
    });
    const snapshot = await client.getCapabilitySnapshot();
    assertEquals(snapshot.provider, "nowpayments");
    assertEquals(snapshot.providerStatus.state, "verified");
    assertEquals(snapshot.generalCurrencies.values, ["BTC", "USDT"]);
    assertEquals(snapshot.merchantCurrencies.values, ["USDT"]);
    assertEquals(snapshot.networks.state, "unknown");
    assertEquals(snapshot.fiatOnRamp.state, "unknown");
    assertEquals(snapshot.fiatOffRamp.state, "unknown");
  },
);

Deno.test("rejects HTTP 200 status payloads that report provider failure", async () => {
  const config = loadNowPaymentsConfig({ NOWPAYMENTS_API_KEY: "test-key" });
  const unhealthy = new NowPaymentsReadOnlyClient(
    config,
    async () =>
      new Response(JSON.stringify({ message: "Service unavailable" }), {
        status: 200,
      }),
  );
  await assertRejects(() => unhealthy.getStatus(), Error);
});
