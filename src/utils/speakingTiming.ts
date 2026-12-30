export type SpeakingPacePhase = 'building' | 'sweet' | 'warn' | 'wrapup';

export interface SpeakingTimingSpec {
  part: 1 | 2 | 3;
  /** Minimum ideal seconds before answer feels developed (green marker). */
  sweetSpotSec: number;
  /** Soft wrap-up amber cue. */
  warnSec: number;
  /** Threshold where red glow + wiggle/unstable cue activates. */
  limitSec: number;
  /** Full progress-bar cap / auto-cutoff (matches limitSec except Part 2's 2:15 grace window after 2:00). */
  maxCapSec: number;
  /** Human-readable target window. */
  rangeLabel: string;
  /** Brief coaching tip shown beneath the pacing bar. */
  tip: string;
}

/** Part 2 Cue Card speaking turn cap: 2 minutes 15 seconds (turns red & unstable after 2:00). */
export const PART2_CUE_SPEAK_SEC = 135;

/**
 * IELTS Speaking timing rules:
 *  - Part 1 (4–5 min total): 15–25s per answer keeps all topics on schedule.
 *  - Part 2 (Cue Card): 60s prep + 2:15 speaking timer; green at 1:00, red & unstable after 2:00.
 *  - Part 3 (4–5 min total): 45–60s per answer (30s minimum marker, 45s amber, 60s red glow).
 */
export const SPEAKING_TIMING: Record<1 | 2 | 3, SpeakingTimingSpec> = {
  1: {
    part: 1,
    sweetSpotSec: 15,
    warnSec: 20,
    limitSec: 25,
    maxCapSec: 25,
    rangeLabel: '15–25s',
    tip: 'Direct answer + brief reason (2–4 sentences).',
  },
  2: {
    part: 2,
    sweetSpotSec: 60,
    warnSec: 110,
    limitSec: 120,
    maxCapSec: PART2_CUE_SPEAK_SEC,
    rangeLabel: '1:00–2:00 (2:15 max)',
    tip: 'Speak continuously until 2:00; red warning runs to 2:15.',
  },
  3: {
    part: 3,
    sweetSpotSec: 30,
    warnSec: 45,
    limitSec: 60,
    maxCapSec: 60,
    rangeLabel: '45–60s',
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
      const left = Math.max(0, spec.maxCapSec - elapsedSec);
      return left > 0
        ? `Past 2:00 — wrap up now (${left}s before 2:15 cutoff)!`
        : '2:15 reached — tap Stop to save your Part 2 talk!';
    }
    return hasNextQuestion
      ? `${spec.limitSec}s reached (ideal ${spec.rangeLabel}) — tap Next Q or Stop to save!`
      : `${spec.limitSec}s reached (ideal ${spec.rangeLabel}) — tap Stop to wrap up!`;
  }
  if (phase === 'warn') {
    const left = Math.max(0, spec.limitSec - elapsedSec);
    return spec.part === 2
      ? `${left}s until 2:00 mark — prepare your closing sentence.`
      : `Good depth! Wrap up your final point (~${left}s left).`;
  }
  if (phase === 'sweet') {
    return spec.part === 2
      ? '1:00 minimum reached — keep talking smoothly toward 2:00.'
      : 'Ideal length developing — round out your answer naturally.';
  }
  return spec.part === 2
    ? 'Keep speaking naturally toward the 1:00 minimum mark.'
    : `Listening… aim for ${spec.rangeLabel} (${spec.tip})`;
}
