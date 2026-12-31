import { useEffect, useState, type CSSProperties } from 'react';

export type PixelTransitionKind = 'shutter' | 'iris' | 'flash_wipe';
export type PixelTransitionPhase = 'idle' | 'covering' | 'revealing';

export interface PixelSceneTransitionProps {
  /** Current transition phase controlled by the host scene router. */
  phase: PixelTransitionPhase;
  /** Visual style for the 16-bit pixel curtain. */
  kind: PixelTransitionKind;
  /** Optional destination label shown in the bottom-right pixel stamp (e.g. "极光雪松镇"). */
  label?: string;
  /** Monotonic counter incremented on each trigger to cleanly restart stepped CSS animations. */
  runId: number;
  /** Cover duration in ms (synced with host zone swap timer). */
  coverMs?: number;
  /** Reveal duration in ms (synced with host reveal cleanup timer). */
  revealMs?: number;
}

const IRIS_ZONES: ReadonlySet<string> = new Set([
  'dungeon',
  'dorm',
  'seaside',
  'aurora',
  'maple_town',
  'coral_island',
  'zoo_plaza',
]);

const FLASH_WIPE_ZONES: ReadonlySet<string> = new Set([
  'train',
  'snowstorm',
  'snowstorm_manor',
  'lighthouse',
  'lighthouse_mystery',
  'ghostship',
  'ghost_ship',
  'maple_parade',
  'midnight_zoo',
  'cloud_observatory',
  'amber_museum',
  'midnight_cinema',
  'honey_mill',
  'story_theater',
]);

const SHUTTER_ZONES: ReadonlySet<string> = new Set([
  'courtyard',
  'living',
  'loft',
  'sunroom',
  'ramen_interior',
  'tavern_interior',
  'seaside_cafe',
  'lighthouse_interior',
  'arcade_hall',
  'story_hub',
]);

/** Pick the appropriate 16-bit transition style based on destination zone id. */
export function getPixelTransitionKind(zoneId: string): PixelTransitionKind {
  if (IRIS_ZONES.has(zoneId)) return 'iris';
  if (FLASH_WIPE_ZONES.has(zoneId)) return 'flash_wipe';
  if (SHUTTER_ZONES.has(zoneId)) return 'shutter';
  return 'shutter';
}

/** Query user's reduced-motion preference safely (SSR/Electron safe). */
export function prefersReducedPixelMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Canonical snappy RPG transition timings (in ms) per style and motion preference. */
export function getPixelTransitionTiming(
  kind: PixelTransitionKind,
  reducedMotion = false,
): { coverMs: number; revealMs: number } {
  if (reducedMotion) {
    return { coverMs: 60, revealMs: 60 };
  }
  switch (kind) {
    case 'iris':
      return { coverMs: 120, revealMs: 165 };
    case 'flash_wipe':
      return { coverMs: 115, revealMs: 155 };
    case 'shutter':
    default:
      return { coverMs: 110, revealMs: 145 };
  }
}

const SHUTTER_SLATS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

const STAMP_ACCENTS: Record<
  PixelTransitionKind,
  { border: string; inner: string; arrow: string; text: string }
> = {
  shutter: {
    border: '#eab65c',
    inner: '#6e471a',
    arrow: '#fde68a',
    text: '#fef3c7',
  },
  iris: {
    border: '#a855f7',
    inner: '#4c1d95',
    arrow: '#f5c451',
    text: '#f3e8ff',
  },
  flash_wipe: {
    border: '#f59e0b',
    inner: '#881337',
    arrow: '#fb7185',
    text: '#fef3c7',
  },
};

