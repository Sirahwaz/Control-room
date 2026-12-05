import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  getSupabaseAuthorizationServerMetadataUrl,
  getSupabaseJwksUrl,
  buildProtectedResourceMetadata,
  verifySupabaseAccessToken
} from "./supabase-oauth.mjs";

globalThis.crypto ??= webcrypto;

const projectRef = "btkxsrqjgriaafzsacei";
const issuer = `https://${projectRef}.supabase.co/auth/v1`;
const resource = "https://midad-hermes.example.workers.dev/mcp";
const clientId = "chatgpt-client-123";
const userId = "123e4567-e89b-42d3-a456-426614174000";

function base64url(value) {
  const bytes = typeof value === "string" ? Buffer.from(value) : Buffer.from(value);
  return bytes.toString("base64url");
}

async function signedToken({ algorithm = "RS256", overrides = {} } = {}) {
  const alg = algorithm === "RS256"
    ? { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }
    : { name: "ECDSA", namedCurve: "P-256" };
  const pair = await crypto.subtle.generateKey(alg, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  jwk.kid = "test-key-1";
  jwk.alg = algorithm;
  jwk.use = "sig";
  const header = { alg: algorithm, typ: "JWT", kid: jwk.kid };
  const now = 1_798_000_000;
  const claims = {
    iss: issuer,
    aud: resource,
    sub: userId,
    user_id: userId,
    role: "authenticated",
    client_id: clientId,
    iat: now,
    exp: now + 600,
    ...overrides
  };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const params = algorithm === "RS256" ? { name: "RSASSA-PKCS1-v1_5" } : { name: "ECDSA", hash: "SHA-256" };
  const signature = await crypto.subtle.sign(params, pair.privateKey, Buffer.from(signingInput));
  return { token: `${signingInput}.${base64url(signature)}`, jwks: { keys: [jwk] }, now };
}

const verifyOptions = (jwks, nowSeconds, extra = {}) => ({
  issuer,
  audience: resource,
  allowedClientIds: [clientId],
  jwks,
  nowSeconds,
  ...extra
});

test("builds canonical Supabase OAuth discovery and JWKS URLs", () => {
  assert.equal(getSupabaseAuthorizationServerMetadataUrl(projectRef), `https://${projectRef}.supabase.co/.well-known/oauth-authorization-server/auth/v1`);
  assert.equal(getSupabaseJwksUrl(projectRef), `${issuer}/.well-known/jwks.json`);
  assert.throws(() => getSupabaseJwksUrl("bad/ref"), /invalid_project_ref/);
});

test("builds protected-resource metadata for one Supabase authorization server", () => {
  assert.deepEqual(buildProtectedResourceMetadata({ resource, issuer }), {
    resource,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"]
  });
  assert.throws(() => buildProtectedResourceMetadata({ resource: "http://unsafe.local", issuer }), /https_required/);
});

test("verifies a valid RS256 Supabase OAuth access token and returns minimal identity", async () => {
  const { token, jwks, now } = await signedToken();
  const result = await verifySupabaseAccessToken(token, verifyOptions(jwks, now));
  assert.deepEqual(result, { userId, clientId, issuer, audience: resource, expiresAt: now + 600 });
});

test("accepts Supabase-style OAuth JWTs that identify the user through sub without user_id", async () => {
  const { token, jwks, now } = await signedToken({ overrides: { user_id: undefined } });
  const result = await verifySupabaseAccessToken(token, verifyOptions(jwks, now));
  assert.equal(result.userId, userId);
});

test("verifies ES256 tokens using the matching asymmetric JWKS key", async () => {
  const { token, jwks, now } = await signedToken({ algorithm: "ES256" });
  const result = await verifySupabaseAccessToken(token, verifyOptions(jwks, now));
  assert.equal(result.userId, userId);
});

test("rejects expired, wrong-issuer, wrong-audience and non-OAuth tokens", async () => {
  for (const overrides of [
    { exp: 1_797_999_900 },
    { iss: "https://attacker.example/auth/v1" },
    { aud: "authenticated" },
    { client_id: undefined }
  ]) {
    const { token, jwks, now } = await signedToken({ overrides });
    await assert.rejects(verifySupabaseAccessToken(token, verifyOptions(jwks, now)));
  }
});

test("rejects unregistered OAuth clients and mismatched user identifiers when present", async () => {
  const otherClient = await signedToken({ overrides: { client_id: "untrusted-client" } });
  await assert.rejects(verifySupabaseAccessToken(otherClient.token, verifyOptions(otherClient.jwks, otherClient.now)), /oauth_client_not_allowed/);
  const wrongUser = await signedToken({ overrides: { user_id: "123e4567-e89b-42d3-a456-426614174001" } });
  await assert.rejects(verifySupabaseAccessToken(wrongUser.token, verifyOptions(wrongUser.jwks, wrongUser.now)), /subject_mismatch/);
});

test("rejects algorithm confusion, malformed tokens and missing signing keys", async () => {
  const unsigned = `${base64url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${base64url("{}")}.${base64url("x")}`;
  await assert.rejects(verifySupabaseAccessToken(unsigned, verifyOptions({ keys: [] }, 1_798_000_000)), /unsupported_jwt_algorithm/);
  await assert.rejects(verifySupabaseAccessToken("bad.token", verifyOptions({ keys: [] }, 1_798_000_000)), /malformed_jwt/);
  const { token, now } = await signedToken();
  await assert.rejects(verifySupabaseAccessToken(token, verifyOptions({ keys: [] }, now)), /signing_key_not_found/);
});

test("rejects tokens signed with a key not in the trusted JWKS", async () => {
  const signed = await signedToken();
  const unrelated = await signedToken();
  await assert.rejects(verifySupabaseAccessToken(signed.token, verifyOptions(unrelated.jwks, signed.now)), /signature_invalid/);
});

test("verifies a Supabase Auth user session without requiring an OAuth client_id", async () => {
  const { token, jwks, now } = await signedToken({
    overrides: { aud: "authenticated", client_id: undefined }
  });
  const { verifySupabaseUserSession } = await import("./supabase-oauth.mjs");
  const result = await verifySupabaseUserSession(token, { issuer, jwks, nowSeconds: now });
  assert.equal(result.userId, userId);
  assert.equal(result.role, "authenticated");
});

test("rejects Supabase session with wrong audience or role", async () => {
  const { verifySupabaseUserSession } = await import("./supabase-oauth.mjs");
  for (const overrides of [
    { aud: "other-resource" },
    { role: "service_role" },
    { exp: 1_797_999_900 }
  ]) {
    const signed = await signedToken({ overrides: { aud: "authenticated", ...overrides } });
    await assert.rejects(
      verifySupabaseUserSession(signed.token, { issuer, jwks: signed.jwks, nowSeconds: signed.now })
    );
  }
});
