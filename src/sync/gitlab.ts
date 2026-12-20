import type { GitLabConfig, SyncProgressPayload } from '../types';
import { mergeProgress } from './merge';

/** UTF-8 safe Base64 encode/decode for Chinese JSON content */
function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function encodePathSegments(p: string): string {
  return p
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}

function isGitee(cfg: GitLabConfig): boolean {
  return cfg.provider === 'gitee' || /^https?:\/\/(www\.)?gitee\.com/i.test(cfg.baseUrl.trim());
}

function buildGitLabFileUrl(cfg: GitLabConfig): string {
  const base = normalizeBaseUrl(cfg.baseUrl);
  const proj = encodeURIComponent(cfg.projectPath.trim().replace(/^\/+|\/+$/g, ''));
  const file = encodeURIComponent(cfg.filePath.trim().replace(/^\/+/, ''));
  return `${base}/api/v4/projects/${proj}/repository/files/${file}`;
}

function buildGiteeFileUrl(cfg: GitLabConfig): string {
  const base = normalizeBaseUrl(cfg.baseUrl || 'https://gitee.com');
  const proj = encodePathSegments(cfg.projectPath);
  const file = encodePathSegments(cfg.filePath);
  return `${base}/api/v5/repos/${proj}/contents/${file}`;
}

