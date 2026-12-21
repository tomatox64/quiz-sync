import type {
  GitLabConfig,
  SyncProgressPayload,
  UserPreferences,
} from '../types';

const PROGRESS_KEY = 'quiz_sync_progress_v1';
const GITLAB_CFG_KEY = 'quiz_sync_remote_cfg_v1';
const DEVICE_ID_KEY = 'quiz_sync_device_id_v1';

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev_local';
  }
}

export function createDefaultPrefs(): UserPreferences {
  return {
    shuffleOptions: true, // Default ON: prevents memorizing "23 consecutive A's"!
    shuffleQuestions: false,
    strictMulti: true, // Default ON: partial/extra multi-choice gets 0 points
    autoNextOnCorrect: false,
    wrongRemoveStreak: 2,
    theme: 'light',
    dailyGoal: 60,
    updatedAt: 0,
  };
}

export function createEmptyProgress(): SyncProgressPayload {
  return {
    schemaVersion: 1,
    updatedAt: 0,
    deviceId: getDeviceId(),
    questions: {},
    subjective: {},
    examHistory: [],
    dailyLog: {},
    prefs: createDefaultPrefs(),
  };
}

export function loadLocalProgress(): SyncProgressPayload {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<SyncProgressPayload>;
    return {
      schemaVersion: 1,
      updatedAt: Number(parsed.updatedAt ?? 0),
      deviceId: parsed.deviceId || getDeviceId(),
      questions: parsed.questions && typeof parsed.questions === 'object' ? parsed.questions : {},
      subjective: parsed.subjective && typeof parsed.subjective === 'object' ? parsed.subjective : {},
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      dailyLog: parsed.dailyLog && typeof parsed.dailyLog === 'object' ? parsed.dailyLog : {},
      prefs: {
        ...createDefaultPrefs(),
        ...(parsed.prefs ?? {}),
      },
      lastPractice: parsed.lastPractice,
      practiceCursors:
        parsed.practiceCursors && typeof parsed.practiceCursors === 'object'
          ? parsed.practiceCursors
          : {},
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveLocalProgress(progress: SyncProgressPayload): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createDefaultGitLabConfig(): GitLabConfig {
  return {
    enabled: false,
    provider: 'gitee',
    baseUrl: 'https://gitee.com', // Gitee (long-term free private repo, fast in China!)
    projectPath: '',
    branch: 'master',
    filePath: 'progress.json',
    token: '',
    autoSync: true,
    syncBatchSize: 10,
    syncDebounceSec: 60,
  };
}

export function loadGitLabConfig(): GitLabConfig {
  try {
    const raw = localStorage.getItem(GITLAB_CFG_KEY);
    if (!raw) return createDefaultGitLabConfig();
    return { ...createDefaultGitLabConfig(), ...JSON.parse(raw) };
  } catch {
    return createDefaultGitLabConfig();
  }
}

export function saveGitLabConfig(cfg: GitLabConfig): void {
  try {
    localStorage.setItem(GITLAB_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}