const TRANSITION_STYLES = `
/* ── 1. SHUTTER: 16-bit Venetian Pixel Blinds ───────────────────────────── */
@keyframes px-shutter-cover {
  0%   { transform: scaleY(0); }
  100% { transform: scaleY(1); }
}
@keyframes px-shutter-reveal {
  0%   { transform: scaleY(1); }
  100% { transform: scaleY(0); }
}

.px-shutter-slat-cover {
  transform-origin: top center;
  transform: scaleY(0);
  backface-visibility: hidden;
  animation: px-shutter-cover var(--px-slat-dur, 78ms) steps(5, end) var(--px-slat-delay, 0ms) forwards;
}
.px-shutter-slat-reveal {
  transform-origin: bottom center;
  transform: scaleY(1);
  backface-visibility: hidden;
  animation: px-shutter-reveal var(--px-slat-dur, 108ms) steps(6, end) var(--px-slat-delay, 0ms) forwards;
}

/* ── 2. IRIS: Stepped Concentric Pixel Diamond + Square Frame ───────────── */
/* Outer ink layer (largest cutout so violet + gold bevels show inside) */
@keyframes px-iris-ink-cover {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
  20%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -42%, 128% 50%, 50% 142%, -28% 50%, 50% -42%); }
  40%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 0%, 96% 50%, 50% 100%, 4% 50%, 50% 0%); }
  60%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 22%, 76% 50%, 50% 78%, 24% 50%, 50% 22%); }
  80%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 40%, 60% 50%, 50% 60%, 40% 50%, 50% 40%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
}
@keyframes px-iris-ink-reveal {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
  18%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 40%, 60% 50%, 50% 60%, 40% 50%, 50% 40%); }
  36%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 22%, 76% 50%, 50% 78%, 24% 50%, 50% 22%); }
  56%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 0%, 96% 50%, 50% 100%, 4% 50%, 50% 0%); }
  78%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -42%, 128% 50%, 50% 142%, -28% 50%, 50% -42%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
}

/* Middle arcane violet bevel */
@keyframes px-iris-violet-cover {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
  20%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -39%, 125% 50%, 50% 139%, -25% 50%, 50% -39%); }
  40%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 3%, 93.5% 50%, 50% 97%, 6.5% 50%, 50% 3%); }
  60%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 24.5%, 74% 50%, 50% 75.5%, 26% 50%, 50% 24.5%); }
  80%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 42%, 58% 50%, 50% 58%, 42% 50%, 50% 42%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
}
@keyframes px-iris-violet-reveal {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
  18%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 42%, 58% 50%, 50% 58%, 42% 50%, 50% 42%); }
  36%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 24.5%, 74% 50%, 50% 75.5%, 26% 50%, 50% 24.5%); }
  56%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 3%, 93.5% 50%, 50% 97%, 6.5% 50%, 50% 3%); }
  78%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -39%, 125% 50%, 50% 139%, -25% 50%, 50% -39%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
}

/* Innermost arcane gold pixel edge */
@keyframes px-iris-gold-cover {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
  20%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -37.5%, 123.5% 50%, 50% 137.5%, -23.5% 50%, 50% -37.5%); }
  40%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 4.5%, 92% 50%, 50% 95.5%, 8% 50%, 50% 4.5%); }
  60%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 26%, 72.5% 50%, 50% 74%, 27.5% 50%, 50% 26%); }
  80%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 43.2%, 56.8% 50%, 50% 56.8%, 43.2% 50%, 50% 43.2%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
}
@keyframes px-iris-gold-reveal {
  0%   { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%); }
  18%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 43.2%, 56.8% 50%, 50% 56.8%, 43.2% 50%, 50% 43.2%); }
  36%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 26%, 72.5% 50%, 50% 74%, 27.5% 50%, 50% 26%); }
  56%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% 4.5%, 92% 50%, 50% 95.5%, 8% 50%, 50% 4.5%); }
  78%  { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -37.5%, 123.5% 50%, 50% 137.5%, -23.5% 50%, 50% -37.5%); }
  100% { clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 50% -115%, 165% 50%, 50% 215%, -65% 50%, 50% -115%); }
}

@keyframes px-iris-frame-cover {
  0%   { opacity: 0; transform: scale(1.12); }
  25%  { opacity: 0.9; transform: scale(1.02); }
  75%  { opacity: 0.9; transform: scale(0.92); }
  100% { opacity: 0.4; transform: scale(0.86); }
}
@keyframes px-iris-frame-reveal {
  0%   { opacity: 0.4; transform: scale(0.86); }
  45%  { opacity: 0.85; transform: scale(0.98); }
  100% { opacity: 0; transform: scale(1.12); }
}

.px-iris-ink-cover    { will-change: clip-path; animation: px-iris-ink-cover    var(--px-cover-dur, 114ms) steps(1, end) forwards; }
.px-iris-ink-reveal   { will-change: clip-path; animation: px-iris-ink-reveal   var(--px-reveal-dur, 165ms) steps(1, end) forwards; }
.px-iris-violet-cover { will-change: clip-path; animation: px-iris-violet-cover var(--px-cover-dur, 114ms) steps(1, end) forwards; }
.px-iris-violet-reveal{ will-change: clip-path; animation: px-iris-violet-reveal var(--px-reveal-dur, 165ms) steps(1, end) forwards; }
.px-iris-gold-cover   { will-change: clip-path; animation: px-iris-gold-cover   var(--px-cover-dur, 114ms) steps(1, end) forwards; }
.px-iris-gold-reveal  { will-change: clip-path; animation: px-iris-gold-reveal  var(--px-reveal-dur, 165ms) steps(1, end) forwards; }
.px-iris-frame-cover  { animation: px-iris-frame-cover  var(--px-cover-dur, 114ms) steps(4, end) forwards; }
.px-iris-frame-reveal { animation: px-iris-frame-reveal var(--px-reveal-dur, 165ms) steps(4, end) forwards; }

/* ── 3. FLASH WIPE: Stepped Ink-Dither Curtain + Amber-Crimson Lantern Edge ─ */
@keyframes px-wipe-cover {
  0%   { transform: translateX(calc(-100vw - 168px)); }
  100% { transform: translateX(-80px); }
}
@keyframes px-wipe-reveal {
  0%   { transform: translateX(-80px); }
  100% { transform: translateX(calc(100vw + 8px)); }
}
@keyframes px-wipe-rim-pulse {
  0%   { opacity: 0; }
  40%  { opacity: 0.85; }
  100% { opacity: 0; }
}

.px-wipe-cover {
  transform: translateX(calc(-100vw - 168px));
  animation: px-wipe-cover var(--px-cover-dur, 114ms) steps(6, end) forwards;
}
.px-wipe-reveal {
  transform: translateX(-80px);
  animation: px-wipe-reveal var(--px-reveal-dur, 160ms) steps(7, end) forwards;
}
.px-wipe-rim {
  animation: px-wipe-rim-pulse var(--px-cover-dur, 114ms) steps(3, end) forwards;
}

/* ── 4. REDUCED MOTION: Gentle 120ms Crisp Ink Fade ─────────────────────── */
@keyframes px-fade-cover {
  0%   { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes px-fade-reveal {
  0%   { opacity: 1; }
  100% { opacity: 0; }
}
.px-fade-cover  { opacity: 0; animation: px-fade-cover  var(--px-cover-dur, 60ms) linear forwards; }
.px-fade-reveal { opacity: 1; animation: px-fade-reveal var(--px-reveal-dur, 60ms) linear forwards; }

/* ── 5. SUBTLE PIXEL LOCATION STAMP ─────────────────────────────────────── */
@keyframes px-stamp-in {
  0%   { opacity: 0; transform: translateY(4px); }
  45%  { opacity: 0; transform: translateY(4px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes px-stamp-out {
  0%   { opacity: 1; transform: translateY(0); }
  38%  { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-2px); }
}

.px-stamp-cover {
  opacity: 0;
  animation: px-stamp-in var(--px-cover-dur, 110ms) steps(2, end) forwards;
}
.px-stamp-reveal {
  opacity: 1;
  animation: px-stamp-out var(--px-reveal-dur, 150ms) steps(3, end) forwards;
}

/* Dynamic OS reduced-motion fallback even if toggled mid-session */
@media (prefers-reduced-motion: reduce) {
  .px-shutter-slat-cover,
  .px-shutter-slat-reveal,
  .px-iris-ink-cover,
  .px-iris-ink-reveal,
  .px-iris-violet-cover,
  .px-iris-violet-reveal,
  .px-iris-gold-cover,
  .px-iris-gold-reveal,
  .px-iris-frame-cover,
  .px-iris-frame-reveal,
  .px-wipe-cover,
  .px-wipe-reveal,
  .px-wipe-rim {
    animation-duration: 60ms !important;
  }
  .px-stamp-cover,
  .px-stamp-reveal {
    animation-duration: 60ms !important;
    transform: none !important;
  }
}
`;

