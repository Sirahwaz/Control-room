#!/usr/bin/env python3
import re
import shutil
# This helper only parses the repository's checked-in AndroidManifest.xml; no APK or external XML is accepted.
import xml.etree.ElementTree as ET  # nosemgrep: python.lang.security.use-defused-xml.use-defused-xml
from pathlib import Path

from gradle_repo_mirror import MIRROR_URL, inject_maven_central_mirror

ROOT = Path(__file__).resolve().parents[4]
ANDROID = ROOT / "mobile/android"
JAVA_SRC = Path(__file__).with_name("BrowserActivity.java")
JAVA_DST = ANDROID / "app/src/main/java/ai/midad/browser/BrowserActivity.java"
BRIDGE_SRC = Path(__file__).with_name("BrowserAgentBridge.java")
BRIDGE_DST = ANDROID / "app/src/main/java/ai/midad/browser/BrowserAgentBridge.java"
GECKO_SRC = Path(__file__).with_name("GeckoBrowserActivity.java")
GECKO_DST = ANDROID / "app/src/main/java/ai/midad/browser/GeckoBrowserActivity.java"
GECKO_SMOKE_SRC = Path(__file__).with_name("gecko-smoke.html")
GECKO_SMOKE_DST = ANDROID / "app/src/main/assets/gecko-smoke.html"
MANIFEST = ANDROID / "app/src/main/AndroidManifest.xml"
APP_GRADLE = ANDROID / "app/build.gradle"
WEBKIT_DEPENDENCY = 'implementation "androidx.webkit:webkit:1.18.0"'
GECKOVIEW_VERSION = "150.0.20260511200624"
GECKOVIEW_DEPENDENCY = f'implementation "org.mozilla.geckoview:geckoview:{GECKOVIEW_VERSION}"'
MOZILLA_MAVEN_URL = "https://maven.mozilla.org/maven2/"
ANDROID_NS = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ANDROID_NS)
A = f"{{{ANDROID_NS}}}"

if not JAVA_SRC.is_file() or not BRIDGE_SRC.is_file() or not GECKO_SRC.is_file() or not GECKO_SMOKE_SRC.is_file() or not MANIFEST.is_file():
    raise SystemExit("browser_android_sources_missing")
if not APP_GRADLE.is_file():
    raise SystemExit("android_app_gradle_missing")

gradle_text = APP_GRADLE.read_text(encoding="utf-8")
if not re.search(r"androidx\.webkit:webkit:", gradle_text):
    dependency_block = re.search(r"(?m)^\s*dependencies\s*\{", gradle_text)
    if dependency_block is None:
        raise SystemExit("android_app_dependencies_block_missing")
    gradle_text = (
        gradle_text[:dependency_block.end()] + "\n    " +
        WEBKIT_DEPENDENCY + gradle_text[dependency_block.end():]
    )
    APP_GRADLE.write_text(gradle_text, encoding="utf-8")
if not re.search(r"androidx\.webkit:webkit:", gradle_text):
    raise SystemExit("androidx_webkit_dependency_not_configured")

# GeckoView is a separate Firefox engine. Keep the existing WebView implementation
# intact, but make the browser product explicitly API 26+ and compile against SDK 36.
SETTINGS_GRADLE = ANDROID / "settings.gradle"
VARIABLES_GRADLE = ANDROID / "variables.gradle"
if not SETTINGS_GRADLE.is_file() or not VARIABLES_GRADLE.is_file():
    raise SystemExit("android_gradle_settings_or_variables_missing")

settings_text = SETTINGS_GRADLE.read_text(encoding="utf-8")
if MOZILLA_MAVEN_URL not in settings_text:
    repositories_block = re.search(
        r"(?s)(dependencyResolutionManagement\s*\{.*?repositories\s*\{)",
        settings_text,
    )
    if repositories_block is not None:
        insert_at = repositories_block.end()
        settings_text = (
            settings_text[:insert_at]
            + '\n        maven { url "https://maven.mozilla.org/maven2/" }'
            + settings_text[insert_at:]
        )
        SETTINGS_GRADLE.write_text(settings_text, encoding="utf-8")
    else:
        # Capacitor's Groovy template uses allprojects.repositories in the root build.gradle.
        ROOT_BUILD_GRADLE = ANDROID / "build.gradle"
        if not ROOT_BUILD_GRADLE.is_file():
            raise SystemExit("android_root_build_gradle_missing")
        root_build_text = ROOT_BUILD_GRADLE.read_text(encoding="utf-8")
        allprojects_repositories = re.search(
            r"(?s)(allprojects\s*\{\s*repositories\s*\{)",
            root_build_text,
        )
        if allprojects_repositories is None:
            raise SystemExit("allprojects_repositories_block_missing")
        insert_at = allprojects_repositories.end()
        root_build_text = (
            root_build_text[:insert_at]
            + '\n        maven { url "https://maven.mozilla.org/maven2/" }'
            + root_build_text[insert_at:]
        )
        ROOT_BUILD_GRADLE.write_text(root_build_text, encoding="utf-8")

variables_text = VARIABLES_GRADLE.read_text(encoding="utf-8")
for variable, value in (("minSdkVersion", 26), ("compileSdkVersion", 36)):
    pattern = re.compile(r"(?m)^(\s*" + variable + r"\s*=\s*)\d+")
    if not pattern.search(variables_text):
        raise SystemExit("android_" + variable + "_not_configured")
    variables_text = pattern.sub(lambda match: match.group(1) + str(value), variables_text, count=1)
VARIABLES_GRADLE.write_text(variables_text, encoding="utf-8")

