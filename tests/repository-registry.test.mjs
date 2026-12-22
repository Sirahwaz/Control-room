import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyDrift } from "../tools/architecture-governance/repository-registry-sync.mjs";

const root = new URL("..", import.meta.url).pathname;
const registry = JSON.parse(readFileSync(`${root}architecture/governance/repository-registry.json`, "utf8"));
const proposal = JSON.parse(readFileSync(`${root}architecture/governance/curated-manifest-proposal.json`, "utf8"));
const curated = JSON.parse(readFileSync(`${root}architecture/governance/manifest.json`, "utf8"));

const VISIBILITY = new Set(["public", "private"]);
const STATUS = new Set(["active", "experimental", "unknown", "archived"]);

test("the registry covers every repository the owner account holds", () => {
  assert.equal(registry.repositories.length, registry.coverage.liveRepositories);
  assert.equal(registry.coverage.liveRepositories, 12);
});

test("ids and full names are unique and canonical", () => {
  const ids = new Set(registry.repositories.map((repo) => repo.id));
  const names = new Set(registry.repositories.map((repo) => repo.fullName));
  assert.equal(ids.size, registry.repositories.length);
  assert.equal(names.size, registry.repositories.length);
  for (const repo of registry.repositories) {
    assert.match(repo.id, /^[a-z0-9][a-z0-9-]*$/, `non canonical id ${repo.id}`);
    assert.match(repo.fullName, /^Sirahwaz\//, `unexpected owner for ${repo.fullName}`);
  }
});

test("every entry declares schema-valid visibility and a default branch", () => {
  for (const repo of registry.repositories) {
    assert.ok(VISIBILITY.has(repo.visibility), `${repo.fullName}: bad visibility ${repo.visibility}`);
    assert.ok(repo.defaultBranch && repo.defaultBranch.length > 0, `${repo.fullName}: missing default branch`);
  }
});

test("every curated manifest repository is present and ratified", () => {
  for (const entry of curated.repositories) {
    const match = registry.repositories.find((repo) => repo.fullName === entry.fullName);
    assert.ok(match, `${entry.fullName} is in the curated manifest but missing from the registry`);
    assert.equal(match.roleSource, "ratified_in_curated_manifest");
    assert.equal(match.curatedRole, entry.role);
    assert.equal(match.curatedStatus, entry.status);
  }
});

test("the previously ungoverned repositories are now registered with an explicit proposal", () => {
  const expected = [
    "Sirahwaz/midad-appforge",
    "Sirahwaz/midad-data-lab",
    "Sirahwaz/midad-bin-intelligence",
    "Sirahwaz/midad-bin-checker",
    "Sirahwaz/-midad-token-launch-radar"
  ];
  for (const fullName of expected) {
    const match = registry.repositories.find((repo) => repo.fullName === fullName);
    assert.ok(match, `${fullName} missing from the registry`);
    assert.equal(match.roleSource, "proposed_pending_owner_ratification");
    assert.ok(match.proposedRole && match.proposedRole !== "unclassified_repository", `${fullName} needs a concrete proposed role`);
  }
  assert.deepEqual(registry.coverage.notCoveredByCuratedManifest.slice().sort(), expected.slice().sort());
});

test("no curated entry lost its live counterpart", () => {
  assert.deepEqual(registry.coverage.curatedEntriesWithoutLiveCounterpart, []);
  assert.equal(registry.coverage.coveredByCuratedManifest + registry.coverage.notCoveredByCuratedManifest.length, registry.coverage.liveRepositories);
});

test("the ratification proposal follows the curated entry shape and closed enums", () => {
  assert.ok(proposal.proposedEntries.length >= 5);
  const curatedShape = Object.keys(curated.repositories[0]);
  for (const entry of proposal.proposedEntries) {
    assert.deepEqual(Object.keys(entry), curatedShape, "proposal entry key order must mirror the curated shape");
    assert.ok(VISIBILITY.has(entry.visibility), `${entry.id}: bad visibility`);
    assert.ok(STATUS.has(entry.status), `${entry.id}: bad status`);
    const registryEntry = registry.repositories.find((repo) => repo.fullName === entry.fullName);
    assert.ok(registryEntry, `${entry.fullName} is proposed but absent from the registry`);
    assert.equal(registryEntry.proposedRole, entry.role);
    assert.match(entry.reviewNote, /repository-registry-sync\.mjs/);
  }
  assert.equal(proposal.status, "proposal_only_owner_ratification_required");
});

test("the registry records how it was generated", () => {
  assert.match(registry.generatedFrom, /gh api \/user\/repos/);
  assert.equal(registry.curatedManifest, "architecture/governance/manifest.json");
  assert.ok(registry.canonicalRepository, "canonical repository must be recorded");
});

test("the governance workflow wires both the registry tests and the curated validator", () => {
  const workflow = readFileSync(`${root}.github/workflows/midad-governance-registry-check.yml`, "utf8");
  assert.match(workflow, /tests\/repository-registry\.test\.mjs/);
  assert.match(workflow, /tools\/architecture-governance\/cli\.mjs/);
});

test("the drift check separates governance structure from repository activity", () => {
  const generated = { registry, proposal };

  // A settled pair of governance documents drifts in no direction at all.
  assert.deepEqual(classifyDrift(generated, generated), {
    structural: [],
    activity: [],
    activityRepositories: []
  });

  // Repository activity alone (pushedAt) must never count as a governance change.
  const moved = JSON.parse(JSON.stringify(registry));
  moved.repositories.find((repo) => repo.fullName === "Sirahwaz/Control-room").pushedAt = "2027-01-01T00:00:00Z";
  const activityOnly = classifyDrift({ registry, proposal }, { registry: moved, proposal });
  assert.deepEqual(activityOnly.structural, [], "activity must not be reported as structural drift");
  assert.deepEqual(activityOnly.activityRepositories, ["Sirahwaz/Control-room"]);

  // Anything that changes governance meaning must stay structural.
  const reshaped = JSON.parse(JSON.stringify(registry));
  reshaped.repositories[0].curatedRole = "renamed_role";
  const structural = classifyDrift({ registry, proposal }, { registry: reshaped, proposal });
  assert.ok(structural.structural.length > 0, "a renamed role must be structural drift");
  assert.deepEqual(structural.activity, [], "a renamed role must not be excused as activity");

  // The regeneration clock is neither class: it always differs by construction.
  const reclocked = JSON.parse(JSON.stringify(registry));
  reclocked.generatedAt = "2027-01-01T00:00:00Z";
  assert.deepEqual(classifyDrift({ registry, proposal }, { registry: reclocked, proposal }), {
    structural: [],
    activity: [],
    activityRepositories: []
  });
});

test("the drift check publishes both classes and keeps activity opt in only", () => {
  const tool = readFileSync(`${root}tools/architecture-governance/repository-registry-sync.mjs`, "utf8");
  assert.match(tool, /REGISTRY_DRIFT=/);
  assert.match(tool, /REGISTRY_ACTIVITY_DRIFT=/);
  assert.match(tool, /REGISTRY_STRUCTURAL_FIELDS=/);
  assert.match(tool, /--fail-on-activity/);
  assert.match(tool, /REGISTRY_WRITTEN/);
});
