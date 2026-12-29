/**
 * Subtle, muted-by-default Web Audio API UI cues honoring user mute preference.
 * Zero external MP3 dependencies — pure gentle sine/triangle envelopes.
 */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    ctx = new AudioCtor();
    return ctx;
  } catch {
    return null;
  }
}

export function playSoftCue(kind: 'submit' | 'timer-end' | 'tick', enabled: boolean): void {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  if (ac.state === 'suspended') {
    ac.resume().catch(() => {});
  }
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);

  if (kind === 'tick') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.start(now);
    osc.stop(now + 0.065);
  } else if (kind === 'submit') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.09); // E5
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.start(now);
    osc.stop(now + 0.35);
  } else {
    // Soft bell chime on timer completion
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(587.33, now + 0.14);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.start(now);
    osc.stop(now + 0.58);
  }
}

/** Crisp, ultra-light synthesized mechanical typewriter key clack (zero MP3 downloads). */
export function playTypewriterKey(kind: 'key' | 'space' | 'error' = 'key', enabled = true): void {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  if (ac.state === 'suspended') {
    ac.resume().catch(() => {});
  }
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);

  if (kind === 'error') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.start(now);
    osc.stop(now + 0.055);
  } else if (kind === 'space') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.04);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.start(now);
    osc.stop(now + 0.05);
  } else {
    osc.type = 'square';
    osc.frequency.setValueAtTime(340 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.022);
    gain.gain.setValueAtTime(0.026, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    osc.start(now);
    osc.stop(now + 0.028);
  }
}

/**
 * Pre-warms and resumes the Web Audio context on user gesture so the first
 * whistle and keystroke cues play with zero cold-start delay.
 */
export function warmupAudio(enabled = true): void {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  if (ac.state === 'suspended') {
    ac.resume().catch(() => {});
  }
  // Emit a silent 1-sample buffer to unlock output hardware cleanly on mobile WebViews
  try {
    const buf = ac.createBuffer(1, 1, 22050);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start(0);
  } catch {
    // Ignore hardware unlock edge cases
  }
}

/** Short, playful synthesized pea-whistle burst for the 2-second typing race start. */
export function playRaceWhistle(enabled = true): void {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  if (ac.state === 'suspended') {
    ac.resume().catch(() => {});
  }
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  const gain = ac.createGain();

  // Gentle sports pea-whistle flutter around 2320Hz
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2280, now);
  osc.frequency.exponentialRampToValueAtTime(2440, now + 0.08);
  osc.frequency.setValueAtTime(2360, now + 0.3);

  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(30, now);
  lfoGain.gain.setValueAtTime(65, now);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.03);
  gain.gain.setValueAtTime(0.04, now + 0.27);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.39);

  osc.connect(gain);
  gain.connect(ac.destination);

  lfo.start(now);
  osc.start(now);
  lfo.stop(now + 0.41);
  osc.stop(now + 0.41);
}
