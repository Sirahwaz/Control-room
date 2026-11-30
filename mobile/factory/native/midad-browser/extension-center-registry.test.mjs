import test from "node:test";
import assert from "node:assert/strict";
import {
  getExtensionCatalog,
  resolveExtensionCompatibility,
  resolveExtensionAction,
} from "./extension-center-registry.mjs";

test("catalog lists official stores and truthful engine support", () => {
  const catalog = getExtensionCatalog();
  assert.deepEqual(catalog.stores.map((item) => item.id), [
    "chrome-web-store", "edge-addons", "firefox-addons",
  ]);
  assert.equal(catalog.engines.find((item) => item.id === "android_webview").extensionSupport, "unsupported");
  assert.equal(catalog.capabilities.androidWebViewInstall, "unsupported");
});

test("Chrome and Edge stores are compatible only with Chromium runtime targets", () => {
  assert.equal(resolveExtensionCompatibility({ storeId: "chrome-web-store", targetEngine: "chromium" }).ok, true);
  assert.equal(resolveExtensionCompatibility({ storeId: "edge-addons", targetEngine: "firefox" }).reason, "chromium_engine_required");
  assert.equal(resolveExtensionCompatibility({ storeId: "chrome-web-store", targetEngine: "android_geckoview" }).reason, "geckoview_does_not_run_chromium_extensions");
});

test("Firefox Add-ons require Firefox or device-verified GeckoView", () => {
  assert.equal(resolveExtensionCompatibility({ storeId: "firefox-addons", targetEngine: "chromium" }).reason, "firefox_engine_required");
  assert.equal(resolveExtensionCompatibility({ storeId: "firefox-addons", targetEngine: "android_geckoview" }).state, "PENDING");
  assert.equal(resolveExtensionCompatibility({ storeId: "firefox-addons", targetEngine: "firefox" }).ok, true);
});

test("Android WebView never reports store extensions installable", () => {
  for (const storeId of ["chrome-web-store", "edge-addons", "firefox-addons"]) {
    const result = resolveExtensionCompatibility({ storeId, targetEngine: "android_webview" });
    assert.equal(result.ok, false);
    assert.equal(result.installable, false);
    assert.equal(result.state, "BLOCKED");
  }
});

test("rejects privileged permissions and incompatible Chromium manifest versions", () => {
  assert.equal(resolveExtensionCompatibility({
    storeId: "chrome-web-store", targetEngine: "chromium",
    manifest: { manifest_version: 2, permissions: [] },
  }).reason, "chromium_mv3_required");
  assert.equal(resolveExtensionCompatibility({
    storeId: "firefox-addons", targetEngine: "firefox",
    manifest: { manifest_version: 2, permissions: ["cookies"] },
  }).reason, "privileged_permission_requires_manual_security_review");
});

test("store navigation is available but install remains pending until runtime adapter exists", () => {
  assert.equal(resolveExtensionAction("open_store", "chrome-web-store").state, "AVAILABLE");
  assert.equal(resolveExtensionAction("install_on_compatible_host", "chrome-web-store").state, "PENDING");
  assert.equal(resolveExtensionAction("install_on_compatible_host", "chrome-web-store").reason, "runtime_host_install_adapter_not_connected");
  assert.equal(resolveExtensionAction("execute_arbitrary_code", "chrome-web-store").state, "BLOCKED");
});

test("unknown stores and engines fail closed", () => {
  assert.equal(resolveExtensionCompatibility({ storeId: "unknown", targetEngine: "chromium" }).state, "BLOCKED");
  assert.equal(resolveExtensionCompatibility({ storeId: "chrome-web-store", targetEngine: "unknown" }).state, "BLOCKED");
});

test("Firefox catalog handoff opens only the native GeckoView extension manager", () => {
  assert.deepEqual(resolveExtensionAction("open_geckoview_manager", "firefox-addons"), {
    ok: true, state: "AVAILABLE", action: "open_native_geckoview_extension_manager",
  });
  assert.equal(resolveExtensionAction("open_geckoview_manager", "chrome-web-store").state, "BLOCKED");
  assert.equal(resolveExtensionAction("open_geckoview_manager", "unknown").state, "BLOCKED");
});
