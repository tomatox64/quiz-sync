import type {
  ExamRecord,
  QuestionProgress,
  SubjectiveProgress,
  SyncProgressPayload,
} from '../types';
import { createDefaultPrefs, getDeviceId } from '../storage/local';

/**
 * Conflict-free incremental merge between local and remote progress payloads.
 * - Per-question: take latest updatedAt for state fields, while taking max of monotonic counters if same session diverged.
 * - Per-subjective: take latest updatedAt.
 * - Exam history: union by id, sorted newest first.
 * - Daily log: take max count per date (so answering 10 on phone + 15 on PC won't lose records).
 * - Prefs: LWW by updatedAt (tokens are never part of SyncProgressPayload!).
 */
export function mergeProgress(
  local: SyncProgressPayload,
  remote: SyncProgressPayload
): SyncProgressPayload {
  const mergedQuestions: Record<string, QuestionProgress> = { ...local.questions };
  for (const [qid, rq] of Object.entries(remote.questions ?? {})) {
    const lq = mergedQuestions[qid];
    if (!lq) {
      mergedQuestions[qid] = rq;
      continue;
    }
    const lTime = lq.updatedAt ?? 0;
    const rTime = rq.updatedAt ?? 0;
    const newer = rTime >= lTime ? rq : lq;
    const older = rTime >= lTime ? lq : rq;
    mergedQuestions[qid] = {
      ...older,
      ...newer,
      // Keep max monotonic counters so simultaneous practice on 2 devices preserves effort counts
      attempts: Math.max(lq.attempts ?? 0, rq.attempts ?? 0, (newer.attempts ?? 0)),
      correct: Math.max(lq.correct ?? 0, rq.correct ?? 0),
      wrong: Math.max(lq.wrong ?? 0, rq.wrong ?? 0),
      updatedAt: Math.max(lTime, rTime),
    };
  }

  const mergedSubjective: Record<string, SubjectiveProgress> = { ...local.subjective };
  for (const [sid, rs] of Object.entries(remote.subjective ?? {})) {
    const ls = mergedSubjective[sid];
    if (!ls || (rs.updatedAt ?? 0) >= (ls.updatedAt ?? 0)) {
      mergedSubjective[sid] = {
        ...rs,
        reviews: Math.max(ls?.reviews ?? 0, rs.reviews ?? 0),
      };
    } else {
      mergedSubjective[sid] = {
        ...ls,
        reviews: Math.max(ls.reviews ?? 0, rs.reviews ?? 0),
      };
    }
  }

  const examMap = new Map<string, ExamRecord>();
  for (const rec of [...(local.examHistory ?? []), ...(remote.examHistory ?? [])]) {
    if (!rec?.id) continue;
    const prev = examMap.get(rec.id);
    if (!prev || rec.finishedAt >= prev.finishedAt) {
      examMap.set(rec.id, rec);
    }
  }
  const mergedExams = [...examMap.values()].sort((a, b) => b.finishedAt - a.finishedAt).slice(0, 100);

  const mergedDaily: Record<string, number> = { ...(local.dailyLog ?? {}) };
  for (const [day, count] of Object.entries(remote.dailyLog ?? {})) {
    mergedDaily[day] = Math.max(mergedDaily[day] ?? 0, count ?? 0);
  }

  const lPrefT = local.prefs?.updatedAt ?? 0;
  const rPrefT = remote.prefs?.updatedAt ?? 0;
  const mergedPrefs = {
    ...createDefaultPrefs(),
    ...(rPrefT > lPrefT ? remote.prefs : local.prefs),
  };

  const lLastT = local.lastPractice?.updatedAt ?? 0;
  const rLastT = remote.lastPractice?.updatedAt ?? 0;
  const mergedLast = rLastT > lLastT ? remote.lastPractice : local.lastPractice;

  const mergedCursors = { ...(local.practiceCursors ?? {}) };
  for (const [label, rc] of Object.entries(remote.practiceCursors ?? {})) {
    const lc = mergedCursors[label];
    if (!lc || (rc?.updatedAt ?? 0) >= (lc.updatedAt ?? 0)) {
      mergedCursors[label] = rc;
    }
  }

  return {
    schemaVersion: 1,
    updatedAt: Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0),
    deviceId: getDeviceId(),
    questions: mergedQuestions,
    subjective: mergedSubjective,
    examHistory: mergedExams,
    dailyLog: mergedDaily,
    prefs: mergedPrefs,
    lastPractice: mergedLast,
    practiceCursors: mergedCursors,
  };
}
