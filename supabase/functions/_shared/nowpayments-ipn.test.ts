import { assertEquals } from "jsr:@std/assert@1";
import { verifyNowPaymentsIpnSignature } from "./nowpayments-ipn.ts";

async function sign(
  payload: Record<string, unknown>,
  secret: string,
): Promise<string> {
  const sortRecursively = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortRecursively);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(
          ([key, nested]) => [key, sortRecursively(nested)],
        ),
      );
    }
    return value;
  };
  const canonical = JSON.stringify(sortRecursively(payload));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(canonical),
  );
  return [...new Uint8Array(signature)].map((byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

Deno.test(
  "accepts a valid NOWPayments SHA-512 signature independent of object key order",
  async () => {
    const secret = "test-ipn-secret";
    const payload = {
      payment_status: "finished",
      payment_id: 12345,
      order_id: "order-1",
    };
    const signature = await sign(payload, secret);
    assertEquals(
      await verifyNowPaymentsIpnSignature(payload, signature, secret),
      true,
    );
    assertEquals(
      await verifyNowPaymentsIpnSignature(
        { order_id: "order-1", payment_id: 12345, payment_status: "finished" },
        signature,
        secret,
      ),
      true,
    );
  },
);

Deno.test("verifies recursively sorted nested objects while preserving array order", async () => {
  const secret = "nested-secret";
  const payload = {
    z: { second: 2, first: 1 },
    a: [{ y: true, x: false }],
  };
  const signature = await sign(payload, secret);
  assertEquals(
    await verifyNowPaymentsIpnSignature(
      { a: [{ x: false, y: true }], z: { first: 1, second: 2 } },
      signature,
      secret,
    ),
    true,
  );
});

Deno.test("rejects a tampered payload and wrong secret", async () => {
  const secret = "test-ipn-secret";
  const payload = { payment_id: 12345, payment_status: "finished" };
  const signature = await sign(payload, secret);
  assertEquals(
    await verifyNowPaymentsIpnSignature(
      { ...payload, payment_status: "failed" },
      signature,
      secret,
    ),
    false,
  );
  assertEquals(
    await verifyNowPaymentsIpnSignature(payload, signature, "wrong-secret"),
    false,
  );
});

Deno.test("rejects missing, malformed, and non-hex signatures", async () => {
  const payload = { payment_id: 12345 };
  assertEquals(
    await verifyNowPaymentsIpnSignature(payload, "", "secret"),
    false,
  );
  assertEquals(
    await verifyNowPaymentsIpnSignature(payload, "not-a-signature", "secret"),
    false,
  );
  assertEquals(
    await verifyNowPaymentsIpnSignature(payload, "a".repeat(128), "secret"),
    false,
  );
});

Deno.test("rejects non-object payloads and empty secrets", async () => {
  assertEquals(
    await verifyNowPaymentsIpnSignature(null, "a".repeat(128), "secret"),
    false,
  );
  assertEquals(
    await verifyNowPaymentsIpnSignature([], "a".repeat(128), "secret"),
    false,
  );
  assertEquals(
    await verifyNowPaymentsIpnSignature(
      { payment_id: 1 },
      "a".repeat(128),
      " ",
    ),
    false,
  );
});
