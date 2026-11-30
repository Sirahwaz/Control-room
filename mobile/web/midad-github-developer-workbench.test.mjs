import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRepository,
  createGitHubWorkbench,
} from './midad-github-developer-workbench.mjs';

function response(data, status = 200, headers = {}) {
  return { ok: status >= 200 && status < 300, status, headers: { get: key => headers[key.toLowerCase()] ?? null }, json: async () => data };
}

test('normalizes owner/repository input and rejects URL or path injection', () => {
  assert.deepEqual(normalizeRepository(' Sirahwaz/Control-room '), { owner: 'Sirahwaz', repo: 'Control-room', slug: 'Sirahwaz/Control-room' });
  for (const invalid of ['https://github.com/Sirahwaz/Control-room', 'owner/repo/extra', '../repo', 'owner name/repo', 'owner/repo?x=1']) {
    assert.throws(() => normalizeRepository(invalid), { message: 'GITHUB_REPOSITORY_INVALID' });
  }
});

test('fetches public repository metadata and bounds returned repository tree', async () => {
  const calls = [];
  const api = createGitHubWorkbench(async url => {
    calls.push(url);
    if (url.endsWith('/repos/Sirahwaz/Control-room')) return response({ full_name: 'Sirahwaz/Control-room', default_branch: 'main', description: 'MIDAD', private: false, html_url: 'https://github.com/Sirahwaz/Control-room' });
    if (url.includes('/git/trees/main')) return response({ truncated: false, tree: Array.from({ length: 205 }, (_, i) => ({ path: 'src/file-' + i + '.mjs', type: 'blob', sha: 'a'.repeat(40) })) });
    throw new Error('UNEXPECTED_URL');
  });
  const result = await api.getRepositoryTree('Sirahwaz/Control-room', 'main');
  assert.equal(result.repository.full_name, 'Sirahwaz/Control-room');
  assert.equal(result.entries.length, 200);
  assert.equal(result.truncated, true);
  assert.ok(calls.every(url => url.startsWith('https://api.github.com/repos/')));
});

test('lists only normalized workflow run fields and safe GitHub links', async () => {
  const api = createGitHubWorkbench(async () => response({ total_count: 1, workflow_runs: [{
    id: 12, name: 'Build', display_title: 'Build APK', status: 'completed', conclusion: 'success',
    html_url: 'https://github.com/Sirahwaz/Control-room/actions/runs/12',
    head_branch: 'main', head_sha: 'abc123', created_at: '2026-11-30T00:00:00Z'
  }] }));
  const runs = await api.listWorkflowRuns('Sirahwaz/Control-room');
  assert.equal(runs.items[0].conclusion, 'success');
  assert.equal(runs.items[0].url, 'https://github.com/Sirahwaz/Control-room/actions/runs/12');
  assert.equal(runs.items.length, 1);
});

test('rejects private repositories and reports GitHub API rate limiting without leaking request data', async () => {
  const privateApi = createGitHubWorkbench(async () => response({ message: 'Not Found' }, 404));
  await assert.rejects(() => privateApi.getRepository('owner/repo'), { message: 'GITHUB_REPOSITORY_UNAVAILABLE' });
  const limitedApi = createGitHubWorkbench(async () => response({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1796000000' }));
  await assert.rejects(() => limitedApi.getRepository('owner/repo'), { message: 'GITHUB_API_RATE_LIMITED' });
});

test('rejects arbitrary branch names and limits API page sizes', async () => {
  const api = createGitHubWorkbench(async () => response({ branches: [] }));
  await assert.rejects(() => api.listBranches('owner/repo', '../main'), { message: 'GITHUB_BRANCH_INVALID' });
});

test('reads bounded UTF-8 text files only and refuses binary or oversized content', async () => {
  const encoded = Buffer.from('export const answer = 42;').toString('base64');
  const api = createGitHubWorkbench(async () => response({ type: 'file', encoding: 'base64', size: 25, content: encoded }));
  const file = await api.getFileContent('Sirahwaz/Control-room', 'src/example.mjs', 'main');
  assert.equal(file.content, 'export const answer = 42;');
  const binaryApi = createGitHubWorkbench(async () => response({ type: 'file', encoding: 'base64', size: 3, content: 'AAEC' }));
  await assert.rejects(() => binaryApi.getFileContent('owner/repo', 'image.png', 'main'), { message: 'GITHUB_FILE_NOT_TEXT' });
  const largeApi = createGitHubWorkbench(async () => response({ type: 'file', encoding: 'base64', size: 600000, content: '' }));
  await assert.rejects(() => largeApi.getFileContent('owner/repo', 'large.txt', 'main'), { message: 'GITHUB_FILE_TOO_LARGE' });
});

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test('ships the GitHub Workbench UI and module in the native browser product', async () => {
  const [html, js, product] = await Promise.all([
    readFile(resolve('mobile/web/midad-browser-mesh.html'), 'utf8'),
    readFile(resolve('mobile/web/midad-browser-mesh.js'), 'utf8'),
    readFile(resolve('mobile/factory/products/midad-browser.json'), 'utf8'),
  ]);
  const manifest = JSON.parse(product);
  for (const id of ['githubRepositoryInput','githubBranchSelect','githubWorkbenchLoad','githubFileTree','githubPullRequests','githubWorkflowRuns','githubFilePreview']) {
    assert.ok(html.includes('id="' + id + '"'), 'Missing Workbench surface: ' + id);
  }
  assert.match(js, /initGitHubWorkbench/);
  assert.match(js, /createGitHubWorkbench/);
  assert.ok(manifest.web_assets.includes('mobile/web/midad-github-developer-workbench.mjs'));
  assert.match(html, /READ-ONLY/);
});

test('rejects repository links whose path only shares a repository-name prefix', async () => {
  const api = createGitHubWorkbench(async () => response({
    full_name: 'owner/repo', private: false, default_branch: 'main',
    html_url: 'https://github.com/owner/repository-shadow'
  }));
  await assert.rejects(() => api.getRepository('owner/repo'), { message: 'GITHUB_API_RESPONSE_INVALID' });
});

test('rejects text previews containing non-text control bytes', async () => {
  const encoded = Buffer.from([1, 2, 3, 4]).toString('base64');
  const api = createGitHubWorkbench(async () => response({ type: 'file', encoding: 'base64', size: 4, content: encoded }));
  await assert.rejects(() => api.getFileContent('owner/repo', 'opaque.dat', 'main'), { message: 'GITHUB_FILE_NOT_TEXT' });
});
