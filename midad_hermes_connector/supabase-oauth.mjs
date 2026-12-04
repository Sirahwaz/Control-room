const PROJECT_REF = /^[a-z0-9]{20,30}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUPPORTED_ALGORITHMS = new Set(["RS256", "ES256"]);

function requireHttpsUrl(value, errorCode) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(errorCode);
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
    throw new Error("https_required");
  }
  return parsed;
}

export function getSupabaseAuthorizationServerMetadataUrl(projectRef) {
  if (typeof projectRef !== "string" || !PROJECT_REF.test(projectRef)) {
    throw new Error("invalid_project_ref");
  }
  return `https://${projectRef}.supabase.co/.well-known/oauth-authorization-server/auth/v1`;
}

export function getSupabaseJwksUrl(projectRef) {
  if (typeof projectRef !== "string" || !PROJECT_REF.test(projectRef)) {
    throw new Error("invalid_project_ref");
  }
  return `https://${projectRef}.supabase.co/auth/v1/.well-known/jwks.json`;
}

export function buildProtectedResourceMetadata({ resource, issuer } = {}) {
  const resourceUrl = requireHttpsUrl(resource, "invalid_resource_url");
  const issuerUrl = requireHttpsUrl(issuer, "invalid_issuer_url");
  if (!issuerUrl.pathname.endsWith("/auth/v1")) throw new Error("invalid_supabase_issuer");
  return {
    resource: resourceUrl.toString().replace(/\/$/, ""),
    authorization_servers: [issuerUrl.toString().replace(/\/$/, "")],
    bearer_methods_supported: ["header"]
  };
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("malformed_jwt");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new Error("malformed_jwt");
  }
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJsonSegment(segment) {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment)));
  } catch {
    throw new Error("malformed_jwt");
  }
}

function audienceIncludes(claim, expected) {
  return typeof claim === "string" ? claim === expected :
    Array.isArray(claim) && claim.every(value => typeof value === "string") && claim.includes(expected);
}

function signingParameters(algorithm) {
  if (algorithm === "RS256") {
    return {
      import: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      verify: { name: "RSASSA-PKCS1-v1_5" },
      keyType: "RSA"
    };
  }
  if (algorithm === "ES256") {
    return {
      import: { name: "ECDSA", namedCurve: "P-256" },
      verify: { name: "ECDSA", hash: "SHA-256" },
      keyType: "EC"
    };
  }
  throw new Error("unsupported_jwt_algorithm");
}

