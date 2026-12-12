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
  const friday = providers.find(item => item.id === "friday");
  assert.equal(friday.runtime_class, "persistent_control");
  assert.equal(friday.upstream_repo, "https://github.com/splashxmoon/friday-code");
  assert.equal(friday.runtime_requirements.node, ">=22");

  const daiv = providers.find(item => item.id === "daiv");
  assert.equal(daiv.version, "3.0.0");
  assert.equal(daiv.runtime_requirements.container_python, ">=3.14,<3.15");
  assert.equal(daiv.runtime_requirements.daiv_sandbox, ">=0.6.0");
});

test("new runtime candidates cannot be selected without signed readiness evidence", () => {
  const result = selectProviderForCapability({
    capability: "code-agent-execution",
    providers: providers.filter(item => ["daiv", "friday", "chat-on-steroids"].includes(item.id)),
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
    "cli-anything-harness-pending",
    "chat-on-steroids-local-dev-pending"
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
    ["friday-multi-agent-coding", "https://github.com/splashxmoon/friday-code"],
    ["cli-anything-harness", "https://github.com/HKUDS/CLI-Anything"],
    ["chat-on-steroids-local-dev", "https://github.com/totec448-spec/chat-on-steroids"]
  ];
  for (const [id, upstream] of expected) {
    const plugin = plugins.find(item => item.id === id);
    assert.ok(plugin, `missing plugin: ${id}`);
    assert.equal(plugin.upstream, upstream);
    assert.equal(plugin.reuse, "on_demand");
  }
  assert.match(plugins.find(item => item.id === "daiv-coding-agent").policy, /does not run an agent|not installed/i);
  assert.match(plugins.find(item => item.id === "friday-multi-agent-coding").policy, /No MIDAD desktop host is connected/i);
  assert.match(plugins.find(item => item.id === "cli-anything-harness").policy, /do not install|no harness.*installed/i);
});

test("CLI-Hub manager package is pinned with independently recorded provenance", () => {
  const plugin = plugins.find(item => item.id === "cli-anything-harness");
  assert.equal(plugin.package.name, "cli-anything-hub");
  assert.equal(plugin.package.version, "0.4.1");
  assert.equal(plugin.package.wheel_sha256, "95c46b6121c4b784fdf71f5524003b0fa063291397d6b2614995215138b2534b");
  assert.equal(plugin.license, "Apache-2.0 (CLI-Anything repository); MIT (published cli-anything-hub 0.4.1 metadata)");
});

test("qualification workflow is read-only and excludes sandbox or real credentials", () => {
  const workflow = readFileSync(path.join(root, ".github/workflows/external-agent-tools-preflight.yml"), "utf8");
  assert.match(workflow, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(workflow, /DAIV_SANDBOX_URL/);
  assert.match(workflow, /401/);
  assert.match(workflow, /CLI_HUB_NO_ANALYTICS:\s*"1"/);
  assert.doesNotMatch(workflow, /MIDAD_ANDROID_KEYSTORE|CODEBASE_GITHUB_PRIVATE_KEY|OPENROUTER_API_KEY=sk-[A-Za-z0-9]{20,}/);
});

test("Chat On Steroids remains a pending desktop candidate with no production dispatch", () => {
  const provider = providers.find(item => item.id === "chat-on-steroids");
  assert.ok(provider, "missing Chat On Steroids provider");
  assert.equal(provider.status, "verification_required");
  assert.equal(provider.runtime_class, "developer_workstation");
  assert.equal(provider.version, "2.1.59");
  assert.equal(provider.upstream_commit, "7546c4337409f1f174e1ee95056b78eceb87b009");
  assert.ok(provider.limitations.includes("desktop_application_not_android_or_headless_server"));
  assert.ok(provider.limitations.includes("chatgpt_mobile_client_does_not_support_custom_mcp_connections"));
  assert.ok(provider.security_notes.some(note => /do not sandbox exec_command/i.test(note)));

  const adapter = adapters.find(item => item.id === "chat-on-steroids-local-dev-pending");
  assert.ok(adapter, "missing pending Chat On Steroids adapter");
  assert.equal(adapter.status, "PENDING");
  assert.equal(adapter.execution, "none");
  assert.equal(bindings.some(binding => binding.adapter === adapter.id), false);

  const plugin = plugins.find(item => item.id === "chat-on-steroids-local-dev");
  assert.ok(plugin, "missing Chat On Steroids plugin descriptor");
  assert.equal(plugin.upstream, "https://github.com/totec448-spec/chat-on-steroids");
  assert.equal(plugin.reuse, "on_demand");
  assert.match(plugin.policy, /not installed or ready/i);
  assert.match(plugin.policy, /low-privilege workstation/i);
});
