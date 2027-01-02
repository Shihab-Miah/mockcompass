/**
 * Persistent local attempt history & daily study-streak analytics helpers.
 * Pure functions tested by Node unit tests; zero backend required for Progress view.
 */
import type { IeltsQuestionType, SkillId } from '../types/ielts.ts';
import type { SpeakingEvaluationResult, WritingEvaluationResult } from './aiParser.ts';
import {
  calculateAverageHalfBand,
  calculateOverallBand,
  calculateWritingBand,
} from './answerNormalizer.ts';

export interface QuestionTypeResult {
  type: IeltsQuestionType;
  correct: number;
  total: number;
}

export interface QuestionScoreSnapshot {
  n: number;
  u: string;
  c: string;
  ok: boolean;
  status: 'correct' | 'wrong' | 'unanswered' | 'over-limit';
}

export interface AttemptRecord {
  id: string;
  skill: SkillId;
  testId?: string;
  subPart?: 'task1' | 'task2' | 'part1' | 'part2' | 'part3' | 'full';
  title: string;
  mode: 'practice' | 'exam';
  timestamp: number;
  band: number;
  rawCorrect?: number;
  rawTotal?: number;
  durationSec?: number;
  questionTypes?: QuestionTypeResult[];
  questionResults?: QuestionScoreSnapshot[];
  aiSummary?: WritingEvaluationResult | SpeakingEvaluationResult;
}

export interface ObjectiveSkillSummary {
  band: number;
  correct: number;
  total: number;
  wrong: number;
  unanswered: number;
  questionResults?: QuestionScoreSnapshot[];
  attempt: AttemptRecord;
}

export interface WritingTestSummary {
  overallBand: number;
  task1Band: number | null;
  task2Band: number | null;
  weightedRaw: number | null;
  isComplete: boolean;
  task1Attempt?: AttemptRecord;
  task2Attempt?: AttemptRecord;
}

export interface SpeakingTestSummary {
  overallBand: number;
  part1Band: number | null;
  part2Band: number | null;
  part3Band: number | null;
  fullBand: number | null;
  rawAvg: number;
  isComplete: boolean;
  part1Attempt?: AttemptRecord;
  part2Attempt?: AttemptRecord;
  part3Attempt?: AttemptRecord;
  fullAttempt?: AttemptRecord;
}

export interface TestScoreSummary {
  testId: string;
  listening?: ObjectiveSkillSummary;
  reading?: ObjectiveSkillSummary;
  writing?: WritingTestSummary;
  speaking?: SpeakingTestSummary;
  completedSkillCount: number;
  overallBand: number | null; // only populated when all 4 skills are present (official IELTS rule)
  latestTimestamp: number;
}

export interface DashboardSummary {
  totalAttempts: number;
  streakDays: number;
  todayMinutes: number;
  activeDaysLast7: boolean[]; // index 0 = 6 days ago, index 6 = today
  bySkill: Record<SkillId, { attempts: number; lastBand: number | null; avgBand: number | null; masteryPct: number }>;
  overallBandEstimate: number | null;
  weakQuestionTypes: Array<{ type: IeltsQuestionType; correct: number; total: number; pct: number }>;
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeDashboardSummary(attempts: AttemptRecord[], nowTs = Date.now()): DashboardSummary {
  const bySkill: DashboardSummary['bySkill'] = {
    listening: { attempts: 0, lastBand: null, avgBand: null, masteryPct: 0 },
    reading: { attempts: 0, lastBand: null, avgBand: null, masteryPct: 0 },
    writing: { attempts: 0, lastBand: null, avgBand: null, masteryPct: 0 },
    speaking: { attempts: 0, lastBand: null, avgBand: null, masteryPct: 0 },
  };

  const sorted = [...attempts].sort((a, b) => b.timestamp - a.timestamp);
  const typeAgg = new Map<IeltsQuestionType, { correct: number; total: number }>();
  const activeDays = new Set<string>();
  const todayKey = dayKey(nowTs);
  let todaySeconds = 0;

  for (const att of sorted) {
    activeDays.add(dayKey(att.timestamp));
    if (dayKey(att.timestamp) === todayKey) {
      todaySeconds += att.durationSec ?? 300;
    }

    const s = bySkill[att.skill];
    s.attempts += 1;
    if (s.lastBand === null) s.lastBand = att.band;

    for (const qt of att.questionTypes ?? []) {
      const prev = typeAgg.get(qt.type) ?? { correct: 0, total: 0 };
      prev.correct += qt.correct;
      prev.total += qt.total;
      typeAgg.set(qt.type, prev);
    }
  }

  for (const skill of ['listening', 'reading', 'writing', 'speaking'] as SkillId[]) {
    const items = sorted.filter((a) => a.skill === skill);
    if (items.length > 0) {
      const avg = items.reduce((sum, a) => sum + a.band, 0) / items.length;
      bySkill[skill].avgBand = Math.round(avg * 2) / 2;
      bySkill[skill].masteryPct = Math.min(100, Math.round((bySkill[skill].lastBand! / 9) * 100));
    }
  }

  const skillBands = (['listening', 'reading', 'writing', 'speaking'] as SkillId[])
    .map((sk) => bySkill[sk].lastBand)
    .filter((b): b is number => b !== null);
  const overallBandEstimate = skillBands.length > 0
    ? Math.round((skillBands.reduce((a, b) => a + b, 0) / skillBands.length) * 2) / 2
    : null;

  // Compute current streak ending today (or yesterday so streak stays alive before today's session)
  let streakDays = 0;
  const cursor = new Date(nowTs);
  if (!activeDays.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(dayKey(cursor.getTime())) && streakDays < 365) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const activeDaysLast7: boolean[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowTs);
    d.setDate(d.getDate() - i);
    activeDaysLast7.push(activeDays.has(dayKey(d.getTime())));
  }

