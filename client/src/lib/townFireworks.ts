/**
 * Interactive HiDPI Pixel Fireworks Engine (`1280×720` native crisp pixel-art).
 *
 * Zero `ctx.shadowBlur` anywhere — every rocket, shockwave ring, and trailing spark
 * is drawn as integer-aligned crisp pixel primitives for silky 60fps rendering.
 */

import { soundEngine } from './sound';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type FireworkPattern =
  | 'sakura'
  | 'starlight'
  | 'golden_willow'
  | 'heart'
  | 'cyber_neon';

const ALL_PATTERNS: readonly FireworkPattern[] = [
  'sakura',
  'starlight',
  'golden_willow',
  'heart',
  'cyber_neon',
];

const REF_W = 1280;
const REF_H = 720;
const MAX_SPARKS = 640;
const MAX_ROCKETS = 24;
const MAX_PENDING_LAUNCHES = 24;
const MAX_RINGS = 48;
const MAX_FLASHES = 32;
const MAX_CONCURRENT_VOICES = 6;
const MIN_AUDIO_INTERVAL_MS = 32;

type SparkShape = 'pixel' | 'cross' | 'diamond' | 'petal';

interface TrailPoint {
  x: number;
  y: number;
}

interface PendingLaunch {
  delayMs: number;
  xNorm: number;
  yNorm: number;
  pattern: FireworkPattern;
  withAudio: boolean;
}

interface PixelRocket {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  pattern: FireworkPattern;
  withAudio: boolean;
  coreColor: string;
  trailColor: string;
  trail: TrailPoint[];
  emberTimer: number;
}

interface PixelSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
  secondaryColor: string;
  shape: SparkShape;
  flickerSpeed: number;
  flickerOffset: number;
  flutterAmp: number;
  flutterFreq: number;
  trail: TrailPoint[];
  maxTrail: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  startRadius: number;
  endRadius: number;
  color: string;
  segments: number;
  diamond: boolean;
}

interface BurstFlash {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
  radius: number;
}

// Module-level active fireworks state
const pendingLaunches: PendingLaunch[] = [];
const rockets: PixelRocket[] = [];
const sparks: PixelSpark[] = [];
const rings: ShockwaveRing[] = [];
const flashes: BurstFlash[] = [];
let patternCursor = 0;
let fireworkTrailAccum = 0;

// Lightweight Web Audio synth state (reused context + masterGain + noise buffer, voice-capped)
let audioCtx: AudioContext | null = null;
let fireworkMasterGain: GainNode | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let activeVoices = 0;
let lastAudioTimeMs = 0;
let hiddenSuspendedCtx = false;
let visibilityCleanup: (() => void) | null = null;
let volumeCleanup: (() => void) | null = null;
const voiceReleaseTimers = new Set<number>();

function clearVoiceReleaseTimers(): void {
  if (typeof window !== 'undefined') {
    for (const id of voiceReleaseTimers) {
      window.clearTimeout(id);
    }
  }
  voiceReleaseTimers.clear();
}

function getFireworkMasterGainValue(): number {
  try {
    if (soundEngine.isSfxMuted()) return 0;
    const vol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(vol) || vol <= 0.001) return 0;
    return clamp(vol, 0, 1);
  } catch {
    return 0.6;
  }
}

function syncFireworkMasterGain(): void {
  if (!audioCtx || !fireworkMasterGain || audioCtx.state === 'closed') return;
  const target = getFireworkMasterGainValue();
  const now = audioCtx.currentTime;
  try {
    fireworkMasterGain.gain.cancelScheduledValues(now);
    fireworkMasterGain.gain.setTargetAtTime(target, now, 0.012);
  } catch {
    try {
      fireworkMasterGain.gain.value = target;
    } catch {
      // Ignore closed AudioParam errors
    }
  }
}

