#!/usr/bin/env node
/**
 * MIDAD endpoint registry check (read-only).
 *
 * Governance source of truth: architecture/governance/midad-endpoints.json
 *
 * This check never rewrites a file and never touches the network. It fails the build when:
 *   - a retired project ref is found in a scanned file outside the declared
 *     exempt surfaces (docs/research quoting is reported as a warning only)  -> RETIRED_PROJECT_REF_REINTRODUCED
 *   - a *.supabase.co|.in host carries a project ref that is neither in
 *     allowedProjectRefs nor in retiredProjectRefs                          -> UNREGISTERED_SUPABASE_REF
 *   - the registry contradicts itself                                      -> registryIntegrity codes
 *
 * Disambiguation rule: a retired ref is only reported when it is a complete token,
 * i.e. not immediately followed by another alphanumeric character. A retired ref that
 * happens to be a prefix of the canonical ref is therefore never a false positive.
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_REGISTRY_PATH = join("architecture", "governance", "midad-endpoints.json");
export const CANONICAL_REF_PATTERN = /^[a-z0-9]{20}$/;
export const RETIRED_REF_PATTERN = /^[a-z0-9]{10,24}$/;
export const HOST_PATTERN_SOURCE = "([a-z0-9]{15,24})\\.supabase\\.(?:co|in)";
export const DEFAULT_MAX_SCANNED_FILE_BYTES = 2097152;

const FALLBACK_SKIPPED_DIRECTORIES = [
  ".git", "node_modules", ".next", "dist", "build", "out", "coverage",
  ".turbo", "vendor", "Pods", ".gradle", "target", "__pycache__", ".venv", "venv",
];

const FALLBACK_SKIPPED_EXTENSIONS = [
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".pdf", ".zip", ".gz",
  ".tgz", ".tar", ".7z", ".jar", ".aar", ".apk", ".aab", ".keystore", ".jks",
  ".so", ".dll", ".dylib", ".exe", ".bin", ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp3", ".mp4", ".mov", ".wav", ".webm", ".xlsx", ".xls", ".docx", ".pptx",
  ".db", ".sqlite", ".sqlite3", ".p12", ".pfx", ".der", ".pem", ".key", ".wasm",
  ".class", ".o", ".a", ".lock",
];

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Retired-ref matcher: complete-token only, so prefix collisions stay silent. */
export function buildRetiredPattern(projectRef) {
  return new RegExp(`${escapeRegExp(projectRef)}(?![a-z0-9])`, "g");
}

/** Supabase host matcher: captures the 20-character project ref of every host. */
export function buildHostPattern() {
  return new RegExp(HOST_PATTERN_SOURCE, "g");
}

function asStringArray(value) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

export function normalizeRegistry(raw, registryPath = DEFAULT_REGISTRY_PATH) {
  if (!raw || typeof raw !== "object") throw new Error("endpoint registry must be a JSON object");
  return {
    path: registryPath,
    raw,
    canonicalProjectRef: String(raw.canonicalProjectRef || ""),
    canonicalFunctionsBaseUrl: String(raw.canonicalFunctionsBaseUrl || ""),
    allowedProjectRefs: asStringArray(raw.allowedProjectRefs),
    retiredProjectRefs: asStringArray(raw.retiredProjectRefs),
    retiredRefExemptPaths: asStringArray(raw.retiredRefExemptPaths),
    retiredRefWarnPathPrefixes: asStringArray(raw.retiredRefWarnPathPrefixes),
    skippedDirectoryNames: raw.skippedDirectoryNames ? asStringArray(raw.skippedDirectoryNames) : FALLBACK_SKIPPED_DIRECTORIES,
    skippedFileExtensions: raw.skippedFileExtensions ? asStringArray(raw.skippedFileExtensions) : FALLBACK_SKIPPED_EXTENSIONS,
    maxScannedFileBytes: Number.isFinite(Number(raw.maxScannedFileBytes)) && Number(raw.maxScannedFileBytes) > 0
      ? Number(raw.maxScannedFileBytes)
      : DEFAULT_MAX_SCANNED_FILE_BYTES,
  };
}

export function loadRegistry(registryPath = DEFAULT_REGISTRY_PATH) {
  const raw = JSON.parse(readFileSync(registryPath, "utf8"));
  return normalizeRegistry(raw, registryPath);
}

function toPosix(value) {
  return value.split("\\").join("/");
}

/** exempt = never reported for the retired ref; warning = reported but never fails. */
export function retiredRefSeverity(relPath, registry) {
  const path = toPosix(relPath);
  if (registry.retiredRefExemptPaths.includes(path)) return "exempt";
  if (registry.retiredRefWarnPathPrefixes.some((prefix) => path.startsWith(prefix))) return "warning";
  return "failure";
}

