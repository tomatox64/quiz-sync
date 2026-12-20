import React, { useState } from 'react';
import {
  Cloud,
  RefreshCw,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';
import type { GitLabConfig, SyncProgressPayload, SyncProvider, SyncState, UserPreferences } from '../types';
import { testGitLabConnection } from '../sync/gitlab';
import { formatTimeShort } from '../utils/quiz';

interface SyncViewProps {
  config: GitLabConfig;
  syncState: SyncState;
  progress: SyncProgressPayload;
  onSaveConfig: (cfg: GitLabConfig) => void;
  onManualSync: (mode: 'sync' | 'pull' | 'push') => Promise<void>;
  onImportProgress: (data: SyncProgressPayload) => void;
  onResetProgress: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
}

export const SyncView: React.FC<SyncViewProps> = ({
  config,
  syncState,
  progress,
  onSaveConfig,
  onManualSync,
  onImportProgress,
  onResetProgress,
  onUpdatePrefs,
}) => {
  const [draft, setDraft] = useState<GitLabConfig>(config);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [copiedCfg, setCopiedCfg] = useState(false);
  const [includeTokenInCopy, setIncludeTokenInCopy] = useState(false);
  const [importText, setImportText] = useState('');

  const isGitee = draft.provider === 'gitee';

  const switchProvider = (p: SyncProvider) => {
    setTestMsg(null);
    if (p === 'gitee') {
      setDraft((d) => ({
        ...d,
        provider: 'gitee',
        baseUrl: 'https://gitee.com',
        branch: d.branch === 'main' ? 'master' : d.branch || 'master',
      }));
    } else {
      setDraft((d) => ({
        ...d,
        provider: 'gitlab',
        baseUrl: d.baseUrl.includes('gitee.com') ? 'https://gitlab.com' : d.baseUrl,
        branch: d.branch === 'master' ? 'main' : d.branch || 'main',
      }));
    }
  };

  const handleSave = () => {
    onSaveConfig(draft);
    setTestMsg({ ok: true, text: '已保存配置到本地浏览器（令牌绝不会上传至仓库）。' });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestMsg(null);
    try {
      const msg = await testGitLabConnection(draft);
      setTestMsg({ ok: true, text: msg });
      onSaveConfig({ ...draft, enabled: true });
    } catch (e) {
      setTestMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz-sync-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as SyncProgressPayload;
      if (!parsed.questions || typeof parsed.questions !== 'object') {
        throw new Error('文件格式不正确，缺少 questions 字段');
      }
      onImportProgress(parsed);
      setTestMsg({ ok: true, text: '已导入并合并备份文件！' });
    } catch (err) {
      setTestMsg({ ok: false, text: err instanceof Error ? err.message : '导入失败' });
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyConfigCode = () => {
    const shareObj = {
      provider: draft.provider,
      baseUrl: draft.baseUrl,
      projectPath: draft.projectPath,
      branch: draft.branch,
      filePath: draft.filePath,
      ...(includeTokenInCopy ? { token: draft.token } : {}),
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(shareObj))));
    navigator.clipboard?.writeText(encoded);
    setCopiedCfg(true);
    window.setTimeout(() => setCopiedCfg(false), 1800);
  };

  const handleApplyConfigCode = () => {
    try {
      const decoded = decodeURIComponent(escape(atob(importText.trim())));
      const parsed = JSON.parse(decoded) as Partial<GitLabConfig>;
      const next: GitLabConfig = {
        ...draft,
        ...parsed,
        provider: parsed.provider ?? (parsed.baseUrl?.includes('gitee.com') ? 'gitee' : 'gitlab'),
        enabled: true,
      };
      setDraft(next);
      onSaveConfig(next);
      setImportText('');
      setTestMsg({ ok: true, text: '已应用配置串，请核对令牌后点击“测试连接并启用”。' });
    } catch {
      setTestMsg({ ok: false, text: '配置串格式无效，请检查是否完整复制。' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div className="section-title" style={{ margin: 0 }}>
            <Cloud size={19} color="var(--accent)" />
            云端私有仓库多端同步
          </div>
          <span
            className={`tag ${
              syncState.status === 'ok'
                ? 'tag-ok'
                : syncState.status === 'error'
                  ? 'tag-warn'
                  : ''
            }`}
          >
            {syncState.status === 'disabled' && '未启用云端同步'}
            {syncState.status === 'idle' && '就绪'}
            {syncState.status === 'syncing' && '同步中...'}
            {syncState.status === 'ok' && `已同步 · ${formatTimeShort(syncState.lastSyncedAt)}`}
            {syncState.status === 'dirty' && '本地有变更待同步'}
            {syncState.status === 'error' && '同步异常'}
          </span>
        </div>

        <div className="seg-tabs" style={{ marginBottom: 14 }}>
          <button
            className={`seg-tab ${isGitee ? 'active' : ''}`}
            onClick={() => switchProvider('gitee')}
          >
            Gitee 码云（国内推荐 · 长期免费）
          </button>
          <button
            className={`seg-tab ${!isGitee ? 'active' : ''}`}
            onClick={() => switchProvider('gitlab')}
          >
            GitLab / 极狐GitLab
          </button>
        </div>

        {!isGitee && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              className={`btn btn-sm ${draft.baseUrl.replace(/\/+$/, '') === 'https://jihulab.com' ? 'btn-primary' : ''}`}
              onClick={() => setDraft((d) => ({ ...d, baseUrl: 'https://jihulab.com' }))}
            >
              极狐GitLab
            </button>
            <button
              className={`btn btn-sm ${draft.baseUrl.replace(/\/+$/, '') === 'https://gitlab.com' ? 'btn-primary' : ''}`}
              onClick={() => setDraft((d) => ({ ...d, baseUrl: 'https://gitlab.com' }))}
            >
              GitLab.com
            </button>
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label>平台地址</label>
            <input
              className="input"
              placeholder={isGitee ? 'https://gitee.com' : 'https://gitlab.com'}
              value={draft.baseUrl}
              onChange={(e) => setDraft((d) => ({ ...d, baseUrl: e.target.value }))}
            />
            <span className="field-hint">
              {isGitee ? 'Gitee 个人私有仓库长期免费，国内手机直连快。' : '支持 gitlab.com、jihulab.com 或自建 GitLab。'}
            </span>
          </div>

          <div className="field">
            <label>{isGitee ? 'Gitee 仓库路径（用户名/仓库名）' : '私有仓库路径或数字 Project ID'}</label>
            <input
              className="input"
              placeholder={isGitee ? '例如：zhangsan/quiz-progress' : '例如：zhangsan/quiz-progress 或 12345678'}
              value={draft.projectPath}
              onChange={(e) => setDraft((d) => ({ ...d, projectPath: e.target.value }))}
            />
            <span className="field-hint">建议新建一个私有空仓库专门存放 progress.json。</span>
          </div>

          <div className="field">
            <label>分支名</label>
            <input
              className="input"
              placeholder={isGitee ? 'master' : 'main'}
              value={draft.branch}
              onChange={(e) => setDraft((d) => ({ ...d, branch: e.target.value }))}
            />
            <span className="field-hint">{isGitee ? 'Gitee 新建仓库默认分支通常为 master。' : 'GitLab 默认分支通常为 main。'}</span>
          </div>

          <div className="field">
            <label>进度文件路径</label>
            <input
              className="input"
              placeholder="progress.json"
              value={draft.filePath}
              onChange={(e) => setDraft((d) => ({ ...d, filePath: e.target.value }))}
            />
          </div>

          <div className="field field-full">
            <label>
              {isGitee ? 'Gitee 私人令牌（Access Token）' : 'GitLab Access Token'}
              <span className="muted" style={{ fontWeight: 400 }}> · 仅存当前设备 localStorage，绝不上传至仓库</span>
            </label>
            <input
              className="input"
              type="password"
              placeholder={isGitee ? '填入 Gitee 生成的私人令牌' : 'glpat-xxxxxxxxxxxxxxxxxxxx'}
              value={draft.token}
              onChange={(e) => setDraft((d) => ({ ...d, token: e.target.value }))}
            />
            <span className="field-hint">
              {isGitee
                ? <>前往 Gitee「设置 → 安全设置 → 私人令牌」生成，只需勾选 <code>projects</code> 权限。</>
                : <>前往仓库「Settings → Access Tokens」新建 Project Access Token，勾选 <code>api</code> 权限。</>}
            </span>
          </div>
        </div>

        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="field field-full">
            <label>自动同步频率（降低频率更省流量、减少仓库碎提交）</label>
            <select
              className="select"
              value={
                !draft.autoSync
                  ? 'manual'
                  : (draft.syncBatchSize ?? 10) >= 25
                    ? 'low'
                    : 'balanced'
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'manual') {
                  setDraft((d) => ({ ...d, autoSync: false }));
                } else if (v === 'low') {
                  setDraft((d) => ({ ...d, autoSync: true, syncBatchSize: 25, syncDebounceSec: 180 }));
                } else {
                  setDraft((d) => ({ ...d, autoSync: true, syncBatchSize: 10, syncDebounceSec: 60 }));
                }
              }}
            >
              <option value="balanced">均衡省流（推荐）：每 10 题或静置 60 秒自动同步</option>
              <option value="low">低频极省：每 25 题或静置 3 分钟自动同步</option>
              <option value="manual">仅手动 / 交卷时同步（切后台不自动推）</option>
            </select>
            <span className="field-hint">
              启用自动同步时，切出页面或交卷也会自动同步未传变更；切回前台至少间隔 2 分钟才拉取。所有答题仍毫秒级保存在本地。
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 12, fontSize: 13.5 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
            />
            启用云端同步
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <button className="btn btn-primary" onClick={handleSave}>保存配置</button>
          <button className="btn" onClick={handleTest} disabled={testing}>
            {testing ? <RefreshCw size={15} className="spin" /> : <ShieldCheck size={15} />}
            测试连接并启用
          </button>
          <button
            className="btn"
            disabled={!config.enabled || syncState.status === 'syncing'}
            onClick={() => onManualSync('sync')}
          >
            <RefreshCw size={15} className={syncState.status === 'syncing' ? 'spin' : ''} />
            立即拉取并合并推送
          </button>
          <button
            className="btn"
            disabled={!config.enabled || syncState.status === 'syncing'}
            onClick={() => onManualSync('pull')}
          >
            仅拉取合并
          </button>
        </div>

        {testMsg && (
          <div className={`answer-box ${testMsg.ok ? 'ok' : 'bad'}`} style={{ marginTop: 14, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            {testMsg.ok ? <CheckCircle2 size={16} style={{ marginTop: 2, flexShrink: 0 }} /> : <AlertCircle size={16} style={{ marginTop: 2, flexShrink: 0 }} />}
            <span>{testMsg.text}</span>
          </div>
        )}
        {syncState.status === 'error' && !testMsg && (
          <div className="answer-box bad" style={{ marginTop: 14 }}>{syncState.message}</div>
        )}
      </div>

      <div className="card">
        <div className="section-title">快速绑定第二台设备（如手机 / 平板）</div>
        <div className="secondary" style={{ fontSize: 13, marginBottom: 10 }}>
          在电脑端复制配置串发到手机粘贴应用即可，不必手敲仓库路径。默认<strong>不包含令牌</strong>，更安全。
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={includeTokenInCopy}
              onChange={(e) => setIncludeTokenInCopy(e.target.checked)}
            />
            复制时附带令牌（仅通过私密渠道传输）
          </label>
          <button className="btn btn-sm" onClick={handleCopyConfigCode}>
            {copiedCfg ? <><Check size={14} /> 已复制</> : <><Copy size={14} /> 复制配置串</>}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            placeholder="在此粘贴另一台设备的配置串"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <button className="btn btn-sm" disabled={!importText.trim()} onClick={handleApplyConfigCode}>
            应用
          </button>
        </div>
      </div>

      <div className="card">
        <div className="section-title">3 步开启 {isGitee ? 'Gitee 码云' : 'GitLab'} 云端同步</div>
        {isGitee ? (
          <ol style={{ margin: 0, paddingLeft: 20, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.85 }}>
            <li>在 <strong>gitee.com</strong> 新建一个 <strong>私有</strong> 仓库，例如 <code>quiz-progress</code>，并勾选<strong>使用 Readme 文件初始化这个仓库</strong>（自动生成 <code>master</code> 分支）。</li>
            <li>进入右上角头像 → <strong>设置 → 安全设置 → 私人令牌</strong> → 生成新令牌，描述随意，权限只需勾选 <code>projects</code>，复制生成的令牌。</li>
            <li>把仓库路径（<code>你的用户名/quiz-progress</code>）和令牌填入上方表单，点「测试连接并启用」。多端同时刷题会自动按每道题时间戳合并，不丢进度。</li>
          </ol>
        ) : (
          <ol style={{ margin: 0, paddingLeft: 20, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.85 }}>
            <li>在 gitlab.com 或 jihulab.com 新建一个 <strong>Private</strong> 仓库（如 <code>quiz-progress</code>），勾上初始化 README。</li>
            <li>进入仓库 → <code>Settings → Access Tokens</code> 新建 Token，角色选 <code>Maintainer</code>，勾 <code>api</code>，复制 <code>glpat-...</code>。</li>
            <li>填入仓库路径和 Token，点「测试连接并启用」即可。</li>
          </ol>
        )}
      </div>

      <div className="card">
        <div className="section-title">偏好设置与离线备份</div>
        <div className="form-grid" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>每日刷题目标</label>
            <input
              className="input"
              type="number"
              min={10}
              max={500}
              value={progress.prefs.dailyGoal}
              onChange={(e) => onUpdatePrefs({ dailyGoal: Math.max(10, Number(e.target.value) || 60) })}
            />
          </div>
          <div className="field">
            <label>错题连对几次自动移出</label>
            <input
              className="input"
              type="number"
              min={1}
              max={5}
              value={progress.prefs.wrongRemoveStreak}
              onChange={(e) => onUpdatePrefs({ wrongRemoveStreak: Math.max(1, Math.min(5, Number(e.target.value) || 2)) })}
            />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 16, fontSize: 13.5 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={progress.prefs.shuffleOptions}
              onChange={(e) => onUpdatePrefs({ shuffleOptions: e.target.checked })}
            />
            默认选项乱序
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={progress.prefs.strictMulti}
              onChange={(e) => onUpdatePrefs({ strictMulti: e.target.checked })}
            />
            严格多选计分（少选不得分）
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={progress.prefs.autoNextOnCorrect}
              onChange={(e) => onUpdatePrefs({ autoNextOnCorrect: e.target.checked })}
            />
            答对自动跳下一题
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn"
            onClick={() => onUpdatePrefs({ theme: progress.prefs.theme === 'dark' ? 'light' : 'dark' })}
          >
            {progress.prefs.theme === 'dark' ? <><Sun size={15} /> 切换浅色主题</> : <><Moon size={15} /> 切换深色主题</>}
          </button>
          <button className="btn" onClick={handleExport}>
            <Download size={15} /> 导出备份 JSON
          </button>
          <label className="btn" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> 导入备份 JSON
            <input type="file" accept=".json" hidden onChange={handleImportFile} />
          </label>
          <button
            className="btn"
            style={{ color: 'var(--err)' }}
            onClick={() => {
              if (window.confirm('确定清空本地所有做题进度与记录？建议先导出备份。')) {
                onResetProgress();
              }
            }}
          >
            <Trash2 size={15} /> 清空本地进度
          </button>
        </div>
      </div>
    </div>
  );
};
