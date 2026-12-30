#!/usr/bin/env node
/**
 * Runs the full Deno Edge Function test set (the deno lane). Every file that needs the
 * Deno runtime is discovered automatically, so newly added Deno tests are covered without
 * editing any workflow file.
 */
import { spawnSync } from "node:child_process";
import { discoverTestLanes } from "./test-lanes.mjs";

const root = process.cwd();
const { denoTests } = discoverTestLanes(root);

if (!denoTests.length) {
  console.error("DENO_SUITE_NO_TESTS_DISCOVERED");
  process.exit(1);
}

const probe = spawnSync("deno", ["--version"], { encoding: "utf8" });
if (probe.status !== 0) {
  console.error("DENO_RUNTIME_MISSING: install Deno (denoland/setup-deno) before running this lane");
  process.exit(1);
}
console.log(`TEST_LANES deno=${denoTests.length}`);
const result = spawnSync("deno", ["test", "--no-check", "--allow-env", "--allow-read", "--allow-net", ...denoTests], {
  stdio: "inherit",
  cwd: root
});
process.exit(result.status === null ? 1 : result.status);
