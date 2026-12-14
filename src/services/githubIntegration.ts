/**
 * GitHub Integration Manager
 * Connects AetherNet AI to GitHub repositories via personal access tokens (PAT).
 * Supports fetching repo file trees, committing files, creating issues, and syncing.
 */

export interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  description: string;
  private: boolean;
  htmlUrl: string;
  defaultBranch: string;
}

export interface GitHubFileEntry {
  path: string;
  type: 'file' | 'dir';
  sha: string;
  size?: number;
  downloadUrl?: string;
}

class GitHubIntegrationService {
  private token: string | null = null;
  private currentRepo: string | null = null; // e.g. "owner/repo"

  constructor() {
    if (typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('aethernet_gh_token');
      this.currentRepo = localStorage.getItem('aethernet_gh_repo');
    }
  }

  getToken(): string | null {
    return this.token;
  }

  getCurrentRepo(): string | null {
    return this.currentRepo;
  }

  setToken(token: string) {
    this.token = token.trim();
    if (typeof localStorage !== 'undefined') {
      if (this.token) localStorage.setItem('aethernet_gh_token', this.token);
      else localStorage.removeItem('aethernet_gh_token');
    }
  }

  setCurrentRepo(repoFullName: string) {
    this.currentRepo = repoFullName.trim();
    if (typeof localStorage !== 'undefined') {
      if (this.currentRepo) localStorage.setItem('aethernet_gh_repo', this.currentRepo);
      else localStorage.removeItem('aethernet_gh_repo');
    }
  }

  async testConnection(token?: string): Promise<{ ok: boolean; username?: string; message?: string }> {
    const t = token !== undefined ? token.trim() : this.token;
    if (!t) return { ok: false, message: 'No GitHub token provided.' };

    try {
      const res = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${t}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });
      if (!res.ok) {
        return { ok: false, message: `GitHub API error (${res.status})` };
      }
      const data = (await res.json()) as { login?: string };
      return { ok: true, username: data.login };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
    }
  }

  async listUserRepos(): Promise<GitHubRepoItem[]> {
    if (!this.token) return [];
    try {
      const res = await fetch('https://api.github.com/user/repos?sort=updated&per_page=50', {
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });
      if (!res.ok) return [];
      const list = (await res.json()) as Array<Record<string, unknown>>;
      return list.map((r) => ({
        id: Number(r.id || 0),
        name: String(r.name || ''),
        fullName: String(r.full_name || ''),
        description: String(r.description || ''),
        private: Boolean(r.private),
        htmlUrl: String(r.html_url || ''),
        defaultBranch: String(r.default_branch || 'main'),
      }));
    } catch {
      return [];
    }
  }

  async getRepoTree(repoFullName: string, branch = 'main'): Promise<GitHubFileEntry[]> {
    if (!this.token) return [];
    try {
      const res = await fetch(
        `https://api.github.com/repos/${repoFullName}/git/trees/${branch}?recursive=1`,
        {
          headers: {
            Authorization: `Bearer ${this.token}`,
            Accept: 'application/vnd.github.v3+json',
          },
        }
      );
      if (!res.ok) return [];
      const data = (await res.json()) as { tree?: Array<Record<string, unknown>> };
      if (!Array.isArray(data.tree)) return [];
      return data.tree.map((node) => ({
        path: String(node.path || ''),
        type: node.type === 'tree' ? 'dir' : 'file',
        sha: String(node.sha || ''),
        size: typeof node.size === 'number' ? node.size : undefined,
        downloadUrl: String(node.url || ''),
      }));
    } catch {
      return [];
    }
  }

  async commitFile(params: {
    repoFullName: string;
    path: string;
    content: string;
    message: string;
    branch?: string;
  }): Promise<{ ok: boolean; commitSha?: string; error?: string }> {
    if (!this.token) return { ok: false, error: 'No GitHub token configured.' };
    const branch = params.branch || 'main';

    try {
      // 1. Get existing file sha if it exists
      let sha: string | undefined;
      const checkRes = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/contents/${params.path}?ref=${branch}`,
        {
          headers: {
            Authorization: `Bearer ${this.token}`,
            Accept: 'application/vnd.github.v3+json',
          },
        }
      );
      if (checkRes.ok) {
        const fileData = (await checkRes.json()) as { sha?: string };
        sha = fileData.sha;
      }

      // 2. Put content (base64 encoded)
      const base64Content = btoa(unescape(encodeURIComponent(params.content)));
      const putRes = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/contents/${params.path}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${this.token}`,
            Accept: 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: params.message,
            content: base64Content,
            branch,
            ...(sha ? { sha } : {}),
          }),
        }
      );

      if (!putRes.ok) {
        const errJson = (await putRes.json().catch(() => ({}))) as { message?: string };
        return { ok: false, error: errJson.message || `GitHub commit failed (${putRes.status})` };
      }

      const commitData = (await putRes.json()) as { commit?: { sha?: string } };
      return { ok: true, commitSha: commitData.commit?.sha };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network commit error' };
    }
  }

  async createIssue(params: {
    repoFullName: string;
    title: string;
    body: string;
  }): Promise<{ ok: boolean; issueUrl?: string; error?: string }> {
    if (!this.token) return { ok: false, error: 'No GitHub token configured.' };
    try {
      const res = await fetch(`https://api.github.com/repos/${params.repoFullName}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github.v3+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: params.title,
          body: params.body,
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { message?: string };
        return { ok: false, error: errJson.message || `Failed to create issue (${res.status})` };
      }
      const issueData = (await res.json()) as { html_url?: string };
      return { ok: true, issueUrl: issueData.html_url };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }
}

export const githubIntegration = new GitHubIntegrationService();
