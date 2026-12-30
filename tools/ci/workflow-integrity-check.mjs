#!/usr/bin/env node
/**
 * MIDAD CI guard — GitHub Actions workflow integrity.
 *
 * Incident this guard exists for
 * -----------------------------
 * Commit 323ed15f ("feat(mobile): ship MIDAD Mobile Next v0.5.1", 2026-11-21) wrote
 * .github/workflows/midad-mobile-factory.yml as
 *
 *     <current revision, 349 lines> + " || true)" + <8 orphaned shell lines> + <the whole previous revision>
 *
 * The orphaned fragment ends the `path: |` block scalar early and the shell lines that follow are not
 * valid YAML structure, so the file is not parseable at all. GitHub therefore never started the
 * workflow: 400 recorded runs, 100% of them, failed with zero jobs. No gate looked at the workflow
 * files themselves, so the breakage stayed invisible for weeks while it kept main red.
 *
 * What it checks (offline, no dependencies, no network)
 * ---------------------------------------------------
 * 1. STRUCTURE          every structural line must be a mapping entry or a sequence item, and must be
 *                       indented by an even number of spaces (2 space convention).
 * 2. BLOCK_SCALAR       a block scalar body may not contain shell fragments when the key is a data
 *                       field (`path`, `pattern`, `outputs`).
 * 3. DUPLICATE_STEP     the same step name must not appear twice inside one job.
 * 4. DUPLICATED_BLOCK   no repeated sequence of step names inside one job (the "duplicated half" defect).
 * 5. JOB_SHAPE          a job must declare `runs-on`, `uses` or `steps`; a step must declare `uses` or `run`.
 * 6. TOP_LEVEL          only known top-level keys; `on` and `jobs` must be present.
 *
 * Usage:
 *   node tools/ci/workflow-integrity-check.mjs [--root <dir>]
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const TOP_LEVEL_KEYS = new Set([
  "name", "run-name", "on", "permissions", "env", "defaults", "concurrency", "jobs"
]);
const DATA_SCALAR_KEYS = new Set(["path", "pattern", "outputs"]);
const SHELL_SIGNATURES = [
  /^\s*(for|while)\s+\S/i, /^\s*done\b/, /^\s*(if|then|else|elif|fi)\b/, /^\s*test\s+-/,
  /^\s*grep\s+-/, /^\s*cp\s+/, /^\s*mkdir\s+/, /^\s*exit\s+\d/, /\|\|\s*\{/, /\|\|\s*true\s*\)/
];
const MAPPING = /^[^\s#:][^:]*:(\s|$)/;
const isSequence = (c) => c === "-" || /^-\s/.test(c);
const indentOf = (l) => l.length - l.trimStart().length;

/** Resolve block scalars so their bodies are excluded from the structural checks. */
function blockScalars(lines) {
  const ranges = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:-\s*)?([A-Za-z0-9_.$"'/-]+):\s*([|>])(?:[+-]|\d+)?(?:\s*#.*)?$/.exec(lines[i]);
    if (!m) continue;
    const indent = m[1].length + (lines[i].trimStart().startsWith("- ") ? 2 : 0);
    let j = i + 1;
    while (j < lines.length) {
      if (lines[j].trim() === "") { j++; continue; }
      if (indentOf(lines[j]) <= indent) break;
      j++;
    }
    ranges.push({ key: m[2], indent, body: [i + 2, j], start: i + 1 });
    i = j - 1;
  }
  return ranges;
}

