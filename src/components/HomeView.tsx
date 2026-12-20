import React, { useMemo } from 'react';
import {
  Flame,
  Play,
  ClipboardCheck,
  AlertCircle,
  BookOpen,
  Lightbulb,
  Star,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import type { Paper, Question, SubjectiveItem, SyncProgressPayload } from '../types';
import { getTodayKey } from '../utils/quiz';

interface HomeViewProps {
  questions: Question[];
  papers: Paper[];
  subjective: SubjectiveItem[];
  progress: SyncProgressPayload;
  onStartPractice: (opts: {
    label: string;
    questionIds: string[];
    startIndex?: number;
    memorize?: boolean;
  }) => void;
  onNavigate: (view: 'practice' | 'exam' | 'wrong' | 'subjective' | 'notes' | 'sync') => void;
  onOpenPaper: (paper: Paper) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  questions,
  subjective,
  progress,
  onStartPractice,
  onNavigate,
  onOpenPaper,
  papers,
}) => {
  const stats = useMemo(() => {
    const total = questions.length;
    let answered = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    let wrongCount = 0;
    let starredCount = 0;
    let reviewCount = 0;
    let highFreqTotal = 0;
    let highFreqDone = 0;

    const byChapter = new Map<string, { total: number; done: number; ids: string[] }>();

    for (const q of questions) {
      const p = progress.questions[q.id];
      const ch = byChapter.get(q.chapter) ?? { total: 0, done: 0, ids: [] };
      ch.total++;
      ch.ids.push(q.id);
      if (q.freq >= 2) {
        highFreqTotal++;
      }
      if (q.needsReview) reviewCount++;
      if (p) {
        if (p.attempts > 0) {
          answered++;
          ch.done++;
          if (q.freq >= 2) highFreqDone++;
          totalAttempts += p.attempts;
          totalCorrect += p.correct;
        }
        if (p.inWrongBook) wrongCount++;
        if (p.starred) starredCount++;
      }
      byChapter.set(q.chapter, ch);
    }

    const todayKey = getTodayKey();
    const todayDone = progress.dailyLog[todayKey] ?? 0;
    const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    const subjKnown = Object.values(progress.subjective).filter((s) => s.status === 'known').length;

    const chapters = [...byChapter.entries()]
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.total - a.total);

    return {
      total,
      answered,
      accuracy,
      wrongCount,
      starredCount,
      reviewCount,
      highFreqTotal,
      highFreqDone,
      todayDone,
      pct,
      subjKnown,
      chapters,
    };
  }, [questions, progress]);

  const highFreqIds = useMemo(
    () => questions.filter((q) => q.freq >= 2).sort((a, b) => b.examFreq - a.examFreq || b.freq - a.freq).map((q) => q.id),
    [questions]
  );

  const unansweredIds = useMemo(
    () => questions.filter((q) => !(progress.questions[q.id]?.attempts > 0)).map((q) => q.id),
    [questions, progress]
  );

  const latestExamPapers = papers.filter((p) => p.category === '真题').slice(0, 2);

  const r = 40;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - stats.pct / 100);

  return (
    <div>
      <div className="hero-grid">
        <div className="hero-card">
          <div>
            <div className="hero-eyebrow">QuizSync · 纯静态多端刷题平台</div>
            <h1 className="hero-title">全库 {stats.total} 题 · 离线秒刷 · 多端同步</h1>
            <p className="secondary" style={{ margin: 0, fontSize: 13.5 }}>
              默认开启<strong>选项乱序</strong>、<strong>严格多选计分</strong>与<strong>选错自动显示解析</strong>，通过 Gitee / GitLab 私有仓库实现手机电脑无缝接力。
            </p>
          </div>
          <div className="hero-actions">
            <button
              className="btn btn-primary"
              onClick={() =>
                onStartPractice({
                  label: '高频真题冲刺',
                  questionIds: highFreqIds,
                })
              }
            >
              <Flame size={16} />
              刷高频题（{stats.highFreqTotal} 题）
            </button>
            {progress.lastPractice?.questionIds?.length ? (
              <button
                className="btn"
                onClick={() =>
                  onStartPractice({
                    label: progress.lastPractice!.label || '继续练习',
                    questionIds: progress.lastPractice!.questionIds!,
                    startIndex: progress.lastPractice!.index ?? 0,
                  })
                }
              >
                <RotateCcw size={15} />
                继续：{progress.lastPractice.label || '上次进度'}
              </button>
            ) : null}
            <button
              className="btn"
              onClick={() =>
                onStartPractice({
                  label: '未做新题',
                  questionIds: unansweredIds.length ? unansweredIds : questions.map((q) => q.id),
                })
              }
            >
              <Play size={15} />
              刷未做题（{unansweredIds.length}）
            </button>
            <button className="btn" onClick={() => onNavigate('exam')}>
              <ClipboardCheck size={15} />
              模拟机考
            </button>
          </div>
        </div>

        <div className="card progress-card">
          <div className="ring-wrap">
            <svg width="96" height="96" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={r}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth="9"
              />
              <circle
                cx="48"
                cy="48"
                r={r}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 48 48)"
                style={{ transition: 'stroke-dashoffset 0.4s ease' }}
              />
            </svg>
            <div className="ring-center">
              <span className="ring-pct">{stats.pct}%</span>
              <span className="ring-label">总进度</span>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
              今日已刷 {stats.todayDone} / {progress.prefs.dailyGoal} 题
            </div>
            <div className="bar-track" style={{ marginBottom: 10 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${Math.min(100, Math.round((stats.todayDone / Math.max(1, progress.prefs.dailyGoal)) * 100))}%`,
                  background: stats.todayDone >= progress.prefs.dailyGoal ? 'var(--ok)' : 'var(--accent)',
                }}
              />
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              已覆盖 {stats.answered} / {stats.total} 题 · 主观卡掌握 {stats.subjKnown} / {subjective.length}
            </div>
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">累计正确率</div>
          <div className="stat-value" style={{ color: stats.accuracy >= 80 ? 'var(--ok)' : undefined }}>
            {stats.accuracy}%
          </div>
          <div className="stat-sub">按答过的所有次统计</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">高频题覆盖</div>
          <div className="stat-value">
            {stats.highFreqDone}
            <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>/{stats.highFreqTotal}</span>
          </div>
          <div className="stat-sub">跨卷重复出现 ≥ 2 次</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('wrong')}>
          <div className="stat-label">待消灭错题</div>
          <div className="stat-value" style={{ color: stats.wrongCount > 0 ? 'var(--err)' : 'var(--ok)' }}>
            {stats.wrongCount}
          </div>
          <div className="stat-sub">连对 {progress.prefs.wrongRemoveStreak} 次自动移出</div>
        </div>
        <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('wrong')}>
          <div className="stat-label">收藏 / 待核对</div>
          <div className="stat-value">
            {stats.starredCount}
            <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}> / {stats.reviewCount}</span>
          </div>
          <div className="stat-sub">含原卷疑错交叉校验题</div>
        </div>
      </div>

      <div className="quick-grid">
        <button
          className="quick-card"
          onClick={() => onStartPractice({ label: '高频真题冲刺', questionIds: highFreqIds })}
        >
          <div className="quick-icon"><Flame size={19} /></div>
          <div className="quick-title">高频冲刺</div>
          <div className="quick-desc">按真题出现频次排序，考前优先啃下重复度最高的 {stats.highFreqTotal} 道题。</div>
        </button>

        <button className="quick-card" onClick={() => onNavigate('wrong')}>
          <div className="quick-icon" style={{ background: 'var(--err-soft)', color: 'var(--err)' }}>
            <AlertCircle size={19} />
          </div>
          <div className="quick-title">错题本与收藏</div>
          <div className="quick-desc">集中消灭 {stats.wrongCount} 道错题，另有 {stats.reviewCount} 道跨卷校验疑错题可复核。</div>
        </button>

        <button className="quick-card" onClick={() => onNavigate('exam')}>
          <div className="quick-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <ClipboardCheck size={19} />
          </div>
          <div className="quick-title">模拟机考 &amp; 真题</div>
          <div className="quick-desc">倒计时 + 答题卡 + 严格多选计分，支持随机组卷与自定义套卷。</div>
        </button>

        <button className="quick-card" onClick={() => onNavigate('subjective')}>
          <div className="quick-icon" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
            <BookOpen size={19} />
          </div>
          <div className="quick-title">主观题背诵卡片</div>
          <div className="quick-desc">{subjective.length} 道简答、辨析、材料分析与论述题，支持自评掌握度同步。</div>
        </button>

        <button className="quick-card" onClick={() => onNavigate('notes')}>
          <div className="quick-icon" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
            <Lightbulb size={19} />
          </div>
          <div className="quick-title">考前速记 &amp; 技巧</div>
          <div className="quick-desc">结构化速记卡片、时间线、应试技巧及全章核心要点。</div>
        </button>

        <button
          className="quick-card"
          onClick={() =>
            onStartPractice({
              label: '收藏题目重刷',
              questionIds: questions.filter((q) => progress.questions[q.id]?.starred).map((q) => q.id),
            })
          }
          disabled={stats.starredCount === 0}
          style={{ opacity: stats.starredCount === 0 ? 0.65 : 1 }}
        >
          <div className="quick-icon"><Star size={19} /></div>
          <div className="quick-title">收藏夹快刷</div>
          <div className="quick-desc">{stats.starredCount > 0 ? `共收藏 ${stats.starredCount} 道重点题，点击立即重刷。` : '做题时点星标或按 F 键加入收藏。'}</div>
        </button>
      </div>

      {latestExamPapers.length > 0 && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-title">
            <ClipboardCheck size={17} color="var(--accent)" />
            最新真题直达
          </div>
          <div className="paper-grid">
            {latestExamPapers.map((p) => (
              <div key={p.id} className="card card-compact" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {p.questionIds.length} 道客观题 · {p.durationMinutes} 分钟
                  </div>
                </div>
                <button className="btn btn-sm btn-primary" onClick={() => onOpenPaper(p)}>
                  开始 <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-title">章节进度总览（点击进入专项）</div>
        <div className="chapter-grid">
          {stats.chapters.map((ch) => {
            const cp = ch.total > 0 ? Math.round((ch.done / ch.total) * 100) : 0;
            return (
              <button
                key={ch.name}
                className="chapter-row"
                onClick={() => onStartPractice({ label: ch.name, questionIds: ch.ids })}
              >
                <div className="chapter-row-top">
                  <span>{ch.name}</span>
                  <span className="muted" style={{ fontWeight: 600, fontSize: 12 }}>
                    {ch.done}/{ch.total} ({cp}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${cp}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
