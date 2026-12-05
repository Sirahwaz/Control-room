import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("MCP Worker explicitly imports the extracted tool definitions module", async () => {
  const source = await readFile(new URL("./index.mjs", import.meta.url), "utf8");
  assert.match(source, /import\s*\{\s*toolDefinitions\s*\}\s*from\s*["']\.\/tool-definitions\.mjs["']/);
  assert.match(source, /tools:\s*toolDefinitions\(\)/);\n  assert.match(source, /handleMcp\(request, env, ctx, config\)/);
});
