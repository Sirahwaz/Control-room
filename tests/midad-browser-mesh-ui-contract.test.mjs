import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

test("MIDAD Browser product manifest points to the dedicated Browser Mesh home and its local assets", () => {
  const manifest = JSON.parse(read("mobile/factory/products/midad-browser.json"));
  assert.equal(manifest.product_key, "midad-browser");
  assert.equal(manifest.web_entry, "mobile/web/midad-browser-mesh.html");
  for (const asset of [
    "mobile/web/midad-browser-mesh.css",
    "mobile/web/midad-browser-mesh.js",
    "mobile/factory/native/midad-browser/browser-command-contract.mjs",
    "mobile/factory/native/midad-browser/agent-runtime.mjs",
    "mobile/factory/native/midad-browser/native-agent-bridge.mjs",
    "mobile/factory/native/midad-browser/native-agent-runtime.mjs",
    "mobile/factory/native/midad-browser/native-agent-runtime-ui.mjs",
  ]) assert.ok(manifest.web_assets.includes(asset), "Missing packaged asset: " + asset);
  assert.equal(manifest.features.local_first, true);
  assert.equal(manifest.features.server_side_secrets_only, true);
});

test("the bundled Mesh surface exposes runtime, network, vault and appearance controls without a wallet surface", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  for (const id of [
    "runtimeGrid", "networkPanel", "vaultPanel", "appearancePanel",
    "themeSelect", "accentOptions", "fontScale", "languageSelect",
    "headlineInput", "subtitleInput", "saveAppearance", "resetAppearance",
  ]) assert.ok(html.includes('id="' + id + '"'), "Missing UI control: " + id);
  assert.match(html, /MNCF/);
  assert.match(html, /Browser Run/);
  assert.match(html, /Proxy/);
  assert.match(html, /Vault/);
  assert.doesNotMatch(html, /Wallet|wallet|محفظة/i);
});

test("appearance preferences persist locally and never store provider credentials", () => {
  const js = read("mobile/web/midad-browser-mesh.js");
  assert.ok(js.includes('const STORAGE_KEY = "midad-browser-mesh-settings-v1"'));
  assert.ok(js.includes("localStorage.getItem(STORAGE_KEY)"));
  assert.ok(js.includes("localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))"));
  assert.ok(js.includes("applySettings"));
  assert.ok(js.includes("fontScale"));
  assert.ok(js.includes("accent"));
  assert.ok(js.includes("language"));
  assert.ok(js.includes("headline"));
  assert.equal(js.includes("MIDAD_LEDGER_ADMIN_KEY"), false);
  assert.equal(js.includes("MIDAD_GITHUB_APP_PRIVATE_KEY"), false);
});

