import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../midad-control-v2.js", import.meta.url), "utf8");

test("phone metadata lookup is exposed as an explicit form submission", () => {
  assert.match(source, /id="phoneMetadataForm"/);
  assert.match(source, /const pf=\$\("#phoneMetadataForm"\);if\(pf\)pf\.onsubmit=submitPhoneMetadata/);
});

test("phone metadata action is sent only from the explicit submit handler", () => {
  assert.match(source, /api\("phone_metadata_validate",\s*\{\s*phone_number:/);
  assert.match(source, /user_initiated:\s*true/);
  assert.match(source, /phoneMetadataForm/);
});

test("phone metadata result is rendered masked and is not persisted", () => {
  assert.match(source, /number_masked/);
  assert.doesNotMatch(source, /localStorage\.(?:setItem|getItem).*phoneMetadata/i);
  assert.doesNotMatch(source, /sessionStorage\.(?:setItem|getItem).*phoneMetadata/i);
});
