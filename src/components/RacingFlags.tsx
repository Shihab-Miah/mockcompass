interface RacingFlagsProps {
  /** Animates both checkered flags when true; rests cleanly crossed when idle/paused. */
  waving?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<RacingFlagsProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-11 w-11 sm:h-12 sm:w-12',
  lg: 'h-14 w-14 sm:h-16 sm:w-16',
};

/** Shared crossed checkered racing flags SVG used by Typing Skill & Speaking guided start. */
export function RacingFlags({ waving = true, size = 'md', className = '' }: RacingFlagsProps) {
  const dim = SIZE_CLASS[size];
  const leftCls = waving ? 'mc-flag-left' : 'mc-flag-idle-left';
  const rightCls = waving ? 'mc-flag-right' : 'mc-flag-idle-right';

  return (
    <div className={`flex items-center justify-center gap-1 ${className}`} aria-hidden="true">
      <svg className={`${leftCls} ${dim}`} viewBox="0 0 48 48">
        <line x1="12" y1="42" x2="12" y2="8" stroke="#3a2c22" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(13,9)">
          <rect width="26" height="18" rx="2" fill="#ffffff" stroke="#1f1812" strokeWidth="1.5" />
          <rect x="0" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="6.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="19.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="0" y="12" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="12" width="6.5" height="6" fill="#1f1812" />
        </g>
      </svg>
      <svg className={`${rightCls} ${dim}`} viewBox="0 0 48 48">
        <line x1="36" y1="42" x2="36" y2="8" stroke="#3a2c22" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(9,9)">
          <rect width="26" height="18" rx="2" fill="#ffffff" stroke="#1f1812" strokeWidth="1.5" />
          <rect x="0" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="6.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="19.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="0" y="12" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="12" width="6.5" height="6" fill="#1f1812" />
        </g>
      </svg>
    </div>
  );
}
