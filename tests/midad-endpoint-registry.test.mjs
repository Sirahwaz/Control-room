import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_REGISTRY_PATH,
  buildRetiredPattern,
  loadRegistry,
  normalizeRegistry,
  scanTree,
} from "../tools/architecture-governance/endpoint-registry-check.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const registry = loadRegistry(join(REPO_ROOT, DEFAULT_REGISTRY_PATH));
const canonical = registry.canonicalProjectRef;
const retired = registry.retiredProjectRefs[0];
const FAKE_REF = "abcdefghij".repeat(2);

function temporaryTree(files) {
  const root = mkdtempSync(join(tmpdir(), "midad-endpoint-registry-"));
  for (const [relPath, content] of Object.entries(files)) {
    const absolute = join(root, relPath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
  }
  return root;
}

test("registry declares a valid canonical ref and keeps allowed refs disjoint from retired refs", () => {
  assert.match(canonical, /^[a-z0-9]{20}$/);
  assert.equal(canonical.length, 20);
  assert.ok(registry.allowedProjectRefs.includes(canonical), "canonical ref must be allowed");
  for (const allowed of registry.allowedProjectRefs) {
    assert.ok(!registry.retiredProjectRefs.includes(allowed), `${allowed} must not be both allowed and retired`);
  }
  assert.equal(registry.canonicalFunctionsBaseUrl, `https://${canonical}.supabase.co/functions/v1`);
});

test("retired-ref matcher never confuses a retired ref with the canonical ref", () => {
  const pattern = buildRetiredPattern(retired);
  assert.equal(retired.length + 1, canonical.length, "this guard exists because the retired ref is a prefix of the canonical ref");
  assert.equal(pattern.test(canonical), false, "canonical ref must not match the retired-ref pattern");
  pattern.lastIndex = 0;
  assert.equal(pattern.test(`${retired}.supabase.co`), true);
  pattern.lastIndex = 0;
  assert.equal(pattern.test(`"${retired}"`), true);
  pattern.lastIndex = 0;
  assert.equal(pattern.test(`${retired}zzz`), false);
});

test("the repository tree carries no retired project ref outside the declared exempt surfaces", () => {
  const report = scanTree(REPO_ROOT, registry);
  assert.equal(report.status, "PASS", JSON.stringify(report.counts));
  assert.equal(report.counts.retiredRefFailures, 0);
  assert.equal(report.counts.unregisteredSupabaseRefs, 0);
  assert.equal(report.counts.registryIntegrityFailures, 0);
  assert.ok(report.coverage.scannedFiles > 300, `expected a real tree scan, scanned ${report.coverage.scannedFiles}`);
});

test("a planted retired project ref fails the check", () => {
  const root = temporaryTree({ "src/app.js": `const url="https://${retired}.supabase.co/functions/v1/x";\n` });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "FAIL");
  assert.equal(report.counts.retiredRefFailures, 1);
  assert.equal(report.findings.retiredRef[0].path, "src/app.js");
  assert.equal(report.findings.retiredRef[0].line, 1);
});

test("the canonical project ref alone is never a finding", () => {
  const root = temporaryTree({ "src/app.js": `const url="https://${canonical}.supabase.co/functions/v1/x";\n` });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "PASS");
  assert.equal(report.counts.retiredRefFailures, 0);
  assert.equal(report.counts.unregisteredSupabaseRefs, 0);
});

test("an unregistered Supabase project ref fails the check", () => {
  const root = temporaryTree({ "src/app.js": `const url="https://${FAKE_REF}.supabase.co/functions/v1/x";\n` });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "FAIL");
  assert.equal(report.counts.unregisteredSupabaseRefs, 1);
  assert.equal(report.findings.unregisteredSupabaseRef[0].projectRef, FAKE_REF);
});

test("documentation may quote the retired ref as a warning without failing the check", () => {
  const root = temporaryTree({ [`docs/${"history".repeat(1)}.md`]: `Historical note: \`${retired}\` was retired after DNS stopped resolving.\n` });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [], retiredRefWarnPathPrefixes: ["docs/"] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "PASS");
  assert.equal(report.counts.retiredRefFailures, 0);
  assert.equal(report.counts.retiredRefWarnings, 1);
});

test("a declared exempt path is never a failure", () => {
  const root = temporaryTree({ ".github/workflows/midad-fix-contract.yml": `if(js.includes('https://${retired}.supabase.co')) fail();\n` });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [".github/workflows/midad-fix-contract.yml"], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "PASS");
  assert.equal(report.counts.retiredRefFailures, 0);
  assert.equal(report.counts.staleRetiredRefExemptions, 0);
});

test("a stale exemption is reported as a warning only", () => {
  const root = temporaryTree({ ".github/workflows/midad-fix-contract.yml": "if(js.includes('clean')) fail();\n" });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [".github/workflows/midad-fix-contract.yml"], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "PASS");
  assert.equal(report.counts.staleRetiredRefExemptions, 1);
});

test("binary assets and skipped directories are not scanned", () => {
  const root = temporaryTree({
    "assets/logo.png": retired,
    "node_modules/pkg/index.js": `https://${retired}.supabase.co`,
    "src/app.js": "const x=1;\n",
  });
  const scoped = normalizeRegistry({ ...registry.raw, retiredRefExemptPaths: [], retiredRefWarnPathPrefixes: [] });
  const report = scanTree(root, scoped);
  assert.equal(report.status, "PASS");
  assert.equal(report.coverage.scannedFiles, 1);
});

test("registry integrity catches a self-contradicting registry", () => {
  const root = temporaryTree({ "architecture/governance/midad-endpoints.json": "{}\n" });
  const broken = normalizeRegistry({
    canonicalProjectRef: canonical,
    canonicalFunctionsBaseUrl: "https://example.supabase.co/functions/v1",
    allowedProjectRefs: [canonical],
    retiredProjectRefs: [canonical],
  });
  const report = scanTree(root, broken);
  assert.equal(report.status, "FAIL");
  assert.ok(report.findings.registryIntegrity.some((issue) => issue.code === "ALLOWED_REF_ALSO_RETIRED"));
  assert.ok(report.findings.registryIntegrity.some((issue) => issue.code === "CANONICAL_BASE_URL_MISMATCH"));
});

test("the check exits non-zero only when a failure is found", () => {
  assert.equal(scanTree(REPO_ROOT, registry).ok, true);
});