export function collectScannableFiles(rootDir, registry) {
  const files = [];
  const skipped = [];
  const walk = (relativeDir) => {
    const absoluteDir = relativeDir ? join(rootDir, relativeDir) : rootDir;
    let entries = [];
    try {
      entries = readdirSync(absoluteDir, { withFileTypes: true });
    } catch (error) {
      skipped.push({ path: toPosix(relativeDir || "."), reason: "unreadable-directory" });
      return;
    }
    for (const entry of entries) {
      const relPath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (registry.skippedDirectoryNames.includes(entry.name)) {
          skipped.push({ path: toPosix(relPath), reason: "skipped-directory" });
          continue;
        }
        walk(relPath);
      } else if (entry.isFile()) {
        if (registry.skippedFileExtensions.includes(extname(entry.name).toLowerCase())) {
          skipped.push({ path: toPosix(relPath), reason: "binary-extension" });
          continue;
        }
        files.push(toPosix(relPath));
      } else {
        skipped.push({ path: toPosix(relPath), reason: "not-a-regular-file" });
      }
    }
  };
  walk("");
  files.sort();
  return { files, skipped };
}

function lineOf(content, index) {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (content.charCodeAt(cursor) === 10) line += 1;
  }
  return line;
}

export function checkRegistryIntegrity(rootDir, registry) {
  const issues = [];
  const push = (code, message) => issues.push({ code, message });
  if (!CANONICAL_REF_PATTERN.test(registry.canonicalProjectRef)) {
    push("CANONICAL_REF_INVALID", `canonicalProjectRef must match ${CANONICAL_REF_PATTERN}`);
  }
  if (!registry.allowedProjectRefs.includes(registry.canonicalProjectRef)) {
    push("CANONICAL_REF_NOT_ALLOWED", "canonicalProjectRef is missing from allowedProjectRefs");
  }
  for (const retired of registry.retiredProjectRefs) {
    if (!RETIRED_REF_PATTERN.test(retired)) push("RETIRED_REF_INVALID", `retired project ref "${retired}" is not an identifier-shaped project ref`);
  }
  for (const allowed of registry.allowedProjectRefs) {
    if (registry.retiredProjectRefs.includes(allowed)) push("ALLOWED_REF_ALSO_RETIRED", `project ref "${allowed}" is both allowed and retired`);
  }
  for (const retired of registry.retiredProjectRefs) {
    if (registry.allowedProjectRefs.includes(retired)) push("RETIRED_REF_ALSO_ALLOWED", `retired project ref "${retired}" is still allowed`);
  }
  const expectedBase = `https://${registry.canonicalProjectRef}.supabase.co/functions/v1`;
  if (registry.canonicalFunctionsBaseUrl !== expectedBase) {
    push("CANONICAL_BASE_URL_MISMATCH", `canonicalFunctionsBaseUrl must be ${expectedBase}`);
  }
  for (const exemptPath of registry.retiredRefExemptPaths) {
    if (!existsSync(join(rootDir, exemptPath))) {
      push("EXEMPT_PATH_MISSING", `retiredRefExemptPaths entry "${exemptPath}" does not exist`);
    }
  }
  for (const prefix of registry.retiredRefWarnPathPrefixes) {
    if (!prefix.endsWith("/")) push("WARN_PREFIX_INVALID", `retiredRefWarnPathPrefixes entry "${prefix}" must end with "/"`);
  }
  return issues;
}

