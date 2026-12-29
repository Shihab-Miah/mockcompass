import { Cloud, Database, RefreshCw } from 'lucide-react';
import { HAS_LIVE_DATA_BRANCHES } from '../config/buildMeta';
import type { DataSourceMode } from '../types/ielts';

interface SeriesSwitcherProps {
  sourceMode: DataSourceMode;
  onChangeSourceMode: (m: DataSourceMode) => void;
  series: number;
  test: number;
  onChangeSeries: (s: number) => void;
  onChangeTest: (t: number) => void;
  compact?: boolean;
  loading?: boolean;
  onRefresh?: () => void;
}

const SERIES_LIST = Array.from({ length: 21 }, (_, i) => i + 1);
const TEST_LIST = [1, 2, 3, 4];

export function SeriesSwitcher({
  sourceMode,
  onChangeSourceMode,
  series,
  test,
  onChangeSeries,
  onChangeTest,
  compact = false,
  loading = false,
  onRefresh,
}: SeriesSwitcherProps) {
  const isLive = sourceMode === 'github' && HAS_LIVE_DATA_BRANCHES;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border ${compact ? 'px-3.5 py-2.5' : 'p-4'}`}
      style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="font-mono-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{
            backgroundColor: isLive ? 'var(--mc-reading-soft)' : 'var(--mc-brass-soft)',
            color: isLive ? 'var(--mc-reading)' : 'var(--mc-brass)',
          }}
        >
          {isLive ? <Cloud className="h-3.5 w-3.5" /> : <Database className="h-3.5 w-3.5" />}
          {isLive ? `Live GitHub · Academic ${series} Test ${test}` : 'Demo Fallback · Original Pack'}
        </span>

        {HAS_LIVE_DATA_BRANCHES && (
          <div
            className="inline-flex rounded-lg border p-0.5 text-[11px] font-bold"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
          >
            <button
              type="button"
              aria-pressed={sourceMode === 'github'}
              onClick={() => onChangeSourceMode('github')}
              className="rounded-md px-2.5 py-1 transition"
              style={{
                backgroundColor: sourceMode === 'github' ? 'var(--mc-brand)' : 'transparent',
                color: sourceMode === 'github' ? '#fff' : 'var(--mc-muted)',
              }}
            >
              Series 1–21
            </button>
            <button
              type="button"
              aria-pressed={sourceMode === 'demo'}
              onClick={() => onChangeSourceMode('demo')}
              className="rounded-md px-2.5 py-1 transition"
              style={{
                backgroundColor: sourceMode === 'demo' ? 'var(--mc-brass)' : 'transparent',
                color: sourceMode === 'demo' ? '#fff' : 'var(--mc-muted)',
              }}
            >
              Demo Pack
            </button>
          </div>
        )}
      </div>

      {isLive && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
            <span>Series</span>
            <select
              aria-label="Select Academic IELTS series"
              value={series}
              onChange={(e) => onChangeSeries(Number(e.target.value))}
              className="font-mono-num rounded-lg border px-2 py-1 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            >
              {SERIES_LIST.map((s) => (
                <option key={s} value={s}>
                  Academic {s}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
            <span>Test</span>
            <select
              aria-label="Select test number"
              value={test}
              onChange={(e) => onChangeTest(Number(e.target.value))}
              className="font-mono-num rounded-lg border px-2 py-1 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            >
              {TEST_LIST.map((t) => (
                <option key={t} value={t}>
                  Test {t}
                </option>
              ))}
            </select>
          </label>

          {onRefresh && (
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              aria-label="Reload active test"
              className="rounded-lg border p-1.5 transition hover:opacity-80 disabled:opacity-50"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
