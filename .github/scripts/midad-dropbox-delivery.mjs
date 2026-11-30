import { open, stat } from "node:fs/promises";
import { basename } from "node:path";

const { DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN, APK_PATH, SHA_PATH, VERSION } = process.env;
for (const [key, value] of Object.entries({ DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN, APK_PATH, SHA_PATH, VERSION })) {
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
}

async function jsonRequest(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.text();
  let parsed;
  try { parsed = body ? JSON.parse(body) : {}; } catch { parsed = { raw: body.slice(0, 500) }; }
  if (!response.ok) throw new Error(`${url} failed (${response.status}): ${JSON.stringify(parsed)}`);
  return parsed;
}

const tokenResult = await jsonRequest("https://api.dropbox.com/oauth2/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: DROPBOX_REFRESH_TOKEN,
    client_id: DROPBOX_APP_KEY,
    client_secret: DROPBOX_APP_SECRET
  })
});
const accessToken = tokenResult.access_token;
if (!accessToken) throw new Error("Dropbox OAuth did not return an access token.");

async function uploadFile(localPath, remotePath) {
  const fileStat = await stat(localPath);
  const chunkSize = 8 * 1024 * 1024;
  const handle = await open(localPath, "r");
  let sessionId;
  let offset = 0;
  try {
    while (offset < fileStat.size) {
      const length = Math.min(chunkSize, fileStat.size - offset);
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await handle.read(buffer, 0, length, offset);
      if (bytesRead !== length) throw new Error("Local file read ended unexpectedly.");
      const chunk = buffer.subarray(0, bytesRead);
      if (!sessionId) {
        const started = await jsonRequest("https://content.dropboxapi.com/2/files/upload_session/start", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Dropbox-API-Arg": JSON.stringify({ close: false }), "content-type": "application/octet-stream" },
          body: chunk
        });
        sessionId = started.session_id;
        if (offset + bytesRead === fileStat.size) {
          const finished = await jsonRequest("https://content.dropboxapi.com/2/files/upload_session/finish", {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Dropbox-API-Arg": JSON.stringify({ cursor: { session_id: sessionId, offset: bytesRead }, commit: { path: remotePath, mode: "add", autorename: false, mute: true } }), "content-type": "application/octet-stream" },
            body: Buffer.alloc(0)
          });
          console.log(`Uploaded ${remotePath}: ${finished.size} bytes`);
          return finished;
        }
      } else if (offset + bytesRead < fileStat.size) {
        await jsonRequest("https://content.dropboxapi.com/2/files/upload_session/append_v2", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Dropbox-API-Arg": JSON.stringify({ cursor: { session_id: sessionId, offset }, close: false }), "content-type": "application/octet-stream" },
          body: chunk
        });
      } else {
        const finished = await jsonRequest("https://content.dropboxapi.com/2/files/upload_session/finish", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Dropbox-API-Arg": JSON.stringify({ cursor: { session_id: sessionId, offset }, commit: { path: remotePath, mode: "add", autorename: false, mute: true } }), "content-type": "application/octet-stream" },
          body: chunk
        });
        offset += bytesRead;
        console.log(`Uploaded ${remotePath}: ${finished.size} bytes`);
        return finished;
      }
      offset += bytesRead;
    }
    throw new Error("Upload session did not finish.");
  } finally {
    await handle.close();
  }
}

const apkName = `MIDAD-Browser-Mesh-v${VERSION}-release.apk`;
const shaName = `${apkName}.sha256`;
const apkRemote = `/${apkName}`;
const shaRemote = `/${shaName}`;
const uploadedApk = await uploadFile(APK_PATH, apkRemote);
await uploadFile(SHA_PATH, shaRemote);
if (Number(uploadedApk.size) !== Number(await stat(APK_PATH).then(s => s.size))) {
  throw new Error("Dropbox-reported APK size does not match local file size.");
}

let shared;
try {
  shared = await jsonRequest("https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ path: apkRemote, settings: { requested_visibility: "public" } })
  });
} catch (error) {
  const existing = await jsonRequest("https://api.dropboxapi.com/2/sharing/list_shared_links", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ path: apkRemote, direct_only: true })
  });
  if (!existing.links?.length) throw error;
  shared = existing.links[0];
}
const directUrl = shared.url?.replace(/\?dl=0$/, "?dl=1") ?? "";
if (!directUrl) throw new Error("Dropbox upload succeeded but no share URL was returned.");
console.log(`Dropbox file: ${uploadedApk.path_display ?? apkRemote}`);
console.log(`Dropbox bytes: ${uploadedApk.size}`);
console.log(`Dropbox download: ${directUrl}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const fs = await import("node:fs/promises");
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `\n- Dropbox file: ${uploadedApk.path_display ?? apkRemote}\n- Dropbox bytes: ${uploadedApk.size}\n- [Direct APK download](${directUrl})\n`);
}