function bindFireworkVolumeListener(): void {
  if (typeof window === 'undefined' || volumeCleanup) return;
  const onSfxVolumeChanged = () => {
    syncFireworkMasterGain();
  };
  window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
  volumeCleanup = () => {
    window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
  };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return v === Infinity ? max : min;
  return v < min ? min : v > max ? max : v;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

function bindFireworkVisibilityListener(): void {
  if (typeof document === 'undefined' || visibilityCleanup) return;
  const onVisibilityChange = () => {
    if (document.hidden) {
      if (audioCtx && audioCtx.state === 'running') {
        const ctx = audioCtx;
        hiddenSuspendedCtx = true;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                const isResumable =
                  (ctx.state as string) === 'suspended' ||
                  (ctx.state as string) === 'interrupted';
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  ctx === audioCtx &&
                  isResumable
                ) {
                  hiddenSuspendedCtx = false;
                  if (getFireworkMasterGainValue() > 0.001) {
                    try {
                      ctx.resume().catch(() => {});
                    } catch {
                      // Ignore resume errors
                    }
                  }
                }
              })
              .catch(() => {});
          }
        } catch {
          // Ignore suspend errors
        }
      }
      return;
    }
    if (
      audioCtx &&
      hiddenSuspendedCtx &&
      ((audioCtx.state as string) === 'suspended' ||
        (audioCtx.state as string) === 'interrupted') &&
      getFireworkMasterGainValue() > 0.001
    ) {
      hiddenSuspendedCtx = false;
      try {
        audioCtx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    } else {
      hiddenSuspendedCtx = false;
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  visibilityCleanup = () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  bindFireworkVisibilityListener();
  bindFireworkVolumeListener();
  try {
    if (audioCtx && audioCtx.state === 'closed') {
      clearVoiceReleaseTimers();
      audioCtx = null;
      fireworkMasterGain = null;
      cachedNoiseBuffer = null;
      activeVoices = 0;
      hiddenSuspendedCtx = false;
    }
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor();
      try {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(getFireworkMasterGainValue(), ctx.currentTime);
        masterGain.connect(ctx.destination);
        audioCtx = ctx;
        fireworkMasterGain = masterGain;
      } catch {
        audioCtx = null;
        fireworkMasterGain = null;
        try {
          void ctx.close().catch(() => {});
        } catch {
          // Ignore close errors
        }
        return null;
      }
    }
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      ((audioCtx.state as string) === 'suspended' ||
        (audioCtx.state as string) === 'interrupted')
    ) {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Releases visibility & volume listeners, masterGain, cached noise buffer, and closes the firework AudioContext. */
export function disposeFireworkAudio(): void {
  if (visibilityCleanup) {
    visibilityCleanup();
    visibilityCleanup = null;
  }
  if (volumeCleanup) {
    volumeCleanup();
    volumeCleanup = null;
  }
  hiddenSuspendedCtx = false;
  clearVoiceReleaseTimers();
  cachedNoiseBuffer = null;
  activeVoices = 0;
  lastAudioTimeMs = 0;
  if (fireworkMasterGain) {
    try {
      fireworkMasterGain.disconnect();
    } catch {
      // Ignore teardown errors
    }
    fireworkMasterGain = null;
  }
  if (audioCtx) {
    const ctxToClose = audioCtx;
    audioCtx = null;
    if (ctxToClose.state !== 'closed') {
      try {
        void ctxToClose.close().catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  try {
    if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
      return cachedNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    cachedNoiseBuffer = buf;
    return buf;
  } catch {
    return null;
  }
}

function getEffectiveVolume(withAudio: boolean): number {
  if (!withAudio) return 0;
  return getFireworkMasterGainValue();
}

function canPlayVoice(): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (activeVoices >= MAX_CONCURRENT_VOICES) return false;
  if (now - lastAudioTimeMs < MIN_AUDIO_INTERVAL_MS) return false;
  lastAudioTimeMs = now;
  return true;
}

function playLaunchWhoosh(withAudio: boolean): void {
  const vol = getEffectiveVolume(withAudio);
  if (vol <= 0) return;

  let voiceReleased = true;
  let fallbackTimer: number | null = null;
  const releaseVoice = () => {
    if (fallbackTimer !== null) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
      }
      voiceReleaseTimers.delete(fallbackTimer);
      fallbackTimer = null;
    }
    if (voiceReleased) return;
    voiceReleased = true;
    activeVoices = Math.max(0, activeVoices - 1);
  };

  let src: AudioBufferSourceNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let gain: GainNode | null = null;
  try {
    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    syncFireworkMasterGain();
    const dest = fireworkMasterGain ?? ctx.destination;
    const voiceScale = fireworkMasterGain ? 1 : vol;
    const noiseBuf = getNoiseBuffer(ctx);
    if (!noiseBuf) return;
    if (!canPlayVoice()) return;

    const now = ctx.currentTime;
    const dur = 0.24;
    activeVoices += 1;
    voiceReleased = false;

    src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.2, now);
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + dur);

    gain = ctx.createGain();
    const peak = 0.048 * voiceScale;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const startedSrc = src;
    const startedFilter = filter;
    const startedGain = gain;
    src.onended = () => {
      releaseVoice();
      try {
        startedSrc.disconnect();
        startedFilter.disconnect();
        startedGain.disconnect();
      } catch {
        // Ignore teardown issues
      }
    };
    src.start(now);
    src.stop(now + dur + 0.02);
    if (!voiceReleased && typeof window !== 'undefined') {
      fallbackTimer = window.setTimeout(releaseVoice, Math.ceil((dur + 0.25) * 1000));
      voiceReleaseTimers.add(fallbackTimer);
    }
  } catch {
    releaseVoice();
    try {
      src?.disconnect();
    } catch {
      // Ignore teardown issues
    }
    try {
      filter?.disconnect();
    } catch {
      // Ignore teardown issues
    }
    try {
      gain?.disconnect();
    } catch {
      // Ignore teardown issues
    }
  }
}

