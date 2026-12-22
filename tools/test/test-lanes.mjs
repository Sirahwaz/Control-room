/**
 * MIDAD test-lane discovery.
 *
 * The repository runs two different JavaScript runtimes over its test estate:
 *   - Node tests (`node --test`): `tests/**`, plus node-style tests inside function folders.
 *   - Deno tests (`deno test`): Supabase Edge Function tests that use the `Deno.*` runtime.
 *
 * Node's own discovery sweeps up the Deno files too, which makes `node --test` report
 * runtime errors ("Deno is not defined") that are not real defects. This module classifies
 * every test file so each runtime only executes the tests it can actually run.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";

export const TEST_FILE_PATTERN = /(_test|\.test)\.(mjs|cjs|js|ts|mts|cts)$/;

export const DEFAULT_SKIP_DIRS = new Set([
  ".git", "node_modules", ".next", "dist", "build", "out", "coverage", ".turbo",
  "vendor", "Pods", ".gradle", "target", "__pycache__", ".venv", "venv"
]);

/** A file needs the Deno runtime when it calls the `Deno.*` API or imports a Deno-only specifier. */
const DENO_RUNTIME_MARKERS = [
  /^\s*Deno\s*\.\s*\w+/m,
  /^\s*(?:import|export)[^\n]*["'](?:jsr:|npm:|https:\/\/deno\.land)/m,
  /\bimport\s*\(\s*["'](?:jsr:|npm:|https:\/\/deno\.land)/
];

/** A file needs a real browser (and thus a Playwright/Chromium install) at runtime. */
const BROWSER_RUNTIME_MARKERS = [
  /require\(\s*["']playwright["']\s*\)/,
  /require\(\s*["']@playwright\/test["']\s*\)/,
  /^\s*(?:import|export)[^\n]*["'](?:playwright|@playwright\/test)["']/m
];

export function isDenoRuntimeTest(source) {
  return DENO_RUNTIME_MARKERS.some((pattern) => pattern.test(source));
}

export function needsBrowserRuntime(source) {
  return BROWSER_RUNTIME_MARKERS.some((pattern) => pattern.test(source));
}

/** Resolve whether the Playwright runtime is importable from the given file's directory. */
export function browserRuntimeAvailable(filePath) {
  try {
    const require = createRequire(join(dirname(filePath), "noop.cjs"));
    require.resolve("playwright");
    return true;
  } catch {
    return false;
  }
}

function walk(dir, root, skipDirs, found) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walk(full, root, skipDirs, found);
    } else if (entry.isFile() && TEST_FILE_PATTERN.test(entry.name)) {
      found.push({ file: relative(root, full).split("\\").join("/"), full });
    }
  }
}

/**
 * @returns {{ nodeTests: string[], denoTests: string[], environmentGated: {file: string, reason: string}[], scannedFiles: number }}
 */
export function discoverTestLanes(rootDir, options = {}) {
  const skipDirs = options.skipDirs ?? DEFAULT_SKIP_DIRS;
  const found = [];
  walk(rootDir, rootDir, skipDirs, found);
  found.sort((a, b) => a.file.localeCompare(b.file));

  const nodeTests = [];
  const denoTests = [];
  const environmentGated = [];

  for (const { file, full } of found) {
    const source = readFileSync(full, "utf8");
    if (isDenoRuntimeTest(source)) {
      denoTests.push(file);
      continue;
    }
    if (needsBrowserRuntime(source) && !browserRuntimeAvailable(full)) {
      environmentGated.push({
        file,
        reason: "requires the Playwright/Chromium runtime (installed by the CI node lane)"
      });
      continue;
    }
    nodeTests.push(file);
  }

  return { nodeTests, denoTests, environmentGated, scannedFiles: found.length };
}
