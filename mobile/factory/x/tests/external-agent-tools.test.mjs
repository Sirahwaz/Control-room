import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { selectProviderForCapability } from "../provider-selection.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../");
const readJson = relative => JSON.parse(readFileSync(path.join(root, relative), "utf8"));

const capabilities = readJson("mobile/factory/x/capabilities.registry.json").capabilities;
const providers = readJson("mobile/factory/x/providers.registry.json").providers;
const plugins = readJson("mobile/factory/x/plugins.registry.json").plugins;
const adapters = readJson("mobile/factory/x/adapters.registry.json").adapters;
const bindings = readJson("mobile/factory/x/agent-bindings.registry.json").bindings;

test("coding-agent and CLI-adapter capabilities are registered", () => {
  const ids = new Set(capabilities.map(item => item.id));
  assert.ok(ids.has("code-agent-execution"));
  assert.ok(ids.has("agent-cli-adapters"));
  const orchestration = capabilities.find(item => item.id === "agent-orchestration");
  for (const tag of ["shared-task-board", "agent-messaging", "git-worktrees", "cross-agent-review"]) {
    assert.ok(orchestration.tags.includes(tag), `missing orchestration tag: ${tag}`);
  }
});

test("DAIV and Friday are present as review-required providers, not trusted providers", () => {
  for (const id of ["daiv", "friday"]) {
    const provider = providers.find(item => item.id === id);
    assert.ok(provider, `missing provider: ${id}`);
    assert.equal(provider.status, "verification_required");
    assert.ok(provider.runtime_capabilities.includes("code-agent-execution"));
  }
  assert.equal(providers.find(item => item.id === "friday").runtime_class, "persistent_control");
});

test("new runtime candidates cannot be selected without signed readiness evidence", () => {
  const result = selectProviderForCapability({
    capability: "code-agent-execution",
    providers: providers.filter(item => ["daiv", "friday"].includes(item.id)),
    signingKey: "test-only-signing-key",
    now: Date.parse("2026-11-30T12:00:00.000Z")
  });
  assert.equal(result.primary, null);
  assert.equal(result.dispatch_allowed, false);
  assert.equal(result.plan_only, true);
  assert.ok(result.candidates.every(candidate => candidate.ready === false));
});

test("external adapters remain non-executable and have no agent bindings", () => {
  const ids = [
    "daiv-code-agent-pending",
    "friday-local-agent-pending",
    "cli-anything-harness-pending"
  ];
  for (const id of ids) {
    const adapter = adapters.find(item => item.id === id);
    assert.ok(adapter, `missing adapter: ${id}`);
    assert.equal(adapter.status, "PENDING");
    assert.equal(adapter.execution, "none");
  }
  assert.equal(bindings.some(binding => ids.includes(binding.adapter)), false);
});

test("upstream integrations are recorded with explicit non-installation policies", () => {
  const expected = [
    ["daiv-coding-agent", "https://github.com/srtab/daiv"],
    ["friday-multi-agent-coding", "https://github.com/splashxmoon/friday"],
    ["cli-anything-harness", "https://github.com/HKUDS/CLI-Anything"]
  ];
  for (const [id, upstream] of expected) {
    const plugin = plugins.find(item => item.id === id);
    assert.ok(plugin, `missing plugin: ${id}`);
    assert.equal(plugin.upstream, upstream);
    assert.equal(plugin.reuse, "on_demand");
    assert.match(plugin.policy, /not installed|no CLI harness is installed/i);
  }
});
