import type { FingerId, KeyFingerMeta } from '../utils/typingPassages';
import { FINGER_COLORS } from '../utils/typingPassages';

interface TypingHandsSvgProps {
  meta: KeyFingerMeta;
  nextDisplayKey: string;
}

/**
 * Pure, lightweight dual-hand touch-typing finger guide SVG (~2 KB, zero lag).
 * Color-codes all 10 fingers to match the QWERTY keyboard zones and glows the
 * exact finger to press next (both thumbs glow for Spacebar).
 */
export function TypingHandsSvg({ meta, nextDisplayKey }: TypingHandsSvgProps) {
  const isThumbActive = meta.finger === 'lt' || meta.finger === 'rt';
  const isActive = (f: FingerId) => (isThumbActive ? f === 'lt' || f === 'rt' : meta.finger === f);

  const fingerFill = (f: FingerId) =>
    isActive(f) ? FINGER_COLORS[f] : `color-mix(in srgb, ${FINGER_COLORS[f]} 28%, var(--mc-surface))`;

  const fingerStroke = (f: FingerId) =>
    isActive(f) ? FINGER_COLORS[f] : `color-mix(in srgb, ${FINGER_COLORS[f]} 55%, var(--mc-border))`;

  const tipStyle = (f: FingerId) =>
    isActive(f)
      ? { transform: 'translateY(-4px)', transition: 'transform 120ms ease, filter 120ms ease', filter: `drop-shadow(0 0 6px ${FINGER_COLORS[f]})` }
      : { transform: 'translateY(0)', transition: 'transform 120ms ease' };

  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 rounded-2xl border px-3 py-2 sm:gap-5" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}>
      {/* LEFT HAND */}
      <svg
        viewBox="0 0 156 112"
        className="h-[68px] w-[96px] shrink-0 sm:h-[82px] sm:w-[116px]"
        aria-label="Left hand finger guide"
        role="img"
      >
        {/* Palm */}
        <path
          d="M30 66 Q24 94 46 105 L94 105 Q114 100 116 74 L112 52 Q98 44 74 44 Q46 44 30 56 Z"
          fill="var(--mc-surface-muted)"
          stroke="var(--mc-border)"
          strokeWidth="2"
        />
        {/* Left Pinky */}
        <g style={tipStyle('lp')}>
          <rect x="24" y="28" width="15" height="38" rx="7.5" fill={fingerFill('lp')} stroke={fingerStroke('lp')} strokeWidth="2" />
          <ellipse cx="31.5" cy="36" rx="4.2" ry="5" fill={isActive('lp') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('lp') && <circle cx="31.5" cy="22" r="4" fill={FINGER_COLORS.lp} />}
        </g>
        {/* Left Ring */}
        <g style={tipStyle('lr')}>
          <rect x="43" y="16" width="16" height="46" rx="8" fill={fingerFill('lr')} stroke={fingerStroke('lr')} strokeWidth="2" />
          <ellipse cx="51" cy="24" rx="4.5" ry="5.2" fill={isActive('lr') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('lr') && <circle cx="51" cy="10" r="4" fill={FINGER_COLORS.lr} />}
        </g>
        {/* Left Middle */}
        <g style={tipStyle('lm')}>
          <rect x="63" y="10" width="17" height="50" rx="8.5" fill={fingerFill('lm')} stroke={fingerStroke('lm')} strokeWidth="2" />
          <ellipse cx="71.5" cy="18.5" rx="4.6" ry="5.5" fill={isActive('lm') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('lm') && <circle cx="71.5" cy="4.5" r="4" fill={FINGER_COLORS.lm} />}
        </g>
        {/* Left Index */}
        <g style={tipStyle('li')}>
          <rect x="84" y="18" width="17" height="46" rx="8.5" fill={fingerFill('li')} stroke={fingerStroke('li')} strokeWidth="2" />
          <ellipse cx="92.5" cy="26.5" rx="4.6" ry="5.2" fill={isActive('li') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('li') && <circle cx="92.5" cy="11.5" r="4" fill={FINGER_COLORS.li} />}
        </g>
        {/* Left Thumb */}
        <g style={tipStyle('lt')}>
          <rect x="108" y="54" width="32" height="17" rx="8.5" transform="rotate(26 116 62)" fill={fingerFill('lt')} stroke={fingerStroke('lt')} strokeWidth="2" />
          {isActive('lt') && <circle cx="137" cy="69" r="4" fill={FINGER_COLORS.lt} />}
        </g>
        <text x="68" y="92" textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--mc-muted)">L</text>
      </svg>

      {/* Center Finger Cue Pill */}
      <div className="min-w-[116px] text-center">
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold"
          style={{
            borderColor: meta.color,
            backgroundColor: `color-mix(in srgb, ${meta.color} 14%, var(--mc-surface))`,
            color: meta.color,
          }}
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
          {meta.fingerName}
        </span>
        <p className="mt-1 font-mono text-[11px] font-bold" style={{ color: 'var(--mc-muted)' }}>
          {meta.rowLabel} ·{' '}
          <span
            className="rounded border px-1.5 py-0.5 text-[11px] font-extrabold"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
          >
            {nextDisplayKey}
          </span>
        </p>
      </div>

      {/* RIGHT HAND */}
      <svg
        viewBox="0 0 156 112"
        className="h-[68px] w-[96px] shrink-0 sm:h-[82px] sm:w-[116px]"
        aria-label="Right hand finger guide"
        role="img"
      >
        {/* Palm */}
        <path
          d="M126 66 Q132 94 110 105 L62 105 Q42 100 40 74 L44 52 Q58 44 82 44 Q110 44 126 56 Z"
          fill="var(--mc-surface-muted)"
          stroke="var(--mc-border)"
          strokeWidth="2"
        />
        {/* Right Thumb */}
        <g style={tipStyle('rt')}>
          <rect x="16" y="54" width="32" height="17" rx="8.5" transform="rotate(-26 40 62)" fill={fingerFill('rt')} stroke={fingerStroke('rt')} strokeWidth="2" />
          {isActive('rt') && <circle cx="19" cy="69" r="4" fill={FINGER_COLORS.rt} />}
        </g>
        {/* Right Index */}
        <g style={tipStyle('ri')}>
          <rect x="55" y="18" width="17" height="46" rx="8.5" fill={fingerFill('ri')} stroke={fingerStroke('ri')} strokeWidth="2" />
          <ellipse cx="63.5" cy="26.5" rx="4.6" ry="5.2" fill={isActive('ri') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('ri') && <circle cx="63.5" cy="11.5" r="4" fill={FINGER_COLORS.ri} />}
        </g>
        {/* Right Middle */}
        <g style={tipStyle('rm')}>
          <rect x="76" y="10" width="17" height="50" rx="8.5" fill={fingerFill('rm')} stroke={fingerStroke('rm')} strokeWidth="2" />
          <ellipse cx="84.5" cy="18.5" rx="4.6" ry="5.5" fill={isActive('rm') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('rm') && <circle cx="84.5" cy="4.5" r="4" fill={FINGER_COLORS.rm} />}
        </g>
        {/* Right Ring */}
        <g style={tipStyle('rr')}>
          <rect x="97" y="16" width="16" height="46" rx="8" fill={fingerFill('rr')} stroke={fingerStroke('rr')} strokeWidth="2" />
          <ellipse cx="105" cy="24" rx="4.5" ry="5.2" fill={isActive('rr') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('rr') && <circle cx="105" cy="10" r="4" fill={FINGER_COLORS.rr} />}
        </g>
        {/* Right Pinky */}
        <g style={tipStyle('rp')}>
          <rect x="117" y="28" width="15" height="38" rx="7.5" fill={fingerFill('rp')} stroke={fingerStroke('rp')} strokeWidth="2" />
          <ellipse cx="124.5" cy="36" rx="4.2" ry="5" fill={isActive('rp') ? '#ffffff' : 'transparent'} fillOpacity="0.55" />
          {isActive('rp') && <circle cx="124.5" cy="22" r="4" fill={FINGER_COLORS.rp} />}
        </g>
        <text x="88" y="92" textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--mc-muted)">R</text>
      </svg>
    </div>
  );
}
