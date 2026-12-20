import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Search, Star } from 'lucide-react';
import type { SubjectiveItem, SubjectiveProgress, SubjectiveStatus, SubjectiveType } from '../types';
import { SUBJ_TYPE_LABEL } from '../utils/quiz';

interface SubjectiveViewProps {
  items: SubjectiveItem[];
  progressMap: Record<string, SubjectiveProgress>;
  onRate: (id: string, status: SubjectiveStatus) => void;
  onToggleStar: (id: string) => void;
}

const STATUS_LABEL: Record<SubjectiveStatus, string> = {
  unknown: '未掌握',
  fuzzy: '模糊',
  known: '已掌握',
};

export const SubjectiveView: React.FC<SubjectiveViewProps> = ({
  items,
  progressMap,
  onRate,
  onToggleStar,
}) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | SubjectiveType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubjectiveStatus | 'starred'>('ALL');
  const [query, setQuery] = useState('');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (typeFilter !== 'ALL' && it.type !== typeFilter) return false;
      const p = progressMap[it.id];
      const st: SubjectiveStatus = p?.status ?? 'unknown';
      if (statusFilter === 'starred' && !p?.starred) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'starred' && st !== statusFilter) return false;
      if (q && !it.question.toLowerCase().includes(q) && !it.answer.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, typeFilter, statusFilter, query, progressMap]);

  const counts = useMemo(() => {
    let known = 0;
    let fuzzy = 0;
    for (const it of items) {
      const st = progressMap[it.id]?.status;
      if (st === 'known') known++;
      else if (st === 'fuzzy') fuzzy++;
    }
    return { known, fuzzy, unknown: items.length - known - fuzzy };
  }, [items, progressMap]);

  return (
    <div>
      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 14 }}>
        <div className="stat-card">
          <div className="stat-label">已掌握</div>
          <div className="stat-value" style={{ color: 'var(--ok)' }}>{counts.known}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">印象模糊</div>
          <div className="stat-value" style={{ color: 'var(--warn)' }}>{counts.fuzzy}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">待背诵</div>
          <div className="stat-value">{counts.unknown}</div>
        </div>
      </div>

      <div className="filter-bar">
        <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="ALL">全部主观题（{items.length}）</option>
          <option value="short">简答题</option>
          <option value="material">材料分析题</option>
          <option value="critique">辨析题</option>
          <option value="essay">论述题</option>
        </select>

        <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="ALL">全部状态</option>
          <option value="unknown">待背诵</option>
          <option value="fuzzy">模糊</option>
          <option value="known">已掌握</option>
          <option value="starred">已收藏</option>
        </select>

        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="搜索题目或答案关键词..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <button
          className={`toggle-chip ${expandAll ? 'on' : ''}`}
          onClick={() => setExpandAll((v) => !v)}
        >
          {expandAll ? <EyeOff size={13} /> : <Eye size={13} />}
          {expandAll ? '收起全部答案' : '展开全部答案'}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 40 }}>没有匹配的主观题卡片。</div>
      ) : (
        filtered.map((it) => {
          const p = progressMap[it.id];
          const st: SubjectiveStatus = p?.status ?? 'unknown';
          const isOpen = expandAll || !!revealed[it.id];
          return (
            <div key={it.id} className="card card-compact subj-card">
              <div className="q-meta" style={{ marginBottom: 4 }}>
                <span className="tag tag-info">{SUBJ_TYPE_LABEL[it.type] ?? it.type}</span>
                <span className="tag">{it.chapter}</span>
                {st === 'known' && <span className="tag tag-ok">已掌握</span>}
                {st === 'fuzzy' && <span className="tag tag-warn">模糊</span>}
                <div className="q-meta-right">
                  <span className="muted" style={{ fontSize: 11.5 }}>{it.sources.join(' · ')}</span>
                  <button
                    className="btn btn-icon btn-ghost"
                    onClick={() => onToggleStar(it.id)}
                    style={{ color: p?.starred ? 'var(--warn)' : undefined }}
                  >
                    <Star size={16} fill={p?.starred ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              <div className="subj-q">{it.question}</div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  className="btn btn-sm"
                  onClick={() => setRevealed((prev) => ({ ...prev, [it.id]: !prev[it.id] }))}
                >
                  {isOpen ? <><EyeOff size={14} /> 隐藏答案</> : <><Eye size={14} /> 查看参考答案</>}
                </button>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  {(['unknown', 'fuzzy', 'known'] as const).map((s) => (
                    <button
                      key={s}
                      className={`btn btn-sm ${st === s ? (s === 'known' ? 'btn-ok' : s === 'fuzzy' ? 'btn-primary' : '') : ''}`}
                      onClick={() => onRate(it.id, s)}
                      style={st === s && s === 'unknown' ? { borderColor: 'var(--border-strong)', background: 'var(--bg-subtle)' } : undefined}
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </div>

              {isOpen && (
                <div className="subj-a">
                  <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--accent)', marginBottom: 4 }}>
                    参考答案与要点
                  </div>
                  {it.answer}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