export async function verifySupabaseAccessToken(token, {
  issuer,
  audience,
  allowedClientIds,
  jwks,
  nowSeconds = Math.floor(Date.now() / 1000),
  clockToleranceSeconds = 30
} = {}) {
  if (typeof token !== "string") throw new Error("access_token_required");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) throw new Error("malformed_jwt");
  if (!requireHttpsUrl(issuer, "invalid_issuer").pathname.endsWith("/auth/v1")) {
    throw new Error("invalid_supabase_issuer");
  }
  requireHttpsUrl(audience, "invalid_audience");
  if (!Array.isArray(allowedClientIds) || allowedClientIds.length === 0 ||
      allowedClientIds.some(id => typeof id !== "string" || !id.trim())) {
    throw new Error("oauth_client_allowlist_required");
  }
  if (!Number.isInteger(nowSeconds) || !Number.isInteger(clockToleranceSeconds) ||
      clockToleranceSeconds < 0 || clockToleranceSeconds > 300) {
    throw new Error("invalid_clock_settings");
  }
  if (!jwks || !Array.isArray(jwks.keys)) throw new Error("invalid_jwks");

  const header = decodeJsonSegment(parts[0]);
  const claims = decodeJsonSegment(parts[1]);
  const algorithm = header?.alg;
  if (!SUPPORTED_ALGORITHMS.has(algorithm)) throw new Error("unsupported_jwt_algorithm");
  if (header.typ !== undefined && header.typ !== "JWT") throw new Error("invalid_jwt_type");
  if (typeof header.kid !== "string" || !header.kid) throw new Error("jwt_key_id_required");

  const parameters = signingParameters(algorithm);
  const jwk = jwks.keys.find(key => key && key.kid === header.kid);
  if (!jwk) throw new Error("signing_key_not_found");
  if (jwk.kty !== parameters.keyType || (jwk.use && jwk.use !== "sig") ||
      (jwk.alg && jwk.alg !== algorithm)) {
    throw new Error("signing_key_type_mismatch");
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("webcrypto_unavailable");
  let publicKey;
  let signatureValid = false;
  try {
    publicKey = await subtle.importKey("jwk", jwk, parameters.import, false, ["verify"]);
    signatureValid = await subtle.verify(
      parameters.verify,
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    throw new Error("signature_verification_failed");
  }
  if (!signatureValid) throw new Error("signature_invalid");

  if (claims.iss !== issuer) throw new Error("issuer_mismatch");
  if (!audienceIncludes(claims.aud, audience)) throw new Error("audience_mismatch");
  if (typeof claims.sub !== "string" || !UUID.test(claims.sub)) throw new Error("subject_invalid");
  if (claims.user_id !== undefined && claims.user_id !== claims.sub) throw new Error("subject_mismatch");
  if (claims.role !== "authenticated") throw new Error("role_not_allowed");
  if (typeof claims.client_id !== "string" || !claims.client_id) throw new Error("oauth_client_id_missing");
  if (!allowedClientIds.includes(claims.client_id)) throw new Error("oauth_client_not_allowed");
  if (!Number.isInteger(claims.exp) || claims.exp <= nowSeconds - clockToleranceSeconds) {
    throw new Error("token_expired");
  }
  if (!Number.isInteger(claims.iat) || claims.iat > nowSeconds + clockToleranceSeconds) {
    throw new Error("invalid_token_issued_at");
  }
  if (claims.nbf !== undefined && (!Number.isInteger(claims.nbf) || claims.nbf > nowSeconds + clockToleranceSeconds)) {
    throw new Error("token_not_yet_valid");
  }

  return {
    userId: claims.sub,
    clientId: claims.client_id,
    issuer: claims.iss,
    audience,
    expiresAt: claims.exp
  };
}

/**
 * Verify a Supabase Auth user session used only for upstream MIDAD login.
 * This is deliberately separate from MCP resource-token verification:
 * Supabase session JWTs are not accepted as ChatGPT MCP bearer tokens.
 */
export async function verifySupabaseUserSession(token, {
  issuer,
  jwks,
  nowSeconds = Math.floor(Date.now() / 1000),
  clockToleranceSeconds = 30
} = {}) {
  if (typeof token !== "string") throw new Error("session_token_required");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) throw new Error("malformed_jwt");
  if (!requireHttpsUrl(issuer, "invalid_issuer").pathname.endsWith("/auth/v1")) {
    throw new Error("invalid_supabase_issuer");
  }
  if (!Number.isInteger(nowSeconds) || !Number.isInteger(clockToleranceSeconds) ||
      clockToleranceSeconds < 0 || clockToleranceSeconds > 300) {
    throw new Error("invalid_clock_settings");
  }
  if (!jwks || !Array.isArray(jwks.keys)) throw new Error("invalid_jwks");

  const header = decodeJsonSegment(parts[0]);
  const claims = decodeJsonSegment(parts[1]);
  const algorithm = header?.alg;
  if (!SUPPORTED_ALGORITHMS.has(algorithm)) throw new Error("unsupported_jwt_algorithm");
  if (header.typ !== undefined && header.typ !== "JWT") throw new Error("invalid_jwt_type");
  if (typeof header.kid !== "string" || !header.kid) throw new Error("jwt_key_id_required");

  const parameters = signingParameters(algorithm);
  const jwk = jwks.keys.find(key => key && key.kid === header.kid);
  if (!jwk) throw new Error("signing_key_not_found");
  if (jwk.kty !== parameters.keyType || (jwk.use && jwk.use !== "sig") ||
      (jwk.alg && jwk.alg !== algorithm)) {
    throw new Error("signing_key_type_mismatch");
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("webcrypto_unavailable");
  let signatureValid = false;
  try {
    const publicKey = await subtle.importKey("jwk", jwk, parameters.import, false, ["verify"]);
    signatureValid = await subtle.verify(
      parameters.verify,
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    throw new Error("signature_verification_failed");
  }
  if (!signatureValid) throw new Error("signature_invalid");

  if (claims.iss !== issuer) throw new Error("issuer_mismatch");
  if (!audienceIncludes(claims.aud, "authenticated")) throw new Error("session_audience_mismatch");
  if (typeof claims.sub !== "string" || !UUID.test(claims.sub)) throw new Error("subject_invalid");
  if (claims.user_id !== undefined && claims.user_id !== claims.sub) throw new Error("subject_mismatch");
  if (claims.role !== "authenticated") throw new Error("role_not_allowed");
  if (!Number.isInteger(claims.exp) || claims.exp <= nowSeconds - clockToleranceSeconds) {
    throw new Error("token_expired");
  }
  if (!Number.isInteger(claims.iat) || claims.iat > nowSeconds + clockToleranceSeconds) {
    throw new Error("invalid_token_issued_at");
  }
  if (claims.nbf !== undefined && (!Number.isInteger(claims.nbf) || claims.nbf > nowSeconds + clockToleranceSeconds)) {
    throw new Error("token_not_yet_valid");
  }

  return {
    userId: claims.sub,
    role: claims.role,
    email: typeof claims.email === "string" ? claims.email : null,
    expiresAt: claims.exp
  };
}
