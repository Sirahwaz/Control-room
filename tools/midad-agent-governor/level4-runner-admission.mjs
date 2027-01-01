const TOP_LEVEL_FIELDS = new Set([
  "schema", "runId", "runnerId", "manifest", "infrastructureAttestation", "killSwitch", "teardown"
]);
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST_PATTERN = /^[a-f0-9]{64}$/i;

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireRecord(value, code) {
  if (!record(value)) throw new Error(code);
  return value;
}

function requireBoolean(value, expected, code) {
  if (value !== expected) throw new Error(code);
}

function requireBoundedInteger(value, min, max) {
  if (!Number.isInteger(value) || value < min) throw new Error("RESOURCE_LIMIT_INVALID");
  if (value > max) throw new Error("RESOURCE_LIMIT_EXCEEDED");
}

/**
 * Validate the admission envelope returned by a trusted infrastructure
 * attestation verifier. This module does not verify cryptographic signatures,
 * create a sandbox, block network traffic, or launch workloads.
 *
 * Callers must obtain infrastructureAttestation only from a trusted,
 * server-side verifier and must fail closed if that verifier is unavailable.
 */
export function validateLevel4RunnerAdmission(input) {
  const envelope = requireRecord(input, "ADMISSION_ENVELOPE_REQUIRED");
  for (const key of Object.keys(envelope)) {
    if (!TOP_LEVEL_FIELDS.has(key)) throw new Error("UNKNOWN_ADMISSION_FIELD");
  }
  if (envelope.schema !== "midad-level4-runner-admission-v1") {
    throw new Error("ADMISSION_SCHEMA_UNSUPPORTED");
  }
  if (typeof envelope.runId !== "string" || !ID_PATTERN.test(envelope.runId) ||
      typeof envelope.runnerId !== "string" || !ID_PATTERN.test(envelope.runnerId)) {
    throw new Error("ADMISSION_ID_INVALID");
  }

  const manifest = requireRecord(envelope.manifest, "RUNNER_MANIFEST_REQUIRED");
  if (manifest.workload !== "SYNTHETIC_LEVEL4") throw new Error("SYNTHETIC_WORKLOAD_REQUIRED");
  requireBoolean(manifest.syntheticOnly, true, "SYNTHETIC_ONLY_REQUIRED");
  if (manifest.networkPolicy !== "DENY_ALL") throw new Error("NETWORK_POLICY_NOT_DENY_ALL");
  requireBoolean(manifest.hostMounts, false, "HOST_MOUNTS_FORBIDDEN");
  requireBoolean(manifest.productionCredentials, false, "PRODUCTION_CREDENTIALS_FORBIDDEN");
  requireBoundedInteger(manifest.maxCpuMillis, 1, 60000);
  requireBoundedInteger(manifest.maxMemoryMb, 64, 2048);
  requireBoundedInteger(manifest.maxProcesses, 1, 32);
  requireBoundedInteger(manifest.maxDurationSeconds, 1, 300);

  const attestation = requireRecord(
    envelope.infrastructureAttestation,
    "INFRASTRUCTURE_ATTESTATION_REQUIRED"
  );
  requireBoolean(attestation.signatureVerified, true, "ATTESTATION_NOT_VERIFIED");
  if (attestation.issuer !== "midad-runner-controller") {
    throw new Error("ATTESTATION_ISSUER_UNTRUSTED");
  }
  if (typeof attestation.policyDigest !== "string" || !DIGEST_PATTERN.test(attestation.policyDigest)) {
    throw new Error("POLICY_DIGEST_INVALID");
  }
  requireBoolean(attestation.egressDenied, true, "EGRESS_DENIAL_NOT_ATTESTED");
  requireBoolean(attestation.disposable, true, "DISPOSABLE_RUNNER_REQUIRED");

  const killSwitch = requireRecord(envelope.killSwitch, "KILL_SWITCH_EVIDENCE_REQUIRED");
  requireBoolean(killSwitch.armed, true, "KILL_SWITCH_NOT_ARMED");
  requireBoolean(killSwitch.tested, true, "KILL_SWITCH_NOT_TESTED");

  const teardown = requireRecord(envelope.teardown, "TEARDOWN_EVIDENCE_REQUIRED");
  requireBoolean(teardown.required, true, "TEARDOWN_ATTESTATION_REQUIRED");

  return Object.freeze({
    ok: true,
    admitted: true,
    schema: envelope.schema,
    runId: envelope.runId,
    runnerId: envelope.runnerId,
    policyDigest: attestation.policyDigest,
    sideEffectsAllowed: false,
    networkEgressAllowed: false,
    teardownRequired: true
  });
}
