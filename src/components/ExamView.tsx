import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  Check,
  X,
  Grid3x3,
  Award,
  Play,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import type { ExamRecord, Paper, Question, UserPreferences } from '../types';
import {
  TYPE_LABEL,
  buildDisplayedQuestion,
  buildPaperProvenanceMap,
  formatAnswerLabel,
  formatDuration,
  formatProvenanceFull,
  gradeAnswer,
  shuffleArray,
} from '../utils/quiz';

interface ExamViewProps {
  questions: Question[];
  papers: Paper[];
  history: ExamRecord[];
  prefs: UserPreferences;
  pendingPaper: Paper | null;
  onConsumePendingPaper: () => void;
  onFinishExam: (
    record: ExamRecord,
    perQuestion: { qid: string; isCorrect: boolean; origAnswer: string | string[] }[]
  ) => void;
  onReviewWrongs: (wrongIds: string[], title: string) => void;
}

interface ActiveExam {
  id: string;
  title: string;
  paperId?: string;
  questionIds: string[];
  durationSec: number;
  strictMulti: boolean;
  shuffleOptions: boolean;
  seed: number;
  startedAt: number;
}

export const ExamView: React.FC<ExamViewProps> = ({
  questions,
  papers,
  history,
  prefs,
  pendingPaper,
  onConsumePendingPaper,
  onFinishExam,
  onReviewWrongs,
}) => {
  const qById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const provMap = useMemo(() => buildPaperProvenanceMap(papers), [papers]);

  const [singleN, setSingleN] = useState(40);
  const [multiN, setMultiN] = useState(10);
  const [judgeN, setJudgeN] = useState(10);
  const [mins, setMins] = useState(60);
  const [catTab, setCatTab] = useState<'ALL' | '真题' | '机考' | '模拟' | '专项'>('ALL');
  const [active, setActive] = useState<ActiveExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [idx, setIdx] = useState(0);
  const [leftSec, setLeftSec] = useState(0);
  const [result, setResult] = useState<{
    record: ExamRecord;
    details: { q: Question; displayAnswer: string | string[]; correctDisplay: string | string[]; isCorrect: boolean; isPartial: boolean }[];
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAllResult, setShowAllResult] = useState(false);

  const startPaper = (p: Paper) => {
    const ids = p.questionIds.filter((id) => qById.has(id));
    setActive({
      id: `EX_${Date.now().toString(36)}`,
      title: p.name,
      paperId: p.id,
      questionIds: ids,
      durationSec: p.durationMinutes * 60,
      strictMulti: prefs.strictMulti,
      shuffleOptions: false, // keep original exam order for verbatim real papers
      seed: Date.now(),
      startedAt: Date.now(),
    });
    setAnswers({});
    setMarked({});
    setIdx(0);
    setLeftSec(p.durationMinutes * 60);
    setResult(null);
  };

  const startCustom = (sCnt = singleN, mCnt = multiN, jCnt = judgeN, durationM = mins, title?: string) => {
    const sPool = shuffleArray(questions.filter((q) => q.type === 'single')).slice(0, sCnt);
    const mPool = shuffleArray(questions.filter((q) => q.type === 'multi')).slice(0, mCnt);
    const jPool = shuffleArray(questions.filter((q) => q.type === 'judge')).slice(0, jCnt);
    const ids = [...sPool, ...mPool, ...jPool].map((q) => q.id);
    if (!ids.length) return;
    setActive({
      id: `EX_${Date.now().toString(36)}`,
      title: title || `随机组卷（单${sPool.length}+多${mPool.length}+判${jPool.length}）`,
      questionIds: ids,
      durationSec: durationM * 60,
      strictMulti: prefs.strictMulti,
      shuffleOptions: prefs.shuffleOptions,
      seed: Date.now(),
      startedAt: Date.now(),
    });
    setAnswers({});
    setMarked({});
    setIdx(0);
    setLeftSec(durationM * 60);
    setResult(null);
  };

  useEffect(() => {
    if (pendingPaper) {
      startPaper(pendingPaper);
      onConsumePendingPaper();
    }
  }, [pendingPaper]);

  const submitExam = () => {
    if (!active) return;
    let score = 0;
    let maxScore = 0;
    let answered = 0;
    let correct = 0;
    const wrongIds: string[] = [];
    const perQuestion: { qid: string; isCorrect: boolean; origAnswer: string | string[] }[] = [];
    const details: {
      q: Question;
      displayAnswer: string | string[];
      correctDisplay: string | string[];
      isCorrect: boolean;
      isPartial: boolean;
    }[] = [];

    for (const qid of active.questionIds) {
      const q = qById.get(qid);
      if (!q) continue;
      const disp = buildDisplayedQuestion(q, active.shuffleOptions, active.seed);
      const pts = q.type === 'multi' ? 2 : 1;
      maxScore += pts;
      const uAns = answers[qid];
      const hasAns = Array.isArray(uAns) ? uAns.length > 0 : !!uAns;
      if (hasAns) answered++;
      const g = gradeAnswer(q.type, disp.correctDisplayAnswer, uAns, active.strictMulti);
      score += pts * g.ratio;
      if (g.isCorrect) correct++;
      else wrongIds.push(qid);

      const origAns =
        q.type === 'judge' || !uAns
          ? (uAns ?? '')
          : Array.isArray(uAns)
            ? uAns.map((k) => disp.options.find((o) => o.key === k)?.origKey ?? k).sort()
            : disp.options.find((o) => o.key === uAns)?.origKey ?? uAns;

      if (hasAns) {
        perQuestion.push({ qid, isCorrect: g.isCorrect, origAnswer: origAns });
      }
      details.push({
        q,
        displayAnswer: uAns ?? '',
        correctDisplay: disp.correctDisplayAnswer,
        isCorrect: g.isCorrect,
        isPartial: g.isPartial,
      });
    }

    const record: ExamRecord = {
      id: active.id,
      title: active.title,
      paperId: active.paperId,
      total: active.questionIds.length,
      answered,
      correct,
      score: Math.round(score * 10) / 10,
      maxScore,
      strictMulti: active.strictMulti,
      durationSec: Math.round((Date.now() - active.startedAt) / 1000),
      finishedAt: Date.now(),
      wrongIds,
    };

    onFinishExam(record, perQuestion);
    setResult({ record, details });
    setActive(null);
  };

  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => {
      setLeftSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          submitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [active, answers]);

  const filteredPapers = papers.filter((p) => catTab === 'ALL' || p.category === catTab);

  // Result view
  if (result) {
    const r = result.record;
    const pct = r.maxScore > 0 ? Math.round((r.score / r.maxScore) * 100) : 0;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ textAlign: 'center', padding: 28 }}>
          <Award size={38} color={pct >= 60 ? 'var(--ok)' : 'var(--err)'} />
          <h2 style={{ margin: '10px 0 4px', fontSize: 22 }}>{r.title}</h2>
          <div style={{ fontSize: 40, fontWeight: 800, color: pct >= 60 ? 'var(--ok)' : 'var(--err)', margin: '6px 0' }}>
            {r.score} <span className="muted" style={{ fontSize: 18, fontWeight: 500 }}>/ {r.maxScore} 分</span>
          </div>
          <div className="secondary" style={{ fontSize: 14, marginBottom: 16 }}>
            答对 {r.correct} / {r.total} 题（得分率 {pct}%）· 已答 {r.answered} 题 · 用时 {formatDuration(r.durationSec)}
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {r.wrongIds.length > 0 && (
              <button className="btn btn-primary" onClick={() => onReviewWrongs(r.wrongIds, `${r.title}·错题`)}>
                重练错题（{r.wrongIds.length} 题）
              </button>
            )}
            <button className="btn" onClick={() => setResult(null)}>
              <RotateCcw size={15} /> 返回试卷列表
            </button>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <div className="section-title" style={{ margin: 0 }}>
              逐题解析（{showAllResult ? `全部 ${result.details.length} 题` : `错误与未答 ${result.details.filter((d) => !d.isCorrect).length} 题`}）
            </div>
            <button
              className={`toggle-chip ${showAllResult ? 'on' : ''}`}
              onClick={() => setShowAllResult((v) => !v)}
            >
              {showAllResult ? '仅看错题与未答' : '展开全部题解析'}
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(() => {
              const list = showAllResult ? result.details : result.details.filter((d) => !d.isCorrect);
              if (list.length === 0) {
                return <div style={{ color: 'var(--ok)', fontWeight: 600 }}>全部答对，太稳了！点右上角可展开全部解析。</div>;
              }
              return list.map((d, i) => (
                <div key={d.q.id + i} className="card card-compact" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="q-meta" style={{ marginBottom: 4 }}>
                    <span className="tag tag-accent">{TYPE_LABEL[d.q.type]}</span>
                    <span className="tag">{d.q.chapter}</span>
                    <span className={`tag ${d.isCorrect ? 'tag-ok' : 'tag-warn'}`}>
                      {d.isCorrect ? '答对' : d.isPartial ? '少选' : '答错/未答'}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{d.q.stem}</div>
                  <div style={{ fontSize: 13 }}>
                    <span style={{ color: 'var(--ok)', fontWeight: 700 }}>
                      正确答案：{formatAnswerLabel(d.q.type, d.correctDisplay)}
                    </span>
                    <span className="secondary" style={{ marginLeft: 12 }}>
                      你的作答：{d.displayAnswer && (Array.isArray(d.displayAnswer) ? d.displayAnswer.length : true) ? formatAnswerLabel(d.q.type, d.displayAnswer) : '未作答'}
                    </span>
                  </div>
                  {d.q.analysis && (
                    <div
                      style={{
                        marginTop: 8,
                        paddingTop: 8,
                        borderTop: '1px solid var(--border)',
                        fontSize: 13.5,
                        lineHeight: 1.65,
                        color: 'var(--text)',
                      }}
                    >
                      <strong style={{ color: 'var(--accent)', marginRight: 6 }}>解析</strong>
                      {d.q.analysis}
                    </div>
                  )}
                  <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>
                    出处：{formatProvenanceFull(d.q, provMap)}
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>
      </div>
    );
  }

  // Active exam view
  if (active) {
    const curId = active.questionIds[idx];
    const curQ = qById.get(curId)!;
    const disp = buildDisplayedQuestion(curQ, active.shuffleOptions, active.seed);
    const curAns = answers[curId];
    const answeredCount = active.questionIds.filter((id) => {
      const a = answers[id];
      return Array.isArray(a) ? a.length > 0 : !!a;
    }).length;

    const pickOption = (key: string) => {
      if (curQ.type === 'single' || curQ.type === 'judge') {
        setAnswers((prev) => ({ ...prev, [curId]: key }));
      } else {
        setAnswers((prev) => {
          const cur = Array.isArray(prev[curId]) ? (prev[curId] as string[]) : [];
          const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key].sort();
          return { ...prev, [curId]: next };
        });
      }
    };

    const renderSheet = () => (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ fontSize: 14 }}>答题卡（{answeredCount}/{active.questionIds.length}）</strong>
        </div>
        <div className="sheet-grid">
          {active.questionIds.map((id, i) => {
            const a = answers[id];
            const hasA = Array.isArray(a) ? a.length > 0 : !!a;
            let cls = 'sheet-cell';
            if (i === idx) cls += ' current';
            if (hasA) cls += ' answered';
            if (marked[id]) cls += ' marked';
            return (
              <button
                key={id}
                className={cls}
                onClick={() => {
                  setIdx(i);
                  setDrawerOpen(false);
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 14 }}
          onClick={() => {
            const left = active.questionIds.length - answeredCount;
            if (left === 0 || window.confirm(`还有 ${left} 题未作答，确定现在交卷吗？`)) {
              submitExam();
            }
          }}
        >
          交卷评分
        </button>
      </div>
    );

    return (
      <div>
        <div className="filter-bar" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 15 }}>{active.title}</strong>
            <span className="tag">{active.strictMulti ? '严格多选' : '宽松多选'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="exam-timer">
              <Clock size={15} /> {formatDuration(leftSec)}
            </span>
            <button
              className="btn btn-sm"
              onClick={() => {
                if (window.confirm('放弃本次考试吗？')) setActive(null);
              }}
            >
              退出
            </button>
          </div>
        </div>

        <div className="quiz-layout">
          <div className="card question-card">
            <div className="q-meta">
              <span className="tag tag-accent">{TYPE_LABEL[curQ.type]}（{curQ.type === 'multi' ? '2分' : '1分'}）</span>
              <span className="tag">{curQ.chapter}</span>
              <div className="q-meta-right">
                <span className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {idx + 1} / {active.questionIds.length}
                </span>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => setMarked((m) => ({ ...m, [curId]: !m[curId] }))}
                  style={{ color: marked[curId] ? 'var(--warn)' : undefined }}
                >
                  <Flag size={15} fill={marked[curId] ? 'currentColor' : 'none'} />
                  {marked[curId] ? '已标记' : '标记跳过'}
                </button>
              </div>
            </div>

            <div className="q-stem">{idx + 1}. {curQ.stem}</div>

            {curQ.type === 'judge' ? (
              <div className="judge-row">
                {(['true', 'false'] as const).map((val) => (
                  <button
                    key={val}
                    className={`judge-btn ${curAns === val ? 'selected' : ''}`}
                    onClick={() => pickOption(val)}
                  >
                    {val === 'true' ? <><Check size={18} /> 正确（√）</> : <><X size={18} /> 错误（×）</>}
                  </button>
                ))}
              </div>
            ) : (
              <div className="options-list">
                {disp.options.map((opt) => {
                  const sel = Array.isArray(curAns) ? curAns.includes(opt.key) : curAns === opt.key;
                  return (
                    <button
                      key={opt.key}
                      className={`opt-btn ${sel ? 'selected' : ''}`}
                      onClick={() => pickOption(opt.key)}
                    >
                      <span className="opt-key">{opt.key}</span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="q-footer">
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
                  <ChevronLeft size={16} /> 上一题
                </button>
                {idx < active.questionIds.length - 1 ? (
                  <button className="btn btn-primary" onClick={() => setIdx(idx + 1)}>
                    下一题 <ChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    className="btn btn-ok"
                    onClick={() => {
                      const left = active.questionIds.length - answeredCount;
                      if (left === 0 || window.confirm(`还有 ${left} 题未作答，确定交卷吗？`)) submitExam();
                    }}
                  >
                    交卷评分
                  </button>
                )}
              </div>
              <button className="btn mobile-sheet-btn" onClick={() => setDrawerOpen(true)}>
                <Grid3x3 size={16} /> 答题卡 ({answeredCount}/{active.questionIds.length})
              </button>
            </div>
          </div>

          <div className="card card-compact sheet-panel">{renderSheet()}</div>
        </div>

        {drawerOpen && (
          <div className="drawer-overlay" onClick={() => setDrawerOpen(false)}>
            <div className="drawer-body" onClick={(e) => e.stopPropagation()}>
              {renderSheet()}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Lobby view
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="section-title">
          <Shuffle size={18} color="var(--accent)" />
          自定义随机模拟机考
        </div>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 14 }}>
          <div className="field">
            <label>单选（1分/题）</label>
            <input className="input" type="number" min={0} max={200} value={singleN} onChange={(e) => setSingleN(Number(e.target.value) || 0)} />
          </div>
          <div className="field">
            <label>多选（2分/题）</label>
            <input className="input" type="number" min={0} max={100} value={multiN} onChange={(e) => setMultiN(Number(e.target.value) || 0)} />
          </div>
          <div className="field">
            <label>判断（1分/题）</label>
            <input className="input" type="number" min={0} max={100} value={judgeN} onChange={(e) => setJudgeN(Number(e.target.value) || 0)} />
          </div>
          <div className="field">
            <label>限时（分钟）</label>
            <input className="input" type="number" min={5} max={180} value={mins} onChange={(e) => setMins(Number(e.target.value) || 60)} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => startCustom()}>
            <Play size={15} /> 开始随机组卷
          </button>
          <button className="btn" onClick={() => startCustom(40, 10, 10, 60, '标准模拟机考（40+10+10）')}>
            标准卷（40+10+10）
          </button>
          <button className="btn" onClick={() => startCustom(80, 30, 10, 90, '高强度模拟机考（80+30+10）')}>
            高强度卷（80+30+10）
          </button>
        </div>
      </div>

      <div>
        <div className="filter-bar">
          <div className="seg-tabs">
            {(['ALL', '真题', '机考', '模拟', '专项'] as const).map((c) => (
              <button key={c} className={`seg-tab ${catTab === c ? 'active' : ''}`} onClick={() => setCatTab(c)}>
                {c === 'ALL' ? `全部套卷（${papers.length}）` : c}
              </button>
            ))}
          </div>
        </div>

        <div className="paper-grid">
          {filteredPapers.map((p) => {
            const latest = history.find((h) => h.paperId === p.id);
            return (
              <div key={p.id} className="card card-compact paper-card">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <span className={`tag ${p.category === '真题' ? 'tag-accent' : p.category === '机考' ? 'tag-info' : ''}`}>
                      {p.category}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {p.questionIds.length} 题 · {p.durationMinutes} 分钟
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{p.name}</div>
                  <div className="secondary" style={{ fontSize: 12.5, marginTop: 2 }}>{p.description}</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {latest ? `上次：${latest.score}/${latest.maxScore} 分` : '尚未作答'}
                  </span>
                  <button className="btn btn-sm btn-primary" onClick={() => startPaper(p)}>
                    开始模考
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {history.length > 0 && (
        <div className="card">
          <div className="section-title">模考历史记录（自动同步至云端）</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {history.slice(0, 12).map((h) => (
              <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-subtle)', fontSize: 13.5, flexWrap: 'wrap' }}>
                <div>
                  <strong>{h.title}</strong>
                  <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>
                    {new Date(h.finishedAt).toLocaleString('zh-CN', { hour12: false })}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontWeight: 700, color: h.score / Math.max(1, h.maxScore) >= 0.6 ? 'var(--ok)' : 'var(--err)' }}>
                    {h.score}/{h.maxScore} 分
                  </span>
                  {h.wrongIds.length > 0 && (
                    <button className="btn btn-sm" onClick={() => onReviewWrongs(h.wrongIds, `${h.title}·错题`)}>
                      错题({h.wrongIds.length})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
