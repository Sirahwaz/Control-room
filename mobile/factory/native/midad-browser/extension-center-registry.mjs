const ENGINES = Object.freeze({
  android_webview: { label: "Android WebView", extensionSupport: "unsupported", reason: "webview_no_native_webextension_host" },
  android_geckoview: { label: "Android GeckoView", extensionSupport: "firefox_compatible", reason: "requires_geckoview_runtime_and_addon_compatibility_check" },
  chromium: { label: "Chromium", extensionSupport: "chromium_mv3", reason: "requires_compatible_chromium_extension_host" },
  firefox: { label: "Firefox", extensionSupport: "firefox_webextension", reason: "requires_compatible_gecko_runtime" },
});

const STORES = Object.freeze([
  {
    id: "chrome-web-store",
    name: "Chrome Web Store",
    engine: "chromium",
    url: "https://chromewebstore.google.com/",
    packageFormat: "chromium-extension",
  },
  {
    id: "edge-addons",
    name: "Microsoft Edge Add-ons",
    engine: "chromium",
    url: "https://microsoftedge.microsoft.com/addons/",
    packageFormat: "chromium-extension",
  },
  {
    id: "firefox-addons",
    name: "Firefox Add-ons",
    engine: "firefox",
    url: "https://addons.mozilla.org/",
    packageFormat: "firefox-webextension",
  },
]);

const ALLOWED_ACTIONS = new Set(["open_store", "inspect_package", "install_on_compatible_host", "open_geckoview_manager"]);
const FORBIDDEN_PERMISSIONS = new Set([
  "cookies", "browsingData", "debugger", "nativeMessaging", "webRequest",
  "webRequestBlocking", "proxy", "privacy",
]);

export function getExtensionCatalog() {
  return {
    engines: Object.entries(ENGINES).map(([id, value]) => ({ id, ...value })),
    stores: STORES.map((store) => ({ ...store })),
    capabilities: {
      storeDiscovery: "available_as_external_store_navigation",
      packageInspection: "requires_local_package_and_manifest_validation",
      installation: "requires_matching_runtime_host_and_user_approval",
      androidWebViewInstall: "unsupported",
    },
  };
}

export function resolveExtensionCompatibility({ storeId, targetEngine, manifest }) {
  const store = STORES.find((item) => item.id === storeId);
  const engine = ENGINES[targetEngine];
  if (!store) return { ok: false, state: "BLOCKED", reason: "extension_store_unknown" };
  if (!engine) return { ok: false, state: "BLOCKED", reason: "extension_engine_unknown" };
  if (targetEngine === "android_webview") {
    return { ok: false, state: "BLOCKED", reason: "webview_no_native_webextension_host", installable: false };
  }
  if (store.engine === "chromium" && !["chromium", "android_geckoview"].includes(targetEngine)) {
    return { ok: false, state: "BLOCKED", reason: "chromium_engine_required", installable: false };
  }
  if (store.engine === "firefox" && !["firefox", "android_geckoview"].includes(targetEngine)) {
    return { ok: false, state: "BLOCKED", reason: "firefox_engine_required", installable: false };
  }
  if (targetEngine === "android_geckoview" && store.engine === "chromium") {
    return { ok: false, state: "BLOCKED", reason: "geckoview_does_not_run_chromium_extensions", installable: false };
  }
  if (manifest && typeof manifest === "object") {
    if (manifest.manifest_version !== 3 && store.engine === "chromium") {
      return { ok: false, state: "BLOCKED", reason: "chromium_mv3_required", installable: false };
    }
    const permissions = Array.isArray(manifest.permissions) ? manifest.permissions : [];
    if (permissions.some((permission) => FORBIDDEN_PERMISSIONS.has(permission))) {
      return { ok: false, state: "BLOCKED", reason: "privileged_permission_requires_manual_security_review", installable: false };
    }
  }
  return {
    ok: true,
    state: targetEngine === "android_geckoview" ? "PENDING" : "INFERRED",
    reason: targetEngine === "android_geckoview"
      ? "geckoview_addon_support_must_be_verified_on_device"
      : "matching_engine_detected_runtime_installation_not_yet_verified",
    installable: false,
    storeUrl: store.url,
    targetEngine,
  };
}

export function resolveExtensionAction(action, storeId) {
  if (!ALLOWED_ACTIONS.has(action)) return { ok: false, state: "BLOCKED", reason: "extension_action_not_allowed" };
  const store = STORES.find((item) => item.id === storeId);
  if (!store) return { ok: false, state: "BLOCKED", reason: "extension_store_unknown" };
  if (action === "open_geckoview_manager") {
    if (storeId !== "firefox-addons") return { ok: false, state: "BLOCKED", reason: "geckoview_manager_requires_firefox_addons" };
    return { ok: true, state: "AVAILABLE", action: "open_native_geckoview_extension_manager" };
  }
  if (action === "install_on_compatible_host") {
    return { ok: false, state: "PENDING", reason: "runtime_host_install_adapter_not_connected", storeUrl: store.url };
  }
  if (action === "inspect_package") {
    return { ok: true, state: "PENDING", reason: "user_must_select_local_package", storeUrl: store.url };
  }
  return { ok: true, state: "AVAILABLE", action: "open_external_store", storeUrl: store.url };
}

export const EXTENSION_ENGINE_IDS = Object.freeze(Object.keys(ENGINES));
