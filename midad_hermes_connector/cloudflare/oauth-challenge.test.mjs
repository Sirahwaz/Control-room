import test from "node:test";
import assert from "node:assert/strict";
import { oauthRequiredToolResult } from "./oauth-challenge.mjs";

test("write-scope challenge is returned as MCP tool-result metadata for ChatGPT", () => {
  const result = oauthRequiredToolResult({
    resourceMetadataUrl: "https://midad-hermes-connector.midadbot.workers.dev/.well-known/oauth-protected-resource/mcp",
    description: "MIDAD Hermes task submission permission is required."
  });
  assert.equal(result.isError, true);
  assert.deepEqual(result.content, [{
    type: "text",
    text: "MIDAD Hermes task submission permission is required."
  }]);
  assert.deepEqual(result._meta["mcp/www_authenticate"], [
    'Bearer resource_metadata="https://midad-hermes-connector.midadbot.workers.dev/.well-known/oauth-protected-resource/mcp", error="insufficient_scope", error_description="MIDAD Hermes task submission permission is required."'
  ]);
});

test("OAuth challenge metadata safely escapes quotes in descriptions", () => {
  const result = oauthRequiredToolResult({
    resourceMetadataUrl: "https://example.com/.well-known/oauth-protected-resource/mcp",
    description: 'Permission "write" is required.'
  });
  assert.match(result._meta["mcp/www_authenticate"][0], /error_description="Permission \\"write\\" is required\."/);
});
