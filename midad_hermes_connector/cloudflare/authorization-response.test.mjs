import test from "node:test";
import assert from "node:assert/strict";
import { authorizationSuccessResponse } from "./authorization-response.mjs";

test("authorization success returns JSON for client-side navigation and preserves consent headers", async () => {
  const approved = {
    headers: new Headers({
      "set-cookie": "__Host-midad-hermes-consent-example=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax"
    })
  };
  const completed = { redirectTo: "http://127.0.0.1:1455/callback?code=example&state=example" };

  const response = authorizationSuccessResponse(approved, completed);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /application\/json/i);
  assert.match(response.headers.get("set-cookie") || "", /Max-Age=0/);
  assert.deepEqual(await response.json(), { redirect_to: completed.redirectTo });
});
