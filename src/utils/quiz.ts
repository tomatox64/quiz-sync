import type { OptionItem, Paper, Question, QuestionType } from '../types';

export const TYPE_LABEL: Record<QuestionType, string> = {
  single: '单选',
  multi: '多选',
  judge: '判断',
};

export const SUBJ_TYPE_LABEL: Record<string, string> = {
  short: '简答',
  material: '材料分析',
  critique: '辨析',
  essay: '论述',
};

const DISPLAY_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Stable seeded PRNG (Mulberry32) so option shuffle stays consistent during a session */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleArray<T>(arr: T[], seed?: number): T[] {
  const copy = [...arr];
  const rand = seed !== undefined ? mulberry32(seed) : Math.random;
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface DisplayedQuestion {
  question: Question;
  options: (OptionItem & { origKey: string })[];
  correctDisplayAnswer: string | string[];
}

/** Map a question's options with optional deterministic shuffle, remapping the correct answer letters! */
export function buildDisplayedQuestion(
  q: Question,
  shuffleOptions: boolean,
  sessionSeed: number
): DisplayedQuestion {
  if (q.type === 'judge' || !shuffleOptions || q.options.length === 0) {
    return {
      question: q,
      options: q.options.map((o) => ({ ...o, origKey: o.key })),
      correctDisplayAnswer: q.answer,
    };
  }
  // Keep options with "以上都"/"都不对"/"以上选项" in original order to preserve meaning!
  const hasPositionalRef = q.options.some((o) =>
    /以上(都|均|全部|各项|选项)|AB都|ABC|A和B|B和C|①②③/.test(o.text)
  );
  if (hasPositionalRef) {
    return {
      question: q,
      options: q.options.map((o) => ({ ...o, origKey: o.key })),
      correctDisplayAnswer: q.answer,
    };
  }

  const seed = hashString(`${sessionSeed}:${q.id}`);
  const shuffled = shuffleArray(q.options, seed);
  const origToNew: Record<string, string> = {};
  const mapped = shuffled.map((o, idx) => {
    const newKey = DISPLAY_KEYS[idx] ?? o.key;
    origToNew[o.key] = newKey;
    return { key: newKey, text: o.text, origKey: o.key };
  });

  const correctDisplayAnswer =
    q.type === 'single'
      ? origToNew[q.answer as string] ?? q.answer
      : (q.answer as string[]).map((k) => origToNew[k] ?? k).sort();

  return {
    question: q,
    options: mapped,
    correctDisplayAnswer,
  };
}

export interface GradeResult {
  isCorrect: boolean;
  isPartial: boolean;
  ratio: number; // 0..1
}

export function gradeAnswer(
  qType: QuestionType,
  correct: string | string[],
  userAnswer: string | string[] | undefined,
  strictMulti: boolean
): GradeResult {
  if (!userAnswer || (Array.isArray(userAnswer) && userAnswer.length === 0)) {
    return { isCorrect: false, isPartial: false, ratio: 0 };
  }
  if (qType === 'single' || qType === 'judge') {
    const ok = String(userAnswer) === String(correct);
    return { isCorrect: ok, isPartial: false, ratio: ok ? 1 : 0 };
  }
  const cSet = new Set(Array.isArray(correct) ? correct : [correct]);
  const uSet = new Set(Array.isArray(userAnswer) ? userAnswer : [userAnswer]);
  const hasWrong = [...uSet].some((k) => !cSet.has(k));
  if (hasWrong) {
    return { isCorrect: false, isPartial: false, ratio: 0 };
  }
  if (uSet.size === cSet.size) {
    return { isCorrect: true, isPartial: false, ratio: 1 };
  }
  // Subset (少选)
  if (strictMulti) {
    return { isCorrect: false, isPartial: true, ratio: 0 };
  }
  return { isCorrect: false, isPartial: true, ratio: 0.5 };
}

export function formatAnswerLabel(qType: QuestionType, ans: string | string[]): string {
  if (qType === 'judge') {
    return ans === 'true' ? '正确（√）' : '错误（×）';
  }
  if (Array.isArray(ans)) {
    return [...ans].sort().join('');
  }
  return ans;
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeShort(ts?: number): string {
  if (!ts) return '未同步';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export interface ProvenanceEntry {
  paperId: string;
  paperName: string;
  category: string;
  num: number;
}

/** Map question ID -> exact papers & question numbers where it appears */
export function buildPaperProvenanceMap(papers: Paper[]): Map<string, ProvenanceEntry[]> {
  const map = new Map<string, ProvenanceEntry[]>();
  for (const p of papers) {
    p.questionIds.forEach((qid, idx) => {
      const list = map.get(qid) ?? [];
      list.push({
        paperId: p.id,
        paperName: p.name,
        category: p.category,
        num: idx + 1,
      });
      map.set(qid, list);
    });
  }
  return map;
}

export function formatProvenanceFull(
  q: Question,
  provMap: Map<string, ProvenanceEntry[]>
): string {
  const entries = provMap.get(q.id) ?? [];
  const parts = entries.map((e) => `${e.paperName} 第${e.num}题`);
  if (q.sources.includes('80页题库')) {
    parts.push(`80页题库（${q.chapter}）`);
  }
  if (parts.length === 0) {
    return q.sources.join('、');
  }
  return parts.join(' · ');
}

export function formatProvenanceShort(
  q: Question,
  provMap: Map<string, ProvenanceEntry[]>
): string {
  const entries = provMap.get(q.id) ?? [];
  if (entries.length === 0) {
    return q.sources.join('、');
  }
  const realExam = entries.find((e) => e.category === '真题');
  const first = realExam ?? entries[0];
  const totalCount = entries.length + (q.sources.includes('80页题库') ? 1 : 0);
  if (totalCount <= 1) {
    return `${first.paperName} #${first.num}`;
  }
  return `${first.paperName} #${first.num} 等 ${totalCount} 处`;
}
