const API_ROOT = 'https://api.github.com';
const PAGE_SIZE = 50;
const TREE_LIMIT = 200;

export function normalizeRepository(input) {
  if (typeof input !== 'string') throw new Error('GITHUB_REPOSITORY_INVALID');
  const match = input.trim().match(/^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38})?)\/([A-Za-z0-9._-]{1,100})$/);
  if (!match || match[2] === '.' || match[2] === '..' || match[2].endsWith('.git')) {
    throw new Error('GITHUB_REPOSITORY_INVALID');
  }
  return { owner: match[1], repo: match[2], slug: match[1] + '/' + match[2] };
}

function normalizeBranch(input) {
  if (typeof input !== 'string' || input.length > 128 ||
      !/^[A-Za-z0-9._/-]+$/.test(input) ||
      input.startsWith('/') || input.endsWith('/') ||
      input.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.') || part.endsWith('.lock'))) {
    throw new Error('GITHUB_BRANCH_INVALID');
  }
  return input;
}

function safeGitHubUrl(value, expectedPath) {
  try {
    const url = new URL(value);
    const pathMatches = expectedPath.endsWith('/')
      ? url.pathname.startsWith(expectedPath) && /^\d+$/.test(url.pathname.slice(expectedPath.length))
      : url.pathname === expectedPath;
    return url.protocol === 'https:' && url.hostname === 'github.com' && pathMatches ? url.href : null;
  } catch { return null; }
}