test("Browser Mesh uses a refined glass-surface visual system with accessible mobile navigation", () => {
  const css = read("mobile/web/midad-browser-mesh.css");
  assert.match(css, /--surface-glass/);
  assert.match(css, /backdrop-filter:blur/);
  assert.match(css, /\.tabs\{position:sticky/);
  assert.match(css, /\.tab\.active\{background:linear-gradient/);
  assert.match(css, /\.runtime-card:hover\{transform:translateY\(-3px\)/);
  assert.match(css, /@media\(max-width:600px\)/);
  assert.match(css, /prefers-reduced-motion/);
});

test("MNCF and network modules are explicitly pending until live health checks exist", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  assert.match(html, /data-runtime-state="pending"/);
  assert.match(html, /data-service-state="pending"/);
  assert.match(html, /لا يتطلب VPS/);
  assert.match(html, /فحص Cloudflare Health وHeartbeat وعمال CPU مستقل عن Browser Run/);
});

test("the Android APK workflow builds the manifest-selected Browser home and gates it through Agentation", () => {
  const workflow = read(".github/workflows/midad-browser-android.yml");
  assert.ok(workflow.includes("uses: ./.github/workflows/agentation-e2e.yml"));
  assert.ok(workflow.includes("product_key: midad-browser"));
  assert.ok(workflow.includes("needs: agentation-ui-feedback"));
  assert.ok(workflow.includes("WEB_ENTRY="));
  assert.ok(workflow.includes(".web_assets"));
});

test("the native WebView serves the product's packaged homepage without network access", () => {
  const activity = read("mobile/factory/native/midad-browser/BrowserActivity.java");
  const smoke = read("mobile/factory/native/midad-browser/runtime-smoke.sh");
  assert.ok(activity.includes("https://appassets.androidplatform.net/assets/public/index.html"));
  assert.ok(activity.includes("WebViewAssetLoader"));
  assert.ok(smoke.includes("svc wifi disable"));
  assert.ok(smoke.includes("svc data disable"));
  assert.ok(smoke.includes("LOCAL_HOME_LOADED"));
});


test("Browser Mesh exposes authenticated interactive Browser Run and Live View controls", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  const js = read("mobile/web/midad-browser-mesh.js");
  const worker = read("mobile/factory/x/continuity-ledger/worker.mjs");
  for (const id of [
    "browserRunPanel", "browserRunConnect", "browserRunTarget",
    "browserRunAllowedHosts", "browserRunStart", "browserRunRefresh", "browserRunClose",
    "browserRunLiveViewFrame", "browserRunOpenLiveView", "browserRunStatus",
  ]) assert.ok(html.includes('id="' + id + '"'), "Missing Browser Run control: " + id);
  assert.ok(js.includes("https://midad-continuity-ledger.midadbot.workers.dev"));
  assert.match(html, /id="browserRunAccessKey"[^>]*type="password"/);
  assert.match(js, /type:\s*"authenticateBrowserRun"/);
  assert.match(js, /browserRunNativeRequest/);
  assert.doesNotMatch(js, /telegram_init_data|midad_cockpit_key|access_key:|window\.Telegram|OPEN TELEGRAM MINI APP/);
  assert.match(js, /\/v1\/browser\/ui\//);
  assert.match(worker, /midad_browser_agent_gateway/);
  assert.match(worker, /owner_scope_hash/);
  assert.match(worker, /BROWSER_USER_GATEWAY_URL/);
  for (const route of ["status", "start", "refresh", "close"]) {
    assert.ok(worker.includes("/v1/browser/ui/" + route), "Missing Worker route: " + route);
  }
  assert.match(js, /live_view_url/);
  assert.match(js, /noopener/);
  assert.doesNotMatch(js, /localStorage\.(?:setItem|getItem)\([^)]*(?:token|live.?view)/i);
  assert.match(html, /id=\"browserRunRuntimeCard\" data-browser-run-state=\"idle\"/);
});

test("Browser Mesh never ships Cloudflare or Supabase admin credentials in its browser bundle", () => {
  const js = read("mobile/web/midad-browser-mesh.js");
  for (const secretName of [
    "MIDAD_LEDGER_ADMIN_KEY", "CLOUDFLARE_API_TOKEN", "SUPABASE_SERVICE_ROLE_KEY",
    "MIDAD_GITHUB_APP_PRIVATE_KEY", "MIDAD_WAKE_INTERNAL_KEY",
  ]) assert.equal(js.includes(secretName), false, "Frontend must not contain " + secretName);
});


test("Browser Mesh authenticates through the native owner Access Key bridge without Telegram", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  const js = read("mobile/web/midad-browser-mesh.js");
  assert.match(html, /id="browserRunAccessKey"[^>]*type="password"/);
  assert.match(js, /type:\s*"authenticateBrowserRun"/);
  assert.match(js, /browserRunNativeRequest/);
  assert.doesNotMatch(js, /telegram_init_data|midad_telegram_auth|window\.Telegram|OPEN TELEGRAM MINI APP/);
  assert.doesNotMatch(js, /localStorage\.(?:setItem|getItem)\([^)]*(?:access.?key|token)/i);
});


test("Browser Run Worker binds persisted sessions to the gateway-authenticated owner scope", () => {
  const worker = read("mobile/factory/x/continuity-ledger/worker.mjs");
  assert.match(worker, /owner_scope_hash/);
  assert.match(worker, /typeof result\?\.owner_scope_hash === 'string'/);
  assert.ok(worker.includes("if (!/^[a-f0-9]{64}$/.test(ownerScopeHash))"));
  assert.match(worker, /MIDAD_BROWSER_OWNER_SCOPE_MISSING/);
  assert.match(worker, /return \{ ok: true, ownerScopeHash \}/);
  assert.doesNotMatch(worker, /sha256\(['"]midad-browser-single-owner-v1['"]\)/);
});

test("Browser Mesh exposes the Chrome, Edge and Firefox extraction and plugin gateway without claiming live connections", () => {
  const manifest = JSON.parse(read("mobile/factory/products/midad-browser.json"));
  const html = read("mobile/web/midad-browser-mesh.html");
  const js = read("mobile/web/midad-browser-mesh.js");
  const workflow = read(".github/workflows/midad-browser-android.yml");
  assert.equal(manifest.features.extension_fabric, true);
  assert.ok(manifest.surfaces.includes("multi-browser-extraction-gateway"));
  assert.match(html, /data-tab="extensions"/);
  assert.match(html, /id="panel-extensions"/);
  for (const browser of ["Google Chrome", "Microsoft Edge", "Mozilla Firefox"]) assert.ok(html.includes(browser));
  assert.match(html, /SOURCE READY · NOT CONNECTED/);
  for (const key of ["navExtensions", "extensionsTitle", "extractionSourcesTitle", "permissionBoundaryTitle"]) {
    assert.ok(js.includes(key), "Missing translation: " + key);
  }
  assert.ok(workflow.includes("extensions/package.test.mjs"));
  assert.ok(workflow.includes("extensions/build.mjs"));
  assert.ok(workflow.includes("midad-browser-$target.zip"));
});


test("Browser Agent exposes a zero-side-effect DRY_RUN planner separate from live inspection", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  const ui = read("mobile/factory/native/midad-browser/native-agent-runtime-ui.mjs");
  const runtime = read("mobile/factory/native/midad-browser/native-agent-runtime.mjs");
  const engine = read("mobile/factory/native/midad-browser/agent-runtime.mjs");
  assert.match(html, /id="nativeAgentDryRun"/);
  assert.match(ui, /createExecutionController/);
  assert.match(ui, /controller\.getMode\(\) !== "dry_run"/);
  assert.match(ui, /DRY RUN VERIFIED · 0 ACTIONS EXECUTED/);
  assert.match(runtime, /createDryRun: \(options = \{\}\) => createBrowserDryRun\(options\)/);
  assert.match(engine, /export function createBrowserDryRun/);
  assert.match(engine, /willExecute: false/);
  assert.match(engine, /status: "planned"/);
  assert.match(engine, /export function createBrowserExecutionController/);
  assert.match(html, /class="primary-btn" id="nativeAgentDryRun"[^>]*aria-pressed="true"/);
  assert.match(html, /data-execution-mode="local_native"/);
});


test("the public native runtime API exposes only the execution-gated runtime facade", () => {
  const runtime = read("mobile/factory/native/midad-browser/native-agent-runtime.mjs");
  assert.match(runtime, /return Object\.freeze\(\{\s*runtime: execution,/);
  assert.doesNotMatch(runtime, /return Object\.freeze\(\{\s*runtime,\s*bridge/);
});


test("Extension Center UI links official stores and renders engine-aware compatibility without claiming installation", () => {
  const html = read("mobile/web/midad-browser-mesh.html");
  const js = read("mobile/web/midad-browser-mesh.js");
  const css = read("mobile/web/midad-browser-mesh.css");
  const manifest = JSON.parse(read("mobile/factory/products/midad-browser.json"));
  for (const url of [
    "https://chromewebstore.google.com/",
    "https://microsoftedge.microsoft.com/addons/",
    "https://addons.mozilla.org/",
  ]) assert.ok(html.includes(url), "Missing official store link: " + url);
  for (const id of ["extensionTargetEngine", "extensionStoreSelect", "extensionCompatibilityResult", "extensionCenterState"]) {
    assert.ok(html.includes('id="' + id + '"'), "Missing Extension Center control: " + id);
  }
  assert.match(js, /initExtensionCenter/);
  assert.match(js, /resolveExtensionCompatibility/);
  assert.match(js, /COMPATIBILITY ONLY/);
  assert.match(js, /التثبيت لم يُختبر بعد/);
  assert.match(css, /\.extension-store-panel/);
  assert.ok(manifest.web_assets.includes("mobile/factory/native/midad-browser/extension-center-registry.mjs"));
});
