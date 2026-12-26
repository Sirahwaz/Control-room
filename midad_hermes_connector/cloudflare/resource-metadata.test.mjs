import test from "node:test";
import assert from "node:assert/strict";
import { OAuthResourceServer } from "@cloudflare/workers-oauth-provider";
import { buildMcpResourceMetadata } from "./resource-metadata.mjs";

test("resource metadata is compatible with OAuthResourceServer requiredScopes", () => {
  const resourceMetadata = buildMcpResourceMetadata({
    resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
    issuer: "https://midad-hermes-connector.midadbot.workers.dev"
  });

  assert.doesNotThrow(() => new OAuthResourceServer({
    resourceMetadata,
    requiredScopes: ["mcp:read"],
    validateToken: () => async () => null,
    handler: { fetch: async () => new Response(null, { status: 204 }) }
  }));
});