  const weakQuestionTypes = Array.from(typeAgg.entries())
    .map(([type, v]) => ({
      type,
      correct: v.correct,
      total: v.total,
      pct: v.total > 0 ? Math.round((v.correct / v.total) * 100) : 0,
    }))
    .sort((a, b) => a.pct - b.pct);

  return {
    totalAttempts: sorted.length,
    streakDays,
    todayMinutes: Math.round(todaySeconds / 60),
    activeDaysLast7,
    bySkill,
    overallBandEstimate,
    weakQuestionTypes,
  };
}

function inferWritingTask(att: AttemptRecord): 1 | 2 | null {
  if (att.subPart === 'task1') return 1;
  if (att.subPart === 'task2') return 2;
  if (/^task\s*1\b/i.test(att.title.trim())) return 1;
  if (/^task\s*2\b/i.test(att.title.trim())) return 2;
  return null;
}

function inferSpeakingPart(att: AttemptRecord): 1 | 2 | 3 | 'full' | null {
  if (att.subPart === 'full') return 'full';
  if (att.subPart === 'part1') return 1;
  if (att.subPart === 'part2') return 2;
  if (att.subPart === 'part3') return 3;
  if (/full speaking|parts?\s*1\s*[–-]\s*3/i.test(att.title)) return 'full';
  if (/^part\s*1\b/i.test(att.title.trim())) return 1;
  if (/^part\s*2\b/i.test(att.title.trim())) return 2;
  if (/^part\s*3\b/i.test(att.title.trim())) return 3;
  return null;
}

/**
 * Aggregates every attempt by `testId` (e.g. `ac-s20-t1`) so HomeView, SkillLibraryView,
 * ProgressView, and the Jumpinto-style 4-skill Test Score Report all read one exact source of truth.
 */