export function createGitHubWorkbench(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('GITHUB_FETCH_UNAVAILABLE');

  async function request(path) {
    const url = API_ROOT + path;
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
      });
    } catch {
      throw new Error('GITHUB_NETWORK_UNAVAILABLE');
    }
    if (response.status === 403 && response.headers?.get?.('x-ratelimit-remaining') === '0') {
      throw new Error('GITHUB_API_RATE_LIMITED');
    }
    if (response.status === 404 || response.status === 401) throw new Error('GITHUB_REPOSITORY_UNAVAILABLE');
    if (!response.ok) throw new Error('GITHUB_API_REQUEST_FAILED_' + response.status);
    try { return await response.json(); } catch { throw new Error('GITHUB_API_RESPONSE_INVALID'); }
  }

  async function getRepository(input) {
    const { owner, repo, slug } = normalizeRepository(input);
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo));
    if (data.private === true) throw new Error('GITHUB_PRIVATE_REPOSITORY_UNSUPPORTED');
    const url = safeGitHubUrl(data.html_url, '/' + slug);
    if (!url || typeof data.default_branch !== 'string') throw new Error('GITHUB_API_RESPONSE_INVALID');
    return {
      full_name: slug,
      description: typeof data.description === 'string' ? data.description : '',
      default_branch: data.default_branch,
      visibility: data.visibility || 'public',
      stars: Number.isFinite(data.stargazers_count) ? data.stargazers_count : 0,
      forks: Number.isFinite(data.forks_count) ? data.forks_count : 0,
      open_issues: Number.isFinite(data.open_issues_count) ? data.open_issues_count : 0,
      updated_at: data.updated_at || null,
      url,
    };
  }

  async function listBranches(input, selectedBranch) {
    const { owner, repo } = normalizeRepository(input);
    if (selectedBranch !== undefined) normalizeBranch(selectedBranch);
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/branches?per_page=' + PAGE_SIZE);
    if (!Array.isArray(data)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    return data.slice(0, PAGE_SIZE).map(item => ({
      name: normalizeBranch(item.name),
      sha: typeof item.commit?.sha === 'string' ? item.commit.sha : '',
      protected: item.protected === true,
    }));
  }

  async function listPullRequests(input) {
    const { owner, repo } = normalizeRepository(input);
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/pulls?state=open&per_page=20&sort=updated&direction=desc');
    if (!Array.isArray(data)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    return data.slice(0, 20).map(item => ({
      number: Number(item.number),
      title: String(item.title || '').slice(0, 240),
      state: item.draft ? 'draft' : 'open',
      branch: String(item.head?.ref || '').slice(0, 128),
      updated_at: item.updated_at || null,
      url: safeGitHubUrl(item.html_url, '/' + owner + '/' + repo + '/pull/'),
    })).filter(item => Number.isInteger(item.number) && item.url);
  }

  async function listWorkflowRuns(input) {
    const { owner, repo } = normalizeRepository(input);
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/actions/runs?per_page=20');
    if (!Array.isArray(data.workflow_runs)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    return {
      total_count: Number.isFinite(data.total_count) ? data.total_count : data.workflow_runs.length,
      items: data.workflow_runs.slice(0, 20).map(item => ({
        id: Number(item.id),
        name: String(item.name || 'Workflow').slice(0, 120),
        title: String(item.display_title || item.name || 'Workflow').slice(0, 180),
        status: String(item.status || 'unknown'),
        conclusion: item.conclusion || null,
        branch: String(item.head_branch || '').slice(0, 128),
        sha: String(item.head_sha || '').slice(0, 12),
        created_at: item.created_at || null,
        url: safeGitHubUrl(item.html_url, '/' + owner + '/' + repo + '/actions/runs/'),
      })).filter(item => Number.isSafeInteger(item.id) && item.url),
    };
  }

  async function listWorkflowRunArtifacts(input, runId) {
    const { owner, repo } = normalizeRepository(input);
    if (!Number.isSafeInteger(runId) || runId < 1) throw new Error('GITHUB_RUN_ID_INVALID');
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/actions/runs/' + runId + '/artifacts?per_page=50');
    if (!data || !Array.isArray(data.artifacts)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    const items = data.artifacts.slice(0, 50).map(artifact => {
      const id = Number(artifact.id);
      const url = Number.isSafeInteger(id) && id > 0
        ? safeGitHubUrl('https://github.com/' + owner + '/' + repo + '/actions/runs/' + runId + '/artifacts/' + id,
            '/' + owner + '/' + repo + '/actions/runs/' + runId + '/artifacts/' + id)
        : null;
      return {
        id,
        name: String(artifact.name || 'Unnamed artifact').slice(0, 180),
        size_in_bytes: Number.isSafeInteger(artifact.size_in_bytes) && artifact.size_in_bytes >= 0 ? artifact.size_in_bytes : 0,
        expired: artifact.expired === true,
        created_at: artifact.created_at || null,
        expires_at: artifact.expires_at || null,
        url,
      };
    }).filter(item => Number.isSafeInteger(item.id) && item.id > 0 && item.url && !item.expired);
    return { total_count: Number.isSafeInteger(data.total_count) ? data.total_count : items.length, items };
  }

  async function listWorkflowRunJobs(input, runId) {
    const { owner, repo } = normalizeRepository(input);
    if (!Number.isSafeInteger(runId) || runId < 1) throw new Error('GITHUB_RUN_ID_INVALID');
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/actions/runs/' + runId + '/jobs?per_page=50');
    if (!data || !Array.isArray(data.jobs)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    const items = data.jobs.slice(0, 50).map(job => ({
      id: Number(job.id),
      name: String(job.name || 'Unnamed job').slice(0, 160),
      status: ['queued', 'in_progress', 'completed', 'waiting', 'requested', 'pending'].includes(job.status) ? job.status : 'unknown',
      conclusion: typeof job.conclusion === 'string' ? job.conclusion.slice(0, 40) : null,
      started_at: job.started_at || null,
      completed_at: job.completed_at || null,
      steps: Array.isArray(job.steps) ? job.steps.slice(0, 30).map(step => ({
        name: String(step.name || 'Step').slice(0, 160),
        status: ['queued', 'in_progress', 'completed'].includes(step.status) ? step.status : 'unknown',
        conclusion: typeof step.conclusion === 'string' ? step.conclusion.slice(0, 40) : null,
      })) : [],
    })).filter(job => Number.isSafeInteger(job.id) && job.id > 0);
    return { total_count: Number.isSafeInteger(data.total_count) ? data.total_count : items.length, items };
  }

  async function listCommits(input, branch = 'main', page = 1) {
    const { owner, repo } = normalizeRepository(input);
    const selected = normalizeBranch(branch);
    if (!Number.isInteger(page) || page < 1 || page > 100) throw new Error('GITHUB_PAGE_INVALID');
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/commits?sha=' + encodeURIComponent(selected) + '&per_page=20&page=' + page);
    if (!Array.isArray(data)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    return data.slice(0, 20).map(item => {
      const sha = typeof item.sha === 'string' && /^[a-f0-9]{40}$/i.test(item.sha) ? item.sha : '';
      const url = sha ? safeGitHubUrl(item.html_url, '/' + owner + '/' + repo + '/commit/' + sha) : null;
      return {
        sha,
        short_sha: sha ? sha.slice(0, 12) : '',
        message: String(item.commit?.message || '').split('\\n')[0].slice(0, 240),
        author: String(item.commit?.author?.name || item.author?.login || 'Unknown author').slice(0, 100),
        date: item.commit?.author?.date || null,
        url,
      };
    }).filter(item => item.sha && item.url);
  }

  async function compareBranches(input, baseBranch, headBranch) {
    const { owner, repo } = normalizeRepository(input);
    const base = normalizeBranch(baseBranch);
    const head = normalizeBranch(headBranch);
    if (base === head) throw new Error('GITHUB_COMPARE_BRANCHES_IDENTICAL');
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(head));
    if (!data || !['ahead', 'behind', 'diverged', 'identical'].includes(data.status) ||
        !Number.isSafeInteger(data.ahead_by) || !Number.isSafeInteger(data.behind_by) ||
        !Array.isArray(data.files) || !Array.isArray(data.commits)) {
      throw new Error('GITHUB_API_RESPONSE_INVALID');
    }
    const commits = data.commits.slice(0, 50).map(item => {
      const sha = typeof item.sha === 'string' && /^[a-f0-9]{40}$/i.test(item.sha) ? item.sha : '';
      const url = sha ? safeGitHubUrl(item.html_url, '/' + owner + '/' + repo + '/commit/' + sha) : null;
      return { sha, short_sha: sha.slice(0, 12),
        message: String(item.commit?.message || '').split('\\n')[0].slice(0, 240),
        author: String(item.commit?.author?.name || item.author?.login || 'Unknown author').slice(0, 100),
        url };
    }).filter(item => item.sha && item.url);
    const files = data.files.slice(0, 100).map(item => {
      const filename = typeof item.filename === 'string' && item.filename.length <= 500 &&
        !item.filename.startsWith('/') && !item.filename.split('/').some(part => part === '..') ? item.filename : '';
      const patch = typeof item.patch === 'string' ? item.patch.slice(0, 65536) : '';
      const blobUrl = typeof item.blob_url === 'string' ? safeGitHubUrl(item.blob_url, '/' + owner + '/' + repo + '/blob/' + data.head_commit?.sha + '/' + filename) : null;
      return { filename, status: String(item.status || 'unknown').slice(0, 32),
        additions: Number.isSafeInteger(item.additions) ? item.additions : 0,
        deletions: Number.isSafeInteger(item.deletions) ? item.deletions : 0,
        patch, blob_url: blobUrl };
    }).filter(item => item.filename);
    return {
      status: data.status,
      ahead_by: data.ahead_by,
      behind_by: data.behind_by,
      total_commits: Number.isSafeInteger(data.total_commits) ? data.total_commits : data.commits.length,
      commits,
      files,
      truncated: data.files.length > 100 || data.commits.length > 50,
    };
  }

  async function getFileContent(input, filePath, branch = 'main') {
    const { owner, repo } = normalizeRepository(input);
    const selected = normalizeBranch(branch);
    if (typeof filePath !== 'string' || !filePath || filePath.length > 500 ||
        filePath.startsWith('/') || filePath.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('GITHUB_FILE_PATH_INVALID');
    }
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/contents/' + filePath.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(selected));
    if (data.type !== 'file' || data.encoding !== 'base64' || typeof data.content !== 'string') {
      throw new Error('GITHUB_FILE_NOT_TEXT');
    }
    if (!Number.isSafeInteger(data.size) || data.size > 512 * 1024) throw new Error('GITHUB_FILE_TOO_LARGE');
    let bytes;
    try {
      const binary = atob(data.content.replace(/\s/g, ''));
      bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (bytes.some(byte => byte === 0 || (byte < 9) || (byte > 13 && byte < 32))) throw new Error('binary');
      return { path: filePath, content, size: data.size };
    } catch { throw new Error('GITHUB_FILE_NOT_TEXT'); }
  }

  async function getRepositoryTree(input, branch = 'main') {
    const { owner, repo, slug } = normalizeRepository(input);
    const selected = normalizeBranch(branch);
    const repository = await getRepository(slug);
    const data = await request('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/git/trees/' + encodeURIComponent(selected) + '?recursive=1');
    if (!Array.isArray(data.tree)) throw new Error('GITHUB_API_RESPONSE_INVALID');
    const entries = data.tree.filter(item => item && (item.type === 'blob' || item.type === 'tree') &&
      typeof item.path === 'string').slice(0, TREE_LIMIT).map(item => ({
        path: item.path.slice(0, 500),
        type: item.type,
        sha: typeof item.sha === 'string' ? item.sha : '',
      }));
    return { repository, branch: selected, entries, truncated: data.truncated === true || data.tree.length > TREE_LIMIT };
  }

  return { getRepository, listBranches, listPullRequests, listWorkflowRuns, listWorkflowRunJobs, listWorkflowRunArtifacts, listCommits, compareBranches, getRepositoryTree, getFileContent };
}
