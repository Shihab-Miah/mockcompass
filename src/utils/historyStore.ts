/**
 * Persistent local attempt history & daily study-streak analytics helpers.
 * Pure functions tested by Node unit tests; zero backend required for Progress view.
 */
import type { IeltsQuestionType, SkillId } from '../types/ielts.ts';
import type { SpeakingEvaluationResult, WritingEvaluationResult } from './aiParser.ts';

export interface QuestionTypeResult {
  type: IeltsQuestionType;
  correct: number;
  total: number;
}

export interface AttemptRecord {
  id: string;
  skill: SkillId;
  testId?: string;
  title: string;
  mode: 'practice' | 'exam';
  timestamp: number;
  band: number;
  rawCorrect?: number;
  rawTotal?: number;
  durationSec?: number;
  questionTypes?: QuestionTypeResult[];
  aiSummary?: WritingEvaluationResult | SpeakingEvaluationResult;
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
