#!/usr/bin/env node
/**
 * MIDAD governance layer 2 — repository registry sync.
 *
 * Layer 1 is the curated audit manifest (architecture/governance/manifest.json): human owned,
 * pinned to an audit date and baseline commit, 7 repositories.
 * Layer 2 is this generated registry: it reflects what the owner account actually holds on
 * GitHub (12 repositories), so coverage gaps become visible instead of silent.
 *
 * Usage:
 *   gh auth status                     # the tool reads the live listing through the gh CLI
 *   node tools/architecture-governance/repository-registry-sync.mjs --write
 *   node tools/architecture-governance/repository-registry-sync.mjs                    # drift check
 *   node tools/architecture-governance/repository-registry-sync.mjs --fail-on-activity # strict drift check
 *
 * The drift check separates two classes, because they do not mean the same thing:
 *   structural  repositories, roles, boundaries, coverage, proposal entries: needs a new commit.
 *   activity    pushedAt, statusEvidence and the generated review note: it lapses within seconds of
 *               any push to the owner account, so it does not fail the check unless --fail-on-activity.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const REGISTRY_PATH = "architecture/governance/repository-registry.json";
const PROPOSAL_PATH = "architecture/governance/curated-manifest-proposal.json";
const CURATED_PATH = "architecture/governance/manifest.json";
const LIVE_QUERY = "/user/repos?per_page=100&affiliation=owner&sort=pushed";

/** Roles proposed for repositories that the curated manifest does not cover yet. Owner ratification required. */
const PROPOSED = {
  "Sirahwaz/midad-appforge": { role: "application_factory", note: "Unit that scaffolds and builds MIDAD applications and agents." },
  "Sirahwaz/midad-data-lab": { role: "data_engineering_lab", note: "Data engineering/analytics lab for MIDAD datasets." },
  "Sirahwaz/midad-bin-intelligence": { role: "file_intelligence_analysis", note: "Static analysis and enrichment of file/binary artifacts." },
  "Sirahwaz/midad-bin-checker": { role: "file_intelligence_malware_check", note: "Defensive malware and risk checking of untrusted files." },
  "Sirahwaz/-midad-token-launch-radar": { role: "token_launch_monitoring", note: "Token launch monitoring surface (public bounty entry)." }
};