export function validateConfig(cfg: GitLabConfig): string | null {
  if (!cfg.baseUrl.trim()) {
    return isGitee(cfg)
      ? '请填写 Gitee 地址（默认 https://gitee.com）'
      : '请填写 GitLab 实例地址（如 https://jihulab.com 或 https://gitlab.com）';
  }
  if (!/^https?:\/\//.test(cfg.baseUrl.trim())) return '实例地址必须以 https:// 或 http:// 开头';
  if (!cfg.projectPath.trim()) {
    return isGitee(cfg)
      ? '请填写 Gitee 仓库路径（如 用户名/quiz-progress）'
      : '请填写项目 ID 或仓库路径（如 username/quiz-progress）';
  }
  if (isGitee(cfg) && cfg.projectPath.trim().replace(/^\/+|\/+$/g, '').split('/').length < 2) {
    return 'Gitee 仓库路径格式为：用户名/仓库名（例如 zhangsan/quiz-progress）';
  }
  if (!cfg.branch.trim()) return isGitee(cfg) ? '请填写分支名（Gitee 默认为 master）' : '请填写分支名（如 main）';
  if (!cfg.filePath.trim()) return '请填写同步文件路径（如 progress.json）';
  if (!cfg.token.trim()) return isGitee(cfg) ? '请填写 Gitee 私人令牌' : '请填写 GitLab Access Token';
  return null;
}

function friendlyHttpError(status: number, bodyText: string, gitee: boolean): string {
  let detail = '';
  try {
    const j = JSON.parse(bodyText);
    detail = j.message || j.error || '';
    if (typeof detail !== 'string') detail = JSON.stringify(detail);
  } catch {
    detail = bodyText.slice(0, 120);
  }
  const name = gitee ? 'Gitee' : 'GitLab';
  if (status === 401) return `${name} 认证失败（401）：令牌无效或已过期。${detail}`;
  if (status === 403) {
    return gitee
      ? `Gitee 权限不足（403）：请确保私人令牌已勾选 projects 权限。${detail}`
      : `GitLab 权限不足（403）：请确保 Token 具备 api 权限且对该仓库有写入权限。${detail}`;
  }
  if (status === 404) return `未找到仓库或分支（404）：请核对仓库路径、分支名是否正确。${detail}`;
  if (status === 400 || status === 409 || status === 422) {
    return `写入冲突（${status}）：远程文件刚被其他设备更新。${detail}`;
  }
  return `请求失败（HTTP ${status}）：${detail}`;
}

export interface RemoteFetchResult {
  exists: boolean;
  payload: SyncProgressPayload | null;
  revision?: string; // GitLab last_commit_id or Gitee blob sha
}

export async function fetchRemoteProgress(cfg: GitLabConfig): Promise<RemoteFetchResult> {
  const err = validateConfig(cfg);
  if (err) throw new Error(err);

  const gitee = isGitee(cfg);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    if (gitee) {
      // Use query param access_token (Gitee CORS preflight does not whitelist Authorization header)
      const url = `${buildGiteeFileUrl(cfg)}?access_token=${encodeURIComponent(cfg.token.trim())}&ref=${encodeURIComponent(cfg.branch.trim())}`;
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      if (res.status === 404) {
        return { exists: false, payload: null };
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(friendlyHttpError(res.status, txt, true));
      }
      const data = await res.json();
      // Gitee returns [] when file path does not exist yet!
      if (!data || Array.isArray(data) || !data.content) {
        return { exists: false, payload: null };
      }
      const decoded = fromBase64Utf8(String(data.content));
      const payload = JSON.parse(decoded) as SyncProgressPayload;
      return {
        exists: true,
        payload,
        revision: data.sha,
      };
    }

    const url = `${buildGitLabFileUrl(cfg)}?ref=${encodeURIComponent(cfg.branch.trim())}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'PRIVATE-TOKEN': cfg.token.trim() },
      signal: controller.signal,
    });
    if (res.status === 404) {
      const txt = await res.text();
      if (/file not found/i.test(txt)) {
        return { exists: false, payload: null };
      }
      throw new Error(friendlyHttpError(res.status, txt, false));
    }
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(friendlyHttpError(res.status, txt, false));
    }
    const data = (await res.json()) as { content: string; last_commit_id?: string };
    const decoded = fromBase64Utf8(data.content);
    const payload = JSON.parse(decoded) as SyncProgressPayload;
    return {
      exists: true,
      payload,
      revision: data.last_commit_id,
    };
  } catch (e) {
    const name = gitee ? 'Gitee' : 'GitLab';
    if (e instanceof Error && e.name === 'AbortError') {
      throw new Error(`连接 ${name} 超时（15秒），请检查网络后重试`);
    }
    if (e instanceof TypeError) {
      throw new Error(`网络异常或跨域被拦截，请检查 ${name} 地址是否可直连`);
    }
    throw e;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function pushRemoteProgress(
  cfg: GitLabConfig,
  payload: SyncProgressPayload,
  exists: boolean,
  revision?: string
): Promise<void> {
  const err = validateConfig(cfg);
  if (err) throw new Error(err);

  const gitee = isGitee(cfg);
  const content = toBase64Utf8(JSON.stringify(payload, null, 2));
  const commitMsg = `sync progress (${new Date().toLocaleString('zh-CN', { hour12: false })})`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    let res: Response;
    if (gitee) {
      const body: Record<string, string> = {
        access_token: cfg.token.trim(),
        content,
        message: commitMsg,
        branch: cfg.branch.trim(),
      };
      if (exists && revision) {
        body.sha = revision;
      }
      res = await fetch(buildGiteeFileUrl(cfg), {
        method: exists ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } else {
      const body: Record<string, string> = {
        branch: cfg.branch.trim(),
        content,
        encoding: 'base64',
        commit_message: commitMsg,
      };
      if (exists && revision) {
        body.last_commit_id = revision;
      }
      res = await fetch(buildGitLabFileUrl(cfg), {
        method: exists ? 'PUT' : 'POST',
        headers: {
          'PRIVATE-TOKEN': cfg.token.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    }
    if (!res.ok) {
      const txt = await res.text();
      const errObj = new Error(friendlyHttpError(res.status, txt, gitee)) as Error & { status?: number };
      errObj.status = res.status;
      throw errObj;
    }
  } catch (e) {
    const name = gitee ? 'Gitee' : 'GitLab';
    if (e instanceof Error && e.name === 'AbortError') {
      throw new Error(`推送至 ${name} 超时（15秒），已保留本地进度`);
    }
    if (e instanceof TypeError) {
      throw new Error(`网络异常或跨域受限，已保留本地进度`);
    }
    throw e;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Safe full sync cycle: pull -> merge -> push (with 1 automatic retry if remote changed mid-flight).
 */
export async function syncWithGitLab(
  cfg: GitLabConfig,
  local: SyncProgressPayload,
  mode: 'sync' | 'pull' | 'push' = 'sync'
): Promise<{ merged: SyncProgressPayload; conflictMerged: boolean; pushed: boolean }> {
  const remote = await fetchRemoteProgress(cfg);
  const merged = remote.exists && remote.payload ? mergeProgress(local, remote.payload) : local;

  if (mode === 'pull') {
    return { merged, conflictMerged: false, pushed: false };
  }

  try {
    await pushRemoteProgress(cfg, merged, remote.exists, remote.revision);
    return { merged, conflictMerged: false, pushed: true };
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 400 || status === 409 || status === 422) {
      const fresh = await fetchRemoteProgress(cfg);
      const reMerged = fresh.exists && fresh.payload ? mergeProgress(merged, fresh.payload) : merged;
      await pushRemoteProgress(cfg, reMerged, fresh.exists, fresh.revision);
      return { merged: reMerged, conflictMerged: true, pushed: true };
    }
    throw e;
  }
}

export async function testGitLabConnection(cfg: GitLabConfig): Promise<string> {
  const err = validateConfig(cfg);
  if (err) throw new Error(err);
  const gitee = isGitee(cfg);
  if (gitee) {
    const base = normalizeBaseUrl(cfg.baseUrl || 'https://gitee.com');
    const proj = encodePathSegments(cfg.projectPath);
    const res = await fetch(`${base}/api/v5/repos/${proj}?access_token=${encodeURIComponent(cfg.token.trim())}`);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(friendlyHttpError(res.status, txt, true));
    }
    const info = (await res.json()) as { full_name: string; private: boolean; default_branch?: string };
    const fileCheck = await fetchRemoteProgress(cfg);
    return `连接成功：${info.full_name}（${info.private ? '私有' : '公开'}）· 进度文件${fileCheck.exists ? '已存在，可直接同步' : '尚未创建，首次推送将自动创建'}`;
  }

  const base = normalizeBaseUrl(cfg.baseUrl);
  const proj = encodeURIComponent(cfg.projectPath.trim().replace(/^\/+|\/+$/g, ''));
  const res = await fetch(`${base}/api/v4/projects/${proj}`, {
    headers: { 'PRIVATE-TOKEN': cfg.token.trim() },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(friendlyHttpError(res.status, txt, false));
  }
  const info = (await res.json()) as { path_with_namespace: string; visibility: string };
  const fileCheck = await fetchRemoteProgress(cfg);
  return `连接成功：${info.path_with_namespace}（${info.visibility}）· 进度文件${fileCheck.exists ? '已存在，可直接同步' : '尚未创建，首次推送将自动创建'}`;
}
