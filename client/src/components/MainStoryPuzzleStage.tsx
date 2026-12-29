/**
 * Interactive 16-Bit Pixel RPG Puzzle Stage embedded directly into 《星穹归航纪事》 Main Story & Side Quests.
 * Supports 5 tactile, zero-OS-emoji mechanisms:
 *   1. oscilloscope_tune — Live dual-waveform star-rail harmonic tuner (Canvas2D)
 *   2. compass_align     — 3-ring concentric brass star-compass rotator
 *   3. evidence_deduction — Ace-Attorney style clue caseboard & contradiction confrontation
 *   4. lantern_lights_out — 3x3 cross-linked shrine soul-lantern illumination matrix
 *   5. rhythm_chime      — 5-bell starlight harmonic melody recall with WebAudio chime playback
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, RotateCcw, X } from 'lucide-react';
import type {
  CompassAlignPuzzleSpec,
  EvidenceDeductionPuzzleSpec,
  LanternMatrixPuzzleSpec,
  OscilloscopePuzzleSpec,
  RhythmChimePuzzleSpec,
  StoryPuzzleSpec,
} from '../lib/storyArcs/types';
import { soundEngine } from '../lib/sound';
import { PixelPortrait } from './PixelPortrait';
import { PixelUiIcon } from './PixelUiIcons';

export interface MainStoryPuzzleStageProps {
  puzzle: StoryPuzzleSpec;
  onSolved: () => void;
  onCancel?: () => void;
  continueLabel?: string;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const TOPMOST_DIALOG_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal';
const DASH_4_4: number[] = [4, 4];
const DASH_EMPTY: number[] = [];

function getDialogZChain(el: HTMLElement): number[] {
  const chain: number[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const z = Number.parseInt(window.getComputedStyle(cur).zIndex, 10);
    if (Number.isFinite(z)) {
      chain.push(z);
    }
    cur = cur.parentElement;
  }
  if (chain.length === 0) return [0];
  chain.reverse();
  return chain;
}

function compareDialogZChains(a: readonly number[], b: readonly number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function isTopmostDialog(rootEl: HTMLElement | null): boolean {
  if (!rootEl || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>(TOPMOST_DIALOG_SELECTOR),
  ).filter((el) => {
    if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
    if (el.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse' ||
      Number.parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    return true;
  });
  const ownIdx = dialogs.indexOf(rootEl);
  if (ownIdx < 0) return true;
  const ownChain = getDialogZChain(rootEl);
  return !dialogs.some((other, idx) => {
    if (other === rootEl || other.contains(rootEl)) return false;
    if (rootEl.contains(other)) return true;
    const cmp = compareDialogZChains(getDialogZChain(other), ownChain);
    return cmp > 0 || (cmp === 0 && idx > ownIdx);
  });
}

function exitActiveModalFullscreen(modalEl: HTMLElement | null): boolean {
  if (modalEl && modalEl.getAttribute('data-px-fullscreen') === 'true') {
    modalEl.removeAttribute('data-px-fullscreen');
    const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
    fsBtn?.setAttribute('aria-pressed', 'false');
    soundEngine.playClick();
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return true;
  }
  const fsModals = Array.from(
    document.querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]'),
  ).filter((el) => el.getClientRects().length > 0);
  const topFs = fsModals[fsModals.length - 1];
  if (!topFs) return false;
  topFs.removeAttribute('data-px-fullscreen');
  const fsBtn = topFs.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
  fsBtn?.setAttribute('aria-pressed', 'false');
  soundEngine.playClick();
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
  return true;
}

function getPuzzleHintMessage(puzzle: StoryPuzzleSpec): string {
  switch (puzzle.kind) {
    case 'oscilloscope_tune':
      return `${puzzle.hintText}（参考刻度：${puzzle.targetFreq} / ${puzzle.targetPhase} / ${puzzle.targetAmp}）`;
    case 'compass_align':
      return `${puzzle.hintText}（将外、中、内三环发光宝石全部旋转至正上方金色三角处）`;
    case 'evidence_deduction':
      return `逐项核对「${puzzle.witnessName}」证言中的时间、地点与物证细节，选中与之直接矛盾的关键证物并点击指证。`;
    case 'lantern_lights_out':
      return puzzle.hintText;
    case 'rhythm_chime':
      return `${puzzle.hintText}（参考音序：${puzzle.sequence.map((b) => b + 1).join(' → ')}）`;
  }
}

// ============================================================================
// 1. Star-Rail Oscilloscope Harmonic Tuner
// ============================================================================

const OscilloscopePuzzle: React.FC<{
  spec: OscilloscopePuzzleSpec;
  onSolved: () => void;
  onSolvedStateChange: (solved: boolean) => void;
  continueLabel: string;
  continueButtonRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ spec, onSolved, onSolvedStateChange, continueLabel, continueButtonRef }) => {
  const [freq, setFreq] = useState(() => (spec.targetFreq >= 5 ? 2 : 7));
  const [phase, setPhase] = useState(() => (spec.targetPhase >= 5 ? 1 : 8));
  const [amp, setAmp] = useState(() => (spec.targetAmp >= 5 ? 3 : 7));
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const freqDiff = Math.abs(freq - spec.targetFreq);
  const phaseDiff = Math.abs(phase - spec.targetPhase);
  const ampDiff = Math.abs(amp - spec.targetAmp);
  const lockedChannels =
    (freqDiff === 0 ? 1 : 0) + (phaseDiff === 0 ? 1 : 0) + (ampDiff === 0 ? 1 : 0);
  const syncPct = Math.max(
    0,
    Math.min(100, Math.round(100 - (freqDiff * 14 + phaseDiff * 13 + ampDiff * 13))),
  );
  const isLocked = freqDiff === 0 && phaseDiff === 0 && ampDiff === 0;

  const updateParam = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    current: number,
    nextVal: number,
    target: number,
    otherMatched: boolean,
  ) => {
    if (solved || nextVal === current) return;
    setter(nextVal);
    setMoves((m) => m + 1);
    if (nextVal === target && !otherMatched) {
      soundEngine.playEasterEggChime();
    } else if (nextVal !== target) {
      soundEngine.playClick();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedMs = 0;
    let disposed = false;
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(mq?.matches);

    const drawFrame = (t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0a1418';
      ctx.fillRect(0, 0, w, h);

      // Subtle CRT grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 22) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Target golden reference wave
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.58)';
      ctx.lineWidth = 2;
      ctx.setLineDash(DASH_4_4);
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const nx = (x / w) * Math.PI * 2;
        const y =
          h * 0.5 +
          Math.sin(nx * (1 + spec.targetFreq * 0.35) + spec.targetPhase * 0.55 + t) *
            (10 + spec.targetAmp * 3.8);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash(DASH_EMPTY);

      // Player live wave
      ctx.strokeStyle = isLocked ? '#4ade80' : '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const nx = (x / w) * Math.PI * 2;
        const y =
          h * 0.5 +
          Math.sin(nx * (1 + freq * 0.35) + phase * 0.55 + t) * (10 + amp * 3.8);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const render = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      if (reducedMotion) {
        drawFrame(0);
        return;
      }
      const dtMs = Math.min(50, Math.max(0, now - lastTime));
      lastTime = now;
      elapsedMs += dtMs;
      drawFrame(elapsedMs * 0.003);
      if (!disposed && !document.hidden) {
        rafId = requestAnimationFrame(render);
      }
    };

    const syncMotion = (nextReduced: boolean) => {
      reducedMotion = nextReduced;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (reducedMotion) {
        drawFrame(0);
      } else if (!disposed && !document.hidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!disposed && !reducedMotion && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    syncMotion(reducedMotion);
    const onMotionChange = (ev: MediaQueryListEvent) => syncMotion(ev.matches);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else {
        mq.addListener(onMotionChange);
      }
    }

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else {
          mq.removeListener(onMotionChange);
        }
      }
    };
  }, [freq, phase, amp, spec.targetFreq, spec.targetPhase, spec.targetAmp, isLocked]);

  useEffect(() => {
    if (isLocked && !solved) {
      setSolved(true);
      onSolvedStateChange(true);
      soundEngine.playSecretUnlock();
    }
  }, [isLocked, solved, onSolvedStateChange]);

  return (
    <div className="space-y-2 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 border border-[#0284c7] bg-[#082f49] px-2 py-0.5 font-mono text-[10.5px] font-black text-[#bae6fd] tabular-nums">
          <PixelUiIcon name="sparkle" size={11} />
          <span>{spec.frequencyLabel}</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden font-mono text-[9.5px] font-bold text-[#754a26] sm:inline">
            虚线: 目标 · 实线: 当前
          </span>
          <span className="border border-[#b88246] bg-[#fff8e7] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#5c3518] tabular-nums">
            通道 {lockedChannels}/3 · 调校 {moves} 次
          </span>
          <span
            className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10.5px] font-black tabular-nums ${
              isLocked
                ? 'border-[#16a34a] bg-[#dcfce7] text-[#14532d]'
                : 'border-[#b45309] bg-[#fef3c7] text-[#78350f]'
            }`}
          >
            {isLocked && <PixelUiIcon name="check" size={10} />}
            <span>波形同步度：{syncPct}%</span>
          </span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={480}
        height={104}
        className={`block h-[96px] w-full border-2 bg-[#0a1418] transition-colors ${
          isLocked ? 'border-[#16a34a]' : 'border-[#2a170b]'
        }`}
        style={{ imageRendering: 'pixelated' }}
      />

      {/* 3 Tactile Frequency Controls */}
      <div className="grid gap-1.5 sm:grid-cols-3">
        {(
          [
            {
              label: '主频刻度',
              val: freq,
              target: spec.targetFreq,
              set: setFreq,
              match: freqDiff === 0,
              othersMatch: phaseDiff === 0 && ampDiff === 0,
            },
            {
              label: '相位偏移',
              val: phase,
              target: spec.targetPhase,
              set: setPhase,
              match: phaseDiff === 0,
              othersMatch: freqDiff === 0 && ampDiff === 0,
            },
            {
              label: '共振振幅',
              val: amp,
              target: spec.targetAmp,
              set: setAmp,
              match: ampDiff === 0,
              othersMatch: freqDiff === 0 && phaseDiff === 0,
            },
          ] as const
        ).map((ctrl) => (
          <div
            key={ctrl.label}
            className={`border-2 p-1.5 transition-colors ${
              ctrl.match
                ? 'border-[#15803d] bg-[#dcfce7]'
                : 'border-[#b88246] bg-[#fff8e7]'
            }`}
          >
            <div className="mb-1 flex items-center justify-between text-[10.5px] font-black text-[#3b210e]">
              <span>{ctrl.label}</span>
              <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                <span>{ctrl.val}/9</span>
                {ctrl.match && (
                  <span className="text-[#15803d]">· 已锁定</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={solved || ctrl.val <= 1}
                aria-label={`减少${ctrl.label}`}
                onClick={() =>
                  updateParam(
                    ctrl.set,
                    ctrl.val,
                    Math.max(1, ctrl.val - 1),
                    ctrl.target,
                    ctrl.othersMatch,
                  )
                }
                className="px-btn min-h-[30px] !px-2 text-xs font-black disabled:opacity-40 [@media(pointer:fine)]:!min-h-[24px]"
              >
                -
              </button>
              <div className="flex flex-1 gap-[2px]">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={solved}
                    onClick={() =>
                      updateParam(
                        ctrl.set,
                        ctrl.val,
                        n,
                        ctrl.target,
                        ctrl.othersMatch,
                      )
                    }
                    className={`h-4 flex-1 cursor-pointer border border-[#2a170b]/60 transition-colors [@media(pointer:coarse)]:h-7 ${
                      n <= ctrl.val
                        ? ctrl.match
                          ? 'bg-[#22c55e]'
                          : 'bg-[#f59e0b]'
                        : 'bg-[#e7d6b5]'
                    }`}
                    aria-label={`${ctrl.label}设为 ${n}`}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={solved || ctrl.val >= 9}
                aria-label={`增加${ctrl.label}`}
                onClick={() =>
                  updateParam(
                    ctrl.set,
                    ctrl.val,
                    Math.min(9, ctrl.val + 1),
                    ctrl.target,
                    ctrl.othersMatch,
                  )
                }
                className="px-btn min-h-[30px] !px-2 text-xs font-black disabled:opacity-40 [@media(pointer:fine)]:!min-h-[24px]"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      {solved ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#15803d] bg-[#dcfce7] px-3 py-2">
          <p className="text-xs font-black text-[#14532d]">{spec.solvedMessage}</p>
          <button
            ref={continueButtonRef}
            type="button"
            onClick={() => {
              soundEngine.playPageTurn();
              onSolved();
            }}
            className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="play" size={11} />
            <span>{continueLabel}</span>
          </button>
        </div>
      ) : (
        <p className="text-[10.5px] font-bold text-[#754a26]">
          调整三组刻度使蓝线与金色虚线完全重合，可随时按 H 或点击上方「思路提示」查看校准思路。
        </p>
      )}
    </div>
  );
};

// ============================================================================
// 2. 404° Concentric Brass Star-Compass Alignment
// ============================================================================

const COMPASS_DIRS = ['北 0°', '东北 45°', '东 90°', '东南 135°', '南 180°', '西南 225°', '西 270°', '西北 315°'];

const CompassAlignPuzzle: React.FC<{
  spec: CompassAlignPuzzleSpec;
  onSolved: () => void;
  onSolvedStateChange: (solved: boolean) => void;
  continueLabel: string;
  continueButtonRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ spec, onSolved, onSolvedStateChange, continueLabel, continueButtonRef }) => {
  const [steps, setSteps] = useState<[number, number, number]>([
    spec.initialSteps[0],
    spec.initialSteps[1],
    spec.initialSteps[2],
  ]);
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [justLockedRing, setJustLockedRing] = useState<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const aligned = [
    steps[0] === spec.targetSteps[0],
    steps[1] === spec.targetSteps[1],
    steps[2] === spec.targetSteps[2],
  ];
  const allAligned = aligned[0] && aligned[1] && aligned[2];

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (allAligned && !solved) {
      setSolved(true);
      onSolvedStateChange(true);
      soundEngine.playSecretUnlock();
    }
  }, [allAligned, solved, onSolvedStateChange]);

  const rotateRing = (idx: 0 | 1 | 2, delta: number) => {
    if (solved) return;
    const nextStep = (steps[idx] + delta + 8) % 8;
    const next: [number, number, number] = [...steps] as [number, number, number];
    next[idx] = nextStep;
    const newlyAligned = nextStep === spec.targetSteps[idx];
    const willSolveAll =
      next[0] === spec.targetSteps[0] &&
      next[1] === spec.targetSteps[1] &&
      next[2] === spec.targetSteps[2];
    if (newlyAligned && !willSolveAll) {
      soundEngine.playEasterEggChime();
      setJustLockedRing(idx);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setJustLockedRing(null), 320);
    } else if (!willSolveAll) {
      soundEngine.playClick();
    }
    setMoves((m) => m + 1);
    setSteps(next);
  };

  return (
    <div className="space-y-2 text-left">
      <div className="grid items-center gap-2.5 sm:grid-cols-[144px_1fr]">
        {/* Concentric Pixel Brass Compass SVG */}
        <div
          className={`mx-auto flex h-[136px] w-[136px] items-center justify-center border-2 bg-[#18110c] p-1 transition-colors ${
            allAligned ? 'border-[#16a34a]' : 'border-[#2a170b]'
          }`}
        >
          <svg viewBox="0 0 120 120" className="h-full w-full">
            {/* 8 subtle 45-degree cardinal brass tick marks */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="60"
                y1="4"
                x2="60"
                y2="8"
                stroke={deg === 0 ? '#fde047' : 'rgba(253, 224, 71, 0.28)'}
                strokeWidth={deg === 0 ? '2' : '1'}
                transform={`rotate(${deg} 60 60)`}
              />
            ))}
            {/* Faint golden top calibration axis */}
            <line
              x1="60"
              y1="10"
              x2="60"
              y2="54"
              stroke={allAligned ? 'rgba(74, 222, 128, 0.55)' : 'rgba(253, 224, 71, 0.28)'}
              strokeWidth="1.2"
              strokeDasharray="2 2"
            />
            {/* Fixed golden calibration line at top (target pointer) */}
            <polygon points="60,2 56,10 64,10" fill={allAligned ? '#4ade80' : '#fde047'} />
            {[
              { r: 50, idx: 0 as const, stroke: aligned[0] ? '#4ade80' : '#f59e0b' },
              { r: 35, idx: 1 as const, stroke: aligned[1] ? '#4ade80' : '#38bdf8' },
              { r: 20, idx: 2 as const, stroke: aligned[2] ? '#4ade80' : '#f472b6' },
            ].map((ring) => {
              const deltaSteps = (steps[ring.idx] - spec.targetSteps[ring.idx] + 8) % 8;
              const angle = deltaSteps * 45;
              return (
                <g key={ring.idx} transform={`rotate(${angle} 60 60)`}>
                  <circle
                    cx="60"
                    cy="60"
                    r={ring.r}
                    fill="none"
                    stroke={ring.stroke}
                    strokeWidth="4"
                    strokeDasharray="6 3"
                  />
                  {/* Ring alignment jewel */}
                  <rect
                    x="57"
                    y={60 - ring.r - 3}
                    width="6"
                    height="6"
                    fill={aligned[ring.idx] ? '#4ade80' : '#fef08a'}
                    stroke="#2a170b"
                    strokeWidth="1.2"
                  />
                </g>
              );
            })}
            <circle cx="60" cy="60" r="6" fill={allAligned ? '#4ade80' : '#fde047'} />
          </svg>
        </div>

        {/* 3 Ring Controls */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 font-mono text-[10px] font-black text-[#78350f] tabular-nums">
              目标方位：{spec.bearingBadge}
            </span>
            <span className="font-mono text-[10.5px] font-black text-[#5c3518] tabular-nums">
              已对齐 {aligned.filter(Boolean).length} / 3 环 · 步数 {moves}
            </span>
          </div>

          {([0, 1, 2] as const).map((idx) => (
            <div
              key={idx}
              className={`flex items-center justify-between gap-2 border-2 px-2.5 py-1 transition-all ${
                justLockedRing === idx
                  ? 'scale-[1.01] border-[#15803d] bg-[#bbf7d0]'
                  : aligned[idx]
                    ? 'border-[#15803d] bg-[#dcfce7]'
                    : 'border-[#b88246] bg-[#fff8e7]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[11px] font-black text-[#2e1809]">
                  {aligned[idx] && <PixelUiIcon name="check" size={10} />}
                  <span className="truncate">{spec.ringLabels[idx]}</span>
                </div>
                <div className="font-mono text-[10px] font-bold text-[#754a26] tabular-nums">
                  当前：{COMPASS_DIRS[steps[idx]]}
                  {aligned[idx] ? ' · 咔嗒咬合！' : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={solved}
                  onClick={() => rotateRing(idx, -1)}
                  className="px-btn min-h-[30px] !px-2 text-[10.5px] font-black disabled:opacity-40 [@media(pointer:fine)]:!min-h-[24px]"
                >
                  左转
                </button>
                <button
                  type="button"
                  disabled={solved}
                  onClick={() => rotateRing(idx, 1)}
                  className="px-btn min-h-[30px] !px-2 text-[10.5px] font-black disabled:opacity-40 [@media(pointer:fine)]:!min-h-[24px]"
                >
                  右转
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {solved ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#15803d] bg-[#dcfce7] px-3 py-2">
          <p className="text-xs font-black text-[#14532d]">{spec.solvedMessage}</p>
          <button
            ref={continueButtonRef}
            type="button"
            onClick={() => {
              soundEngine.playPageTurn();
              onSolved();
            }}
            className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="play" size={11} />
            <span>{continueLabel}</span>
          </button>
        </div>
      ) : (
        <p className="text-[10.5px] font-bold text-[#754a26]">
          旋转外/中/内三环，使三颗星辰宝石同时咬合在正上方金色校准指针处。
        </p>
      )}
    </div>
  );
};

// ============================================================================
// 3. Ace-Attorney Style Evidence Deduction & Contradiction Confrontation
// ============================================================================

const EvidenceDeductionPuzzle: React.FC<{
  spec: EvidenceDeductionPuzzleSpec;
  onSolved: () => void;
  onSolvedStateChange: (solved: boolean) => void;
  continueLabel: string;
  continueButtonRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ spec, onSolved, onSolvedStateChange, continueLabel, continueButtonRef }) => {
  const [selectedClueId, setSelectedClueId] = useState<string>(spec.clues[0]?.id ?? '');
  const [wrongClueIds, setWrongClueIds] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [shakeClueId, setShakeClueId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'error' | 'ok' } | null>(
    null,
  );
  const [solved, setSolved] = useState(false);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const selectedClue =
    spec.clues.find((c) => c.id === selectedClueId) ?? spec.clues[0];

  const handlePresent = () => {
    if (solved) return;
    setAttempts((a) => a + 1);
    if (selectedClueId === spec.correctClueId) {
      soundEngine.playSecretUnlock();
      setSolved(true);
      onSolvedStateChange(true);
      setFeedback({ text: spec.solvedMessage, tone: 'ok' });
    } else {
      soundEngine.playStoryBeatCue('miss');
      setWrongClueIds((prev) =>
        prev.includes(selectedClueId) ? prev : [...prev, selectedClueId],
      );
      setShakeClueId(selectedClueId);
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = window.setTimeout(() => setShakeClueId(null), 300);
      setFeedback({ text: spec.wrongFeedback, tone: 'error' });
    }
  };

  return (
    <div className="space-y-2 text-left">
      {/* Witness Testimony Banner */}
      <div className="flex items-start gap-2 border-2 border-[#7c2d12] bg-[#fff1f2] p-2">
        {spec.witnessId && (
          <PixelPortrait
            npcId={spec.witnessId}
            speakerName={spec.witnessName}
            size="sm"
            tone="wood"
          />
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-black text-[#9f1239]">
            <PixelUiIcon name="warning" size={11} />
            <span>疑点证言 · {spec.witnessName}</span>
          </div>
          <p className="text-[11.5px] leading-snug font-bold text-[#3b1b06]">
            「{spec.testimony}」
          </p>
          <p className="text-[10.5px] font-black text-[#92400e]">{spec.questionPrompt}</p>
        </div>
      </div>

      {/* Inspectable Clue Cards */}
      <div className="grid gap-1.5 sm:grid-cols-2">
        {spec.clues.map((clue) => {
          const active = clue.id === selectedClueId;
          const isCorrectSolved = solved && clue.id === spec.correctClueId;
          const isDismissed = !solved && wrongClueIds.includes(clue.id);
          const isShaking = shakeClueId === clue.id;
          return (
            <button
              key={clue.id}
              type="button"
              disabled={solved}
              aria-pressed={active}
              onClick={() => {
                soundEngine.playClick();
                setSelectedClueId(clue.id);
                if (feedback?.tone === 'error') setFeedback(null);
              }}
              className={`cursor-pointer border-2 p-1.5 text-left transition-all ${
                isShaking
                  ? 'translate-x-1 border-[#b91c1c] bg-[#fee2e2] text-[#7f1d1d]'
                  : isCorrectSolved
                    ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                    : active
                      ? 'border-[#2a170b] bg-[#fef08a] text-[#2e1809]'
                      : isDismissed
                        ? 'border-[#c8a26a] bg-[#f3e6cc] text-[#6b4624] opacity-80 hover:opacity-100'
                        : 'border-[#b88246] bg-[#fff8e7] text-[#4a2810] hover:bg-[#fef3c7]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-black">
                  {isCorrectSolved && <PixelUiIcon name="check" size={10} />}
                  <span className="truncate">{clue.title}</span>
                </span>
                <span
                  className={`shrink-0 border px-1 text-[9px] font-black ${
                    isCorrectSolved
                      ? 'border-[#15803d] bg-[#bbf7d0] text-[#14532d]'
                      : isDismissed
                        ? 'border-[#b91c1c] bg-[#fee2e2] text-[#991b1b]'
                        : 'border-[#7c370f] bg-[#fffbeb] text-[#7c370f]'
                  }`}
                >
                  {isCorrectSolved ? '关键铁证' : isDismissed ? '已排除' : clue.tag}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] leading-snug font-medium text-[#5c3518]">
                {clue.detail}
              </p>
            </button>
          );
        })}
      </div>

      {/* Feedback & Present Button */}
      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-2 px-2.5 py-1.5 text-xs font-black ${
            feedback.tone === 'ok'
              ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
              : 'border-[#b91c1c] bg-[#fee2e2] text-[#7f1d1d]'
          }`}
        >
          <span className="inline-flex flex-1 items-start gap-1.5">
            <PixelUiIcon
              name={feedback.tone === 'ok' ? 'check' : 'warning'}
              size={12}
              className="mt-0.5 shrink-0"
            />
            <span>{feedback.text}</span>
          </span>
          {solved && (
            <button
              ref={continueButtonRef}
              type="button"
              onClick={() => {
                soundEngine.playPageTurn();
                onSolved();
              }}
              className="px-btn px-btn-accent !min-h-[28px] !px-3 text-xs font-black"
            >
              <PixelUiIcon name="play" size={11} />
              <span>{continueLabel}</span>
            </button>
          )}
        </div>
      )}

      {!solved && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-[#754a26]">
            <span>当前选中：{selectedClue?.title}</span>
            <span className="border border-[#b88246] bg-[#fff8e7] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#5c3518] tabular-nums">
              已排除 {wrongClueIds.length}/{Math.max(0, spec.clues.length - 1)} · 举证 {attempts} 次
            </span>
          </div>
          <button
            type="button"
            onClick={handlePresent}
            className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="sparkle" size={12} />
            <span>出示此证物指证！</span>
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. 3x3 Shrine Soul-Lantern Matrix Puzzle (Cross-linked Lights On)
// ============================================================================

const LanternMatrixPuzzle: React.FC<{
  spec: LanternMatrixPuzzleSpec;
  onSolved: () => void;
  onSolvedStateChange: (solved: boolean) => void;
  continueLabel: string;
  continueButtonRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ spec, onSolved, onSolvedStateChange, continueLabel, continueButtonRef }) => {
  const [grid, setGrid] = useState<boolean[]>(() =>
    spec.initialGrid.slice(0, 9).concat(Array(9).fill(true)).slice(0, 9),
  );
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [lastFlipped, setLastFlipped] = useState<number[]>([]);
  const flipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  const litCount = grid.filter(Boolean).length;

  const getCrossIndices = (index: number): number[] => {
    const r = Math.floor(index / 3);
    const c = index % 3;
    const coords = [
      [r, c],
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];
    const result: number[] = [];
    for (const [nr, nc] of coords) {
      if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) {
        result.push(nr * 3 + nc);
      }
    }
    return result;
  };

  const hoverCross = hoveredIdx !== null && !solved ? getCrossIndices(hoveredIdx) : [];

  const toggleAt = (index: number) => {
    if (solved) return;
    soundEngine.playClick();
    const affected = getCrossIndices(index);
    setLastFlipped(affected);
    if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    flipTimerRef.current = window.setTimeout(() => setLastFlipped([]), 240);
    const next = [...grid];
    for (const ni of affected) {
      next[ni] = !next[ni];
    }
    setGrid(next);
    setMoves((m) => m + 1);
    if (next.every(Boolean)) {
      setSolved(true);
      onSolvedStateChange(true);
      soundEngine.playSecretUnlock();
    }
  };

  return (
    <div className="space-y-2 text-left">
      <div className="grid items-center gap-2.5 sm:grid-cols-[172px_1fr]">
        <div
          onMouseLeave={() => setHoveredIdx(null)}
          className={`mx-auto grid grid-cols-3 gap-1.5 border-2 bg-[#24130a] p-2 transition-colors ${
            solved ? 'border-[#16a34a]' : 'border-[#2a170b]'
          }`}
        >
          {grid.map((lit, idx) => {
            const inHoverCross = hoverCross.includes(idx);
            const justFlipped = lastFlipped.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={solved}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => toggleAt(idx)}
                className={`flex h-11 w-11 cursor-pointer items-center justify-center border-2 transition active:translate-y-[1px] ${
                  solved
                    ? 'border-[#4ade80] bg-gradient-to-b from-[#ef4444] to-[#b91c1c] text-[#fef08a]'
                    : lit
                      ? 'border-[#fde047] bg-gradient-to-b from-[#ef4444] to-[#b91c1c] text-[#fef08a] shadow-[0_0_8px_rgba(250,204,21,0.45)]'
                      : 'border-[#573420] bg-[#3a2216] text-[#9a7b5c] hover:border-[#b88246]'
                } ${justFlipped ? 'scale-95 brightness-125' : ''} ${
                  inHoverCross ? 'outline-2 outline-dashed outline-[#fde047]/80 -outline-offset-2' : ''
                }`}
                aria-label={`灯笼 ${idx + 1}（${lit ? '已点亮' : '熄灭'}）`}
              >
                <PixelUiIcon name={lit ? 'star' : 'lock'} size={15} />
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#3b210e]">
            <span className="border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 font-mono tabular-nums">
              已点亮：{litCount} / 9 盏
            </span>
            <span className="border border-[#b88246] bg-[#fff8e7] px-2 py-0.5 font-mono text-[10.5px] tabular-nums">
              步数：{moves}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed font-semibold text-[#5c3518]">
            点击任意一盏镇魂红灯，会同时翻转它自身与上下左右相邻灯笼的明暗。悬停可预览十字翻转范围，将全部九宫灯笼点亮即可稳固古社结界！
          </p>
          {!solved && (
            <p className="text-[10.5px] font-bold text-[#754a26]">
              若走偏可点击右上角「重置机关」，或按 H 打开「思路提示」查看解法口诀。
            </p>
          )}
        </div>
      </div>

      {solved && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#15803d] bg-[#dcfce7] px-3 py-2">
          <p className="text-xs font-black text-[#14532d]">{spec.solvedMessage}</p>
          <button
            ref={continueButtonRef}
            type="button"
            onClick={() => {
              soundEngine.playPageTurn();
              onSolved();
            }}
            className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="play" size={11} />
            <span>{continueLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. Starlight 5-Bell Harmonic Rhythm Chime Puzzle
// ============================================================================

const BELL_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0]; // C5 D5 E5 G5 A5

const MAX_CHIME_VOICES = 12;
let sharedChimeAudioCtx: AudioContext | null = null;
let sharedChimeMasterGain: GainNode | null = null;
let sharedChimeCompressor: DynamicsCompressorNode | null = null;
let sharedChimeSfxCleanup: (() => void) | null = null;
let sharedChimeVisibilityCleanup: (() => void) | null = null;
let sharedChimeSuspendedByVis = false;
let activeChimeVoices = 0;
let lastChimeAt = -Infinity;
const chimeFallbackTimers = new Set<number>();

function syncSharedChimeMasterGain(): void {
  if (!sharedChimeAudioCtx || !sharedChimeMasterGain || sharedChimeAudioCtx.state === 'closed') {
    return;
  }
  const vol = soundEngine.getEffectiveSfxVolume();
  const target = vol <= 0.001 ? 0.0001 : Math.min(1, vol);
  try {
    sharedChimeMasterGain.gain.setTargetAtTime(target, sharedChimeAudioCtx.currentTime, 0.015);
  } catch {
    // ignore teardown races
  }
}

function getSharedChimeAudioCtx(): { ctx: AudioContext; master: GainNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedChimeAudioCtx || sharedChimeAudioCtx.state === 'closed' || !sharedChimeMasterGain) {
    let ctx: AudioContext | null = null;
    let master: GainNode;
    let comp: DynamicsCompressorNode | null = null;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      const vol = soundEngine.getEffectiveSfxVolume();
      master.gain.setValueAtTime(vol <= 0.001 ? 0.0001 : Math.min(1, vol), ctx.currentTime);
      if (typeof ctx.createDynamicsCompressor === 'function') {
        comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, ctx.currentTime);
        comp.knee.setValueAtTime(18, ctx.currentTime);
        comp.ratio.setValueAtTime(6, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.14, ctx.currentTime);
        master.connect(comp);
        comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
    } catch {
      ctx?.close().catch(() => {});
      return null;
    }
    sharedChimeAudioCtx = ctx;
    sharedChimeMasterGain = master;
    sharedChimeCompressor = comp;

    if (!sharedChimeSfxCleanup) {
      const onSfxVolumeChanged = () => syncSharedChimeMasterGain();
      window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      sharedChimeSfxCleanup = () => {
        window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      };
    }
    if (typeof document !== 'undefined' && !sharedChimeVisibilityCleanup) {
      const onVisibilityChange = () => {
        if (document.hidden) {
          if (sharedChimeAudioCtx && sharedChimeAudioCtx.state === 'running') {
            sharedChimeSuspendedByVis = true;
            void sharedChimeAudioCtx.suspend().catch(() => {});
          }
          return;
        }
        if (sharedChimeSuspendedByVis) {
          sharedChimeSuspendedByVis = false;
          if (
            sharedChimeAudioCtx &&
            (sharedChimeAudioCtx.state === 'suspended' ||
              (sharedChimeAudioCtx.state as string) === 'interrupted') &&
            soundEngine.getEffectiveSfxVolume() > 0.001
          ) {
            void sharedChimeAudioCtx.resume().catch(() => {});
          }
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      sharedChimeVisibilityCleanup = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }
  }
  return { ctx: sharedChimeAudioCtx, master: sharedChimeMasterGain };
}

function disposeSharedChimeAudioCtx(): void {
  if (sharedChimeSfxCleanup) {
    sharedChimeSfxCleanup();
    sharedChimeSfxCleanup = null;
  }
  if (sharedChimeVisibilityCleanup) {
    sharedChimeVisibilityCleanup();
    sharedChimeVisibilityCleanup = null;
  }
  sharedChimeSuspendedByVis = false;
  activeChimeVoices = 0;
  lastChimeAt = -Infinity;
  if (typeof window !== 'undefined') {
    for (const id of chimeFallbackTimers) {
      window.clearTimeout(id);
    }
  }
  chimeFallbackTimers.clear();
  if (sharedChimeMasterGain) {
    try {
      sharedChimeMasterGain.disconnect();
    } catch {
      // ignore
    }
    sharedChimeMasterGain = null;
  }
  if (sharedChimeCompressor) {
    try {
      sharedChimeCompressor.disconnect();
    } catch {
      // ignore
    }
    sharedChimeCompressor = null;
  }
  if (sharedChimeAudioCtx) {
    const toClose = sharedChimeAudioCtx;
    sharedChimeAudioCtx = null;
    if (toClose.state !== 'closed') {
      void toClose.close().catch(() => {});
    }
  }
}

function playChimeTone(bellIdx: number): void {
  try {
    if (typeof document !== 'undefined' && document.hidden) return;
    const sfxVol = soundEngine.getEffectiveSfxVolume();
    if (sfxVol <= 0.001) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastChimeAt < 35) return;
    lastChimeAt = nowMs;
    const graph = getSharedChimeAudioCtx();
    if (!graph) return;
    const { ctx, master } = graph;
    const scheduleTone = () => {
      if (
        (typeof document !== 'undefined' && document.hidden) ||
        sharedChimeAudioCtx !== ctx ||
        sharedChimeMasterGain !== master ||
        ctx.state !== 'running' ||
        soundEngine.getEffectiveSfxVolume() <= 0.001
      ) {
        return;
      }
      if (activeChimeVoices >= MAX_CHIME_VOICES) return;
      activeChimeVoices += 1;
      let osc: OscillatorNode | null = null;
      let gain: GainNode | null = null;
      let released = false;
      let fallbackTimer: number | null = null;
      const releaseVoice = () => {
        if (released) return;
        released = true;
        if (fallbackTimer !== null && typeof window !== 'undefined') {
          window.clearTimeout(fallbackTimer);
          chimeFallbackTimers.delete(fallbackTimer);
          fallbackTimer = null;
        }
        activeChimeVoices = Math.max(0, activeChimeVoices - 1);
        try {
          osc?.disconnect();
          gain?.disconnect();
        } catch {
          // ignore
        }
      };
      try {
        const now = ctx.currentTime;
        osc = ctx.createOscillator();
        gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = BELL_FREQS[bellIdx] ?? 523.25;
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(master);
        osc.onended = releaseVoice;
        if (typeof window !== 'undefined') {
          fallbackTimer = window.setTimeout(releaseVoice, 560);
          chimeFallbackTimers.add(fallbackTimer);
        }
        osc.start(now);
        osc.stop(now + 0.44);
      } catch {
        releaseVoice();
      }
    };
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
    ) {
      void ctx
        .resume()
        .then(scheduleTone)
        .catch(() => {
          if (
            !(typeof document !== 'undefined' && document.hidden) &&
            soundEngine.getEffectiveSfxVolume() > 0.001
          ) {
            soundEngine.playEasterEggChime();
          }
        });
    } else {
      scheduleTone();
    }
  } catch {
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      soundEngine.getEffectiveSfxVolume() > 0.001
    ) {
      soundEngine.playEasterEggChime();
    }
  }
}

const RhythmChimePuzzle: React.FC<{
  spec: RhythmChimePuzzleSpec;
  onSolved: () => void;
  onSolvedStateChange: (solved: boolean) => void;
  continueLabel: string;
  continueButtonRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ spec, onSolved, onSolvedStateChange, continueLabel, continueButtonRef }) => {
  const [litBell, setLitBell] = useState<number | null>(null);
  const [bellFeedback, setBellFeedback] = useState<{
    idx: number;
    tone: 'ok' | 'wrong';
  } | null>(null);
  const [isDemoing, setIsDemoing] = useState(false);
  const [inputSeq, setInputSeq] = useState<number[]>([]);
  const [mistakeMsg, setMistakeMsg] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    solvedRef.current = solved;
  }, [solved]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    setLitBell(null);
    setBellFeedback(null);
  }, []);

  const playDemo = useCallback(() => {
    if (solvedRef.current) return;
    clearTimers();
    setIsDemoing(true);
    setInputSeq([]);
    setMistakeMsg(null);
    setBellFeedback(null);
    spec.sequence.forEach((bellIdx, step) => {
      const t1 = window.setTimeout(() => {
        setLitBell(bellIdx);
        playChimeTone(bellIdx);
      }, step * 480 + 160);
      const t2 = window.setTimeout(() => {
        setLitBell(null);
      }, step * 480 + 420);
      timersRef.current.push(t1, t2);
    });
    const tEnd = window.setTimeout(() => {
      setIsDemoing(false);
    }, spec.sequence.length * 480 + 260);
    timersRef.current.push(tEnd);
  }, [clearTimers, spec.sequence]);

  useEffect(() => {
    playDemo();
    return () => {
      clearTimers();
      disposeSharedChimeAudioCtx();
    };
  }, [playDemo, clearTimers]);

  const handlePressBell = (bellIdx: number) => {
    if (solved || isDemoing) return;
    setLitBell(bellIdx);
    const tLit = window.setTimeout(
      () => setLitBell((cur) => (cur === bellIdx ? null : cur)),
      220,
    );
    timersRef.current.push(tLit);

    const expected = spec.sequence[inputSeq.length];
    if (bellIdx === expected) {
      playChimeTone(bellIdx);
      setMistakeMsg(null);
      setBellFeedback({ idx: bellIdx, tone: 'ok' });
      const tFb = window.setTimeout(
        () => setBellFeedback((cur) => (cur?.idx === bellIdx ? null : cur)),
        240,
      );
      timersRef.current.push(tFb);
      const next = [...inputSeq, bellIdx];
      setInputSeq(next);
      if (next.length >= spec.sequence.length) {
        solvedRef.current = true;
        setSolved(true);
        onSolvedStateChange(true);
        soundEngine.playSecretUnlock();
      }
    } else {
      soundEngine.playStoryBeatCue('miss');
      setBellFeedback({ idx: bellIdx, tone: 'wrong' });
      const tFb = window.setTimeout(
        () => setBellFeedback((cur) => (cur?.idx === bellIdx ? null : cur)),
        300,
      );
      timersRef.current.push(tFb);
      setInputSeq([]);
      setMistakeMsg('音律走偏了，请按「重听示范」重新跟奏星穹节拍！');
    }
  };

  return (
    <div className="space-y-2 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-black text-[#4a2810] tabular-nums">
          进度：{inputSeq.length} / {spec.sequence.length} 音符（节拍槽：
          {spec.sequence.map((b, i) => {
            const isDone = i < inputSeq.length;
            const isNext = !solved && i === inputSeq.length;
            return (
              <span
                key={i}
                className={`mx-0.5 inline-block border px-1 font-mono ${
                  isDone
                    ? 'border-[#15803d] bg-[#22c55e] text-white'
                    : isNext
                      ? 'border-[#b45309] bg-[#fef08a] text-[#451a03]'
                      : 'border-transparent bg-[#e7d6b5] text-[#5c3010]'
                }`}
              >
                {isDone || solved ? b + 1 : '?'}
              </span>
            );
          })}
          ）
        </span>
        <button
          type="button"
          disabled={solved || isDemoing}
          onClick={playDemo}
          className="px-btn !min-h-[26px] !px-2.5 text-[10.5px] disabled:opacity-50"
        >
          <PixelUiIcon name="music" size={11} />
          <span>{isDemoing ? '示范演奏中...' : '重听示范'}</span>
        </button>
      </div>

      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {spec.bellLabels.map((label, idx) => {
          const isLit = litBell === idx;
          const fb = bellFeedback?.idx === idx ? bellFeedback.tone : null;
          return (
            <button
              key={idx}
              type="button"
              disabled={solved || isDemoing}
              onClick={() => handlePressBell(idx)}
              className={`flex cursor-pointer flex-col items-center gap-1 border-2 px-1.5 py-2 transition-all active:translate-y-[1px] ${
                fb === 'wrong'
                  ? 'translate-x-0.5 border-[#b91c1c] bg-[#fee2e2] text-[#7f1d1d]'
                  : fb === 'ok'
                    ? 'border-[#15803d] bg-[#bbf7d0] text-[#14532d]'
                    : isLit
                      ? 'border-[#2a170b] bg-[#fde047] text-[#2e1809] shadow-[0_0_10px_rgba(250,204,21,0.65)]'
                      : 'border-[#7c4a1d] bg-[#fff8e7] text-[#3b210e] hover:bg-[#fef3c7]'
              }`}
            >
              <span className="font-mono text-xs font-black tabular-nums">{idx + 1}</span>
              <PixelUiIcon name={fb === 'wrong' ? 'warning' : fb === 'ok' ? 'check' : 'music'} size={14} />
              <span className="max-w-full truncate text-[10px] font-black">{label}</span>
            </button>
          );
        })}
      </div>

      {mistakeMsg && !solved && (
        <div className="flex items-center gap-1.5 border-2 border-[#b91c1c] bg-[#fee2e2] px-2.5 py-1 text-[11px] font-black text-[#7f1d1d]">
          <PixelUiIcon name="warning" size={11} />
          <span>{mistakeMsg}</span>
        </div>
      )}

      {solved ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#15803d] bg-[#dcfce7] px-3 py-2">
          <p className="text-xs font-black text-[#14532d]">{spec.solvedMessage}</p>
          <button
            ref={continueButtonRef}
            type="button"
            onClick={() => {
              soundEngine.playPageTurn();
              onSolved();
            }}
            className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="play" size={11} />
            <span>{continueLabel}</span>
          </button>
        </div>
      ) : (
        <p className="text-[10.5px] font-bold text-[#754a26]">
          按上方高亮编号依次敲击五枚星铃，可随时点击「重听示范」或按 H 查看思路提示。
        </p>
      )}
    </div>
  );
};

// ============================================================================
// Unified Puzzle Stage Container
// ============================================================================

export const MainStoryPuzzleStage: React.FC<MainStoryPuzzleStageProps> = ({
  puzzle,
  onSolved,
  onCancel,
  continueLabel = '继续主线剧情',
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const continueButtonRef = useRef<HTMLButtonElement | null>(null);
  const solvedSubmittedRef = useRef(false);
  const solvedAtRef = useRef(0);
  const [showHint, setShowHint] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [isSolved, setIsSolved] = useState(false);

  const puzzleKey = `${puzzle.kind}:${puzzle.title}`;

  useEffect(() => {
    setShowHint(false);
    setResetNonce(0);
    setIsSolved(false);
    solvedSubmittedRef.current = false;
    solvedAtRef.current = 0;
  }, [puzzleKey]);

  const handleSolvedOnce = useCallback(() => {
    if (solvedSubmittedRef.current) return;
    solvedSubmittedRef.current = true;
    onSolved();
  }, [onSolved]);

  useEffect(() => {
    if (!isSolved) {
      solvedAtRef.current = 0;
      return;
    }
    solvedAtRef.current = Date.now();
    continueButtonRef.current?.focus({ preventScroll: true });
    const rafId = window.requestAnimationFrame(() => {
      continueButtonRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isSolved]);

  const handleToggleHint = useCallback(() => {
    if (isSolved) return;
    soundEngine.playClick();
    setShowHint((prev) => !prev);
  }, [isSolved]);

  const handleReset = useCallback(() => {
    if (isSolved) return;
    soundEngine.playClick();
    solvedSubmittedRef.current = false;
    solvedAtRef.current = 0;
    setResetNonce((n) => n + 1);
  }, [isSolved]);

  // Fullscreen-first Escape, Space/Enter continue on solve, + H shortcut for hint toggle
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) {
        return;
      }
      if (!isTopmostDialog(stageRef.current)) {
        return;
      }
      if (ev.key === 'Escape') {
        if (ev.repeat) return;
        if (exitActiveModalFullscreen(stageRef.current)) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        if (document.fullscreenElement) {
          return;
        }
        if (isSolved && !isEditableKeyboardTarget(ev.target)) {
          ev.preventDefault();
          ev.stopPropagation();
          soundEngine.playPageTurn();
          handleSolvedOnce();
          return;
        }
        if (onCancel) {
          ev.preventDefault();
          ev.stopPropagation();
          soundEngine.playClick();
          onCancel();
        }
        return;
      }
      if (
        isSolved &&
        !ev.altKey &&
        !ev.ctrlKey &&
        !ev.metaKey &&
        !isEditableKeyboardTarget(ev.target) &&
        (ev.key === ' ' || ev.key === 'Enter')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.repeat || Date.now() - solvedAtRef.current < 250) {
          return;
        }
        soundEngine.playPageTurn();
        handleSolvedOnce();
        return;
      }
      if (
        ev.repeat ||
        ev.altKey ||
        ev.ctrlKey ||
        ev.metaKey ||
        isEditableKeyboardTarget(ev.target)
      ) {
        return;
      }
      if (!isSolved && (ev.key === 'h' || ev.key === 'H')) {
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        setShowHint((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isSolved, onCancel, handleSolvedOnce]);

  const hintMessage = getPuzzleHintMessage(puzzle);

  return (
    <div
      ref={stageRef}
      data-no-fullscreen="true"
      role="dialog"
      aria-modal="true"
      aria-label={`机关互动 · ${puzzle.title}`}
      className="px-modal mx-auto flex max-h-[min(92%,calc(100%-64px))] w-full max-w-[680px] flex-col overflow-hidden text-[#3b210e]"
      style={
        {
          '--px-ink': '#2a170b',
          '--px-head-bg': '#6b3818',
          '--px-head-fg': '#fef3c7',
          '--px-frame': '#b87c47',
          '--px-frame-hi': '#f6d59f',
          '--px-frame-lo': '#4a240e',
          '--px-bg': '#fdf5e0',
          '--px-bg-2': '#f5e6c4',
          '--px-fg': '#3b210e',
          '--px-rivet': '#fde047',
        } as React.CSSProperties
      }
    >
      {/* Strictly Single-Line Modal Header */}
      <div className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fde047] text-[#2a170b]">
            <PixelUiIcon name="sparkle" size={12} />
          </span>
          <h3 className="min-w-0 truncate text-xs font-black tracking-wide text-[#fef3c7] sm:text-sm">
            <span className="hidden sm:inline">机关互动 · </span>
            {puzzle.title}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            disabled={isSolved}
            aria-pressed={showHint}
            onClick={handleToggleHint}
            className={`px-btn min-h-[30px] shrink-0 whitespace-nowrap !px-2 text-[10.5px] font-black disabled:opacity-45 [@media(pointer:fine)]:!min-h-[24px] ${
              showHint && !isSolved ? 'px-btn-accent' : ''
            }`}
            title="切换思路提示 (快捷键 H)"
          >
            <Lightbulb className="h-3 w-3 shrink-0" />
            <span>思路提示</span>
            <kbd className="hidden border border-current/40 px-1 font-mono text-[9px] leading-tight opacity-85 sm:inline">
              H
            </kbd>
          </button>
          <button
            type="button"
            disabled={isSolved}
            onClick={handleReset}
            className="px-btn min-h-[30px] shrink-0 whitespace-nowrap !px-2 text-[10.5px] font-black disabled:opacity-45 [@media(pointer:fine)]:!min-h-[24px]"
            title="将当前机关恢复至初始状态"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>重置机关</span>
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={() => {
                if (isSolved) {
                  soundEngine.playPageTurn();
                  handleSolvedOnce();
                } else {
                  soundEngine.playClick();
                  onCancel();
                }
              }}
              className="px-close !h-6 !w-6 shrink-0"
              aria-label={isSolved ? continueLabel : '退出机关'}
              title={isSolved ? `${continueLabel} (Esc)` : '退出机关 (Esc)'}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Strategy Hint Banner */}
      {showHint && !isSolved && (
        <div className="flex shrink-0 items-start gap-2 border-b-2 border-[#b88246] bg-[#fef3c7] px-3 py-1.5 text-[11px] leading-snug font-bold text-[#78350f] sm:px-3.5">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b45309]" />
          <span className="min-w-0 flex-1">{hintMessage}</span>
        </div>
      )}

      {/* Scrollable Interactive Puzzle Body (comfortable 1280x610 fit) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 sm:px-3.5 sm:py-2.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#c8a26a] pb-1.5">
          <p className="text-[11px] leading-snug font-semibold text-[#754a26]">
            {puzzle.subtitle}
          </p>
          <span className="shrink-0 border border-[#7c370f] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#7c370f]">
            {isSolved ? '机关已破解' : '破解机关推进剧情'}
          </span>
        </div>

        <div key={`${puzzleKey}-${resetNonce}`}>
          {puzzle.kind === 'oscilloscope_tune' && (
            <OscilloscopePuzzle
              spec={puzzle}
              onSolved={handleSolvedOnce}
              onSolvedStateChange={setIsSolved}
              continueLabel={continueLabel}
              continueButtonRef={continueButtonRef}
            />
          )}
          {puzzle.kind === 'compass_align' && (
            <CompassAlignPuzzle
              spec={puzzle}
              onSolved={handleSolvedOnce}
              onSolvedStateChange={setIsSolved}
              continueLabel={continueLabel}
              continueButtonRef={continueButtonRef}
            />
          )}
          {puzzle.kind === 'evidence_deduction' && (
            <EvidenceDeductionPuzzle
              spec={puzzle}
              onSolved={handleSolvedOnce}
              onSolvedStateChange={setIsSolved}
              continueLabel={continueLabel}
              continueButtonRef={continueButtonRef}
            />
          )}
          {puzzle.kind === 'lantern_lights_out' && (
            <LanternMatrixPuzzle
              spec={puzzle}
              onSolved={handleSolvedOnce}
              onSolvedStateChange={setIsSolved}
              continueLabel={continueLabel}
              continueButtonRef={continueButtonRef}
            />
          )}
          {puzzle.kind === 'rhythm_chime' && (
            <RhythmChimePuzzle
              spec={puzzle}
              onSolved={handleSolvedOnce}
              onSolvedStateChange={setIsSolved}
              continueLabel={continueLabel}
              continueButtonRef={continueButtonRef}
            />
          )}
        </div>
      </div>
    </div>
  );
};
