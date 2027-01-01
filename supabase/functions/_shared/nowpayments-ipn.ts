/**
 * Verifies NOWPayments IPN signatures.
 *
 * NOWPayments documents sorting the top-level payload keys alphabetically,
 * serializing the resulting object, and signing with HMAC-SHA-512.
 * This module only authenticates the payload; it does not process payment
 * state, fulfill orders, or move funds.
 */
export async function verifyNowPaymentsIpnSignature(
  payload: unknown,
  receivedSignature: string,
  ipnSecret: string,
): Promise<boolean> {
  if (
    !payload || typeof payload !== "object" || Array.isArray(payload) ||
    !receivedSignature || !/^[a-fA-F0-9]{128}$/.test(receivedSignature) ||
    !ipnSecret.trim()
  ) {
    return false;
  }

  const sortRecursively = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortRecursively);
    if (value && typeof value === "object") {
      const entries = Object.entries(value).sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0
      );
      return Object.fromEntries(
        entries.map(([key, nested]) => [key, sortRecursively(nested)]),
      );
    }
    return value;
  };
  const canonicalPayload = JSON.stringify(sortRecursively(payload));
  if (typeof canonicalPayload !== "string") return false;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(ipnSecret),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"],
    );
    const signed = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(canonicalPayload),
    );
    const expected = new Uint8Array(signed);
    const received = new Uint8Array(
      receivedSignature.match(/.{2}/g)!.map((byte) =>
        Number.parseInt(byte, 16)
      ),
    );
    if (expected.length !== received.length) return false;

    // Constant-time comparison for equal-length signatures.
    let difference = 0;
    for (let index = 0; index < expected.length; index++) {
      difference |= expected[index] ^ received[index];
    }
    return difference === 0;
  } catch {
    return false;
  }
}
