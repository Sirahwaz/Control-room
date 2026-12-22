import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../../.github/workflows/midad-mobile-factory.yml", import.meta.url), "utf8");

test("maps the four documented Android signing secrets without changing their names", () => {
  for (const name of [
    "MIDAD_ANDROID_KEYSTORE_BASE64",
    "MIDAD_ANDROID_KEYSTORE_PASSWORD",
    "MIDAD_ANDROID_KEY_ALIAS",
    "MIDAD_ANDROID_KEY_PASSWORD"
  ]) {
    assert.match(workflow, new RegExp(name + ":\\s*\\$\\{\\{\\s*secrets\\." + name + "\\s*\\}\\}"));
  }
});

test("copies signing secrets only into lowercase local shell variables", () => {
  assert.match(workflow, /store_password="\$MIDAD_ANDROID_KEYSTORE_PASSWORD"/);
  assert.match(workflow, /key_alias="\$MIDAD_ANDROID_KEY_ALIAS"/);
  assert.match(workflow, /key_password="\$MIDAD_ANDROID_KEY_PASSWORD"/);
});

test("non-debug release channels fail closed when persistent signing is absent", () => {
  // The signing step is channel driven: only the debug channel may generate an ephemeral key, and every
  // other channel must present all four documented secrets or the step stops before signing anything.
  // 323ed15f moved this guard from a secret-presence check to a channel check and named the missing
  // secret, so this assertion pins the guard as the workflow states it today.
  assert.match(workflow, /if \[ "\$RELEASE_CHANNEL" = "debug" \]; then/);
  assert.match(
    workflow,
    /for name in MIDAD_ANDROID_KEYSTORE_BASE64 MIDAD_ANDROID_KEYSTORE_PASSWORD MIDAD_ANDROID_KEY_ALIAS MIDAD_ANDROID_KEY_PASSWORD; do/
  );
  assert.match(workflow, /Missing required permanent signing secret: \$name/);
  assert.match(workflow, /exit 1/);
});
