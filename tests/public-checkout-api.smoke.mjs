import assert from "node:assert/strict";

const endpoint = "https://btkxsrqjgriaafzsacei.supabase.co/functions/v1/midad_public_checkout_adapter";
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "origin": "https://sirahwaz.github.io"
  },
  body: JSON.stringify({
    product_id: "payment-path-mini-v1",
    customer_email: "invalid",
    order_key: "ci-smoke-invalid-email-20261230"
  })
});

const body = await response.json();
assert.equal(response.status, 400, "invalid email must be rejected before invoice creation");
assert.equal(body.error, "invalid_customer_email");
assert.equal(response.headers.get("access-control-allow-origin"), "https://sirahwaz.github.io");
console.log("Public checkout API smoke test passed: invalid email rejected with HTTP 400; no invoice request was accepted.");
