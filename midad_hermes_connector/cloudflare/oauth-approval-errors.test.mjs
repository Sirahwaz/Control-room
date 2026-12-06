import test from "node:test";
import assert from "node:assert/strict";
import { classifyApprovalFailure } from "./oauth-approval-errors.mjs";

test("expired or browser-unbound consent is reported as a recoverable consent failure", () => {
  const result = classifyApprovalFailure(
    Object.assign(new Error("consent transaction expired"), { name: "AuthorizationError" }),
    "approve_consent"
  );
  assert.deepEqual(result, {
    status: 400,
    error: "consent_expired_or_invalid",
    category: "consent"
  });
});

test("unexpected completion failures are surfaced as server errors, not blamed on the user", () => {
  const result = classifyApprovalFailure(new TypeError("internal detail"), "complete_authorization");
  assert.deepEqual(result, {
    status: 500,
    error: "authorization_service_error",
    category: "internal"
  });
  assert.equal(JSON.stringify(result).includes("internal detail"), false);
});

test("invalid Supabase sessions retain the sign-in response", () => {
  const result = classifyApprovalFailure(new Error("SUPABASE_SESSION_INVALID"), "supabase_session");
  assert.deepEqual(result, {
    status: 401,
    error: "midad_sign_in_required",
    category: "authentication"
  });
});
