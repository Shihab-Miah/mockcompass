export type SpeakingPacePhase = 'building' | 'sweet' | 'warn' | 'wrapup';

export interface SpeakingTimingSpec {
  part: 1 | 2 | 3;
  /** Minimum ideal seconds before answer feels developed (green marker). */
  sweetSpotSec: number;
  /** Soft wrap-up amber cue (seconds before hard limit). */
  warnSec: number;
  /** Target limit where red glow + wiggling Stop / Next Q trigger. */
  limitSec: number;
  /** Human-readable target window (matches British Council / IDP pacing). */
  rangeLabel: string;
  /** Brief coaching tip shown beneath the pacing bar. */
  tip: string;
}

/**
 * Official IELTS Speaking timing (11–14 min total):
 *  - Part 1 (4–5 min, ~9–12 Qs): 15–25s per answer keeps all topics on schedule.
 *  - Part 2 (3–4 min): 60s prep + 1–2 min continuous long turn (110s amber, 120s limit).
 *  - Part 3 (4–5 min, ~4–6 Qs): 30–55s per answer supports analysis & examples.
 */
export const SPEAKING_TIMING: Record<1 | 2 | 3, SpeakingTimingSpec> = {
  1: {
    part: 1,
    sweetSpotSec: 15,
    warnSec: 20,
    limitSec: 25,
    rangeLabel: '15–25s',
    tip: 'Direct answer + brief reason (2–4 sentences).',
  },
  2: {
    part: 2,
    sweetSpotSec: 60,
    warnSec: 110,
    limitSec: 120,
    rangeLabel: '1:00–2:00',
    tip: 'Speak continuously until the 2:00 wrap-up signal.',
  },
  3: {
    part: 3,
    sweetSpotSec: 30,
    warnSec: 45,
    limitSec: 55,
    rangeLabel: '30–55s',
    tip: 'State opinion + explain why + add an example.',
  },
};

export function getSpeakingTimingSpec(part: 1 | 2 | 3, isFollowUp = false): SpeakingTimingSpec {
  return SPEAKING_TIMING[isFollowUp ? 3 : part];
}

export function getSpeakingPacePhase(elapsedSec: number, spec: SpeakingTimingSpec): SpeakingPacePhase {
  if (elapsedSec >= spec.limitSec) return 'wrapup';
  if (elapsedSec >= spec.warnSec) return 'warn';
  if (elapsedSec >= spec.sweetSpotSec) return 'sweet';
  return 'building';
}

export function getSpeakingPaceMessage(
  elapsedSec: number,
  spec: SpeakingTimingSpec,
  hasNextQuestion: boolean
): string {
  const phase = getSpeakingPacePhase(elapsedSec, spec);
  if (phase === 'wrapup') {
    if (spec.part === 2) {
      return `2:00 reached — wrap up now! Tap Stop to save your Part 2 talk.`;
    }
    return hasNextQuestion
      ? `${spec.limitSec}s reached (ideal ${spec.rangeLabel}) — tap Next Q or Stop to save!`
      : `${spec.limitSec}s reached (ideal ${spec.rangeLabel}) — tap Stop to wrap up!`;
  }
  if (phase === 'warn') {
    const left = Math.max(0, spec.limitSec - elapsedSec);
    return spec.part === 2
      ? `${left}s left — start your closing sentence now.`
      : `Good depth! Wrap up your final sentence (~${left}s left).`;
  }
  if (phase === 'sweet') {
    return spec.part === 2
      ? '1:00 minimum reached — keep talking smoothly toward 2:00.'
      : 'Ideal length reached — finish your point naturally.';
  }
  return spec.part === 2
    ? 'Keep speaking naturally toward the 1:00 minimum mark.'
    : `Listening… aim for ${spec.rangeLabel} (${spec.tip})`;
}