export function scanTree(rootDir = process.cwd(), registry) {
  const normalized = registry || loadRegistry(join(rootDir, DEFAULT_REGISTRY_PATH));
  const retiredRef = [];
  const unregisteredSupabaseRef = [];
  const registryIntegrity = checkRegistryIntegrity(rootDir, normalized);
  const { files, skipped } = collectScannableFiles(rootDir, normalized);
  let bytesScanned = 0;
  let scannedFiles = 0;
  const exemptPathsWithFindings = new Set();

  for (const relPath of files) {
    const absolutePath = join(rootDir, relPath);
    let size = 0;
    try {
      size = statSync(absolutePath).size;
    } catch (error) {
      skipped.push({ path: relPath, reason: "unreadable-file" });
      continue;
    }
    if (size > normalized.maxScannedFileBytes) {
      skipped.push({ path: relPath, reason: "oversized-file" });
      continue;
    }
    let content = "";
    try {
      content = readFileSync(absolutePath, "utf8");
    } catch (error) {
      skipped.push({ path: relPath, reason: "unreadable-file" });
      continue;
    }
    scannedFiles += 1;
    bytesScanned += size;

    const severity = retiredRefSeverity(relPath, normalized);
    if (severity === "exempt") {
      for (const retired of normalized.retiredProjectRefs) {
        if (content.includes(retired)) exemptPathsWithFindings.add(relPath);
      }
      continue;
    }

    for (const retired of normalized.retiredProjectRefs) {
      const pattern = buildRetiredPattern(retired);
      let match;
      while ((match = pattern.exec(content)) !== null) {
        retiredRef.push({ path: relPath, line: lineOf(content, match.index), projectRef: retired, severity });
        if (pattern.lastIndex <= match.index) pattern.lastIndex = match.index + 1;
      }
    }

    const hostPattern = buildHostPattern();
    let hostMatch;
    while ((hostMatch = hostPattern.exec(content)) !== null) {
      const foundRef = hostMatch[1];
      if (normalized.allowedProjectRefs.includes(foundRef) || normalized.retiredProjectRefs.includes(foundRef)) continue;
      unregisteredSupabaseRef.push({ path: relPath, line: lineOf(content, hostMatch.index), projectRef: foundRef });
      if (hostPattern.lastIndex <= hostMatch.index) hostPattern.lastIndex = hostMatch.index + 1;
    }
  }

  const retiredRefFailures = retiredRef.filter((finding) => finding.severity === "failure");
  const retiredRefWarnings = retiredRef.filter((finding) => finding.severity === "warning");
  const staleRetiredRefExemptions = normalized.retiredRefExemptPaths
    .filter((exemptPath) => existsSync(join(rootDir, exemptPath)) && !exemptPathsWithFindings.has(exemptPath))
    .map((exemptPath) => ({ path: exemptPath, severity: "warning" }));

  const failures = retiredRefFailures.length + unregisteredSupabaseRef.length + registryIntegrity.length;
  const warnings = retiredRefWarnings.length + staleRetiredRefExemptions.length;

  return {
    status: failures === 0 ? "PASS" : "FAIL",
    ok: failures === 0,
    generatedAt: new Date().toISOString(),
    rootDir: rootDir,
    registryPath: normalized.path,
    registry: {
      canonicalProjectRef: normalized.canonicalProjectRef,
      canonicalFunctionsBaseUrl: normalized.canonicalFunctionsBaseUrl,
      allowedProjectRefs: normalized.allowedProjectRefs,
      retiredProjectRefs: normalized.retiredProjectRefs,
      retiredRefExemptPaths: normalized.retiredRefExemptPaths,
      retiredRefWarnPathPrefixes: normalized.retiredRefWarnPathPrefixes,
    },
    coverage: {
      scannedFiles,
      skippedFiles: skipped.length,
      bytesScanned,
      skipped: skipped.slice(0, 50),
    },
    findings: { retiredRef, unregisteredSupabaseRef, registryIntegrity, staleRetiredRefExemptions },
    counts: {
      retiredRefFailures: retiredRefFailures.length,
      retiredRefWarnings: retiredRefWarnings.length,
      unregisteredSupabaseRefs: unregisteredSupabaseRef.length,
      registryIntegrityFailures: registryIntegrity.length,
      staleRetiredRefExemptions: staleRetiredRefExemptions.length,
      failures,
      warnings,
    },
  };
}

function formatHuman(report) {
  const lines = [];
  lines.push(`ENDPOINT_REGISTRY_ROOT=${report.rootDir}`);
  lines.push(`ENDPOINT_REGISTRY_CANONICAL_PROJECT_REF=${report.registry.canonicalProjectRef}`);
  lines.push(`ENDPOINT_REGISTRY_SCANNED_FILES=${report.coverage.scannedFiles}`);
  lines.push(`ENDPOINT_REGISTRY_SKIPPED_FILES=${report.coverage.skippedFiles}`);
  lines.push(`ENDPOINT_REGISTRY_RETIRED_REF_FAILURES=${report.counts.retiredRefFailures}`);
  lines.push(`ENDPOINT_REGISTRY_RETIRED_REF_WARNINGS=${report.counts.retiredRefWarnings}`);
  lines.push(`ENDPOINT_REGISTRY_UNREGISTERED_REFS=${report.counts.unregisteredSupabaseRefs}`);
  lines.push(`ENDPOINT_REGISTRY_INTEGRITY_FAILURES=${report.counts.registryIntegrityFailures}`);
  for (const finding of report.findings.registryIntegrity) lines.push(`FAIL registry ${finding.code}: ${finding.message}`);
  for (const finding of report.findings.retiredRef.filter((item) => item.severity === "failure")) {
    lines.push(`FAIL retired-ref ${finding.path}:${finding.line} (${finding.projectRef})`);
  }
  for (const finding of report.findings.unregisteredSupabaseRef) {
    lines.push(`FAIL unregistered-ref ${finding.path}:${finding.line} (${finding.projectRef})`);
  }
  for (const finding of report.findings.retiredRef.filter((item) => item.severity === "warning")) {
    lines.push(`WARN retired-ref-doc ${finding.path}:${finding.line} (${finding.projectRef})`);
  }
  for (const finding of report.findings.staleRetiredRefExemptions) lines.push(`WARN stale-exemption ${finding.path}`);
  lines.push(report.ok ? "ENDPOINT_REGISTRY_CHECK_OK" : `ENDPOINT_REGISTRY_CHECK_FAILED failures=${report.counts.failures}`);
  return lines.join("\n");
}

function parseArgs(argv) {
  const options = { root: process.cwd(), registry: null, json: false, report: null };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--root") options.root = argv[++index];
    else if (token === "--registry") options.registry = argv[++index];
    else if (token === "--json") options.json = true;
    else if (token === "--report") options.report = argv[++index];
    else throw new Error(`unknown argument: ${token}`);
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const registry = loadRegistry(options.registry || join(options.root, DEFAULT_REGISTRY_PATH));
  const report = scanTree(options.root, registry);
  if (options.report) writeFileSync(options.report, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  if (options.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stdout.write(`${formatHuman(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

if (pathToFileURL(process.argv[1] || "").href === import.meta.url) main();
