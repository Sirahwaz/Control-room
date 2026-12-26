import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, scanWorkflows } from "../tools/ci/workflow-integrity-check.mjs";

const root = new URL("..", import.meta.url).pathname;

const VALID = [
  "name: Fixture workflow",
  "on:",
  "  workflow_dispatch:",
  "permissions:",
  "  contents: read",
  "jobs:",
  "  build:",
  "    name: Build",
  "    runs-on: ubuntu-24.04",
  "    steps:",
  "      - name: Resolve inputs",
  "        run: |",
  "          set -euo pipefail",
  "          KEY=default",
  "      - name: Package",
  "        run: |",
  "          echo packaging",
  "      - name: Upload artifact",
  "        uses: actions/upload-artifact@v4",
  "        with:",
  "          name: fixture",
  "          path: |",
  "            dist/*.apk",
  "            dist/*.sha256",
  "      - name: Report",
  "        run: node -e \"console.log('ok')\""
].join("\n");

/** Reproduces the production defect of 2026-11-21: an orphaned shell fragment ending a `path: |`
 *  block scalar early, plus the previous revision of the same job appended verbatim. */
const CORRUPTED = [
  ...VALID.split("\n").slice(0, 23),
  " || true)",
  "          for required in site/index.html site/iaitrader.html; do",
  "            test -s \"mobile/www/$required\" || { echo \"Missing: $required\"; exit 1; }",
  "          done",
  "",
  "      - name: Resolve inputs",
  "        run: |",
  "          set -euo pipefail",
  "          KEY=default",
  "      - name: Package",
  "        run: |",
  "          echo packaging",
  "      - name: Upload artifact",
  "        uses: actions/upload-artifact@v4",
  "        with:",
  "          name: fixture",
  "          path: |",
  "            dist/*.apk",
  "            dist/*.sha256"
].join("\n");

const codes = (findings) => findings.map((f) => f.code);

test("a well formed workflow produces no findings", () => {
  assert.deepEqual(analyze(VALID), []);
});

test("the 2026-11-21 factory defect shape is rejected", () => {
  const findings = analyze(CORRUPTED);
  assert.ok(findings.length >= 5, `expected several findings, got ${findings.length}`);
  assert.ok(codes(findings).includes("STRUCTURE"), "the orphaned shell fragment must be a STRUCTURE finding");
  assert.ok(codes(findings).includes("DUPLICATE_STEP"), "the duplicated steps must be DUPLICATE_STEP findings");
  assert.ok(codes(findings).includes("DUPLICATED_BLOCK"), "the repeated step block must be a DUPLICATED_BLOCK finding");
});

test("a duplicated step block is reported once with its first occurrence", () => {
  const findings = analyze(CORRUPTED).filter((f) => f.code === "DUPLICATED_BLOCK");
  assert.equal(findings.length, 1);
  assert.match(findings[0].msg, /first seen at line/);
});

test("structural guards fire on shape errors", () => {
  assert.ok(codes(analyze("name: X\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-24.04\n")).length === 0, "valid minimal workflow must pass");
  assert.ok(codes(analyze("name: X\non: workflow_dispatch\n")).includes("TOP_LEVEL"), "jobs: is required");
  assert.ok(codes(analyze("on: workflow_dispatch\njobs: {}\n")).includes("TOP_LEVEL"), "a name is part of the file shape");
  assert.ok(codes(analyze("name: X\non: workflow_dispatch\njobs:\n  a: {}\n")).includes("JOB_SHAPE"), "a job needs runs-on, uses or steps");
  assert.ok(codes(analyze("name: X\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-24.04\n    steps:\n      - name: only a name\n")).includes("JOB_SHAPE"), "a step needs uses or run");
  assert.ok(codes(analyze("name: X\nsurprise: true\non: workflow_dispatch\njobs: {}\n")).includes("TOP_LEVEL"), "unknown top level key");
});

test("run and env block scalars may contain shell code without a finding", () => {
  const text = [
    "name: X",
    "on: workflow_dispatch",
    "env:",
    "  SCRIPT: |",
    "    for f in a b; do echo $f; done",
    "jobs:",
    "  a:",
    "    runs-on: ubuntu-24.04",
    "    steps:",
    "      - name: s",
    "        run: |",
    "          for f in a b; do echo $f; done",
    "          test -s out.txt",
  ].join("\n");
  assert.deepEqual(analyze(text), []);
});

test("every workflow in this repository passes the integrity guard", () => {
  const results = scanWorkflows(root);
  assert.ok(results.length >= 70, `expected the workflow estate, saw ${results.length} files`);
  const failing = results.filter((r) => r.findings.length > 0);
  assert.deepEqual(failing.map((r) => r.file), [], `workflow files with findings:\n${failing.map((r) => `${r.file}: ${codes(r.findings).join(",")}`).join("\n")}`);
});

test("the integrity workflow wires the guard and this regression test", () => {
  const workflow = readFileSync(`${root}.github/workflows/midad-workflow-integrity.yml`, "utf8");
  assert.match(workflow, /tools\/ci\/workflow-integrity-check\.mjs/);
  assert.match(workflow, /tests\/workflow-integrity\.test\.mjs/);
});
