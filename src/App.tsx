import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Home,
  PenLine,
  ClipboardCheck,
  AlertCircle,
  BookOpen,
  Lightbulb,
  Cloud,
  RefreshCw,
  CheckCircle2,
  CloudOff,
  Sun,
  Moon,
  Settings,
} from 'lucide-react';
import type {
  AppView,
  ExamRecord,
  GitLabConfig,
  NotesData,
  Paper,
  Question,
  SubjectiveItem,
  SubjectiveStatus,
  SyncProgressPayload,
  SyncState,
  UserPreferences,
} from './types';
import {
  createEmptyProgress,
  loadGitLabConfig,
  loadLocalProgress,
  saveGitLabConfig,
  saveLocalProgress,
} from './storage/local';
import { mergeProgress } from './sync/merge';
import { syncWithGitLab } from './sync/gitlab';
import { formatTimeShort, getTodayKey } from './utils/quiz';
import { HomeView } from './components/HomeView';
import { PracticeView } from './components/PracticeView';
import { ExamView } from './components/ExamView';
import { WrongView } from './components/WrongView';
import { SubjectiveView } from './components/SubjectiveView';
import { NotesView } from './components/NotesView';
import { SyncView } from './components/SyncView';

const VIEW_TITLE: Record<AppView, string> = {
  home: '学习总览',
  practice: '刷题练习',
  exam: '模拟机考',
  wrong: '错题与收藏',
  subjective: '主观题背诵',
  notes: '考前速记',
  sync: '同步与设置',
};

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [subjective, setSubjective] = useState<SubjectiveItem[]>([]);
  const [notes, setNotes] = useState<NotesData | null>(null);

  const [progress, setProgress] = useState<SyncProgressPayload>(() => loadLocalProgress());
  const progressRef = useRef<SyncProgressPayload>(progress);
  progressRef.current = progress;

  const [gitlabCfg, setGitlabCfg] = useState<GitLabConfig>(() => loadGitLabConfig());
  const cfgRef = useRef<GitLabConfig>(gitlabCfg);
  cfgRef.current = gitlabCfg;

  const [syncState, setSyncState] = useState<SyncState>(() =>
    loadGitLabConfig().enabled ? { status: 'idle' } : { status: 'disabled' }
  );
  const debounceTimer = useRef<number | null>(null);
  const syncingRef = useRef(false);
  const pendingChangesRef = useRef(0);
  const lastSyncAtRef = useRef(0);

  // Practice session launch state (seeded from saved lastPractice so refresh/reopen resumes immediately!)
  const [practiceSession, setPracticeSession] = useState<{
    label: string;
    questionIds: string[] | null;
    startIndex: number;
    startQuestionId?: string;
    memorize: boolean;
    launchId: number;
  }>(() => {
    const lp = loadLocalProgress().lastPractice;
    const isSingle = lp?.questionIds && lp.questionIds.length <= 1;
    if (lp && !isSingle && (lp.questionId || (lp.index ?? 0) > 0 || lp.questionIds?.length)) {
      return {
        label: lp.label || '题库自由刷',
        questionIds: lp.label === '题库自由刷' ? null : (lp.questionIds ?? null),
        startIndex: lp.index ?? 0,
        startQuestionId: lp.questionId,
        memorize: false,
        launchId: 0,
      };
    }
    return { label: '题库自由刷', questionIds: null, startIndex: 0, memorize: false, launchId: 0 };
  });

  const [pendingPaper, setPendingPaper] = useState<Paper | null>(null);

  // Apply theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', progress.prefs.theme);
  }, [progress.prefs.theme]);

  // Load static JSON datasets (relative URL works on GitLab Pages subpaths!)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [qRes, pRes, sRes, nRes] = await Promise.all([
          fetch('./data/questions.json'),
          fetch('./data/papers.json'),
          fetch('./data/subjective.json'),
          fetch('./data/notes.json'),
        ]);
        if (!qRes.ok || !pRes.ok || !sRes.ok || !nRes.ok) {
          throw new Error('题库数据加载失败，请确认 public/data/*.json 存在');
        }
        const [qData, pData, sData, nData] = await Promise.all([
          qRes.json(),
          pRes.json(),
          sRes.json(),
          nRes.json(),
        ]);
        if (!alive) return;
        setQuestions(qData);
        setPapers(pData);
        setSubjective(sData);
        setNotes(nData);
      } catch (e) {
        if (alive) setLoadErr(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const runSync = useCallback(async (mode: 'sync' | 'pull' | 'push' = 'sync') => {
    const cfg = cfgRef.current;
    if (!cfg.enabled || !cfg.token.trim() || !cfg.projectPath.trim()) {
      setSyncState({ status: 'disabled' });
      return;
    }
    if (syncingRef.current) return;
    syncingRef.current = true;
    const syncedSnapshot = pendingChangesRef.current;
    setSyncState((prev) => ({
      status: 'syncing',
      message: mode === 'pull' ? '拉取中...' : '同步中...',
      lastSyncedAt: 'lastSyncedAt' in prev ? prev.lastSyncedAt : undefined,
    }));
    try {
      const { merged, conflictMerged } = await syncWithGitLab(cfg, progressRef.current, mode);
      progressRef.current = merged;
      saveLocalProgress(merged);
      setProgress(merged);
      const now = Date.now();
      lastSyncAtRef.current = now;
      if (mode !== 'pull') {
        pendingChangesRef.current = Math.max(0, pendingChangesRef.current - syncedSnapshot);
      }
      setSyncState({
        status: pendingChangesRef.current > 0 ? 'dirty' : 'ok',
        lastSyncedAt: now,
        message:
          pendingChangesRef.current > 0
            ? `待同步 (${pendingChangesRef.current})`
            : conflictMerged
              ? '已合并多端冲突'
              : undefined,
      });
    } catch (e) {
      setSyncState({
        status: 'error',
        message: e instanceof Error ? e.message : '同步失败',
      });
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // Auto-pull on startup (throttled on visibility resume) & flush dirty changes on leave
  useEffect(() => {
    if (gitlabCfg.enabled && gitlabCfg.autoSync && gitlabCfg.token && gitlabCfg.projectPath) {
      void runSync('pull');
    }
    const onVis = () => {
      if (!cfgRef.current.enabled || !cfgRef.current.autoSync) return;
      if (document.visibilityState === 'visible') {
        if (pendingChangesRef.current > 0) {
          void runSync('sync');
        } else if (Date.now() - lastSyncAtRef.current >= 120_000) {
          void runSync('pull');
        }
      } else if (document.visibilityState === 'hidden' && pendingChangesRef.current > 0) {
        if (debounceTimer.current) {
          window.clearTimeout(debounceTimer.current);
          debounceTimer.current = null;
        }
        void runSync('sync');
      }
    };
    const onPageHide = () => {
      if (cfgRef.current.enabled && cfgRef.current.autoSync && pendingChangesRef.current > 0) {
        if (debounceTimer.current) {
          window.clearTimeout(debounceTimer.current);
          debounceTimer.current = null;
        }
        void runSync('sync');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  const commitProgress = useCallback(
    (updater: (prev: SyncProgressPayload) => SyncProgressPayload, immediateSync = false) => {
      setProgress((prev) => {
        const next = updater(prev);
        next.updatedAt = Date.now();
        progressRef.current = next;
        saveLocalProgress(next);
        return next;
      });
      const cfg = cfgRef.current;
      if (!cfg.enabled) return;

      pendingChangesRef.current += 1;
      const pending = pendingChangesRef.current;
      const batchSize = Math.max(1, cfg.syncBatchSize ?? 10);
      const debounceMs = Math.max(10, cfg.syncDebounceSec ?? 60) * 1000;

      if (immediateSync || (cfg.autoSync && pending >= batchSize)) {
        if (debounceTimer.current) {
          window.clearTimeout(debounceTimer.current);
          debounceTimer.current = null;
        }
        void runSync('sync');
        return;
      }

      setSyncState((prev) => ({
        status: 'dirty',
        lastSyncedAt: 'lastSyncedAt' in prev ? prev.lastSyncedAt : undefined,
        message: `待同步 (${pending})`,
      }));

      if (cfg.autoSync) {
        if (debounceTimer.current) window.clearTimeout(debounceTimer.current);
        debounceTimer.current = window.setTimeout(() => {
          debounceTimer.current = null;
          if (pendingChangesRef.current > 0) {
            void runSync('sync');
          }
        }, debounceMs);
      }
    },
    [runSync]
  );

  const handleRecordAnswer = useCallback(
    (
      qid: string,
      isCorrect: boolean,
      origAnswer: string | string[],
      sessionIds: string[],
      curIndex: number,
      label: string
    ) => {
      const now = Date.now();
      const today = getTodayKey();
      commitProgress((prev) => {
        const old = prev.questions[qid] ?? { attempts: 0, correct: 0, wrong: 0, streak: 0, updatedAt: 0 };
        const streak = isCorrect ? (old.streak ?? 0) + 1 : 0;
        const removeThreshold = prev.prefs.wrongRemoveStreak ?? 2;
        const inWrongBook = isCorrect
          ? old.inWrongBook && streak < removeThreshold
          : true;
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [qid]: {
              ...old,
              attempts: old.attempts + 1,
              correct: old.correct + (isCorrect ? 1 : 0),
              wrong: old.wrong + (isCorrect ? 0 : 1),
              streak,
              lastCorrect: isCorrect,
              lastAnswer: origAnswer,
              inWrongBook,
              updatedAt: now,
            },
          },
          dailyLog: {
            ...prev.dailyLog,
            [today]: (prev.dailyLog[today] ?? 0) + 1,
          },
          lastPractice: {
            questionIds: sessionIds.length > 1 ? sessionIds.slice(0, 1500) : undefined,
            questionId: qid,
            index: curIndex,
            label,
            updatedAt: now,
          },
          practiceCursors: {
            ...(prev.practiceCursors ?? {}),
            [label]: { questionId: qid, index: curIndex, updatedAt: now },
          },
        };
      });
    },
    [commitProgress]
  );

  const handleToggleStar = useCallback(
    (qid: string) => {
      commitProgress((prev) => {
        const old = prev.questions[qid] ?? { attempts: 0, correct: 0, wrong: 0, streak: 0, updatedAt: 0 };
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [qid]: { ...old, starred: !old.starred, updatedAt: Date.now() },
          },
        };
      });
    },
    [commitProgress]
  );

  const handleToggleFlag = useCallback(
    (qid: string) => {
      commitProgress((prev) => {
        const old = prev.questions[qid] ?? { attempts: 0, correct: 0, wrong: 0, streak: 0, updatedAt: 0 };
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [qid]: { ...old, flagged: !old.flagged, updatedAt: Date.now() },
          },
        };
      });
    },
    [commitProgress]
  );

  const handleUpdatePrefs = useCallback(
    (patch: Partial<UserPreferences>) => {
      commitProgress((prev) => ({
        ...prev,
        prefs: { ...prev.prefs, ...patch, updatedAt: Date.now() },
      }));
    },
    [commitProgress]
  );

  const handleFinishExam = useCallback(
    (
      record: ExamRecord,
      perQuestion: { qid: string; isCorrect: boolean; origAnswer: string | string[] }[]
    ) => {
      const now = Date.now();
      const today = getTodayKey();
      commitProgress((prev) => {
        const nextQ = { ...prev.questions };
        const removeThreshold = prev.prefs.wrongRemoveStreak ?? 2;
        for (const item of perQuestion) {
          const old = nextQ[item.qid] ?? { attempts: 0, correct: 0, wrong: 0, streak: 0, updatedAt: 0 };
          const streak = item.isCorrect ? (old.streak ?? 0) + 1 : 0;
          nextQ[item.qid] = {
            ...old,
            attempts: old.attempts + 1,
            correct: old.correct + (item.isCorrect ? 1 : 0),
            wrong: old.wrong + (item.isCorrect ? 0 : 1),
            streak,
            lastCorrect: item.isCorrect,
            lastAnswer: item.origAnswer,
            inWrongBook: item.isCorrect ? old.inWrongBook && streak < removeThreshold : true,
            updatedAt: now,
          };
        }
        return {
          ...prev,
          questions: nextQ,
          examHistory: [record, ...prev.examHistory].slice(0, 100),
          dailyLog: {
            ...prev.dailyLog,
            [today]: (prev.dailyLog[today] ?? 0) + perQuestion.length,
          },
        };
      }, true);
    },
    [commitProgress]
  );

  const handleRateSubjective = useCallback(
    (id: string, status: SubjectiveStatus) => {
      commitProgress((prev) => {
        const old = prev.subjective[id] ?? { status: 'unknown', reviews: 0, updatedAt: 0 };
        return {
          ...prev,
          subjective: {
            ...prev.subjective,
            [id]: { ...old, status, reviews: old.reviews + 1, updatedAt: Date.now() },
          },
        };
      });
    },
    [commitProgress]
  );

  const handleToggleSubjStar = useCallback(
    (id: string) => {
      commitProgress((prev) => {
        const old = prev.subjective[id] ?? { status: 'unknown', reviews: 0, updatedAt: 0 };
        return {
          ...prev,
          subjective: {
            ...prev.subjective,
            [id]: { ...old, starred: !old.starred, updatedAt: Date.now() },
          },
        };
      });
    },
    [commitProgress]
  );

  const startPractice = (opts: {
    label: string;
    questionIds: string[];
    startIndex?: number;
    startQuestionId?: string;
    memorize?: boolean;
  }) => {
    const cursor = progressRef.current.practiceCursors?.[opts.label];
    const hasExplicitPos = opts.startIndex !== undefined || opts.startQuestionId !== undefined;
    let resolvedIndex = opts.startIndex ?? 0;
    let resolvedQid = opts.startQuestionId;

    if (!hasExplicitPos && opts.questionIds.length > 1) {
      if (cursor) {
        resolvedQid = cursor.questionId;
        resolvedIndex = cursor.index;
      } else {
        const firstUnanswered = opts.questionIds.findIndex(
          (id) => !(progressRef.current.questions[id]?.attempts > 0)
        );
        if (firstUnanswered > 0) {
          resolvedIndex = firstUnanswered;
          resolvedQid = opts.questionIds[firstUnanswered];
        }
      }
    }

    setPracticeSession((prev) => ({
      label: opts.label,
      questionIds: opts.questionIds,
      startIndex: resolvedIndex,
      startQuestionId: resolvedQid,
      memorize: opts.memorize ?? false,
      launchId: prev.launchId + 1,
    }));
    setView('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLatestPractice = useCallback(() => {
    const lp = progressRef.current.lastPractice;
    const isSingle = lp?.questionIds && lp.questionIds.length <= 1;
    if (lp && !isSingle && (lp.questionId || (lp.index ?? 0) > 0 || lp.questionIds?.length)) {
      const label = lp.label || '题库自由刷';
      const cursor = progressRef.current.practiceCursors?.[label];
      setPracticeSession((prev) => ({
        label,
        questionIds: label === '题库自由刷' ? null : (lp.questionIds ?? null),
        startIndex: cursor?.index ?? lp.index ?? 0,
        startQuestionId: cursor?.questionId ?? lp.questionId,
        memorize: false,
        launchId: prev.launchId + 1,
      }));
    } else {
      const cursor = progressRef.current.practiceCursors?.['题库自由刷'];
      setPracticeSession((prev) => ({
        label: '题库自由刷',
        questionIds: null,
        startIndex: cursor?.index ?? 0,
        startQuestionId: cursor?.questionId,
        memorize: false,
        launchId: prev.launchId + 1,
      }));
    }
    setView('practice');
    window.scrollTo({ top: 0 });
  }, []);

  const wrongCount = Object.values(progress.questions).filter((p) => p.inWrongBook).length;

  const renderSyncPill = () => {
    let cls = 'sync-pill';
    let icon = <CloudOff size={14} />;
    let text = '未配同步';
    if (syncState.status === 'syncing') {
      cls += ' syncing';
      icon = <RefreshCw size={14} className="spin" />;
      text = syncState.message || '同步中';
    } else if (syncState.status === 'ok') {
      cls += ' ok';
      icon = <CheckCircle2 size={14} />;
      text = syncState.message || `已同步 ${formatTimeShort(syncState.lastSyncedAt).slice(0, 5)}`;
    } else if (syncState.status === 'dirty') {
      cls += ' dirty';
      icon = <Cloud size={14} />;
      text = syncState.message || '待同步';
    } else if (syncState.status === 'error') {
      cls += ' error';
      icon = <AlertCircle size={14} />;
      text = '同步异常';
    } else if (syncState.status === 'idle') {
      icon = <Cloud size={14} />;
      text = '点击同步';
    }
    return (
      <button
        className={cls}
        onClick={() => (gitlabCfg.enabled ? void runSync('sync') : setView('sync'))}
        title={syncState.status === 'error' ? syncState.message : '点击立即同步或前往设置'}
      >
        {icon}
        <span className="sync-label-text">{text}</span>
      </button>
    );
  };

  const navItems: { id: AppView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: '学习总览', icon: <Home size={18} /> },
    { id: 'practice', label: '刷题练习', icon: <PenLine size={18} /> },
    { id: 'exam', label: '模拟机考', icon: <ClipboardCheck size={18} /> },
    { id: 'wrong', label: '错题与收藏', icon: <AlertCircle size={18} />, badge: wrongCount || undefined },
    { id: 'subjective', label: '主观题背诵', icon: <BookOpen size={18} /> },
    { id: 'notes', label: '考前速记', icon: <Lightbulb size={18} /> },
    { id: 'sync', label: '同步与设置', icon: <Cloud size={18} /> },
  ];

  const bottomTabs: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: '总览', icon: <Home size={19} /> },
    { id: 'practice', label: '刷题', icon: <PenLine size={19} /> },
    { id: 'exam', label: '机考', icon: <ClipboardCheck size={19} /> },
    { id: 'subjective', label: '背诵', icon: <BookOpen size={19} /> },
    { id: 'notes', label: '速记', icon: <Lightbulb size={19} /> },
  ];

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-secondary)' }}>
        正在加载题库...
      </div>
    );
  }

  if (loadErr || !notes) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 440, textAlign: 'center' }}>
          <AlertCircle size={32} color="var(--err)" />
          <h3>加载失败</h3>
          <p className="secondary" style={{ fontSize: 13.5 }}>{loadErr || '题库文件缺失'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-badge">Q</div>
          <div>
            <div className="brand-title">QuizSync 刷题台</div>
            <div className="brand-sub">{questions.length} 客观 · {subjective.length} 主观</div>
          </div>
        </div>
        <nav className="nav-list">
          {navItems.map((it) => (
            <button
              key={it.id}
              className={`nav-item ${view === it.id ? 'active' : ''}`}
              onClick={() => {
                if (it.id === 'practice') {
                  openLatestPractice();
                } else {
                  setView(it.id);
                  window.scrollTo({ top: 0 });
                }
              }}
            >
              {it.icon}
              <span>{it.label}</span>
              {it.badge ? <span className="nav-badge">{it.badge}</span> : null}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            className="btn btn-sm btn-ghost"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => handleUpdatePrefs({ theme: progress.prefs.theme === 'dark' ? 'light' : 'dark' })}
          >
            {progress.prefs.theme === 'dark' ? <><Sun size={15} /> 浅色主题</> : <><Moon size={15} /> 深色主题</>}
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <span className="mobile-brand-dot">Q</span>
            <span className="topbar-title">{VIEW_TITLE[view]}</span>
          </div>
          <div className="topbar-actions">
            {renderSyncPill()}
            <button
              className="btn btn-icon btn-ghost"
              onClick={() => setView('sync')}
              title="同步与设置"
              style={{ display: 'inline-flex' }}
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        <main className="page-content">
          {view === 'home' && (
            <HomeView
              questions={questions}
              papers={papers}
              subjective={subjective}
              progress={progress}
              onStartPractice={startPractice}
              onNavigate={(v) => {
                if (v === 'practice') openLatestPractice();
                else setView(v);
              }}
              onOpenPaper={(p) => {
                setPendingPaper(p);
                setView('exam');
              }}
            />
          )}

          {view === 'practice' && (
            <PracticeView
              allQuestions={questions}
              papers={papers}
              sessionLabel={practiceSession.label}
              initialQuestionIds={practiceSession.questionIds}
              initialIndex={practiceSession.startIndex}
              initialQuestionId={practiceSession.startQuestionId}
              launchId={practiceSession.launchId}
              initialMemorize={practiceSession.memorize}
              progressMap={progress.questions}
              practiceCursors={progress.practiceCursors}
              prefs={progress.prefs}
              onUpdatePrefs={handleUpdatePrefs}
              onRecordAnswer={handleRecordAnswer}
              onToggleStar={handleToggleStar}
              onToggleFlag={handleToggleFlag}
              onUpdateLastPractice={(label, questionIds, index, questionId) => {
                const now = Date.now();
                const next: SyncProgressPayload = {
                  ...progressRef.current,
                  updatedAt: now,
                  lastPractice: {
                    label,
                    questionIds: questionIds.length > 1 ? questionIds.slice(0, 1500) : undefined,
                    questionId,
                    index,
                    updatedAt: now,
                  },
                  practiceCursors: {
                    ...(progressRef.current.practiceCursors ?? {}),
                    [label]: { questionId, index, updatedAt: now },
                  },
                };
                progressRef.current = next;
                saveLocalProgress(next);
                setProgress(next);
                if (cfgRef.current.enabled && pendingChangesRef.current === 0) {
                  pendingChangesRef.current = 1;
                }
              }}
            />
          )}

          {view === 'exam' && (
            <ExamView
              questions={questions}
              papers={papers}
              history={progress.examHistory}
              prefs={progress.prefs}
              pendingPaper={pendingPaper}
              onConsumePendingPaper={() => setPendingPaper(null)}
              onFinishExam={handleFinishExam}
              onReviewWrongs={(ids, title) => startPractice({ label: title, questionIds: ids })}
            />
          )}

          {view === 'wrong' && (
            <WrongView
              questions={questions}
              papers={papers}
              progressMap={progress.questions}
              wrongRemoveStreak={progress.prefs.wrongRemoveStreak}
              onStartPractice={(label, ids, memorize) => startPractice({ label, questionIds: ids, memorize })}
              onRemoveFromWrong={(qid) =>
                commitProgress((prev) => ({
                  ...prev,
                  questions: {
                    ...prev.questions,
                    [qid]: { ...prev.questions[qid], inWrongBook: false, updatedAt: Date.now() },
                  },
                }))
              }
              onClearWrongBook={() =>
                commitProgress((prev) => {
                  const nextQ = { ...prev.questions };
                  const now = Date.now();
                  for (const id of Object.keys(nextQ)) {
                    if (nextQ[id].inWrongBook) {
                      nextQ[id] = { ...nextQ[id], inWrongBook: false, updatedAt: now };
                    }
                  }
                  return { ...prev, questions: nextQ };
                })
              }
              onToggleStar={handleToggleStar}
            />
          )}

          {view === 'subjective' && (
            <SubjectiveView
              items={subjective}
              progressMap={progress.subjective}
              onRate={handleRateSubjective}
              onToggleStar={handleToggleSubjStar}
            />
          )}

          {view === 'notes' && <NotesView notes={notes} />}

          {view === 'sync' && (
            <SyncView
              config={gitlabCfg}
              syncState={syncState}
              progress={progress}
              onSaveConfig={(cfg) => {
                setGitlabCfg(cfg);
                cfgRef.current = cfg;
                saveGitLabConfig(cfg);
                setSyncState(cfg.enabled ? { status: 'idle' } : { status: 'disabled' });
              }}
              onManualSync={runSync}
              onImportProgress={(imported) =>
                commitProgress((prev) => mergeProgress(prev, imported), true)
              }
              onResetProgress={() => {
                const empty = createEmptyProgress();
                progressRef.current = empty;
                saveLocalProgress(empty);
                setProgress(empty);
              }}
              onUpdatePrefs={handleUpdatePrefs}
            />
          )}
        </main>
      </div>

      <nav className="bottom-nav">
        {bottomTabs.map((t) => (
          <button
            key={t.id}
            className={`bottom-nav-item ${view === t.id ? 'active' : ''}`}
            onClick={() => {
              if (t.id === 'practice') {
                openLatestPractice();
              } else {
                setView(t.id);
                window.scrollTo({ top: 0 });
              }
            }}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