function playBurstPopAndCrackle(pattern: FireworkPattern, withAudio: boolean): void {
  const vol = getEffectiveVolume(withAudio);
  if (vol <= 0) return;

  let voiceReleased = true;
  let fallbackTimer: number | null = null;
  const releaseVoice = () => {
    if (fallbackTimer !== null) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
      }
      voiceReleaseTimers.delete(fallbackTimer);
      fallbackTimer = null;
    }
    if (voiceReleased) return;
    voiceReleased = true;
    activeVoices = Math.max(0, activeVoices - 1);
  };

  try {
    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    syncFireworkMasterGain();
    const dest = fireworkMasterGain ?? ctx.destination;
    const voiceScale = fireworkMasterGain ? 1 : vol;
    if (!canPlayVoice()) return;

    const now = ctx.currentTime;
    activeVoices += 1;
    voiceReleased = false;

    let remainingSources = 0;
    let maxEndSec = 0.15;
    const onSourceFinished = () => {
      remainingSources -= 1;
      if (remainingSources <= 0) {
        releaseVoice();
      }
    };

    // 1. Crisp low-mid pop thump
    const osc = ctx.createOscillator();
    osc.type = pattern === 'cyber_neon' ? 'square' : 'triangle';
    const baseFreq =
      pattern === 'golden_willow'
        ? 135
        : pattern === 'cyber_neon'
          ? 210
          : pattern === 'heart'
            ? 175
            : 155;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.13);

    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.085 * voiceScale, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(popGain);
    popGain.connect(dest);
    remainingSources += 1;
    osc.onended = () => {
      try {
        osc.disconnect();
        popGain.disconnect();
      } catch {
        // Ignore teardown issues
      }
      onSourceFinished();
    };
    osc.start(now);
    osc.stop(now + 0.15);

    // 2. Crisp pixel crackle bursts (bandpass noise)
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const crackleCount = pattern === 'golden_willow' ? 3 : 2;
      for (let i = 0; i < crackleCount; i++) {
        let nSrc: AudioBufferSourceNode | null = null;
        let hp: BiquadFilterNode | null = null;
        let nGain: GainNode | null = null;
        try {
          const delay = 0.015 + i * 0.042 + Math.random() * 0.018;
          const crackDur = 0.075 + Math.random() * 0.04;
          nSrc = ctx.createBufferSource();
          nSrc.buffer = noiseBuf;

          hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(1600 + i * 550, now + delay);

          nGain = ctx.createGain();
          const peak = (0.052 - i * 0.01) * voiceScale;
          nGain.gain.setValueAtTime(0.0001, now + delay);
          nGain.gain.linearRampToValueAtTime(Math.max(0.008, peak), now + delay + 0.008);
          nGain.gain.exponentialRampToValueAtTime(0.0001, now + delay + crackDur);

          nSrc.connect(hp);
          hp.connect(nGain);
          nGain.connect(dest);
          const startedSrc = nSrc;
          const startedHp = hp;
          const startedGain = nGain;
          nSrc.onended = () => {
            try {
              startedSrc.disconnect();
              startedHp.disconnect();
              startedGain.disconnect();
            } catch {
              // Ignore teardown issues
            }
            onSourceFinished();
          };
          nSrc.start(now + delay, Math.random() * 0.15, crackDur + 0.01);
          remainingSources += 1;
          maxEndSec = Math.max(maxEndSec, delay + crackDur + 0.01);
        } catch {
          if (nSrc) {
            nSrc.onended = null;
            try {
              nSrc.disconnect();
            } catch {
              // Ignore teardown issues
            }
          }
          try {
            hp?.disconnect();
          } catch {
            // Ignore teardown issues
          }
          try {
            nGain?.disconnect();
          } catch {
            // Ignore teardown issues
          }
        }
      }
    }

    if (!voiceReleased && typeof window !== 'undefined') {
      fallbackTimer = window.setTimeout(releaseVoice, Math.ceil((maxEndSec + 0.25) * 1000));
      voiceReleaseTimers.add(fallbackTimer);
    }
  } catch {
    releaseVoice();
  }
}

function getRocketColors(pattern: FireworkPattern): { core: string; trail: string } {
  switch (pattern) {
    case 'sakura':
      return { core: '#fff1f2', trail: '#f472b6' };
    case 'starlight':
      return { core: '#fef9c3', trail: '#38bdf8' };
    case 'golden_willow':
      return { core: '#fef08a', trail: '#f59e0b' };
    case 'heart':
      return { core: '#ffe4e6', trail: '#fb7185' };
    case 'cyber_neon':
      return { core: '#ecfeff', trail: '#00f5ff' };
  }
}

function pushSpark(spark: PixelSpark): void {
  if (isPixelcoreReducedMotion()) {
    spark.vx *= 0.72;
    spark.vy *= 0.72;
    spark.maxAge *= 1.15;
    spark.flickerSpeed = 0;
  }
  if (sparks.length >= MAX_SPARKS) {
    // Drop oldest spark cleanly to cap cost at 60fps
    sparks.shift();
  }
  sparks.push(spark);
}

function pushBurstFlash(flash: BurstFlash): void {
  if (isPixelcoreReducedMotion()) return;
  if (flashes.length >= MAX_FLASHES) {
    flashes.shift();
  }
  flashes.push(flash);
}

function pushRing(ring: ShockwaveRing): void {
  if (rings.length >= MAX_RINGS) {
    rings.shift();
  }
  rings.push(ring);
}