export function computeTestScoreSummaryMap(attempts: AttemptRecord[]): Map<string, TestScoreSummary> {
  const sorted = [...attempts].sort((a, b) => b.timestamp - a.timestamp);
  const byTest = new Map<string, AttemptRecord[]>();
  for (const att of sorted) {
    if (!att.testId) continue;
    const list = byTest.get(att.testId) ?? [];
    list.push(att);
    byTest.set(att.testId, list);
  }

  const out = new Map<string, TestScoreSummary>();
  for (const [testId, list] of byTest.entries()) {
    const latestTs = list[0]?.timestamp ?? 0;

    // Listening & Reading (latest attempt wins)
    const buildObjective = (skill: 'listening' | 'reading'): ObjectiveSkillSummary | undefined => {
      const att = list.find((a) => a.skill === skill);
      if (!att) return undefined;
      const qrs = att.questionResults;
      if (qrs && qrs.length > 0) {
        const correct = qrs.filter((q) => q.ok).length;
        const unanswered = qrs.filter((q) => q.status === 'unanswered').length;
        const wrong = Math.max(0, qrs.length - correct - unanswered);
        return {
          band: att.band,
          correct,
          total: qrs.length,
          wrong,
          unanswered,
          questionResults: qrs,
          attempt: att,
        };
      }
      const total = att.rawTotal ?? 40;
      const correct = att.rawCorrect ?? 0;
      return {
        band: att.band,
        correct,
        total,
        wrong: Math.max(0, total - correct),
        unanswered: 0,
        attempt: att,
      };
    };

    const listening = buildObjective('listening');
    const reading = buildObjective('reading');

    // Writing (official IELTS weighting: Task 1 = 1/3, Task 2 = 2/3)
    const wAtts = list.filter((a) => a.skill === 'writing');
    let writing: WritingTestSummary | undefined;
    if (wAtts.length > 0) {
      const t1 = wAtts.find((a) => inferWritingTask(a) === 1);
      const t2 = wAtts.find((a) => inferWritingTask(a) === 2);
      if (t1 && t2) {
        const calc = calculateWritingBand(t1.band, t2.band);
        writing = {
          overallBand: calc.overallBand,
          task1Band: t1.band,
          task2Band: t2.band,
          weightedRaw: calc.rawWeighted,
          isComplete: true,
          task1Attempt: t1,
          task2Attempt: t2,
        };
      } else if (t1 || t2) {
        const only = t1 ?? t2!;
        writing = {
          overallBand: only.band,
          task1Band: t1?.band ?? null,
          task2Band: t2?.band ?? null,
          weightedRaw: null,
          isComplete: false,
          task1Attempt: t1,
          task2Attempt: t2,
        };
      } else {
        writing = {
          overallBand: wAtts[0].band,
          task1Band: null,
          task2Band: null,
          weightedRaw: null,
          isComplete: false,
        };
      }
    }

    // Speaking (prefers full 3-part evaluation; otherwise official average of graded parts)
    const sAtts = list.filter((a) => a.skill === 'speaking');
    let speaking: SpeakingTestSummary | undefined;
    if (sAtts.length > 0) {
      const full = sAtts.find((a) => inferSpeakingPart(a) === 'full');
      const p1 = sAtts.find((a) => inferSpeakingPart(a) === 1);
      const p2 = sAtts.find((a) => inferSpeakingPart(a) === 2);
      const p3 = sAtts.find((a) => inferSpeakingPart(a) === 3);
      const partBands = [p1?.band, p2?.band, p3?.band].filter((b): b is number => b !== undefined);
      if (full) {
        speaking = {
          overallBand: full.band,
          part1Band: p1?.band ?? null,
          part2Band: p2?.band ?? null,
          part3Band: p3?.band ?? null,
          fullBand: full.band,
          rawAvg: full.band,
          isComplete: true,
          part1Attempt: p1,
          part2Attempt: p2,
          part3Attempt: p3,
          fullAttempt: full,
        };
      } else if (partBands.length > 0) {
        const avg = calculateAverageHalfBand(partBands);
        speaking = {
          overallBand: avg.overallBand,
          part1Band: p1?.band ?? null,
          part2Band: p2?.band ?? null,
          part3Band: p3?.band ?? null,
          fullBand: null,
          rawAvg: avg.rawAvg,
          isComplete: partBands.length === 3,
          part1Attempt: p1,
          part2Attempt: p2,
          part3Attempt: p3,
        };
      } else {
        speaking = {
          overallBand: sAtts[0].band,
          part1Band: null,
          part2Band: null,
          part3Band: null,
          fullBand: null,
          rawAvg: sAtts[0].band,
          isComplete: false,
        };
      }
    }

    const skillBands = [listening?.band, reading?.band, writing?.overallBand, speaking?.overallBand].filter(
      (b): b is number => b !== undefined
    );
    const overallBand =
      listening && reading && writing && speaking
        ? calculateOverallBand(listening.band, reading.band, writing.overallBand, speaking.overallBand)
        : null;

    out.set(testId, {
      testId,
      listening,
      reading,
      writing,
      speaking,
      completedSkillCount: skillBands.length,
      overallBand,
      latestTimestamp: latestTs,
    });
  }

  return out;
}
