import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("GeckoView is a separate native engine and does not replace the WebView activity", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  const browser = read("../mobile/factory/native/midad-browser/BrowserActivity.java");
  assert.match(activity, /extends Activity/);
  assert.match(activity, /org\\.mozilla\\.geckoview\\.GeckoView/);
  assert.match(activity, /GeckoRuntime\\.create/);
  assert.match(activity, /setProgressDelegate/);
  assert.match(activity, /GECKOVIEW_PAGE_LOADED/);
  assert.match(activity, /GeckoView engine unavailable/);
  assert.match(activity, /finish\(\)/);
  assert.match(browser, /GeckoBrowserActivity/);
  assert.match(browser, /فتح محرك Firefox/);
});

test("Firefox add-on installation is restricted to HTTPS AMO package URLs", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  assert.match(activity, /addons\\.mozilla\\.org/);
  assert.match(activity, /https/);
  assert.match(activity, /firefox\\/downloads\\//);
  assert.match(activity, /INSTALLATION_METHOD_MANAGER/);
  assert.match(activity, /extensions\\.install/);
});

test("GeckoView install and permission changes require an explicit human prompt", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  assert.match(activity, /setPromptDelegate/);
  assert.match(activity, /onInstallPromptRequest/);
  assert.match(activity, /PermissionPromptResponse/);
  assert.match(activity, /setPositiveButton/);
  assert.match(activity, /setNegativeButton/);
  assert.match(activity, /onOptionalPrompt/);
  assert.match(activity, /onUpdatePrompt/);
});

test("GeckoView navigation blocks non-web schemes and leaves TLS validation to Gecko", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  assert.match(activity, /onLoadRequest/);
  assert.match(activity, /AllowOrDeny\\.DENY/);
  assert.match(activity, /https/);
  assert.match(activity, /http/);
  assert.doesNotMatch(activity, /proceed\\(\\)/);
});

test("Android emulator smoke verifies GeckoView navigation and reports DNS skips honestly", () => {
  const smoke = read("../mobile/factory/native/midad-browser/runtime-smoke.sh");
  assert.match(smoke, /GeckoBrowserActivity/);
  assert.match(smoke, /GECKOVIEW_PAGE_LOADED:example\\.com/);
  assert.match(smoke, /GECKOVIEW_PAGE_FAILED:example\\.com/);
  assert.match(smoke, /ONLINE_MAIN_FRAME_ERROR:example\\.com:-2/);
  assert.match(smoke, /MIDAD_BROWSER_ANDROID_SMOKE_PARTIAL_PASSED/);
});

test("Android preparation pins GeckoView, configures Mozilla Maven, and keeps API floor explicit", () => {
  const prepare = read("../mobile/factory/native/midad-browser/prepare_android.py");
  assert.match(prepare, /maven\\.mozilla\\.org\\/maven2/);
  assert.match(prepare, /geckoview-stable/);
  assert.match(prepare, /163\\.0\\.20261129091950/);
  assert.match(prepare, /minSdkVersion/);
  assert.match(prepare, /compileSdkVersion/);
  assert.match(prepare, /GeckoBrowserActivity/);
  assert.match(prepare, /".BrowserActivity", ".GeckoBrowserActivity"/);
});