function explodeRocket(rocket: PixelRocket): void {
  const { targetX: cx, targetY: cy, pattern, withAudio } = rocket;
  playBurstPopAndCrackle(pattern, withAudio);

  if (pattern === 'sakura') {
    const outerPalette = ['#f9a8d4', '#fbcfe8', '#f472b6', '#fda4af'] as const;
    const innerPalette = ['#fed7aa', '#ffedd5', '#fff7ed', '#fecdd3'] as const;

    pushBurstFlash({ x: cx, y: cy, age: 0, maxAge: 0.18, color: '#fff1f2', radius: 22 });
    pushRing({
      x: cx,
      y: cy,
      age: 0,
      maxAge: 0.48,
      startRadius: 8,
      endRadius: 96,
      color: '#f9a8d4',
      segments: 20,
      diamond: false,
    });

    // Outer petal ring (24 sparks)
    const outerCount = 24;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 + randRange(-0.08, 0.08);
      const speed = randRange(132, 168);
      pushSpark({
        x: cx,
        y: cy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        gravity: 46,
        drag: 1.95,
        age: 0,
        maxAge: randRange(1.15, 1.55),
        size: 3,
        color: outerPalette[i % outerPalette.length]!,
        secondaryColor: '#fff1f2',
        shape: 'petal',
        flickerSpeed: 10,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: randRange(20, 36),
        flutterFreq: randRange(5.5, 8.5),
        trail: [],
        maxTrail: 3,
      });
    }

    // Inner peach/white petal ring (14 sparks) — total 38 sparks
    const innerCount = 14;
    for (let i = 0; i < innerCount; i++) {
      const a = (i / innerCount) * Math.PI * 2 + 0.22;
      const speed = randRange(72, 96);
      pushSpark({
        x: cx,
        y: cy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        gravity: 38,
        drag: 1.85,
        age: 0,
        maxAge: randRange(0.95, 1.35),
        size: 3,
        color: innerPalette[i % innerPalette.length]!,
        secondaryColor: '#f9a8d4',
        shape: 'petal',
        flickerSpeed: 12,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: randRange(14, 26),
        flutterFreq: randRange(6, 9),
        trail: [],
        maxTrail: 2,
      });
    }
    return;
  }

  if (pattern === 'starlight') {
    const rayColors = ['#67e8f9', '#fde047', '#c4b5fd', '#ffffff'] as const;

    pushBurstFlash({ x: cx, y: cy, age: 0, maxAge: 0.2, color: '#fef9c3', radius: 26 });
    pushRing({
      x: cx,
      y: cy,
      age: 0,
      maxAge: 0.44,
      startRadius: 10,
      endRadius: 104,
      color: '#67e8f9',
      segments: 16,
      diamond: false,
    });

    // 8-point starburst (3 sparks along each ray = 24 sparks)
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2 - Math.PI / 2;
      const isMajor = r % 2 === 0;
      const baseSpeed = isMajor ? 185 : 138;
      const col = rayColors[r % rayColors.length]!;
      for (let tier = 0; tier < 3; tier++) {
        const ratio = 0.48 + tier * 0.26;
        const speed = baseSpeed * ratio + randRange(-6, 6);
        pushSpark({
          x: cx,
          y: cy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          gravity: 54,
          drag: 1.75,
          age: 0,
          maxAge: randRange(0.95, 1.35),
          size: tier === 2 ? 3 : 2,
          color: tier === 2 ? '#ffffff' : col,
          secondaryColor: col,
          shape: tier === 2 ? 'cross' : 'pixel',
          flickerSpeed: 18,
          flickerOffset: randRange(0, Math.PI * 2),
          flutterAmp: 0,
          flutterFreq: 0,
          trail: [],
          maxTrail: 3,
        });
      }
    }

    // 14 scattered twinkling cross sparkles — total 38 sparks
    for (let i = 0; i < 14; i++) {
      const a = randRange(0, Math.PI * 2);
      const speed = randRange(52, 130);
      const col = pick(rayColors);
      pushSpark({
        x: cx,
        y: cy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        gravity: 34,
        drag: 2.1,
        age: 0,
        maxAge: randRange(1.05, 1.5),
        size: 3,
        color: col,
        secondaryColor: '#ffffff',
        shape: 'cross',
        flickerSpeed: 22,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 2,
      });
    }
    return;
  }

  if (pattern === 'golden_willow') {
    const goldPalette = ['#fef08a', '#fde047', '#facc15', '#f59e0b', '#fb923c'] as const;

    pushBurstFlash({ x: cx, y: cy, age: 0, maxAge: 0.22, color: '#fef9c3', radius: 24 });
    pushRing({
      x: cx,
      y: cy,
      age: 0,
      maxAge: 0.52,
      startRadius: 8,
      endRadius: 88,
      color: '#facc15',
      segments: 20,
      diamond: false,
    });

    // 40 drooping willow tendrils with slow gravity & crisp ember flicker
    const count = 40;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + randRange(-0.09, 0.09);
      const layer = i % 2 === 0 ? randRange(132, 178) : randRange(76, 122);
      const col = goldPalette[i % goldPalette.length]!;
      pushSpark({
        x: cx,
        y: cy,
        vx: Math.cos(a) * layer,
        vy: Math.sin(a) * layer - 18,
        gravity: 92,
        drag: 1.15,
        age: 0,
        maxAge: randRange(1.45, 2.05),
        size: i % 3 === 0 ? 3 : 2,
        color: col,
        secondaryColor: '#fffbeb',
        shape: 'pixel',
        flickerSpeed: 24,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 5,
      });
    }
    return;
  }

  if (pattern === 'heart') {
    const heartPalette = ['#fb7185', '#f43f5e', '#fda4af', '#ff6b6b', '#fb923c'] as const;

    pushBurstFlash({ x: cx, y: cy, age: 0, maxAge: 0.2, color: '#ffe4e6', radius: 24 });
    pushRing({
      x: cx,
      y: cy,
      age: 0,
      maxAge: 0.46,
      startRadius: 6,
      endRadius: 76,
      color: '#fda4af',
      segments: 18,
      diamond: false,
    });

    // Parametric heart outline (28 sparks):
    // x(t) = 16 sin³(t), y(t) = -(13 cos t - 5 cos 2t - 2 cos 3t - cos 4t)
    const outerHeartCount = 28;
    const scale = 9.4;
    for (let i = 0; i < outerHeartCount; i++) {
      const t = (i / outerHeartCount) * Math.PI * 2;
      const sinT = Math.sin(t);
      const hx = 16 * sinT * sinT * sinT;
      const hy = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      pushSpark({
        x: cx,
        y: cy,
        vx: hx * scale + randRange(-5, 5),
        vy: hy * scale + randRange(-5, 5),
        gravity: 34,
        drag: 1.85,
        age: 0,
        maxAge: randRange(1.18, 1.52),
        size: 3,
        color: heartPalette[i % heartPalette.length]!,
        secondaryColor: '#fff1f2',
        shape: i % 4 === 0 ? 'cross' : 'pixel',
        flickerSpeed: 15,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 3,
      });
    }

    // Inner golden accent mini-heart (10 sparks) — total 38 sparks
    const innerHeartCount = 10;
    const innerScale = 4.9;
    for (let i = 0; i < innerHeartCount; i++) {
      const t = (i / innerHeartCount) * Math.PI * 2;
      const sinT = Math.sin(t);
      const hx = 16 * sinT * sinT * sinT;
      const hy = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      pushSpark({
        x: cx,
        y: cy,
        vx: hx * innerScale,
        vy: hy * innerScale,
        gravity: 26,
        drag: 1.9,
        age: 0,
        maxAge: randRange(1.0, 1.32),
        size: 3,
        color: i % 2 === 0 ? '#fde047' : '#fff1f2',
        secondaryColor: '#fb7185',
        shape: 'cross',
        flickerSpeed: 20,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 2,
      });
    }
    return;
  }

  // 'cyber_neon': concentric geometric diamond + ring in cyan / magenta / lime
  pushBurstFlash({ x: cx, y: cy, age: 0, maxAge: 0.16, color: '#ecfeff', radius: 24 });
  pushRing({
    x: cx,
    y: cy,
    age: 0,
    maxAge: 0.42,
    startRadius: 12,
    endRadius: 118,
    color: '#00f5ff',
    segments: 20,
    diamond: true,
  });
  pushRing({
    x: cx,
    y: cy,
    age: 0,
    maxAge: 0.36,
    startRadius: 6,
    endRadius: 72,
    color: '#ff2a85',
    segments: 16,
    diamond: false,
  });

  // Outer diamond perimeter (20 sparks: 5 per edge)
  const diamondCorners: readonly [number, number][] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const diamondSpeed = 174;
  for (let edge = 0; edge < 4; edge++) {
    const [x0, y0] = diamondCorners[edge]!;
    const [x1, y1] = diamondCorners[(edge + 1) % 4]!;
    for (let step = 0; step < 5; step++) {
      const f = step / 5;
      const vx = (x0 + (x1 - x0) * f) * diamondSpeed;
      const vy = (y0 + (y1 - y0) * f) * diamondSpeed;
      const col = step === 0 ? '#a3e635' : edge % 2 === 0 ? '#00f5ff' : '#22d3ee';
      pushSpark({
        x: cx,
        y: cy,
        vx,
        vy,
        gravity: 36,
        drag: 1.9,
        age: 0,
        maxAge: randRange(0.95, 1.32),
        size: step === 0 ? 4 : 3,
        color: col,
        secondaryColor: '#ffffff',
        shape: 'diamond',
        flickerSpeed: 26,
        flickerOffset: randRange(0, Math.PI * 2),
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 3,
      });
    }
  }

  // Inner concentric neon magenta/lime ring (18 sparks) — total 38 sparks
  const ringCount = 18;
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2;
    const speed = randRange(86, 102);
    const col = i % 3 === 0 ? '#a3e635' : i % 2 === 0 ? '#ff2a85' : '#e879f9';
    pushSpark({
      x: cx,
      y: cy,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      gravity: 32,
      drag: 1.85,
      age: 0,
      maxAge: randRange(0.9, 1.28),
      size: 3,
      color: col,
      secondaryColor: '#00f5ff',
      shape: i % 3 === 0 ? 'cross' : 'pixel',
      flickerSpeed: 28,
      flickerOffset: randRange(0, Math.PI * 2),
      flutterAmp: 0,
      flutterFreq: 0,
      trail: [],
      maxTrail: 3,
    });
  }
}

