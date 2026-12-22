#!/usr/bin/env node
/**
 * Runs every Node-runtime test in the repository and excludes the Deno Edge Function tests,
 * which belong to the deno lane (tools/test/run-deno-suite.mjs).
 */
import { spawnSync } from "node:child_process";
import { discoverTestLanes } from "./test-lanes.mjs";

const root = process.cwd();
const { nodeTests, denoTests, environmentGated, scannedFiles } = discoverTestLanes(root);

console.log(`TEST_LANES node=${nodeTests.length} deno=${denoTests.length} environment_gated=${environmentGated.length} scanned=${scannedFiles}`);
for (const item of environmentGated) {
  console.log(`SKIP_ENV ${item.file} — ${item.reason}`);
}
if (!nodeTests.length) {
  console.error("NODE_SUITE_NO_TESTS_DISCOVERED");
    process.exit(1);
}
const result = spawnSync(process.execPath, ["--test", ...nodeTests], { stdio: "inherit", cwd: root });
process.exit(result.status === null ? 1 : result.status);