/**
 * Pure-CSS 16-bit Pixel Scene Transition Curtain.
 * Zero canvas overhead, zero backdrop-blur, strictly pointer-events-none so it
 * never blocks clicks or keyboard controls.
 */
export function PixelSceneTransition({
  phase,
  kind,
  label,
  runId,
  coverMs,
  revealMs,
}: PixelSceneTransitionProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedPixelMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    setReducedMotion(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  if (phase === 'idle') {
    return <style>{TRANSITION_STYLES}</style>;
  }

  const fallbackTiming = getPixelTransitionTiming(kind, reducedMotion);
  const resolvedCoverMs = coverMs ?? fallbackTiming.coverMs;
  const resolvedRevealMs = revealMs ?? fallbackTiming.revealMs;
  const effectiveCoverDur = Math.max(40, resolvedCoverMs - 6);
  const accent = STAMP_ACCENTS[kind];

  const rootVars = {
    '--px-cover-dur': `${effectiveCoverDur}ms`,
    '--px-reveal-dur': `${resolvedRevealMs}ms`,
    contain: 'strict',
  } as CSSProperties;

  return (
    <>
      <style>{TRANSITION_STYLES}</style>
      <div
        aria-hidden="true"
        style={rootVars}
        className="pointer-events-none fixed inset-0 z-[9990] isolate overflow-hidden select-none"
      >
        {reducedMotion ? (
          <div
            key={`fade-${runId}-${phase}`}
            className={`absolute inset-0 bg-[#120c18] ${
              phase === 'covering' ? 'px-fade-cover' : 'px-fade-reveal'
            }`}
          />
        ) : kind === 'shutter' ? (
          <div
            key={`shutter-${runId}-${phase}`}
            className="absolute inset-0 flex flex-col"
          >
            {SHUTTER_SLATS.map((idx) => {
              const isCovering = phase === 'covering';
              const stepDelay = idx * (isCovering ? 4 : 5);
              const slatDur = isCovering
                ? Math.max(48, effectiveCoverDur - 28)
                : Math.max(64, resolvedRevealMs - 36);
              const slatStyle = {
                '--px-slat-delay': `${stepDelay}ms`,
                '--px-slat-dur': `${slatDur}ms`,
                backgroundColor: '#120c18',
                backgroundImage:
                  'repeating-linear-gradient(180deg, rgba(254, 240, 199, 0.04) 0px, rgba(254, 240, 199, 0.04) 2px, transparent 2px, transparent 6px)',
              } as CSSProperties;

              return (
                <div key={idx} className="relative flex-1 overflow-hidden">
                  <div
                    style={slatStyle}
                    className={`absolute inset-x-0 -top-[1px] -bottom-[1px] will-change-transform ${
                      isCovering ? 'px-shutter-slat-cover' : 'px-shutter-slat-reveal'
                    }`}
                  >
                    {/* Crisp 2px warm gold pixel edge trim on the sweeping edge */}
                    <div
                      className={`absolute inset-x-0 h-[2px] ${
                        isCovering ? 'bottom-0' : 'top-0'
                      }`}
                      style={{
                        backgroundColor: '#eab65c',
                        boxShadow: isCovering
                          ? '0 -2px 0 #7c4d19'
                          : '0 2px 0 #7c4d19',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : kind === 'iris' ? (
          <div key={`iris-${runId}-${phase}`} className="absolute inset-0">
            {/* Innermost arcane gold pixel bevel */}
            <div
              className={`absolute inset-0 ${
                phase === 'covering' ? 'px-iris-gold-cover' : 'px-iris-gold-reveal'
              }`}
              style={{ backgroundColor: '#f5c451' }}
            />
            {/* Middle arcane violet bevel */}
            <div
              className={`absolute inset-0 ${
                phase === 'covering' ? 'px-iris-violet-cover' : 'px-iris-violet-reveal'
              }`}
              style={{ backgroundColor: '#7c3aed' }}
            />
            {/* Front deep dungeon ink curtain with subtle 4px pixel weave */}
            <div
              className={`absolute inset-0 ${
                phase === 'covering' ? 'px-iris-ink-cover' : 'px-iris-ink-reveal'
              }`}
              style={{
                backgroundColor: '#0d0818',
                backgroundImage:
                  'repeating-conic-gradient(#0d0818 0% 25%, #140d26 0% 50%)',
                backgroundSize: '8px 8px',
              }}
            />
            {/* Concentric stepped pixel square corner frame accent */}
            <div
              className={`absolute inset-4 sm:inset-7 ${
                phase === 'covering' ? 'px-iris-frame-cover' : 'px-iris-frame-reveal'
              }`}
            >
              <span
                className="absolute left-0 top-0 h-5 w-5 border-l-[3px] border-t-[3px]"
                style={{ borderColor: '#f5c451', boxShadow: '-2px -2px 0 #6d28d9' }}
              />
              <span
                className="absolute right-0 top-0 h-5 w-5 border-r-[3px] border-t-[3px]"
                style={{ borderColor: '#f5c451', boxShadow: '2px -2px 0 #6d28d9' }}
              />
              <span
                className="absolute bottom-0 left-0 h-5 w-5 border-b-[3px] border-l-[3px]"
                style={{ borderColor: '#f5c451', boxShadow: '-2px 2px 0 #6d28d9' }}
              />
              <span
                className="absolute bottom-0 right-0 h-5 w-5 border-b-[3px] border-r-[3px]"
                style={{ borderColor: '#f5c451', boxShadow: '2px 2px 0 #6d28d9' }}
              />
            </div>
          </div>
        ) : (
          <div key={`wipe-${runId}-${phase}`} className="absolute inset-0">
            {/* Brief stepped lantern border pulse on cover */}
            {phase === 'covering' && (
              <div
                className="px-wipe-rim absolute inset-0"
                style={{
                  boxShadow: 'inset 0 0 0 3px #f59e0b, inset 0 0 0 6px #9f1239',
                }}
              />
            )}
            {/* Sweeping ink-dither curtain with amber-crimson lantern edges */}
            <div
              className={`absolute inset-y-0 left-0 flex will-change-transform ${
                phase === 'covering' ? 'px-wipe-cover' : 'px-wipe-reveal'
              }`}
              style={{ width: 'calc(100vw + 160px)' }}
            >
              {/* Trailing (left) lantern-dither edge */}
              <div className="flex h-full w-[64px] shrink-0">
                <div
                  className="h-full w-[6px]"
                  style={{
                    backgroundColor: '#fbbf24',
                    boxShadow: '2px 0 0 #dc2626',
                  }}
                />
                <div
                  className="h-full w-[18px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#be123c 0% 25%, transparent 0% 50%)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <div
                  className="h-full w-[20px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#0e0914 0% 25%, #881337 0% 50%)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <div
                  className="h-full w-[20px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#0e0914 0% 25%, #1c1026 0% 50%)',
                    backgroundSize: '4px 4px',
                  }}
                />
              </div>

              {/* Solid midnight ink core covering 100vw + 32px safety margin */}
              <div
                className="h-full shrink-0"
                style={{
                  width: 'calc(100vw + 32px)',
                  backgroundColor: '#0e0914',
                  backgroundImage:
                    'repeating-linear-gradient(180deg, rgba(245, 158, 11, 0.035) 0px, rgba(245, 158, 11, 0.035) 2px, transparent 2px, transparent 8px)',
                }}
              />

              {/* Leading (right) lantern-dither edge */}
              <div className="flex h-full w-[64px] shrink-0">
                <div
                  className="h-full w-[20px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#0e0914 0% 25%, #1c1026 0% 50%)',
                    backgroundSize: '4px 4px',
                  }}
                />
                <div
                  className="h-full w-[20px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#0e0914 0% 25%, #881337 0% 50%)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <div
                  className="h-full w-[18px]"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#be123c 0% 25%, transparent 0% 50%)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <div
                  className="h-full w-[6px]"
                  style={{
                    backgroundColor: '#fbbf24',
                    boxShadow: '-2px 0 0 #dc2626',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tiny subtle bottom-right pixel location stamp during peak cover */}
        {label ? (
          <div
            key={`stamp-${runId}-${phase}`}
            className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 safe-pb safe-pr ${
              phase === 'covering' ? 'px-stamp-cover' : 'px-stamp-reveal'
            }`}
          >
            <div
              className="inline-flex items-center gap-2 px-2.5 py-1 text-[11px] font-bold tracking-wider whitespace-nowrap sm:text-xs"
              style={{
                backgroundColor: '#120c18',
                color: accent.text,
                border: `2px solid ${accent.border}`,
                boxShadow: `inset 0 0 0 1px ${accent.inner}, 3px 3px 0 #05030a`,
                fontFamily:
                  '"JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace',
              }}
            >
              {/* Crisp 16-bit stepped pixel diamond emblem (zero OS emojis) */}
              <span
                aria-hidden="true"
                className="relative inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center"
              >
                <span
                  className="block h-2 w-2 rotate-45"
                  style={{
                    backgroundColor: accent.arrow,
                    boxShadow: `0 0 0 1px ${accent.inner}`,
                  }}
                />
                <span
                  className="absolute h-[3px] w-[3px]"
                  style={{ backgroundColor: '#120c18' }}
                />
              </span>
              <span>前往 · {label}</span>
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 shrink-0"
                style={{
                  backgroundColor: accent.border,
                  boxShadow: `inset 1px 1px 0 ${accent.arrow}`,
                }}
              />
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
