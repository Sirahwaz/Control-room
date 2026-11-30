import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const includes = (source, fragment, message = fragment) =>
  assert.ok(source.includes(fragment), `Expected source to include: ${message}`);

test("GeckoView is a separate native engine and preserves the WebView activity", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  const browser = read("../mobile/factory/native/midad-browser/BrowserActivity.java");
  includes(activity, "extends Activity");
  includes(activity, "org.mozilla.geckoview.GeckoView");
  includes(activity, "GeckoRuntime.create");
  includes(activity, "extensionsProcessEnabled(true)");
  includes(activity, "safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)");
  includes(activity, "globalPrivacyControlEnabled(true)");
  includes(activity, "setContentDelegate(new GeckoSession.ContentDelegate() {})");
  includes(activity, "setProgressDelegate");
  includes(activity, "GECKOVIEW_PAGE_LOADED");
  includes(activity, "GeckoView engine unavailable");
  includes(activity, "finish()");
  includes(browser, "GeckoBrowserActivity");
  includes(browser, "فتح محرك Firefox");
});

test("Firefox add-on installation is restricted to HTTPS AMO XPI package URLs", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  includes(activity, "addons.mozilla.org");
  includes(activity, '"https"');
  includes(activity, '"/firefox/downloads/"');
  includes(activity, 'endsWith(".xpi")');
  includes(activity, "INSTALLATION_METHOD_MANAGER");
  includes(activity, "extensions.install");
});

test("GeckoView install and permission changes require explicit human approval", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  includes(activity, "setPromptDelegate");
  includes(activity, "onInstallPromptRequest");
  includes(activity, "PermissionPromptResponse");
  includes(activity, "setPositiveButton");
  includes(activity, "setNegativeButton");
  includes(activity, "onOptionalPrompt");
  includes(activity, "onUpdatePrompt");
  includes(activity, "error.getClass().getSimpleName()");
  assert.equal(activity.includes("error.getMessage()"), false);
});

test("GeckoView navigation blocks non-web schemes and leaves TLS validation to Gecko", () => {
  const activity = read("../mobile/factory/native/midad-browser/GeckoBrowserActivity.java");
  includes(activity, "onLoadRequest");
  includes(activity, "AllowOrDeny.DENY");
  includes(activity, '"https"');
  includes(activity, '"http"');
  includes(activity, '"moz-extension"');
  assert.equal(activity.includes("proceed()"), false);
});

test("Android emulator smoke verifies GeckoView navigation and reports DNS skips honestly", () => {
  const smoke = read("../mobile/factory/native/midad-browser/runtime-smoke.sh");
  includes(smoke, "GeckoBrowserActivity");
  includes(smoke, "GECKOVIEW_PAGE_LOADED:example.com");
  includes(smoke, "GECKOVIEW_PAGE_FAILED:example.com");
  includes(smoke, "ONLINE_MAIN_FRAME_ERROR:example.com:-2");
  includes(smoke, "MIDAD_BROWSER_ANDROID_SMOKE_PARTIAL_PASSED");
});

test("Android preparation pins GeckoView, configures Mozilla Maven, and keeps API floor explicit", () => {
  const prepare = read("../mobile/factory/native/midad-browser/prepare_android.py");
  includes(prepare, "maven.mozilla.org/maven2");
  includes(prepare, "geckoview-stable");
  includes(prepare, "163.0.20261129091950");
  includes(prepare, "minSdkVersion");
  includes(prepare, "compileSdkVersion");
  includes(prepare, "JavaVersion.VERSION_17");
  includes(prepare, "windowSoftInputMode");
  includes(prepare, "GeckoBrowserActivity");
  includes(prepare, '".BrowserActivity", ".GeckoBrowserActivity"');
});
