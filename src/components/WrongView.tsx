import React, { useMemo, useState } from 'react';
import { AlertCircle, Star, AlertTriangle, Play, CheckCircle2, Trash2 } from 'lucide-react';
import type { Paper, Question, QuestionProgress } from '../types';
import { TYPE_LABEL, buildPaperProvenanceMap, formatAnswerLabel, formatProvenanceFull } from '../utils/quiz';

interface WrongViewProps {
  questions: Question[];
  papers: Paper[];
  progressMap: Record<string, QuestionProgress>;
  wrongRemoveStreak: number;
  onStartPractice: (label: string, questionIds: string[], memorize?: boolean) => void;
  onRemoveFromWrong: (qid: string) => void;
  onClearWrongBook: () => void;
  onToggleStar: (qid: string) => void;
}

export const WrongView: React.FC<WrongViewProps> = ({
  questions,
  papers,
  progressMap,
  wrongRemoveStreak,
  onStartPractice,
  onRemoveFromWrong,
  onClearWrongBook,
  onToggleStar,
}) => {
  const [tab, setTab] = useState<'wrong' | 'starred' | 'review'>('wrong');
  const provMap = useMemo(() => buildPaperProvenanceMap(papers), [papers]);

  const lists = useMemo(() => {
    const wrong = questions.filter((q) => progressMap[q.id]?.inWrongBook);
    const starred = questions.filter((q) => progressMap[q.id]?.starred);
    const review = questions.filter((q) => q.needsReview || progressMap[q.id]?.flagged);
    return { wrong, starred, review };
  }, [questions, progressMap]);

  const currentList = lists[tab];

  return (
    <div>
      <div className="filter-bar" style={{ justifyContent: 'space-between' }}>
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'wrong' ? 'active' : ''}`} onClick={() => setTab('wrong')}>
            错题本（{lists.wrong.length}）
          </button>
          <button className={`seg-tab ${tab === 'starred' ? 'active' : ''}`} onClick={() => setTab('starred')}>
            收藏夹（{lists.starred.length}）
          </button>
          <button className={`seg-tab ${tab === 'review' ? 'active' : ''}`} onClick={() => setTab('review')}>
            疑错/待核对（{lists.review.length}）
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {currentList.length > 0 && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() =>
                onStartPractice(
                  tab === 'wrong' ? '错题重练' : tab === 'starred' ? '收藏快刷' : '疑错复核',
                  currentList.map((q) => q.id)
                )
              }
            >
              <Play size={14} /> 全部重练
            </button>
          )}
          {tab === 'wrong' && lists.wrong.length > 0 && (
            <button
              className="btn btn-sm"
              onClick={() => {
                if (window.confirm('确定清空错题本吗？（历史正确率保留）')) onClearWrongBook();
              }}
            >
              <Trash2 size={14} /> 清空错题本
            </button>
          )}
        </div>
      </div>

      {tab === 'wrong' && (
        <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
          同一题连续答对 <strong>{wrongRemoveStreak}</strong> 次将自动移出错题本；也可手动点击“移出”。
        </div>
      )}

      {currentList.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          {tab === 'wrong' ? (
            <>
              <CheckCircle2 size={32} color="var(--ok)" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 16 }}>错题本是空的</div>
              <div className="muted" style={{ fontSize: 13 }}>继续刷题或模拟机考，答错的题会自动收进来。</div>
            </>
          ) : tab === 'starred' ? (
            <>
              <Star size={32} color="var(--warn)" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 16 }}>还没有收藏题目</div>
              <div className="muted" style={{ fontSize: 13 }}>刷题时点击右上角星标（或按 F 键）收藏易混题。</div>
            </>
          ) : (
            <>
              <AlertTriangle size={32} color="var(--warn)" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 16 }}>没有待核对题目</div>
            </>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {currentList.map((q) => {
            const p = progressMap[q.id];
            return (
              <div key={q.id} className="card card-compact">
                <div className="q-meta" style={{ marginBottom: 6 }}>
                  <span className="tag tag-accent">{TYPE_LABEL[q.type]}</span>
                  <span className="tag">{q.chapter}</span>
                  {tab === 'wrong' && p && (
                    <span className="tag tag-warn">错 {p.wrong} 次 · 连对 {p.streak}/{wrongRemoveStreak}</span>
                  )}
                  <div className="q-meta-right">
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => onToggleStar(q.id)}
                      style={{ color: p?.starred ? 'var(--warn)' : undefined }}
                    >
                      <Star size={15} fill={p?.starred ? 'currentColor' : 'none'} />
                    </button>
                    {tab === 'wrong' && (
                      <button className="btn btn-sm" onClick={() => onRemoveFromWrong(q.id)}>
                        移出
                      </button>
                    )}
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => onStartPractice('单题复练', [q.id])}
                    >
                      练此题
                    </button>
                  </div>
                </div>
                <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 6 }}>{q.stem}</div>
                <div style={{ fontSize: 13, color: 'var(--ok)', fontWeight: 600 }}>
                  参考答案：{formatAnswerLabel(q.type, q.answer)}
                  {q.type !== 'judge' && (
                    <span className="secondary" style={{ fontWeight: 400, marginLeft: 8 }}>
                      {(Array.isArray(q.answer) ? q.answer : [q.answer])
                        .map((k) => q.options.find((o) => o.key === k)?.text)
                        .filter(Boolean)
                        .join('；')}
                    </span>
                  )}
                </div>
                {q.analysis && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '8px 11px',
                      borderRadius: 8,
                      background: 'var(--bg-subtle)',
                      fontSize: 13.5,
                      lineHeight: 1.65,
                      color: 'var(--text)',
                    }}
                  >
                    <strong style={{ color: 'var(--accent)', marginRight: 6 }}>解析</strong>
                    {q.analysis}
                  </div>
                )}
                <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>
                  出处：{formatProvenanceFull(q, provMap)}
                </div>
                {q.reviewNote && (
                  <div className="review-banner" style={{ marginTop: 8 }}>
                    <AlertCircle size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                    {q.reviewNote}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
