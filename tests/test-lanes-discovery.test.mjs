import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { discoverTestLanes, isDenoRuntimeTest, TEST_FILE_PATTERN } from "../tools/test/test-lanes.mjs";

const root = new URL("..", import.meta.url).pathname;
const lanes = discoverTestLanes(root);

test("discovers the whole test estate across both runtimes", () => {
  assert.ok(lanes.nodeTests.length >= 60, `expected >= 60 node tests, got ${lanes.nodeTests.length}`);
  assert.ok(lanes.denoTests.length >= 20, `expected >= 20 deno tests, got ${lanes.denoTests.length}`);
});

test("no Deno-runtime test is ever handed to the node lane", () => {
  for (const file of lanes.nodeTests) {
    const source = readFileSync(`${root}${file}`, "utf8");
    assert.equal(isDenoRuntimeTest(source), false, `${file} needs the Deno runtime but is classified as node`);
  }
});

test("every deno-classified file really is a Deno-runtime test", () => {
  for (const file of lanes.denoTests) {
    const source = readFileSync(`${root}${file}`, "utf8");
    assert.ok(isDenoRuntimeTest(source), `${file} is classified as deno without a Deno runtime marker`);
    assert.match(file, TEST_FILE_PATTERN);
  }
});

test("regression: the Deno contract test inside tests/ stays in the deno lane", () => {
  // Node's own discovery executes this file and fails with "Deno is not defined".
  assert.ok(
    lanes.denoTests.includes("tests/speedbot-fulfillment-version/service-version.test.ts"),
    "the speedbot service-version Deno test must be covered by the deno lane"
  );
});

test("regression: the browser-gated service worker runtime test is marked environment-gated when Chromium is absent", () => {
  const gated = lanes.environmentGated.map((item) => item.file);
  const inNodeLane = lanes.nodeTests.includes("tests/service-worker-cache-runtime.test.cjs");
  assert.ok(
    gated.includes("tests/service-worker-cache-runtime.test.cjs") || inNodeLane,
    "the Playwright test must be either environment-gated or run by the node lane"
  );
});

test("the test matrix workflow wires both lanes", () => {
  const workflow = readFileSync(`${root}.github/workflows/midad-test-matrix.yml`, "utf8");
  assert.match(workflow, /tools\/test\/run-node-suite\.mjs/);
  assert.match(workflow, /tools\/test\/run-deno-suite\.mjs/);
});
