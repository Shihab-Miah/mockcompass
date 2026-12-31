import { useState } from 'react';
import { Calculator } from 'lucide-react';
import {
  academicReadingRawToBand,
  calculateOverallBand,
  gtReadingRawToBand,
  ieltsToClb,
  listeningRawToBand,
} from '../utils/answerNormalizer';
import { Mascot } from './Mascot';

export function BandCalculator() {
  const [track, setTrack] = useState<'academic' | 'general'>('academic');
  const [listeningRaw, setListeningRaw] = useState(30);
  const [readingRaw, setReadingRaw] = useState(29);
  const [writingBand, setWritingBand] = useState(6.5);
  const [speakingBand, setSpeakingBand] = useState(7.0);
  const [targetBand, setTargetBand] = useState(7.5);

  const lBand = listeningRawToBand(listeningRaw);
  const rBand = track === 'academic' ? academicReadingRawToBand(readingRaw) : gtReadingRawToBand(readingRaw);
  const overall = calculateOverallBand(lBand, rBand, writingBand, speakingBand);
  const gap = Number((targetBand - overall).toFixed(1));
  const rawAvg = (lBand + rBand + writingBand + speakingBand) / 4;

  const halfBands = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold sm:text-3xl">
            <Calculator className="h-6 w-6" style={{ color: 'var(--mc-brand)' }} />
            IELTS Band Score &amp; CLB Calculator
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--mc-muted)' }}>
            Official .25 → .5 and .75 → next whole-band rounding rules for Academic &amp; General Training.
          </p>
        </div>

        <div
          className="grid w-full grid-cols-2 gap-1 rounded-xl border p-1 sm:inline-flex sm:w-auto sm:gap-0"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          {(['academic', 'general'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTrack(t)}
              className="min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition sm:min-h-0"
              style={{
                backgroundColor: track === t ? 'var(--mc-brand)' : 'transparent',
                color: track === t ? '#fff' : 'var(--mc-muted)',
              }}
            >
              {t === 'academic' ? 'Academic' : 'General Training'}
            </button>
          ))}
        </div>
      </div>

      {/* Overall Result Banner */}
      <div
        className="mb-6 grid gap-4 rounded-2xl border p-6 sm:grid-cols-3"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
              Overall Band
            </p>
            <p className="font-display mt-1 text-5xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
              {overall.toFixed(1)}
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Exact mean: {rawAvg.toFixed(3)}
            </p>
          </div>
          <Mascot pose="band_calc" size={80} motion="hover" />
        </div>

        <div className="flex flex-col justify-center">
          <label htmlFor="mc-target-band" className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            Target Band Goal
          </label>
          <select
            id="mc-target-band"
            value={targetBand}
            onChange={(e) => setTargetBand(Number(e.target.value))}
            className="mt-2 rounded-lg border px-3 py-2 text-sm font-bold"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
          >
            {[6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => (
              <option key={b} value={b}>
                Band {b.toFixed(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-center rounded-xl p-4" style={{ backgroundColor: gap <= 0 ? 'var(--mc-reading-soft)' : 'var(--mc-writing-soft)' }}>
          <p className="text-xs font-bold uppercase" style={{ color: gap <= 0 ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
            {gap <= 0 ? 'Target Reached' : 'Gap to Target'}
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold" style={{ color: gap <= 0 ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
            {gap <= 0 ? 'Ready!' : `+${gap.toFixed(1)} band`}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
            {gap <= 0
              ? 'Keep practicing strict timed mocks to lock consistency.'
              : `Need +${Math.ceil(gap * 4)} half-band step(s) across the 4 skills.`}
          </p>
        </div>
      </div>

      {/* Skill Controls */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border p-5" style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold" style={{ color: 'var(--mc-listening)' }}>Listening (0–40)</span>
            <span className="font-display text-xl font-extrabold">Band {lBand.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={40}
            value={listeningRaw}
            onChange={(e) => setListeningRaw(Number(e.target.value))}
            className="mt-3 w-full"
          />
          <div className="mt-2 flex justify-between text-xs" style={{ color: 'var(--mc-muted)' }}>
            <span>Raw correct: <strong>{listeningRaw}/40</strong></span>
            <span>Approx. CLB <strong>{ieltsToClb('listening', lBand)}</strong></span>
          </div>
        </div>

        <div className="rounded-2xl border p-5" style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold" style={{ color: 'var(--mc-reading)' }}>
              {track === 'academic' ? 'Academic Reading' : 'GT Reading'} (0–40)
            </span>
            <span className="font-display text-xl font-extrabold">Band {rBand.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={40}
            value={readingRaw}
            onChange={(e) => setReadingRaw(Number(e.target.value))}
            className="mt-3 w-full"
          />
          <div className="mt-2 flex justify-between text-xs" style={{ color: 'var(--mc-muted)' }}>
            <span>Raw correct: <strong>{readingRaw}/40</strong></span>
            <span>Approx. CLB <strong>{ieltsToClb('reading', rBand)}</strong></span>
          </div>
        </div>

        <div className="rounded-2xl border p-5" style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold" style={{ color: 'var(--mc-writing)' }}>Writing Band</span>
            <span className="font-display text-xl font-extrabold">Band {writingBand.toFixed(1)}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {halfBands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setWritingBand(b)}
                className="min-h-[36px] min-w-[38px] rounded-lg border px-2.5 py-1 text-xs font-bold"
                style={{
                  borderColor: writingBand === b ? 'var(--mc-writing)' : 'var(--mc-border)',
                  backgroundColor: writingBand === b ? 'var(--mc-writing-soft)' : 'transparent',
                }}
              >
                {b}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs" style={{ color: 'var(--mc-muted)' }}>
            Approx. CLB <strong>{ieltsToClb('writing', writingBand)}</strong>
          </p>
        </div>

        <div className="rounded-2xl border p-5" style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold" style={{ color: 'var(--mc-speaking)' }}>Speaking Band</span>
            <span className="font-display text-xl font-extrabold">Band {speakingBand.toFixed(1)}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {halfBands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setSpeakingBand(b)}
                className="min-h-[36px] min-w-[38px] rounded-lg border px-2.5 py-1 text-xs font-bold"
                style={{
                  borderColor: speakingBand === b ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: speakingBand === b ? 'var(--mc-speaking-soft)' : 'transparent',
                }}
              >
                {b}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs" style={{ color: 'var(--mc-muted)' }}>
            Approx. CLB <strong>{ieltsToClb('speaking', speakingBand)}</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
