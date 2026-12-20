import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Lightbulb, Clock, BookMarked } from 'lucide-react';
import type { NotesData } from '../types';

interface NotesViewProps {
  notes: NotesData;
}

export const NotesView: React.FC<NotesViewProps> = ({ notes }) => {
  const [tab, setTab] = useState<'tips' | 'core' | 'kp'>('tips');
  const [query, setQuery] = useState('');
  const [openIdx, setOpenIdx] = useState<number>(0);

  const q = query.trim().toLowerCase();

  const filteredCore = useMemo(() => {
    if (!q) return notes.coreChapters;
    return notes.coreChapters
      .map((ch) => ({
        ...ch,
        items: ch.items.filter((it) => it.toLowerCase().includes(q) || ch.title.toLowerCase().includes(q)),
      }))
      .filter((ch) => ch.items.length > 0);
  }, [notes.coreChapters, q]);

  const filteredKp = useMemo(() => {
    if (!q) return notes.bank80KeyPoints;
    return notes.bank80KeyPoints
      .map((ch) => ({
        ...ch,
        points: ch.points.filter((pt) => pt.toLowerCase().includes(q) || ch.chapter.toLowerCase().includes(q)),
      }))
      .filter((ch) => ch.points.length > 0);
  }, [notes.bank80KeyPoints, q]);

  return (
    <div>
      <div className="filter-bar" style={{ justifyContent: 'space-between' }}>
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'tips' ? 'active' : ''}`} onClick={() => setTab('tips')}>
            机考技巧 &amp; 时间线
          </button>
          <button className={`seg-tab ${tab === 'core' ? 'active' : ''}`} onClick={() => setTab('core')}>
            核心考点大纲（{notes.coreChapters.length} 章）
          </button>
          <button className={`seg-tab ${tab === 'kp' ? 'active' : ''}`} onClick={() => setTab('kp')}>
            章节要点汇总（{notes.bank80KeyPoints.length} 章）
          </button>
        </div>

        {tab !== 'tips' && (
          <div style={{ position: 'relative', minWidth: 220, flex: '0 1 280px' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="搜索知识点关键词..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {tab === 'tips' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="section-title">
              <Lightbulb size={18} color="var(--warn)" />
              重点分组速记
            </div>
            <div className="quick-grid" style={{ marginBottom: 0 }}>
              {notes.examTips.threeGroups.map((g) => (
                <div key={g.label} className="card card-compact" style={{ background: 'var(--bg-subtle)' }}>
                  <div style={{ fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>{g.label}</div>
                  <div style={{ fontSize: 13.5 }}>{g.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-title">
              <BookMarked size={18} color="var(--accent)" />
              高频易混词对照
            </div>
            <div className="chapter-grid">
              {notes.examTips.sixAnchors.map((a) => (
                <div key={a.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 9, background: 'var(--bg-subtle)', fontSize: 13.5 }}>
                  <span style={{ fontWeight: 700, flexShrink: 0 }}>{a.key}</span>
                  <span style={{ color: 'var(--accent)', fontWeight: 600, textAlign: 'right' }}>{a.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-title">
              <Clock size={18} color="var(--info)" />
              关键时间线（示例）
            </div>
            <div className="timeline">
              {notes.examTips.timeline.map((t) => (
                <div key={t.year + t.event} className="timeline-row">
                  <span className="tl-year">{t.year}</span>
                  <span className="tl-event">{t.event}</span>
                  <span className="tl-note">{t.note}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-title">机考应试技巧与排除口诀</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {notes.examTips.sections.map((sec) => (
                <div key={sec.id}>
                  <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6 }}>{sec.heading}</div>
                  <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.75 }}>
                    {sec.points.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'core' && (
        <div>
          {filteredCore.length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center' }}>没有匹配“{query}”的考点。</div>
          ) : (
            filteredCore.map((ch, idx) => {
              const isOpen = !!q || openIdx === idx;
              return (
                <div key={ch.title} className="accordion-item">
                  <button className="accordion-head" onClick={() => setOpenIdx(isOpen ? -1 : idx)}>
                    <span>{ch.title}</span>
                    {isOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                  </button>
                  {isOpen && (
                    <div className="accordion-body">
                      {ch.items.map((it, i) => (
                        <p
                          key={i}
                          style={{
                            fontWeight: /^[★▲]|\d+[．\.]/.test(it) ? 600 : 400,
                            color: /^[★▲]/.test(it) ? 'var(--text)' : undefined,
                          }}
                        >
                          {it}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'kp' && (
        <div className="chapter-grid">
          {filteredKp.map((ch) => (
            <div key={ch.chapter} className="card card-compact">
              <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 8 }}>{ch.chapter}</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.7 }}>
                {ch.points.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
