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
  includes(activity, "antiTracking(ContentBlocking.AntiTracking.DEFAULT)");
  includes(activity, "cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_NON_TRACKERS)");
  includes(activity, "enhancedTrackingProtectionLevel(ContentBlocking.EtpLevel.DEFAULT)");
  includes(activity, "globalPrivacyControlEnabled(true)");
  includes(activity, "setContentDelegate(new GeckoSession.ContentDelegate() {})");
  includes(activity, "setProgressDelegate");
  includes(activity, "GECKOVIEW_PAGE_LOADED");
  includes(activity, "resource://android/assets/gecko-smoke.html");
  includes(activity, "midad.browser.gecko.smoke");
  includes(activity, "currentUrl = GECKO_SMOKE_URI");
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
  includes(activity, "isApprovedExtensionMetadata");
  includes(activity, "WebExtension.SignedStateFlags.SIGNED");
  includes(activity, "WebExtension.SignedStateFlags.PRIVILEGED");
  includes(activity, "WebExtension.BlocklistStateFlags.NOT_BLOCKED");
  includes(activity, "metadata.disabledFlags == 0");
  includes(activity, "metadata.creatorName");
  includes(activity, "metadata.version");
  includes(activity, "metadata.amoListingUrl");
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
  includes(smoke, "GECKOVIEW_OFFLINE_SMOKE_PASSED");
  includes(smoke, "GECKOVIEW_PAGE_LOADED:android/assets/gecko-smoke.html");
  includes(smoke, "GECKOVIEW_PAGE_LOADED:example.com");
  includes(smoke, "GECKOVIEW_PAGE_FAILED:example.com");
  includes(smoke, "ONLINE_MAIN_FRAME_ERROR:example.com:-2");
  includes(smoke, "MIDAD_BROWSER_ANDROID_SMOKE_PARTIAL_PASSED");
});


test("GeckoView offline fixture is a packaged inert page", () => {
  const fixture = read("../mobile/factory/native/midad-browser/gecko-smoke.html");
  includes(fixture, "GECKOVIEW_OFFLINE_SMOKE_OK");
  includes(fixture, "MIDAD GeckoView Offline Smoke");
  assert.equal(fixture.includes("<script"), false);
});

test("Android preparation pins GeckoView, configures Mozilla Maven, and keeps API floor explicit", () => {
  const prepare = read("../mobile/factory/native/midad-browser/prepare_android.py");
  includes(prepare, "maven.mozilla.org/maven2");
  includes(prepare, "ROOT_BUILD_GRADLE = ANDROID / \"build.gradle\"");
  includes(prepare, "allprojects\\s*\\{\\s*repositories\\s*\\{");
  includes(prepare, "org.mozilla.geckoview:geckoview:");
  includes(prepare, "150.0.20260511200624");
  assert.equal(prepare.includes("geckoview-stable"), false);
  includes(prepare, "minSdkVersion");
  includes(prepare, "compileSdkVersion");
  includes(prepare, "150.0.20260511200624");
  includes(prepare, "compileSdkVersion");
  includes(prepare, "JavaVersion.VERSION_17");
  includes(prepare, "windowSoftInputMode");
  includes(prepare, "GeckoBrowserActivity");
  includes(prepare, "GECKO_SMOKE_SRC");
  includes(prepare, "GECKO_SMOKE_DST");
  includes(prepare, '".BrowserActivity", ".GeckoBrowserActivity"');
});
