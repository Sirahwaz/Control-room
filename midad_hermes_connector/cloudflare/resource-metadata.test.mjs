import test from "node:test";
import assert from "node:assert/strict";
import { buildMcpResourceMetadata } from "./resource-metadata.mjs";

test("resource metadata leaves scope advertisement to OAuthResourceServer requiredScopes", () => {
  const metadata = buildMcpResourceMetadata({
    resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
    issuer: "https://midad-hermes-connector.midadbot.workers.dev"
  });

  assert.deepEqual(metadata, {
    resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
    authorization_servers: ["https://midad-hermes-connector.midadbot.workers.dev"],
    resource_name: "MIDAD Hermes Agent"
  });
});