function spawnRocketNow(
  xNorm: number,
  yNorm: number,
  pattern: FireworkPattern,
  withAudio: boolean
): void {
  if (rockets.length >= MAX_ROCKETS) {
    rockets.shift();
  }

  const txNorm = clamp(Number.isFinite(xNorm) ? xNorm : 0.5, 0.08, 0.92);
  const tyNorm = clamp(Number.isFinite(yNorm) ? yNorm : 0.25, 0.10, 0.46);
  const startYNorm = clamp(tyNorm + 0.35, 0.48, 0.88);
  const targetX = txNorm * REF_W;
  const targetY = tyNorm * REF_H;
  const startX = clamp(targetX + randRange(-26, 26), REF_W * 0.06, REF_W * 0.94);
  const startY = startYNorm * REF_H;
  const { core, trail } = getRocketColors(pattern);

  rockets.push({
    startX,
    startY,
    targetX,
    targetY,
    x: startX,
    y: startY,
    elapsed: 0,
    duration: randRange(0.42, 0.56),
    pattern,
    withAudio,
    coreColor: core,
    trailColor: trail,
    trail: [],
    emberTimer: 0,
  });

  playLaunchWhoosh(withAudio);
}

/**
 * Launches a single pixel rocket from the lower sky up to `(xNorm, yNorm)`
 * clamped to `[0.08..0.92] × [0.10..0.46]`, then explodes into the chosen pattern.
 */