export function analyze(text) {
  const lines = text.split(/\r?\n/);
  const findings = [];
  const add = (line, code, msg) => findings.push({ line, code, msg });
  const scalars = blockScalars(lines);
  const inBody = new Set();
  for (const s of scalars) for (let k = s.body[0]; k <= s.body[1]; k++) inBody.add(k);

  // rule 1 + 2
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (inBody.has(i + 1)) {
      const scalar = scalars.find((s) => i + 1 >= s.body[0] && i + 1 <= s.body[1]);
      if (scalar && DATA_SCALAR_KEYS.has(scalar.key) && SHELL_SIGNATURES.some((re) => re.test(raw))) {
        add(i + 1, "BLOCK_SCALAR", `\`${scalar.key}\` block contains a shell fragment: ${raw.trim().slice(0, 60)}`);
      }
      continue;
    }
    const content = raw.trim();
    if (content === "" || content.startsWith("#") || content === "---" || content === "...") continue;
    const ind = indentOf(raw);
    if (ind % 2 !== 0) add(i + 1, "STRUCTURE", `odd indentation (${ind} spaces) on a structural line: ${content.slice(0, 60)}`);
    if (!MAPPING.test(content) && !isSequence(content)) {
      add(i + 1, "STRUCTURE", `neither a mapping entry nor a sequence item: ${content.slice(0, 60)}`);
    }
  }

  // top level
  for (let i = 0; i < lines.length; i++) {
    if (inBody.has(i + 1)) continue;
    const content = lines[i].trim();
    if (!content || content.startsWith("#")) continue;
    if (indentOf(lines[i]) !== 0) continue;
    const key = MAPPING.exec(content);
    if (!key) continue;
    const name = content.slice(0, content.indexOf(":")).trim();
    if (!TOP_LEVEL_KEYS.has(name)) add(i + 1, "TOP_LEVEL", `unknown top-level key \`${name}\``);
  }
  const hasName = lines.some((l, i) => !inBody.has(i + 1) && /^name:(\s|$)/.test(l));
  const hasOn = lines.some((l, i) => !inBody.has(i + 1) && /^on:(\s|$)/.test(l));
  const hasJobs = lines.some((l, i) => !inBody.has(i + 1) && /^jobs:(\s|$)/.test(l));
  if (!hasName) add(1, "TOP_LEVEL", "missing top-level `name:` (every workflow in this repository names itself)");
  if (!hasOn) add(1, "TOP_LEVEL", "missing top-level `on:` trigger block");
  if (!hasJobs) add(1, "TOP_LEVEL", "missing top-level `jobs:` block");

  // jobs / steps
  const jobsLine = lines.findIndex((l) => /^jobs:(\s|$)/.test(l));
  if (jobsLine >= 0) {
    let jobIndent = null;
    for (let i = jobsLine + 1; i < lines.length; i++) {
      const c = lines[i].trim();
      if (!c || c.startsWith("#")) continue;
      if (indentOf(lines[i]) === 0) break;
      if (MAPPING.test(c)) { jobIndent = indentOf(lines[i]); break; }
    }
    const jobs = [];
    if (jobIndent !== null) {
      let current = null;
      for (let i = jobsLine + 1; i < lines.length; i++) {
        const c = lines[i].trim();
        if (!c || c.startsWith("#")) continue;
        const ind = indentOf(lines[i]);
        if (ind === 0) break;
        if (ind === jobIndent && MAPPING.test(c)) {
          current = { name: c.slice(0, c.indexOf(":")), line: i + 1, body: [] };
          jobs.push(current);
          continue;
        }
        if (current) current.body.push({ line: i + 1, indent: ind, content: c });
      }
    }
    for (const job of jobs) {
      const body = job.body;
      const declares = body.some((l) => /^(runs-on|uses|steps):/.test(l.content));
      if (!declares) add(job.line, "JOB_SHAPE", `job \`${job.name}\` declares none of runs-on, uses or steps`);
      const names = [];
      for (const l of body) {
        const m = /^-\s+name:\s*(.*)$/.exec(l.content);
        if (m) names.push({ name: m[1].replace(/^["']|["']$/g, ""), line: l.line });
      }
      const seen = new Map();
      for (const s of names) {
        if (seen.has(s.name)) add(s.line, "DUPLICATE_STEP", `step name \`${s.name}\` already used at line ${seen.get(s.name)}`);
        else seen.set(s.name, s.line);
      }
      const seq = names.map((s) => s.name);
      for (let len = Math.min(12, Math.floor(seq.length / 2)); len >= 3; len--) {
        let hit = false;
        for (let i = 0; i + 2 * len <= seq.length; i++) {
          const a = seq.slice(i, i + len).join("\u0000");
          for (let j = i + len; j + len <= seq.length; j++) {
            if (seq.slice(j, j + len).join("\u0000") === a) {
              add(names[j].line, "DUPLICATED_BLOCK", `${len} identical consecutive steps repeat a block first seen at line ${names[i].line} (${seq.slice(i, i + len)[0]} …)`);
              hit = true; break;
            }
          }
          if (hit) break;
        }
        if (hit) break;
      }
      const stepIndent = body.filter((l) => /^-\s/.test(l.content)).reduce((min, l) => Math.min(min, l.indent), Infinity);
      for (const l of body) {
        if (l.indent !== stepIndent || !/^-\s/.test(l.content)) continue;
        const rest = body.slice(body.indexOf(l));
        let found = /^-\s+(uses|run):/.test(l.content);
        for (let k = 1; k < rest.length && rest[k].indent > stepIndent; k++) {
          if (/^(uses|run):/.test(rest[k].content)) { found = true; break; }
        }
        if (!found) add(l.line, "JOB_SHAPE", `step item declares neither \`uses\` nor \`run\`: ${l.content.slice(0, 60)}`);
      }
    }
  }
  return findings;
}

export function scanWorkflows(root) {
  const dir = join(root, ".github/workflows");
  const files = readdirSync(dir).filter((f) => f.endsWith(".yml") || f.endsWith(".yaml")).sort();
  return files.map((file) => ({ file, findings: analyze(readFileSync(join(dir, file), "utf8")) }));
}

function main() {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const root = rootIndex >= 0 ? args[rootIndex + 1] : process.cwd();
  const dir = join(root, ".github/workflows");
  if (!existsSync(dir)) {
    console.error(`WORKFLOW_INTEGRITY_MISSING: no ${dir}`);
    process.exit(1);
  }
  const results = scanWorkflows(root);
  let failures = 0;
  const report = [];
  for (const { file, findings } of results) {
    if (findings.length === 0) continue;
    failures += findings.length;
    report.push(`  .github/workflows/${file}`);
    for (const f of findings) report.push(`    line ${f.line} ${f.code}: ${f.msg}`);
  }
  console.log(`WORKFLOW_INTEGRITY_SCANNED=${results.length}`);
  console.log(`WORKFLOW_INTEGRITY_FINDINGS=${failures}`);
  if (report.length) console.log(report.join("\n"));
  console.log(failures === 0 ? "WORKFLOW_INTEGRITY_OK" : "WORKFLOW_INTEGRITY_FAILED");
  process.exit(failures === 0 ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
