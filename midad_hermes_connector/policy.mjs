const TASK_STATES = new Set([
  "QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "BLOCKED", "UNKNOWN"
]);

const SECRET_PATTERNS = [
  /((?:authorization\\s*:\\s*bearer\\s+)|(?:bearer\\s+))[A-Za-z0-9._~+\\/-]{16,}=?/gi,
  /\\bsk-(?:or-)?[A-Za-z0-9_-]{20,}\\b/g,
  /\\bgh[pousr]_[A-Za-z0-9]{20,}\\b/g,
  /\\bAKIA[0-9A-Z]{16}\\b/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\\s\\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g
];

const SENSITIVE_JSON_KEY = /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|private[_-]?key|authorization|cookie|mnemonic|seed)/i;

export function normalizeHermesTask(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("invalid_task_input");
  }

  const task = typeof input.task === "string" ? input.task.trim() : "";
  if (!task) throw new Error("task_required");
  if (task.length > 4000) throw new Error("task_too_long");

  let context = input.context ?? null;
  if (context !== null) {
    if (typeof context !== "object" || Array.isArray(context)) {
      throw new Error("context_must_be_object");
    }
    const encoded = JSON.stringify(context);
    if (new TextEncoder().encode(encoded).byteLength > 12000) {
      throw new Error("context_too_large");
    }
    context = JSON.parse(encoded);
  }

  return { task, context };
}

export function assertDeviceOwnership({ authenticatedUserId, deviceOwnerId } = {}) {
  if (typeof authenticatedUserId !== "string" || !authenticatedUserId ||
      typeof deviceOwnerId !== "string" || !deviceOwnerId) {
    throw new Error("identity_required");
  }
  if (authenticatedUserId !== deviceOwnerId) {
    throw new Error("device_owner_mismatch");
  }
  return true;
}

export function normalizeTaskState(value) {
  const state = typeof value === "string" ? value.toUpperCase() : "";
  if (!TASK_STATES.has(state)) throw new Error("invalid_task_state");
  return state;
}

function redactStructuredSecrets(value, depth = 0) {
  if (depth > 12) return "[REDACTED]";
  if (Array.isArray(value)) return value.map(item => redactStructuredSecrets(item, depth + 1));
  if (!value || typeof value !== "object") return value;

  const result = {};
  for (const [key, child] of Object.entries(value)) {
    result[key] = SENSITIVE_JSON_KEY.test(key)
      ? "[REDACTED]"
      : redactStructuredSecrets(child, depth + 1);
  }
  return result;
}

export function redactHermesOutput(value, { maxChars = 8000 } = {}) {
  if (!Number.isInteger(maxChars) || maxChars < 1 || maxChars > 8000) {
    throw new Error("invalid_output_limit");
  }

  let output;
  if (typeof value === "string") {
    output = value.replace(
      /(["']?)([A-Za-z0-9_.-]*(?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|private[_-]?key|authorization|cookie|mnemonic|seed)["']?\\s*:\\s*)(["'])[^"']*\\3/gi,
      (_match, _quote, keyPart, quote) => keyPart + quote + "[REDACTED]" + quote
    );
  } else {
    output = JSON.stringify(redactStructuredSecrets(value));
  }

  for (const pattern of SECRET_PATTERNS) output = output.replace(pattern, "[REDACTED]");
  return output.slice(0, maxChars);
}