export function launchFirework(
  xNorm: number,
  yNorm: number,
  pattern?: FireworkPattern,
  withAudio = true
): void {
  const chosen: FireworkPattern =
    pattern ?? ALL_PATTERNS[patternCursor++ % ALL_PATTERNS.length]!;
  spawnRocketNow(xNorm, yNorm, chosen, withAudio);
}

/**
 * Schedules a staggered celebratory firework volley across the sky
 * (default 5 rockets spaced over ~1.4 seconds).
 */
export function launchFireworkShow(count = 5, withAudio = true): void {
  const reducedMotion = isPixelcoreReducedMotion();
  const maxShells = reducedMotion ? 3 : 14;
  const safeCount = Number.isFinite(count)
    ? Math.max(1, Math.min(maxShells, Math.round(count)))
    : Math.min(5, maxShells);
  const totalSpanMs = reducedMotion ? 1800 : 1400;
  const stepMs = safeCount > 1 ? totalSpanMs / (safeCount - 1) : 0;

  for (let i = 0; i < safeCount; i++) {
    const slotFrac = safeCount === 1 ? 0.5 : i / (safeCount - 1);
    const xNorm = clamp(0.14 + slotFrac * 0.72 + randRange(-0.05, 0.05), 0.1, 0.9);
    const yNorm = clamp(0.14 + ((i % 3) * 0.09) + randRange(-0.03, 0.04), 0.11, 0.42);
    const pattern = ALL_PATTERNS[(patternCursor + i) % ALL_PATTERNS.length]!;
    const delayMs = i === 0 ? 0 : Math.round(i * stepMs + randRange(-45, 45));

    if (delayMs <= 0) {
      spawnRocketNow(xNorm, yNorm, pattern, withAudio);
    } else {
      if (pendingLaunches.length >= MAX_PENDING_LAUNCHES) {
        pendingLaunches.shift();
      }
      pendingLaunches.push({
        delayMs,
        xNorm,
        yNorm,
        pattern,
        withAudio,
      });
    }
  }
  patternCursor = (patternCursor + safeCount) % ALL_PATTERNS.length;
}

export function hasActiveFireworks(): boolean {
  return (
    pendingLaunches.length > 0 ||
    rockets.length > 0 ||
    sparks.length > 0 ||
    rings.length > 0 ||
    flashes.length > 0
  );
}

export function clearFireworks(): void {
  pendingLaunches.length = 0;
  rockets.length = 0;
  sparks.length = 0;
  rings.length = 0;
  flashes.length = 0;
  fireworkTrailAccum = 0;
}

/**
 * Steps and renders all active rockets, shockwave rings, flashes, and pixel sparks.
 * Safe at any canvas size (`1280×720` native 1:1), uses zero `shadowBlur`, and
 * preserves/restores caller canvas state cleanly via `save()`/`restore()`.
 */
