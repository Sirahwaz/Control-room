import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("packaged MIDAD home exposes an explicit offline-ready marker", () => {
  const home = read("mobile/web/midad-browser-mesh.html");
  assert.ok(home.includes('<body data-midad-local-home="ready">'));
});

test("MIDAD Browser home is served from packaged APK assets, not the network", () => {
  const activity = read("mobile/factory/native/midad-browser/BrowserActivity.java");

  assert.match(activity, /https:\/\/appassets\.androidplatform\.net\/assets\/public\/index\.html/);
  assert.match(activity, /WebViewAssetLoader/);
  assert.ok(activity.includes("isMidadLocalAssetUrl(Uri uri)"));
  assert.ok(activity.includes("data-midad-local-home"));
  assert.ok(activity.includes("LOCAL_HOME_MARKER_MISSING"));
  assert.ok(activity.includes("document.body.getAttribute('data-midad-local-home') === 'ready'"));
  assert.ok(activity.includes('"appassets.androidplatform.net"'));

  assert.ok(activity.includes("isMidadHomeUrl(Uri uri)"));
  assert.ok(activity.includes("error.getErrorCode() != WebViewClient.ERROR_HOST_LOOKUP"));
  assert.ok(activity.includes("!isMidadLocalAssetUrl(finishedUri)"));
  assert.match(activity, /new WebViewAssetLoader\.AssetsPathHandler\(this\)/);
  assert.match(activity, /assetLoader\.shouldInterceptRequest\(request\.getUrl\(\)\)/);
  assert.match(activity, /settings\.setAllowFileAccess\(false\)/);
  assert.match(activity, /settings\.setAllowContentAccess\(false\)/);
});

test("Android preparation installs the stable AndroidX WebKit asset-loader dependency idempotently", () => {
  const prepare = read("mobile/factory/native/midad-browser/prepare_android.py");

  assert.match(prepare, /androidx\.webkit:webkit:1\.18\.0/);
  assert.ok(prepare.includes("if not re.search(r\"androidx\\.webkit:webkit:\", gradle_text)"));
  assert.ok(prepare.includes("dependency_block = re.search"));
  assert.ok(prepare.includes("dependencies"));
});

test("Android runtime smoke proves the packaged home loads with Wi-Fi and mobile data disabled", () => {
  const activity = read("mobile/factory/native/midad-browser/BrowserActivity.java");
  const smoke = read("mobile/factory/native/midad-browser/runtime-smoke.sh");

  assert.match(activity, /LOCAL_HOME_LOADED/);
  assert.match(smoke, /svc wifi disable/);
  assert.match(smoke, /svc data disable/);
  assert.match(smoke, /LOCAL_HOME_LOADED/);
  assert.match(smoke, /offline-home.*diagnostic|diagnostic.*offline-home/i);
  assert.match(smoke, /svc wifi enable/);
  assert.match(smoke, /svc data enable/);
  assert.ok(activity.includes("ONLINE_PAGE_LOADED:"));
  assert.ok(activity.includes("ONLINE_MAIN_FRAME_ERROR:"));
  assert.ok(smoke.includes("ONLINE_PAGE_LOADED:example.com"));
  assert.ok(smoke.includes("MIDAD_BROWSER_ONLINE_PAGE_PASSED"));
});

test("the Browser APK workflow packages the manifest-selected Mesh page and declared local assets", () => {
  const workflow = read(".github/workflows/midad-browser-android.yml");
  const manifest = JSON.parse(read("mobile/factory/products/midad-browser.json"));
  const html = read("mobile/web/midad-browser-mesh.html");
  const css = read("mobile/web/midad-browser-mesh.css");
  const js = read("mobile/web/midad-browser-mesh.js");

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
  assert.ok(workflow.includes(`WEB_ENTRY="$(jq -r '.web_entry' mobile/factory/runtime-product.json)"`));
  assert.ok(workflow.includes("cp \"$WEB_ENTRY\" mobile/www/index.html"));
  assert.ok(workflow.includes("jq -r '.web_assets[]' mobile/factory/runtime-product.json"));
  assert.ok(workflow.includes('cp "$asset" mobile/www/'));
  assert.match(html, /href="\.\/midad-browser-mesh\.css/);
  assert.match(html, /src="\.\/midad-browser-mesh\.js/);
  assert.ok(css.length > 5000 && js.length > 5000);
});

test("the Browser APK artifact is uploaded even when emulator verification fails after signing", () => {
  const workflow = read(".github/workflows/midad-browser-android.yml");
  const start = workflow.indexOf("- name: Upload Browser APK and reports");
  const end = workflow.indexOf("\n      - name:", start + 1);

  assert.ok(start >= 0, "Browser APK upload step must exist");
  const uploadStep = workflow.slice(start, end >= 0 ? end : undefined);
  assert.ok(uploadStep.includes("if: always()"));
  assert.ok(uploadStep.includes("if-no-files-found: ignore"));
});

test("offline smoke fails closed unless Wi-Fi and mobile data are disabled", () => {
  const smoke = read("mobile/factory/native/midad-browser/runtime-smoke.sh");

  assert.ok(smoke.includes('trap restore_network EXIT'));
  assert.ok(smoke.includes('adb shell svc wifi disable >/dev/null 2>&1 || fail "offline-wifi"'));
  assert.ok(smoke.includes('adb shell svc data disable >/dev/null 2>&1 || fail "offline-data"'));
});
