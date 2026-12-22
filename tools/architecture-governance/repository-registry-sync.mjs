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
 *   node tools/architecture-governance/repository-registry-sync.mjs           # drift check, exit 1 on drift
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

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

const args = new Set(process.argv.slice(2));
const { registry, proposal } = buildRegistry();
const serialized = `${JSON.stringify(registry, null, 2)}\n`;
const proposalSerialized = `${JSON.stringify(proposal, null, 2)}\n`;

if (args.has("--write")) {
  writeFileSync(REGISTRY_PATH, serialized);
  writeFileSync(PROPOSAL_PATH, proposalSerialized);
  console.log(`REGISTRY_WRITTEN live=${registry.coverage.liveRepositories} curated=${registry.coverage.curatedManifestRepositories} covered=${registry.coverage.coveredByCuratedManifest}`);
} else {
  let existing;
  try {
    existing = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  } catch {
    console.error("REGISTRY_MISSING: run with --write first");
    process.exit(1);
  }
  const strip = (value) => ({ ...value, generatedAt: null });
  const drift = JSON.stringify(strip(existing)) !== JSON.stringify(strip(registry));
  console.log(`REGISTRY_DRIFT=${drift ? "YES" : "NO"} live=${registry.coverage.liveRepositories} covered=${registry.coverage.coveredByCuratedManifest}`);
  process.exit(drift ? 1 : 0);
}
