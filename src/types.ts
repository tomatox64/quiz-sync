export type QuestionType = 'single' | 'multi' | 'judge';

export interface OptionItem {
  key: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  chapter: string;
  stem: string;
  options: OptionItem[];
  /** single: "A" | multi: ["A","B"] | judge: "true"|"false" */
  answer: string | string[];
  sources: string[];
  freq: number;
  examFreq: number;
  analysis?: string;
  needsReview?: boolean;
  reviewNote?: string;
}

export interface Paper {
  id: string;
  name: string;
  category: '真题' | '专项' | '机考' | '模拟' | string;
  description: string;
  durationMinutes: number;
  questionIds: string[];
}

export type SubjectiveType = 'short' | 'material' | 'critique' | 'essay';

export interface SubjectiveItem {
  id: string;
  type: SubjectiveType;
  question: string;
  answer: string;
  sources: string[];
  chapter: string;
}

export interface NotesData {
  examTips: {
    title: string;
    sections: { id: string; heading: string; points: string[] }[];
    threeGroups: { label: string; value: string }[];
    sixAnchors: { key: string; value: string }[];
    timeline: { year: string; event: string; note: string }[];
  };
  coreChapters: { title: string; items: string[] }[];
  bank80KeyPoints: { chapter: string; points: string[] }[];
}

export interface QuestionProgress {
  attempts: number;
  correct: number;
  wrong: number;
  streak: number;
  lastCorrect?: boolean;
  lastAnswer?: string | string[];
  starred?: boolean;
  inWrongBook?: boolean;
  /** Manual user mark for questionable answers */
  flagged?: boolean;
  updatedAt: number;
}

export type SubjectiveStatus = 'unknown' | 'fuzzy' | 'known';

export interface SubjectiveProgress {
  status: SubjectiveStatus;
  reviews: number;
  starred?: boolean;
  updatedAt: number;
}

export interface ExamRecord {
  id: string;
  title: string;
  paperId?: string;
  total: number;
  answered: number;
  correct: number;
  score: number;
  maxScore: number;
  strictMulti: boolean;
  durationSec: number;
  finishedAt: number;
  wrongIds: string[];
}

export interface UserPreferences {
  shuffleOptions: boolean;
  shuffleQuestions: boolean;
  strictMulti: boolean;
  autoNextOnCorrect: boolean;
  wrongRemoveStreak: number;
  theme: 'light' | 'dark';
  dailyGoal: number;
  updatedAt: number;
}

export interface PracticeCursor {
  questionId: string;
  index: number;
  updatedAt: number;
}

export interface SyncProgressPayload {
  schemaVersion: 1;
  updatedAt: number;
  deviceId: string;
  questions: Record<string, QuestionProgress>;
  subjective: Record<string, SubjectiveProgress>;
  examHistory: ExamRecord[];
  dailyLog: Record<string, number>; // "YYYY-MM-DD": answered count
  prefs: UserPreferences;
  lastPractice?: {
    questionIds?: string[];
    questionId?: string;
    index?: number;
    label?: string;
    updatedAt: number;
  };
  /** Per-session/filter resume positions keyed by label (e.g. "题库自由刷", "高频真题冲刺", chapter name) */
  practiceCursors?: Record<string, PracticeCursor>;
}

export type SyncProvider = 'gitee' | 'gitlab';

export interface GitLabConfig {
  enabled: boolean;
  provider: SyncProvider;
  baseUrl: string;      // e.g. https://gitee.com, https://jihulab.com or https://gitlab.com
  projectPath: string;  // Gitee: "owner/repo" | GitLab: numeric ID or "namespace/repo"
  branch: string;       // Gitee default: master | GitLab default: main
  filePath: string;     // e.g. progress.json
  token: string;        // Personal Access Token (stored locally ONLY!)
  autoSync: boolean;
  /** Sync once every N unsynced actions (default 10) */
  syncBatchSize?: number;
  /** Sync after idle seconds if unsynced actions exist (default 60) */
  syncDebounceSec?: number;
}

export type SyncState =
  | { status: 'disabled' }
  | { status: 'idle'; lastSyncedAt?: number; message?: string }
  | { status: 'syncing'; message?: string }
  | { status: 'ok'; lastSyncedAt: number; message?: string }
  | { status: 'dirty'; lastSyncedAt?: number; message?: string }
  | { status: 'error'; lastSyncedAt?: number; message: string };

export type AppView =
  | 'home'
  | 'practice'
  | 'exam'
  | 'wrong'
  | 'subjective'
  | 'notes'
  | 'sync';
