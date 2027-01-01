import test from "node:test";
import assert from "node:assert/strict";
import { validateLevel4RunnerAdmission } from "../tools/midad-agent-governor/level4-runner-admission.mjs";

const digest = "a".repeat(64);
const valid = () => ({
  schema: "midad-level4-runner-admission-v1",
  runId: "synthetic-run-001",
  runnerId: "ephemeral-runner-001",
  manifest: {
    workload: "SYNTHETIC_LEVEL4",
    syntheticOnly: true,
    networkPolicy: "DENY_ALL",
    hostMounts: false,
    productionCredentials: false,
    maxCpuMillis: 30000,
    maxMemoryMb: 512,
    maxProcesses: 16,
    maxDurationSeconds: 120
  },
  infrastructureAttestation: {
    signatureVerified: true,
    issuer: "midad-runner-controller",
    policyDigest: digest,
    egressDenied: true,
    disposable: true
  },
  killSwitch: { armed: true, tested: true },
  teardown: { required: true }
});

test("accepts a fully attested synthetic isolated runner contract", () => {
  const result = validateLevel4RunnerAdmission(valid());
  assert.equal(result.ok, true);
  assert.equal(result.admitted, true);
  assert.equal(result.sideEffectsAllowed, false);
  assert.equal(result.networkEgressAllowed, false);
  assert.equal(result.runId, "synthetic-run-001");
});

test("fails closed when infrastructure signature is not verified", () => {
  const input = valid();
  input.infrastructureAttestation.signatureVerified = false;
  assert.throws(() => validateLevel4RunnerAdmission(input), /ATTESTATION_NOT_VERIFIED/);
});

test("rejects any network policy other than deny-all", () => {
  const input = valid();
  input.manifest.networkPolicy = "ALLOW_LIST";
  assert.throws(() => validateLevel4RunnerAdmission(input), /NETWORK_POLICY_NOT_DENY_ALL/);
});

test("rejects a runner whose egress denial is not attested", () => {
  const input = valid();
  input.infrastructureAttestation.egressDenied = false;
  assert.throws(() => validateLevel4RunnerAdmission(input), /EGRESS_DENIAL_NOT_ATTESTED/);
});

test("rejects non-synthetic workloads and production credentials", () => {
  const input = valid();
  input.manifest.syntheticOnly = false;
  assert.throws(() => validateLevel4RunnerAdmission(input), /SYNTHETIC_ONLY_REQUIRED/);
  const second = valid();
  second.manifest.productionCredentials = true;
  assert.throws(() => validateLevel4RunnerAdmission(second), /PRODUCTION_CREDENTIALS_FORBIDDEN/);
});

test("rejects host mounts and non-disposable runners", () => {
  const input = valid();
  input.manifest.hostMounts = true;
  assert.throws(() => validateLevel4RunnerAdmission(input), /HOST_MOUNTS_FORBIDDEN/);
  const second = valid();
  second.infrastructureAttestation.disposable = false;
  assert.throws(() => validateLevel4RunnerAdmission(second), /DISPOSABLE_RUNNER_REQUIRED/);
});

test("requires a tested armed kill switch and teardown attestation", () => {
  const input = valid();
  input.killSwitch.tested = false;
  assert.throws(() => validateLevel4RunnerAdmission(input), /KILL_SWITCH_NOT_TESTED/);
  const second = valid();
  second.teardown.required = false;
  assert.throws(() => validateLevel4RunnerAdmission(second), /TEARDOWN_ATTESTATION_REQUIRED/);
});

test("enforces bounded positive resource ceilings", () => {
  const input = valid();
  input.manifest.maxMemoryMb = 8192;
  assert.throws(() => validateLevel4RunnerAdmission(input), /RESOURCE_LIMIT_EXCEEDED/);
  const second = valid();
  second.manifest.maxDurationSeconds = 0;
  assert.throws(() => validateLevel4RunnerAdmission(second), /RESOURCE_LIMIT_INVALID/);
});

test("rejects malformed identifiers, digests and unexpected contract fields", () => {
  const input = valid();
  input.infrastructureAttestation.policyDigest = "not-a-digest";
  assert.throws(() => validateLevel4RunnerAdmission(input), /POLICY_DIGEST_INVALID/);
  const second = valid();
  second.untrustedOverride = true;
  assert.throws(() => validateLevel4RunnerAdmission(second), /UNKNOWN_ADMISSION_FIELD/);
});

test("returns a frozen, non-secret admission receipt and never enables side effects", () => {
  const result = validateLevel4RunnerAdmission(valid());
  assert.equal(Object.isFrozen(result), true);
  assert.equal(result.sideEffectsAllowed, false);
  assert.equal(result.networkEgressAllowed, false);
  assert.equal(result.teardownRequired, true);
  assert.equal(JSON.stringify(result).includes(digest), true);
});
