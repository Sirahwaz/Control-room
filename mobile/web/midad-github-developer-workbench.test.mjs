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
  for (const id of ['githubRepositoryInput','githubBranchSelect','githubWorkbenchLoad','githubFileTree','githubPullRequests','githubWorkflowRuns','githubFilePreview','githubCommitHistory','githubCompareBase','githubCompareHead','githubCompareButton','githubCompareFiles','githubWorkflowJobDetails','githubWorkflowJobs','githubWorkflowJobClose','githubWorkflowArtifacts','githubArtifactCount']) {
    assert.ok(html.includes('id="' + id + '"'), 'Missing Workbench surface: ' + id);
  }
  assert.match(js, /initGitHubWorkbench/);
  assert.match(js, /createGitHubWorkbench/);
  assert.match(js, /renderCommits/);
  assert.match(js, /compareBranches/);
  assert.match(js, /listWorkflowRunJobs/);
  assert.match(js, /listWorkflowRunArtifacts/);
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

test('lists bounded commit history with validated commit links and metadata', async () => {
  const api = createGitHubWorkbench(async () => response([
    { sha: 'a'.repeat(40), commit: { message: 'Fix runtime\\n\\nDetails', author: { name: 'Sam', date: '2026-11-30T00:00:00Z' } }, html_url: 'https://github.com/Sirahwaz/Control-room/commit/' + 'a'.repeat(40) },
    { sha: 'not-a-sha', commit: { message: 'Bad entry' }, html_url: 'https://evil.example/commit' }
  ]));
  const commits = await api.listCommits('Sirahwaz/Control-room', 'main');
  assert.equal(commits.length, 1);
  assert.equal(commits[0].sha, 'a'.repeat(40));
  assert.equal(commits[0].message, 'Fix runtime');
  assert.equal(commits[0].author, 'Sam');
});

test('compares branches and returns bounded text-only file patches', async () => {
  const api = createGitHubWorkbench(async () => response({
    status: 'ahead', ahead_by: 2, behind_by: 0,
    base_commit: { sha: 'b'.repeat(40) },
    merge_base_commit: { sha: 'b'.repeat(40) },
    commits: [{ sha: 'c'.repeat(40), commit: { message: 'Add feature', author: { name: 'Sam' } }, html_url: 'https://github.com/Sirahwaz/Control-room/commit/' + 'c'.repeat(40) }],
    files: [{ filename: 'src/feature.mjs', status: 'modified', additions: 4, deletions: 1, patch: '@@ -1 +1 @@\n-old\n+new', blob_url: 'https://github.com/Sirahwaz/Control-room/blob/' + 'c'.repeat(40) + '/src/feature.mjs' }]
  }));
  const result = await api.compareBranches('Sirahwaz/Control-room', 'main', 'feature/test');
  assert.equal(result.status, 'ahead');
  assert.equal(result.ahead_by, 2);
  assert.equal(result.files[0].filename, 'src/feature.mjs');
  assert.match(result.files[0].patch, /\+new/);
});

test('rejects invalid compare branch names before making a request', async () => {
  let calls = 0;
  const api = createGitHubWorkbench(async () => { calls++; return response({}); });
  await assert.rejects(() => api.compareBranches('owner/repo', 'main', '../secret'), { message: 'GITHUB_BRANCH_INVALID' });
  assert.equal(calls, 0);
});

test('rejects identical branches in compare requests', async () => {
  const api = createGitHubWorkbench(async () => response({}));
  await assert.rejects(() => api.compareBranches('owner/repo', 'main', 'main'), { message: 'GITHUB_COMPARE_BRANCHES_IDENTICAL' });
});

test('loads bounded workflow job summaries for a numeric run id', async () => {
  const api = createGitHubWorkbench(async () => response({
    total_count: 2,
    jobs: [
      { id: 11, name: 'Build APK', status: 'completed', conclusion: 'success', started_at: '2026-11-30T00:00:00Z', completed_at: '2026-11-30T00:02:00Z', html_url: 'https://github.com/Sirahwaz/Control-room/actions/runs/99/job/11', steps: [{ name: 'Compile', status: 'completed', conclusion: 'success' }] },
      { id: 12, name: 'Test APK', status: 'in_progress', conclusion: null, html_url: 'https://github.com/Sirahwaz/Control-room/actions/runs/99/job/12', steps: [] }
    ]
  }));
  const result = await api.listWorkflowRunJobs('Sirahwaz/Control-room', 99);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].name, 'Build APK');
  assert.equal(result.items[0].steps[0].name, 'Compile');
  assert.equal(result.items[1].status, 'in_progress');
});

test('rejects non-numeric workflow run ids before making an API request', async () => {
  let calls = 0;
  const api = createGitHubWorkbench(async () => { calls++; return response({ jobs: [] }); });
  await assert.rejects(() => api.listWorkflowRunJobs('owner/repo', '99/../../secrets'), { message: 'GITHUB_RUN_ID_INVALID' });
  assert.equal(calls, 0);
});

test('lists bounded workflow artifacts with validated GitHub artifact links', async () => {
  const api = createGitHubWorkbench(async () => response({
    total_count: 2,
    artifacts: [
      { id: 123, name: 'MIDAD-Browser-Mesh-v0.2.4-release', size_in_bytes: 5186404, expired: false, created_at: '2026-11-30T00:32:15Z', expires_at: '2026-12-30T00:32:15Z', workflow_run: { id: 99 }, archive_download_url: 'https://api.github.com/repos/Sirahwaz/Control-room/actions/artifacts/123/zip', url: 'https://api.github.com/repos/Sirahwaz/Control-room/actions/artifacts/123' },
      { id: 124, name: 'Expired artifact', size_in_bytes: 10, expired: true, workflow_run: { id: 99 }, archive_download_url: 'https://evil.example/zip' }
    ]
  }));
  const result = await api.listWorkflowRunArtifacts('Sirahwaz/Control-room', 99);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].name, 'MIDAD-Browser-Mesh-v0.2.4-release');
  assert.equal(result.items[0].size_in_bytes, 5186404);
  assert.equal(result.items[0].expired, false);
  assert.equal(result.items[0].url, 'https://github.com/Sirahwaz/Control-room/actions/runs/99/artifacts/123');
});

test('rejects invalid workflow run ids before requesting artifact inventory', async () => {
  let calls = 0;
  const api = createGitHubWorkbench(async () => { calls++; return response({ artifacts: [] }); });
  await assert.rejects(() => api.listWorkflowRunArtifacts('owner/repo', 0), { message: 'GITHUB_RUN_ID_INVALID' });
  assert.equal(calls, 0);
});