export function updateAndRenderFireworks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dtMs: number
): void {
  if (!hasActiveFireworks()) return;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;

  const clampedDtMs = clamp(Number.isFinite(dtMs) ? dtMs : 16.67, 0, 50);
  const dt = Number.isFinite(clampedDtMs) ? clampedDtMs / 1000 : 0;
  const sx = w / REF_W;
  const sy = h / REF_H;
  const unit = Math.max(1, Math.round((sx + sy) * 0.5));

  fireworkTrailAccum += dt;
  let emitTrailStep = false;
  if (fireworkTrailAccum >= 1 / 60) {
    fireworkTrailAccum %= 1 / 60;
    emitTrailStep = true;
  }

  // 1. Advance scheduled firework show queue
  for (let i = pendingLaunches.length - 1; i >= 0; i--) {
    const item = pendingLaunches[i]!;
    item.delayMs -= clampedDtMs;
    if (item.delayMs <= 0) {
      pendingLaunches.splice(i, 1);
      spawnRocketNow(item.xNorm, item.yNorm, item.pattern, item.withAudio);
    }
  }

  const baseAlpha = ctx.globalAlpha;
  ctx.save();
  try {
  // 2. Update & draw rising rockets
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]!;
    r.elapsed += dt;
    const t = clamp(r.elapsed / r.duration, 0, 1);
    // Smooth ease-out rise so rocket decelerates naturally toward apex
    const ease = 1 - (1 - t) * (1 - t);
    r.x = r.startX + (r.targetX - r.startX) * t;
    r.y = r.startY + (r.targetY - r.startY) * ease;

    if (emitTrailStep) {
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 7) {
        r.trail.shift();
      }
    }

    // Shed occasional tiny warm tail embers while rising
    r.emberTimer += dt;
    if (r.emberTimer >= 0.045) {
      r.emberTimer = 0;
      pushSpark({
        x: r.x,
        y: r.y + 4,
        vx: randRange(-20, 20),
        vy: randRange(18, 48),
        gravity: 75,
        drag: 1.4,
        age: 0,
        maxAge: randRange(0.22, 0.36),
        size: 2,
        color: r.trailColor,
        secondaryColor: '#fef08a',
        shape: 'pixel',
        flickerSpeed: 18,
        flickerOffset: 0,
        flutterAmp: 0,
        flutterFreq: 0,
        trail: [],
        maxTrail: 0,
      });
    }

    // Render rocket pixel trail
    for (let k = 0; k < r.trail.length; k++) {
      const pt = r.trail[k]!;
      const frac = (k + 1) / r.trail.length;
      const pxSize = Math.max(2, Math.round((1.5 + frac * 1.6) * unit));
      ctx.globalAlpha = baseAlpha * frac * 0.78;
      ctx.fillStyle = k > r.trail.length - 3 ? r.coreColor : r.trailColor;
      ctx.fillRect(
        Math.round(pt.x * sx - pxSize * 0.5),
        Math.round(pt.y * sy - pxSize * 0.5),
        pxSize,
        pxSize
      );
    }

    // Render crisp rocket head (3x5 pixel capsule + bright core)
    const rx = Math.round(r.x * sx);
    const ry = Math.round(r.y * sy);
    ctx.globalAlpha = baseAlpha;
    ctx.fillStyle = r.trailColor;
    ctx.fillRect(rx - 2 * unit, ry - 2 * unit, 4 * unit, 5 * unit);
    ctx.fillStyle = r.coreColor;
    ctx.fillRect(rx - unit, ry - 3 * unit, 2 * unit, 4 * unit);

    if (t >= 1) {
      rockets.splice(i, 1);
      explodeRocket(r);
    }
  }

  const reducedMotion = isPixelcoreReducedMotion();

  // 3. Update & draw brief crisp starburst core flashes (skipped under prefers-reduced-motion)
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]!;
    f.age += dt;
    if (f.age >= f.maxAge) {
      flashes.splice(i, 1);
      continue;
    }
    if (reducedMotion) continue;
    const progress = f.age / f.maxAge;
    const inv = 1 - progress;
    const arm = Math.max(3, Math.round(f.radius * (0.4 + progress * 0.75) * unit));
    const core = Math.max(2, Math.round(6 * inv * unit));
    const fx = Math.round(f.x * sx);
    const fy = Math.round(f.y * sy);

    ctx.globalAlpha = baseAlpha * inv * 0.85;
    ctx.fillStyle = f.color;
    // Crisp pixel cross flash
    ctx.fillRect(fx - arm, fy - unit, arm * 2, 2 * unit);
    ctx.fillRect(fx - unit, fy - arm, 2 * unit, arm * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx - core, fy - core, core * 2, core * 2);
  }

  // 4. Update & draw expanding pixel shockwave rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i]!;
    ring.age += dt;
    if (ring.age >= ring.maxAge) {
      rings.splice(i, 1);
      continue;
    }
    const p = ring.age / ring.maxAge;
    const ease = 1 - (1 - p) * (1 - p);
    const rad = ring.startRadius + (ring.endRadius - ring.startRadius) * ease;
    const alpha = (1 - p) * 0.62;
    if (alpha <= 0.02) continue;

    ctx.globalAlpha = baseAlpha * alpha;
    ctx.fillStyle = ring.color;
    const dotSize = p < 0.45 ? 3 * unit : 2 * unit;

    if (ring.diamond) {
      const segsPerSide = Math.max(3, Math.round(ring.segments / 4));
      const corners: readonly [number, number][] = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ];
      for (let edge = 0; edge < 4; edge++) {
        const [x0, y0] = corners[edge]!;
        const [x1, y1] = corners[(edge + 1) % 4]!;
        for (let s = 0; s < segsPerSide; s++) {
          const f = s / segsPerSide;
          const dx = (ring.x + (x0 + (x1 - x0) * f) * rad) * sx;
          const dy = (ring.y + (y0 + (y1 - y0) * f) * rad) * sy;
          ctx.fillRect(Math.round(dx - dotSize * 0.5), Math.round(dy - dotSize * 0.5), dotSize, dotSize);
        }
      }
    } else {
      for (let s = 0; s < ring.segments; s++) {
        const a = (s / ring.segments) * Math.PI * 2;
        const dx = (ring.x + Math.cos(a) * rad) * sx;
        const dy = (ring.y + Math.sin(a) * rad) * sy;
        ctx.fillRect(Math.round(dx - dotSize * 0.5), Math.round(dy - dotSize * 0.5), dotSize, dotSize);
      }
    }
  }

  // 5. Update & draw pixel sparks with crisp 2-3px pixel trails
  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i]!;
    sp.age += dt;
    if (sp.age >= sp.maxAge) {
      sparks.splice(i, 1);
      continue;
    }

    if (sp.maxTrail > 0 && emitTrailStep) {
      sp.trail.push({ x: sp.x, y: sp.y });
      if (sp.trail.length > sp.maxTrail) {
        sp.trail.shift();
      }
    }

    const damp = Math.exp(-sp.drag * dt);
    sp.vx *= damp;
    sp.vy = sp.vy * damp + sp.gravity * dt;

    let flutterDx = 0;
    if (sp.flutterAmp > 0) {
      flutterDx = Math.sin(sp.age * sp.flutterFreq + sp.flickerOffset) * sp.flutterAmp;
    }

    sp.x += (sp.vx + flutterDx) * dt;
    sp.y += sp.vy * dt;

    const life = sp.age / sp.maxAge;
    const sparkAlpha = life < 0.7 ? 1 : clamp((1 - life) / 0.3, 0, 1);

    // Late-stage pixel ember flicker (disabled under prefers-reduced-motion)
    let flicker = 1;
    if (!reducedMotion && life > 0.52) {
      const wave = Math.sin(sp.age * sp.flickerSpeed + sp.flickerOffset);
      if (wave < -0.35) {
        flicker = 0.28;
      }
    }
    const finalAlpha = sparkAlpha * flicker;
    if (finalAlpha <= 0.03) continue;

    // Draw crisp 2-3px pixel trail
    if (sp.trail.length > 0) {
      for (let t = 0; t < sp.trail.length; t++) {
        const pt = sp.trail[t]!;
        const tf = (t + 1) / (sp.trail.length + 1);
        const tSize = Math.max(2, Math.round((tf > 0.55 ? 3 : 2) * unit));
        ctx.globalAlpha = baseAlpha * finalAlpha * tf * 0.55;
        ctx.fillStyle = sp.color;
        ctx.fillRect(
          Math.round(pt.x * sx - tSize * 0.5),
          Math.round(pt.y * sy - tSize * 0.5),
          tSize,
          tSize
        );
      }
    }

    // Draw crisp spark head
    const pxX = Math.round(sp.x * sx);
    const pxY = Math.round(sp.y * sy);
    const sz = Math.max(2, Math.round(sp.size * unit));

    ctx.globalAlpha = baseAlpha * finalAlpha;
    if (sp.shape === 'cross') {
      const arm = Math.max(2, Math.round((sz + 1) * (life < 0.45 ? 1 : 0.75)));
      ctx.fillStyle = sp.color;
      ctx.fillRect(pxX - arm, pxY - Math.floor(unit * 0.5), arm * 2 + unit, unit * 2);
      ctx.fillRect(pxX - Math.floor(unit * 0.5), pxY - arm, unit * 2, arm * 2 + unit);
      ctx.fillStyle = sp.secondaryColor;
      ctx.fillRect(pxX - unit, pxY - unit, unit * 2, unit * 2);
    } else if (sp.shape === 'diamond') {
      const r = Math.max(2, sz);
      ctx.fillStyle = sp.color;
      ctx.fillRect(pxX - r, pxY - unit, r * 2, unit * 2);
      ctx.fillRect(pxX - unit, pxY - r, unit * 2, r * 2);
      ctx.fillStyle = sp.secondaryColor;
      ctx.fillRect(pxX - unit, pxY - unit, unit * 2, unit * 2);
    } else if (sp.shape === 'petal') {
      ctx.fillStyle = sp.color;
      ctx.fillRect(pxX - sz, pxY - Math.max(1, sz - 1), sz * 2, Math.max(2, sz));
      ctx.fillStyle = sp.secondaryColor;
      ctx.fillRect(pxX - unit, pxY - unit, unit * 2, unit * 2);
    } else {
      ctx.fillStyle = sp.color;
      ctx.fillRect(pxX - Math.floor(sz * 0.5), pxY - Math.floor(sz * 0.5), sz, sz);
      if (life < 0.35) {
        ctx.fillStyle = sp.secondaryColor;
        ctx.fillRect(pxX - Math.floor(unit * 0.5), pxY - Math.floor(unit * 0.5), unit * 2, unit * 2);
      }
    }
  }
  } finally {
    ctx.restore();
  }
}
