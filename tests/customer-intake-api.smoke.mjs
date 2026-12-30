import assert from "node:assert/strict";

const endpoint = "https://btkxsrqjgriaafzsacei.supabase.co/functions/v1/midad_customer_intake";
const allowedOrigin = "https://sirahwaz.github.io";
const blockedOrigin = "https://invalid-origin.example";

async function request(path, init) {
  return fetch(endpoint, { ...init, signal: AbortSignal.timeout(15000) });
}

// Preflight from the production site must be accepted and scoped to that exact origin.
const allowedPreflight = await request("", {
  method: "OPTIONS",
  headers: { Origin: allowedOrigin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" }
});
assert.equal(allowedPreflight.status, 204, "production-origin preflight must return 204");
assert.equal(allowedPreflight.headers.get("access-control-allow-origin"), allowedOrigin);
assert.match(allowedPreflight.headers.get("access-control-allow-methods") || "", /POST/);

// An untrusted origin must be rejected before the RPC is called.
const blockedPreflight = await request("", {
  method: "OPTIONS",
  headers: { Origin: blockedOrigin, "Access-Control-Request-Method": "POST" }
});
assert.equal(blockedPreflight.status, 403, "untrusted-origin preflight must return 403");

// A deliberately nonexistent token exercises the public POST path without creating any row.
const invalidTokenResponse = await request("", {
  method: "POST",
  headers: { Origin: allowedOrigin, "Content-Type": "application/json" },
  body: JSON.stringify({
    status_token: "0".repeat(64),
    checkout_url: "https://example.com/checkout",
    issue_summary: "This is a non-production invalid token smoke test.",
    expected_outcome: "Reject this request without creating a submission."
  })
});
assert.equal(invalidTokenResponse.status, 404, "nonexistent token must be rejected as ineligible");
assert.equal(invalidTokenResponse.headers.get("access-control-allow-origin"), allowedOrigin);
const invalidTokenBody = await invalidTokenResponse.json();
assert.equal(invalidTokenBody.ok, false);
assert.equal(invalidTokenBody.error, "not_eligible");

// A POST from an untrusted origin must be rejected before any database operation.
const blockedPost = await request("", {
  method: "POST",
  headers: { Origin: blockedOrigin, "Content-Type": "application/json" },
  body: JSON.stringify({
    status_token: "0".repeat(64),
    checkout_url: "https://example.com/checkout",
    issue_summary: "This is a non-production blocked-origin test.",
    expected_outcome: "Reject this request before database access."
  })
});
assert.equal(blockedPost.status, 403, "untrusted-origin POST must return 403");

console.log("Customer Intake API smoke: 4/4 checks passed; no payment or submission created.");