function repositoryId(name) {
  return name.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

function listLiveRepositories() {
  const raw = execFileSync("gh", ["api", LIVE_QUERY], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(raw)
    .map((repo) => ({
      id: repositoryId(repo.name),
      fullName: repo.full_name,
      visibility: repo.private ? "private" : "public",
      defaultBranch: repo.default_branch,
      pushedAt: repo.pushed_at,
      licenseSpdxId: (repo.license && repo.license.spdx_id) || "none"
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

function repositoryDetails(fullName) {
  const raw = execFileSync("gh", ["api", `/repos/${fullName}`], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  const repo = JSON.parse(raw);
  return {
    description: repo.description || "Repository description not provided by the owner.",
    language: repo.language || null,
    sizeKb: repo.size,
    topics: repo.topics || []
  };
}

function buildRegistry() {
  const curated = JSON.parse(readFileSync(CURATED_PATH, "utf8"));
  const curatedByFullName = new Map(curated.repositories.map((repo) => [repo.fullName, repo]));
  const live = listLiveRepositories();

  const repositories = live.map((repo) => {
    const ratified = curatedByFullName.get(repo.fullName);
    if (ratified) {
      return {
        ...repo,
        curatedRole: ratified.role,
        curatedStatus: ratified.status,
        roleSource: "ratified_in_curated_manifest",
        proposedRole: null,
        proposedStatus: null
      };
    }
    const proposal = PROPOSED[repo.fullName] || { role: "unclassified_repository", note: "No role proposed yet." };
    return {
      ...repo,
      curatedRole: null,
      curatedStatus: null,
      roleSource: "proposed_pending_owner_ratification",
      proposedRole: proposal.role,
      proposedStatus: "active",
      statusEvidence: `recent activity: pushed_at ${repo.pushedAt}`,
      note: proposal.note
    };
  });

  const ungoverned = repositories.filter((repo) => repo.curatedRole === null).map((repo) => repo.fullName);
  const orphanCurated = curated.repositories
    .filter((repo) => !live.some((candidate) => candidate.fullName === repo.fullName))
    .map((repo) => repo.fullName);
  const canonical = curated.repositories.find((repo) => repo.id === curated.canonicalRepository);

  return {
    registry: {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      generatedFrom: `gh api ${LIVE_QUERY}`,
      curatedManifest: CURATED_PATH,
      curatedManifestAuditDate: curated.auditDate,
      canonicalRepository: canonical ? { id: canonical.id, fullName: canonical.fullName } : null,
      coverage: {
        liveRepositories: repositories.length,
        curatedManifestRepositories: curated.repositories.length,
        coveredByCuratedManifest: repositories.length - ungoverned.length,
        notCoveredByCuratedManifest: ungoverned,
        curatedEntriesWithoutLiveCounterpart: orphanCurated
      },
      repositories
    },
    proposal: {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      curatesManifest: CURATED_PATH,
      status: "proposal_only_owner_ratification_required",
      rationale:
        "These repositories exist on the owner account but are absent from the curated audit manifest " +
        "and from every other governance record. The entries below follow the curated entry shape; " +
        "roles are proposals, not ratified facts.",
      proposedEntries: repositories
        .filter((repo) => repo.curatedRole === null)
        .map((repo) => {
          const shape = Object.keys(curated.repositories[0]);
          const details = repositoryDetails(repo.fullName);
          const values = {
            id: repo.id,
            fullName: repo.fullName,
            visibility: repo.visibility,
            role: repo.proposedRole,
            status: repo.proposedStatus,
            defaultBranch: repo.defaultBranch,
            licenseStatus: repo.licenseSpdxId === "none" ? "no_root_license_observed" : `${repo.licenseSpdxId.toLowerCase()}_license_observed`,
            description: details.description,
            boundary:
              "Proposed boundary: no customer database, no payment or signing authority, no production credentials. " +
              "Owner ratification required before any cross repository link is treated as canonical.",
            reviewNote:
              `Auto generated by tools/architecture-governance/repository-registry-sync.mjs from ${LIVE_QUERY}. ` +
              `Observed language=${details.language || "unknown"}, size=${details.sizeKb}Kb, pushed_at=${repo.pushedAt}.`
          };
          const ordered = {};
          for (const key of shape) ordered[key] = key in values ? values[key] : null;
          return ordered;
        })
    }
  };
}

/**
 * Difference between the governance documents on disk and freshly generated ones, as differing
 * JSON paths. Activity-bearing leaves are classified separately from structural ones.
 */
const ACTIVITY_LEAF_KEYS = new Set(["pushedAt", "statusEvidence", "reviewNote"]);
/** Regenerated clock, never governance content: excluded from both drift classes. */
const VOLATILE_LEAF_KEYS = new Set(["generatedAt"]);
const DOCUMENT_PATHS = /^\/(registry|proposal)\/(repositories|proposedEntries)\/(\d+)\//;

function diffPaths(left, right, path, out) {
  if (JSON.stringify(left) === JSON.stringify(right)) return out;
  const bothContainers =
    left !== null &&
    right !== null &&
    typeof left === "object" &&
    typeof right === "object" &&
    Array.isArray(left) === Array.isArray(right);
  if (!bothContainers) {
    out.push(path);
    return out;
  }
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (VOLATILE_LEAF_KEYS.has(key)) continue;
    diffPaths(left[key], right[key], `${path}/${key}`, out);
  }
  return out;
}

/**
 * @param {{registry: unknown, proposal: unknown}} existing governance documents on disk
 * @param {{registry: unknown, proposal: unknown}} generated governance documents from the live listing
 * @returns {{structural: string[], activity: string[], activityRepositories: string[]}}
 */
export function classifyDrift(existing, generated) {
  const leafKey = (path) => path.slice(path.lastIndexOf("/") + 1);
  const paths = diffPaths(existing, generated, "", []);
  const structural = paths.filter((path) => !ACTIVITY_LEAF_KEYS.has(leafKey(path)));
  const activity = paths.filter((path) => ACTIVITY_LEAF_KEYS.has(leafKey(path)));
  const activityRepositories = [];
  for (const path of activity) {
    const match = DOCUMENT_PATHS.exec(path);
    if (!match) continue;
    const [, document, collection, index] = match;
    const entry =
      generated[document]?.[collection]?.[Number(index)] ?? existing[document]?.[collection]?.[Number(index)];
    if (entry?.fullName && !activityRepositories.includes(entry.fullName)) {
      activityRepositories.push(entry.fullName);
    }
  }
  return { structural, activity, activityRepositories };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = new Set(process.argv.slice(2));
  const { registry, proposal } = buildRegistry();
  const serialized = `${JSON.stringify(registry, null, 2)}\n`;
  const proposalSerialized = `${JSON.stringify(proposal, null, 2)}\n`;

  if (args.has("--write")) {
    writeFileSync(REGISTRY_PATH, serialized);
    writeFileSync(PROPOSAL_PATH, proposalSerialized);
    console.log(`REGISTRY_WRITTEN live=${registry.coverage.liveRepositories} curated=${registry.coverage.curatedManifestRepositories} covered=${registry.coverage.coveredByCuratedManifest}`);
    process.exit(0);
  }

  let existing;
  let existingProposal;
  try {
    existing = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
    existingProposal = JSON.parse(readFileSync(PROPOSAL_PATH, "utf8"));
  } catch {
    console.error("REGISTRY_MISSING: run with --write first");
    process.exit(1);
  }

  const { structural, activity, activityRepositories } = classifyDrift(
    { registry: existing, proposal: existingProposal },
    { registry, proposal }
  );

  console.log(`REGISTRY_DRIFT=${structural.length ? "YES" : "NO"} live=${registry.coverage.liveRepositories} covered=${registry.coverage.coveredByCuratedManifest}`);
  console.log(`REGISTRY_ACTIVITY_DRIFT=${activity.length ? activityRepositories.join(",") || "YES" : "NO"}`);
  if (structural.length) console.log(`REGISTRY_STRUCTURAL_FIELDS=${structural.join(",")}`);
  if (structural.length) process.exit(1);
  process.exit(args.has("--fail-on-activity") && activity.length ? 1 : 0);
}
