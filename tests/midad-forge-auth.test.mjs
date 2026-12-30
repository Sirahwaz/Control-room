import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { authorizeInternalRequest } from "../supabase/functions/midad_forge/auth.mjs";

const source = fs.readFileSync(
  new URL("../supabase/functions/midad_forge/index.ts", import.meta.url),
  "utf8",
);
const config = fs.readFileSync(
  new URL("../supabase/config.toml", import.meta.url),
  "utf8",
);

test("denies internal access when every credential source is unconfigured", () => {
  assert.equal(authorizeInternalRequest({}), false);
});

test("denies invalid credentials even when valid credential sources are configured", () => {
  assert.equal(authorizeInternalRequest({
    ingestKey: "ingest-secret",
    autonomyKey: "autonomy-secret",
    serviceRoleKey: "service-secret",
    ingestHeader: "wrong",
    autonomyHeader: "wrong",
    authorizationHeader: "Bearer wrong",
  }), false);
});

test("accepts a configured ingest key", () => {
  assert.equal(authorizeInternalRequest({
    ingestKey: "ingest-secret",
    ingestHeader: "ingest-secret",
  }), true);
});

test("accepts an autonomy key even when the other key header is invalid", () => {
  assert.equal(authorizeInternalRequest({
    autonomyKey: "autonomy-secret",
    ingestHeader: "wrong-ingest",
    autonomyHeader: "autonomy-secret",
  }), true);
});

test("accepts a vault-derived autonomy key", () => {
  assert.equal(authorizeInternalRequest({
    vaultAutonomyKey: "vault-secret",
    autonomyHeader: "vault-secret",
  }), true);
});

test("accepts the service-role key only as a matching Bearer credential", () => {
  assert.equal(authorizeInternalRequest({
    serviceRoleKey: "service-secret",
    authorizationHeader: "Bearer service-secret",
  }), true);
});

test("rejects empty headers and empty configured secrets", () => {
  assert.equal(authorizeInternalRequest({ ingestKey: "", ingestHeader: "" }), false);
});

test("the deployed handler delegates internal authorization to the fail-closed helper", () => {
  assert.match(source, /import\s*\{\s*authorizeInternalRequest\s*\}\s*from\s*["']\.\/auth\.mjs["']/);
  assert.match(source, /authorizeInternalRequest\(configured\)/);
  assert.doesNotMatch(source, /\(!a\s*&&\s*!b\s*&&\s*!v\s*&&\s*!key\)/);
});

test("the deployed GitHub OIDC handler remains gateway-reachable for its own verifier", () => {
  assert.match(config, /\[functions\.midad_forge\]\s*\nverify_jwt\s*=\s*false/m);
});
