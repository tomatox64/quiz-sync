import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Flag,
  Shuffle,
  Eye,
  Grid3x3,
  Check,
  X,
  RotateCcw,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import type {
  Paper,
  PracticeCursor,
  Question,
  QuestionProgress,
  QuestionType,
  UserPreferences,
} from '../types';
import {
  TYPE_LABEL,
  buildDisplayedQuestion,
  buildPaperProvenanceMap,
  formatAnswerLabel,
  formatProvenanceFull,
  formatProvenanceShort,
  gradeAnswer,
  shuffleArray,
} from '../utils/quiz';

interface PracticeViewProps {
  allQuestions: Question[];
  papers: Paper[];
  sessionLabel: string;
  initialQuestionIds: string[] | null;
  initialIndex?: number;
  initialQuestionId?: string;
  launchId?: number;
  initialMemorize?: boolean;
  progressMap: Record<string, QuestionProgress>;
  practiceCursors?: Record<string, PracticeCursor>;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onRecordAnswer: (
    qid: string,
    isCorrect: boolean,
    origAnswer: string | string[],
    sessionIds: string[],
    curIndex: number,
    label: string
  ) => void;
  onToggleStar: (qid: string) => void;
  onToggleFlag: (qid: string) => void;
  onUpdateLastPractice: (label: string, questionIds: string[], index: number, questionId: string) => void;
  onNotify?: (msg: string) => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  allQuestions,
  papers,
  sessionLabel,
  initialQuestionIds,
  initialIndex = 0,
  initialQuestionId,
  launchId = 0,
  initialMemorize = false,
  progressMap,
  practiceCursors,
  prefs,
  onUpdatePrefs,
  onRecordAnswer,
  onToggleStar,
  onToggleFlag,
  onUpdateLastPractice,
}) => {
  const qById = useMemo(() => new Map(allQuestions.map((q) => [q.id, q])), [allQuestions]);
  const provMap = useMemo(() => buildPaperProvenanceMap(papers), [papers]);
  const highFreqCount = useMemo(() => allQuestions.filter((q) => q.freq >= 2).length, [allQuestions]);

  // Filter controls when browsing freely
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [chapterFilter, setChapterFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'unanswered' | 'wrong' | 'starred' | 'highfreq' | 'review'>('ALL');
  const [usingCustomSession, setUsingCustomSession] = useState<boolean>(!!initialQuestionIds?.length);
  const [memorizeMode, setMemorizeMode] = useState<boolean>(initialMemorize);
  const [sessionSeed, setSessionSeed] = useState<number>(() => Date.now());
  const [currentIdx, setCurrentIdx] = useState<number>(initialIndex);
  const [pendingSelection, setPendingSelection] = useState<string[]>([]);
  const [revealedMap, setRevealedMap] = useState<Record<string, { userAnswer: string | string[]; isCorrect: boolean; isPartial: boolean }>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resumeHint, setResumeHint] = useState<string | null>(null);
  const answerBoxRef = useRef<HTMLDivElement>(null);
  const pendingResumeRef = useRef<{ qid?: string; index?: number; label?: string } | null>({
    qid: initialQuestionId,
    index: initialIndex,
    label: sessionLabel,
  });

  // Sync when caller explicitly launches/switches a session
  useEffect(() => {
    const hasCustom = !!initialQuestionIds?.length;
    setUsingCustomSession(hasCustom);
    pendingResumeRef.current = {
      qid: initialQuestionId,
      index: initialIndex,
      label: sessionLabel,
    };
    setPendingSelection([]);
    setRevealedMap({});
  }, [launchId]);

  const sources = useMemo(() => {
    const s = new Set<string>();
    allQuestions.forEach((q) => q.sources.forEach((x) => s.add(x)));
    return [...s];
  }, [allQuestions]);

  const chapters = useMemo(() => {
    const s = new Set<string>();
    allQuestions.forEach((q) => s.add(q.chapter));
    return [...s].sort();
  }, [allQuestions]);

  const activeIds = useMemo(() => {
    let base: string[];
    if (usingCustomSession && initialQuestionIds?.length) {
      base = initialQuestionIds.filter((id) => qById.has(id));
    } else {
      base = allQuestions
        .filter((q) => {
          if (sourceFilter !== 'ALL' && !q.sources.includes(sourceFilter)) return false;
          if (chapterFilter !== 'ALL' && q.chapter !== chapterFilter) return false;
          if (typeFilter !== 'ALL' && q.type !== typeFilter) return false;
          const p = progressMap[q.id];
          if (statusFilter === 'unanswered' && (p?.attempts ?? 0) > 0) return false;
          if (statusFilter === 'wrong' && !p?.inWrongBook) return false;
          if (statusFilter === 'starred' && !p?.starred) return false;
          if (statusFilter === 'highfreq' && q.freq < 2) return false;
          if (statusFilter === 'review' && !q.needsReview && !p?.flagged) return false;
          return true;
        })
        .map((q) => q.id);
    }
    return prefs.shuffleQuestions ? shuffleArray(base, sessionSeed) : base;
  }, [
    usingCustomSession,
    initialQuestionIds,
    allQuestions,
    qById,
    sourceFilter,
    chapterFilter,
    typeFilter,
    statusFilter,
    prefs.shuffleQuestions,
    sessionSeed,
    progressMap,
  ]);

  const safeIdx = activeIds.length > 0 ? Math.min(currentIdx, activeIds.length - 1) : 0;
  const activeLabel = usingCustomSession
    ? sessionLabel
    : (() => {
        const parts: string[] = [];
        if (sourceFilter !== 'ALL') parts.push(sourceFilter);
        if (chapterFilter !== 'ALL') parts.push(chapterFilter);
        if (typeFilter !== 'ALL') parts.push(TYPE_LABEL[typeFilter]);
        if (statusFilter === 'highfreq') parts.push('高频真题冲刺');
        else if (statusFilter === 'unanswered') parts.push('未做题');
        else if (statusFilter === 'wrong') parts.push('错题本');
        else if (statusFilter === 'starred') parts.push('已收藏');
        else if (statusFilter === 'review') parts.push('待核对');
        return parts.length ? parts.join(' · ') : '题库自由刷';
      })();

  // Apply resume cursor (or jump to first unanswered question) once per launch or filter switch
  const lastFilterKeyRef = useRef<string>('');
  useEffect(() => {
    if (activeIds.length === 0) return;
    const filterKey = `${launchId}|${usingCustomSession ? 'C' : 'F'}|${activeLabel}`;
    const pending = pendingResumeRef.current;
    if (!pending && lastFilterKeyRef.current === filterKey) return;
    lastFilterKeyRef.current = filterKey;
    pendingResumeRef.current = null;

    const targetQid = pending?.qid ?? practiceCursors?.[activeLabel]?.questionId;
    const targetIdx = pending?.index ?? practiceCursors?.[activeLabel]?.index ?? 0;

    let resolved = -1;
    if (targetQid) {
      resolved = activeIds.indexOf(targetQid);
    }
    if (resolved < 0 && targetIdx > 0 && targetIdx < activeIds.length) {
      resolved = targetIdx;
    }
    if (resolved < 0 && activeIds.length > 1) {
      // Fallback: jump straight to the first unanswered question so user never scrolls from #1
      const firstUnanswered = activeIds.findIndex((id) => !(progressMap[id]?.attempts > 0));
      if (firstUnanswered > 0) {
        resolved = firstUnanswered;
      }
    }
    const finalIdx = resolved >= 0 ? resolved : 0;
    setCurrentIdx(finalIdx);
    setPendingSelection([]);
    if (finalIdx > 0) {
      setResumeHint(`已自动定位到第 ${finalIdx + 1} / ${activeIds.length} 题`);
    } else {
      setResumeHint(null);
    }
  }, [activeIds, activeLabel, launchId, usingCustomSession]);

  const jumpToFirstUnanswered = () => {
    const first = activeIds.findIndex((id) => !(progressMap[id]?.attempts > 0));
    if (first >= 0) {
      goToIndex(first);
      setResumeHint(`已跳到首道未做题：第 ${first + 1} 题`);
    } else {
      setResumeHint('当前列表已全部刷完');
    }
  };

  const curQ = activeIds[safeIdx] ? qById.get(activeIds[safeIdx]) : undefined;
  const displayed = useMemo(
    () => (curQ ? buildDisplayedQuestion(curQ, prefs.shuffleOptions, sessionSeed) : null),
    [curQ, prefs.shuffleOptions, sessionSeed]
  );

  const curProgress = curQ ? progressMap[curQ.id] : undefined;
  const curRevealed = curQ ? revealedMap[curQ.id] : undefined;
  const showAnswer = memorizeMode || !!curRevealed;

  const toOrigAnswer = (displayAns: string | string[]): string | string[] => {
    if (!displayed || !curQ || curQ.type === 'judge') return displayAns;
    if (Array.isArray(displayAns)) {
      return displayAns
        .map((dk) => displayed.options.find((o) => o.key === dk)?.origKey ?? dk)
        .sort();
    }
    return displayed.options.find((o) => o.key === displayAns)?.origKey ?? displayAns;
  };

  const commitAnswer = (userDisplayAns: string | string[]) => {
    if (!curQ || !displayed || curRevealed) return;
    const res = gradeAnswer(
      curQ.type,
      displayed.correctDisplayAnswer,
      userDisplayAns,
      prefs.strictMulti
    );
    setRevealedMap((prev) => ({
      ...prev,
      [curQ.id]: { userAnswer: userDisplayAns, isCorrect: res.isCorrect, isPartial: res.isPartial },
    }));
    onRecordAnswer(curQ.id, res.isCorrect, toOrigAnswer(userDisplayAns), activeIds, safeIdx, activeLabel);

    if (res.isCorrect && prefs.autoNextOnCorrect && safeIdx < activeIds.length - 1) {
      window.setTimeout(() => {
        goToIndex(safeIdx + 1);
      }, 420);
    } else if (!res.isCorrect) {
      // Smoothly bring the explanation box into view on mobile/small screens when answered wrong
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          answerBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      });
    }
  };

  const goToIndex = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= activeIds.length) return;
    setCurrentIdx(nextIdx);
    setPendingSelection([]);
    setResumeHint(null);
    const nextQid = activeIds[nextIdx];
    if (nextQid) {
      onUpdateLastPractice(activeLabel, activeIds, nextIdx, nextQid);
    }
  };

  const handleOptionClick = (optKey: string) => {
    if (!curQ || showAnswer) return;
    if (curQ.type === 'single' || curQ.type === 'judge') {
      commitAnswer(optKey);
    } else {
      setPendingSelection((prev) =>
        prev.includes(optKey) ? prev.filter((k) => k !== optKey) : [...prev, optKey].sort()
      );
    }
  };

  // Keyboard shortcuts for PC computer-exam feel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (!curQ || !displayed) return;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToIndex(safeIdx - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToIndex(safeIdx + 1);
      } else if (k === 'f') {
        onToggleStar(curQ.id);
      } else if (k === 'm') {
        onToggleFlag(curQ.id);
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (!showAnswer && curQ.type === 'multi' && pendingSelection.length > 0) {
          e.preventDefault();
          commitAnswer(pendingSelection);
        } else if (showAnswer && safeIdx < activeIds.length - 1) {
          e.preventDefault();
          goToIndex(safeIdx + 1);
        }
      } else if (!showAnswer) {
        if (curQ.type === 'judge') {
          if (k === '1' || k === 'a' || k === 't') commitAnswer('true');
          if (k === '2' || k === 'b' || k === 'd') commitAnswer('false');
        } else {
          const idxMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, a: 0, b: 1, c: 2, d: 3, e: 4 };
          if (k in idxMap) {
            const opt = displayed.options[idxMap[k]];
            if (opt) handleOptionClick(opt.key);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const renderSheet = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 14 }}>答题卡（{activeIds.length}）</strong>
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            setRevealedMap({});
            setPendingSelection([]);
            setSessionSeed(Date.now());
            setResumeHint(null);
            setCurrentIdx(0);
          }}
        >
          <RotateCcw size={13} /> 重置本轮
        </button>
      </div>
      {activeIds.length > 1 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
          <button
            className="btn btn-sm"
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => {
              jumpToFirstUnanswered();
              setDrawerOpen(false);
            }}
          >
            首道未做
          </button>
          <button
            className="btn btn-sm"
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => {
              goToIndex(0);
              setDrawerOpen(false);
            }}
          >
            回第 1 题
          </button>
        </div>
      )}
      <div className="sheet-grid">
        {activeIds.map((id, i) => {
          const rv = revealedMap[id];
          const p = progressMap[id];
          let cls = 'sheet-cell';
          if (i === safeIdx) cls += ' current';
          if (rv) cls += rv.isCorrect ? ' done-ok' : ' done-bad';
          else if (p?.attempts) cls += p.lastCorrect ? ' done-ok' : ' done-bad';
          if (p?.starred) cls += ' marked';
          return (
            <button
              key={id}
              className={cls}
              onClick={() => {
                goToIndex(i);
                setDrawerOpen(false);
              }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="muted" style={{ fontSize: 11.5, marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <span>绿：答对</span>
        <span>红：答错</span>
        <span>黄点：已收藏</span>
      </div>
    </div>
  );

  return (
    <div>
      <div className="filter-bar">
        {usingCustomSession ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="tag tag-accent">当前专项：{activeLabel}（{activeIds.length} 题）</span>
            <button
              className="btn btn-sm"
              onClick={() => {
                setUsingCustomSession(false);
                setCurrentIdx(0);
                setPendingSelection([]);
              }}
            >
              切换自由筛选
            </button>
          </div>
        ) : (
          <>
            <select
              className="select"
              value={sourceFilter}
              onChange={(e) => { setSourceFilter(e.target.value); setCurrentIdx(0); }}
            >
              <option value="ALL">全部来源</option>
              {sources.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select
              className="select"
              value={chapterFilter}
              onChange={(e) => { setChapterFilter(e.target.value); setCurrentIdx(0); }}
            >
              <option value="ALL">全部章节</option>
              {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              className="select"
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value as 'ALL' | QuestionType); setCurrentIdx(0); }}
            >
              <option value="ALL">全部题型</option>
              <option value="single">单选</option>
              <option value="multi">多选</option>
              <option value="judge">判断</option>
            </select>
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setCurrentIdx(0); }}
            >
              <option value="ALL">全部状态</option>
              <option value="unanswered">未做题</option>
              <option value="wrong">错题本</option>
              <option value="starred">已收藏</option>
              <option value="highfreq">高频题 (≥2次)</option>
              <option value="review">疑错/待核对</option>
            </select>
          </>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`toggle-chip ${!usingCustomSession && statusFilter === 'highfreq' ? 'on' : ''}`}
            onClick={() => {
              setUsingCustomSession(false);
              setSourceFilter('ALL');
              setChapterFilter('ALL');
              setTypeFilter('ALL');
              setStatusFilter((s) => (s === 'highfreq' ? 'ALL' : 'highfreq'));
              setCurrentIdx(0);
              setPendingSelection([]);
            }}
            title="只刷跨卷出现 ≥ 2 次的高频题"
          >
            <Flame size={13} /> 高频({highFreqCount})
          </button>
          <button
            className={`toggle-chip ${memorizeMode ? 'on' : ''}`}
            onClick={() => setMemorizeMode((v) => !v)}
          >
            <Eye size={13} /> 背题
          </button>
          <button
            className={`toggle-chip ${prefs.shuffleOptions ? 'on' : ''}`}
            onClick={() => {
              onUpdatePrefs({ shuffleOptions: !prefs.shuffleOptions });
              setPendingSelection([]);
              setRevealedMap({});
            }}
            title="随机打乱 A/B/C/D 选项顺序，防止背出位置记忆"
          >
            <Shuffle size={13} /> 选项乱序
          </button>
          <button
            className={`toggle-chip ${prefs.shuffleQuestions ? 'on' : ''}`}
            onClick={() => {
              onUpdatePrefs({ shuffleQuestions: !prefs.shuffleQuestions });
              setSessionSeed(Date.now());
              setCurrentIdx(0);
            }}
          >
            题目乱序
          </button>
          <button
            className={`toggle-chip ${prefs.strictMulti ? 'on' : ''}`}
            onClick={() => onUpdatePrefs({ strictMulti: !prefs.strictMulti })}
            title="少选或多选均计 0 分，贴合机考规则"
          >
            严格多选
          </button>
          <button
            className={`toggle-chip ${prefs.autoNextOnCorrect ? 'on' : ''}`}
            onClick={() => onUpdatePrefs({ autoNextOnCorrect: !prefs.autoNextOnCorrect })}
            title="答对自动跳下一题，答错停在当前题自动展开解析"
          >
            答对跳过
          </button>
        </div>
      </div>

      {!curQ || !displayed ? (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>当前筛选条件下没有题目</div>
          <div className="muted" style={{ fontSize: 13.5 }}>试试切换状态或来源筛选。</div>
        </div>
      ) : (
        <div className="quiz-layout">
          <div className="card question-card">
            {resumeHint && activeIds.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginBottom: 12,
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--info-soft)',
                  color: 'var(--info)',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <span>{resumeHint}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-sm"
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={jumpToFirstUnanswered}
                  >
                    首道未做
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={() => goToIndex(0)}
                  >
                    回第 1 题
                  </button>
                </div>
              </div>
            )}
            <div className="q-meta">
              <span className="tag tag-accent">{TYPE_LABEL[curQ.type]}</span>
              <span className="tag">{curQ.chapter}</span>
              <span className="tag tag-info" title={formatProvenanceFull(curQ, provMap)}>
                {formatProvenanceShort(curQ, provMap)}
              </span>
              {curQ.freq >= 2 && (
                <span className="tag tag-warn">
                  <Flame size={11} /> 出现 {curQ.freq} 次{curQ.examFreq > 0 ? `（含真题 ${curQ.examFreq}）` : ''}
                </span>
              )}
              {(curQ.needsReview || curProgress?.flagged) && (
                <span className="tag tag-warn">
                  <AlertTriangle size={11} /> 待核对
                </span>
              )}
              <div className="q-meta-right">
                <span className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {safeIdx + 1} / {activeIds.length}
                </span>
                <button
                  className="btn btn-icon btn-ghost"
                  onClick={() => onToggleStar(curQ.id)}
                  title="收藏（F）"
                  style={{ color: curProgress?.starred ? 'var(--warn)' : undefined }}
                >
                  <Star size={17} fill={curProgress?.starred ? 'currentColor' : 'none'} />
                </button>
                <button
                  className="btn btn-icon btn-ghost"
                  onClick={() => onToggleFlag(curQ.id)}
                  title="标记待核对（M）"
                  style={{ color: curProgress?.flagged ? 'var(--err)' : undefined }}
                >
                  <Flag size={16} fill={curProgress?.flagged ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>

            <div className="q-stem">
              {safeIdx + 1}. {curQ.stem}
            </div>

            {curQ.type === 'judge' ? (
              <div className="judge-row">
                {(['true', 'false'] as const).map((val) => {
                  const isCorrectOpt = val === displayed.correctDisplayAnswer;
                  const isSelected = curRevealed?.userAnswer === val;
                  let cls = 'judge-btn';
                  if (showAnswer) {
                    if (isCorrectOpt) cls += ' correct';
                    else if (isSelected) cls += ' wrong';
                  }
                  return (
                    <button
                      key={val}
                      className={cls}
                      disabled={showAnswer}
                      onClick={() => handleOptionClick(val)}
                    >
                      {val === 'true' ? <><Check size={18} /> 正确（√）</> : <><X size={18} /> 错误（×）</>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="options-list">
                {displayed.options.map((opt) => {
                  const correctSet = new Set(
                    Array.isArray(displayed.correctDisplayAnswer)
                      ? displayed.correctDisplayAnswer
                      : [displayed.correctDisplayAnswer]
                  );
                  const userSet = new Set(
                    curRevealed
                      ? Array.isArray(curRevealed.userAnswer)
                        ? curRevealed.userAnswer
                        : [curRevealed.userAnswer]
                      : pendingSelection
                  );
                  let cls = 'opt-btn';
                  if (showAnswer) {
                    if (correctSet.has(opt.key)) cls += ' correct';
                    else if (userSet.has(opt.key)) cls += ' wrong';
                  } else if (userSet.has(opt.key)) {
                    cls += ' selected';
                  }
                  return (
                    <button
                      key={opt.key}
                      className={cls}
                      disabled={showAnswer}
                      onClick={() => handleOptionClick(opt.key)}
                    >
                      <span className="opt-key">{opt.key}</span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}

                {!showAnswer && curQ.type === 'multi' && (
                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      className="btn btn-primary"
                      disabled={pendingSelection.length === 0}
                      onClick={() => commitAnswer(pendingSelection)}
                    >
                      提交答案（已选 {pendingSelection.join('') || '无'}）
                    </button>
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      {prefs.strictMulti ? '严格模式：少选/多选均判错' : '宽松模式：少选提示'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {showAnswer && (
              <div
                ref={answerBoxRef}
                className={`answer-box ${
                  memorizeMode && !curRevealed
                    ? ''
                    : curRevealed?.isCorrect
                      ? 'ok'
                      : curRevealed?.isPartial
                        ? 'warn'
                        : 'bad'
                }`}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', fontWeight: 700 }}>
                  <span>
                    正确答案：
                    <span style={{ color: 'var(--ok)' }}>
                      {formatAnswerLabel(curQ.type, displayed.correctDisplayAnswer)}
                    </span>
                  </span>
                  {curRevealed && (
                    <span>
                      你的作答：{formatAnswerLabel(curQ.type, curRevealed.userAnswer)}
                      {curRevealed.isCorrect ? ' · 回答正确' : curRevealed.isPartial ? ' · 少选（机考计0分）' : ' · 回答错误'}
                    </span>
                  )}
                </div>
                {curQ.analysis && (
                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: '1px solid color-mix(in srgb, var(--border) 70%, transparent)',
                      color: 'var(--text)',
                      fontSize: 14,
                      lineHeight: 1.7,
                    }}
                  >
                    <strong style={{ color: 'var(--accent)', marginRight: 6 }}>解析</strong>
                    {curQ.analysis}
                  </div>
                )}
                <div className="muted" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.6 }}>
                  出处：{formatProvenanceFull(curQ, provMap)}
                  {curProgress?.attempts ? ` · 累计作答 ${curProgress.attempts} 次（对 ${curProgress.correct} / 错 ${curProgress.wrong}）` : ''}
                </div>
              </div>
            )}

            {curQ.reviewNote && (
              <div className="review-banner">
                <strong>核对提示：</strong>{curQ.reviewNote}
              </div>
            )}

            <div className="q-footer">
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn"
                  disabled={safeIdx === 0}
                  onClick={() => goToIndex(safeIdx - 1)}
                >
                  <ChevronLeft size={16} /> 上一题
                </button>
                <button
                  className="btn btn-primary"
                  disabled={safeIdx >= activeIds.length - 1}
                  onClick={() => goToIndex(safeIdx + 1)}
                >
                  下一题 <ChevronRight size={16} />
                </button>
              </div>
              <button className="btn mobile-sheet-btn" onClick={() => setDrawerOpen(true)}>
                <Grid3x3 size={16} /> 答题卡 ({safeIdx + 1}/{activeIds.length})
              </button>
            </div>

            <div className="kbd-hint">
              快捷键：A–E / 1–5 选择 · Enter/Space 提交或下一题 · ←/→ 切题 · F 收藏 · M 标记待核对
            </div>
          </div>

          <div className="card card-compact sheet-panel">{renderSheet()}</div>
        </div>
      )}

      {drawerOpen && (
        <div className="drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="drawer-body" onClick={(e) => e.stopPropagation()}>
            {renderSheet()}
          </div>
        </div>
      )}
    </div>
  );
};