if not re.search(r"org\.mozilla\.geckoview:geckoview:", gradle_text):
    dependency_block = re.search(r"(?m)^\s*dependencies\s*\{", gradle_text)
    if dependency_block is None:
        raise SystemExit("android_app_dependencies_block_missing")
    gradle_text = (
        gradle_text[:dependency_block.end()] + "\n    "
        + GECKOVIEW_DEPENDENCY + gradle_text[dependency_block.end():]
    )
    APP_GRADLE.write_text(gradle_text, encoding="utf-8")
if GECKOVIEW_DEPENDENCY not in gradle_text:
    raise SystemExit("geckoview_dependency_not_configured")

if (
    "sourceCompatibility JavaVersion.VERSION_17" not in gradle_text
    or "targetCompatibility JavaVersion.VERSION_17" not in gradle_text
):
    gradle_text += (
        "\n\nandroid {\n"
        "    compileOptions {\n"
        "        sourceCompatibility JavaVersion.VERSION_17\n"
        "        targetCompatibility JavaVersion.VERSION_17\n"
        "    }\n"
        "}\n"
    )
    APP_GRADLE.write_text(gradle_text, encoding="utf-8")

# GitHub-hosted runners can receive transient Maven Central 403/429 responses
# that Gradle reports as missing artifacts. Keep google() and plugin portal
# intact, but place the Google-hosted Central mirror before mavenCentral().
mirror_files = 0
mirror_repositories = 0
for gradle_file in sorted(ANDROID.rglob("*")):
    if not gradle_file.is_file() or gradle_file.suffix not in {".gradle", ".kts"}:
        continue
    source = gradle_file.read_text(encoding="utf-8")
    updated, inserted = inject_maven_central_mirror(
        source,
        kotlin_dsl=gradle_file.name.endswith(".gradle.kts"),
    )
    if updated != source:
        gradle_file.write_text(updated, encoding="utf-8")
        mirror_files += 1
    if MIRROR_URL in updated:
        mirror_repositories += updated.count(MIRROR_URL)

if mirror_repositories < 1:
    raise SystemExit("maven_central_mirror_not_configured")
print(f"MIDAD_GRADLE_CENTRAL_MIRROR_READY files={mirror_files} entries={mirror_repositories}")

JAVA_DST.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(JAVA_SRC, JAVA_DST)
shutil.copy2(BRIDGE_SRC, BRIDGE_DST)
shutil.copy2(GECKO_SRC, GECKO_DST)
GECKO_SMOKE_DST.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(GECKO_SMOKE_SRC, GECKO_SMOKE_DST)

tree = ET.parse(MANIFEST)
root = tree.getroot()
app = root.find("application")
if app is None:
    raise SystemExit("android_application_missing")

# Keystore-bound browser ciphertext cannot be restored without its device key.
app.set(A + "allowBackup", "false")

main = None
for activity in app.findall("activity"):
    if activity.get(A + "name") in (".MainActivity", "ai.midad.browser.MainActivity"):
        main = activity
        break
if main is None:
    raise SystemExit("capacitor_main_activity_missing")

# Keep MainActivity available internally but remove its launcher filter.
for filt in list(main.findall("intent-filter")):
    actions = {x.get(A + "name") for x in filt.findall("action")}
    cats = {x.get(A + "name") for x in filt.findall("category")}
    if "android.intent.action.MAIN" in actions and "android.intent.category.LAUNCHER" in cats:
        main.remove(filt)

for activity in list(app.findall("activity")):
    if activity.get(A + "name") in (".BrowserActivity", ".GeckoBrowserActivity"):
        app.remove(activity)

gecko = ET.SubElement(app, "activity", {
    A + "name": ".GeckoBrowserActivity",
    A + "label": "MIDAD Firefox Engine",
    A + "exported": "true",
    A + "configChanges": "orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode",
    A + "windowSoftInputMode": "stateUnspecified|adjustResize"
})

browser = ET.SubElement(app, "activity", {
    A + "name": ".BrowserActivity",
    A + "label": "MIDAD Browser",
    A + "exported": "true",
    A + "launchMode": "singleTask",
    A + "configChanges": "orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
})

launcher = ET.SubElement(browser, "intent-filter")
ET.SubElement(launcher, "action", {A + "name": "android.intent.action.MAIN"})
ET.SubElement(launcher, "category", {A + "name": "android.intent.category.LAUNCHER"})

view = ET.SubElement(browser, "intent-filter")
ET.SubElement(view, "action", {A + "name": "android.intent.action.VIEW"})
ET.SubElement(view, "category", {A + "name": "android.intent.category.DEFAULT"})
ET.SubElement(view, "category", {A + "name": "android.intent.category.BROWSABLE"})
ET.SubElement(view, "data", {A + "scheme": "http"})
ET.SubElement(view, "data", {A + "scheme": "https"})

# Browsers need cleartext HTTP support to handle legacy HTTP destinations.
app.set(A + "usesCleartextTraffic", "true")

permissions = {p.get(A + "name") for p in root.findall("uses-permission")}
if "android.permission.INTERNET" not in permissions:
    root.insert(0, ET.Element("uses-permission", {A + "name": "android.permission.INTERNET"}))

tree.write(MANIFEST, encoding="utf-8", xml_declaration=True)
print("MIDAD_BROWSER_ANDROID_MANIFEST_PATCHED")
print("MIDAD_BROWSER_WEBVIEW_ASSET_LOADER_READY")
print(f"MIDAD_GECKOVIEW_READY version={GECKOVIEW_VERSION} min_sdk=26 compile_sdk=36")
