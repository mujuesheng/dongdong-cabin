import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import type { SkyMode } from './PixelCabinExterior';
import { soundEngine } from '../lib/sound';
import {
  TOWN_AMBIENCE_OPTIONS,
  WORLD_BGM_CATALOG,
  worldBgmEngine,
  type TownAmbienceId,
  type WorldBgmCatalogItem,
  type WorldBgmSky,
  type WorldBgmStatus,
  type WorldBgmZone,
} from '../lib/worldBgm';

export interface TownJukeboxModalProps {
  open: boolean;
  currentSky: SkyMode;
  onClose: () => void;
  onOpenMusicBox?: () => void;
}

interface ZoneVisualTheme {
  readonly emoji: string;
  readonly labelMain: string;
  readonly labelAccent: string;
  readonly labelRing: string;
  readonly badgeBg: string;
  readonly badgeText: string;
}

const ZONE_THEMES: Record<WorldBgmZone, ZoneVisualTheme> = {
  yard: {
    emoji: '🏡',
    labelMain: '#2f9e44',
    labelAccent: '#8ce99a',
    labelRing: '#1b5e20',
    badgeBg: '#dcfce7',
    badgeText: '#166534',
  },
  living: {
    emoji: '🔥',
    labelMain: '#d97706',
    labelAccent: '#fde68a',
    labelRing: '#78350f',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
  },
  loft: {
    emoji: '🌙',
    labelMain: '#6366f1',
    labelAccent: '#c7d2fe',
    labelRing: '#312e81',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
  },
  sunroom: {
    emoji: '🔭',
    labelMain: '#4f46e5',
    labelAccent: '#c7d2fe',
    labelRing: '#312e81',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
  },
  arcade: {
    emoji: '🕹️',
    labelMain: '#ec4899',
    labelAccent: '#fde047',
    labelRing: '#831843',
    badgeBg: '#fce7f3',
    badgeText: '#9d174d',
  },
  pond: {
    emoji: '🐟',
    labelMain: '#0284c7',
    labelAccent: '#bae6fd',
    labelRing: '#0c4a6e',
    badgeBg: '#e0f2fe',
    badgeText: '#075985',
  },
  farm: {
    emoji: '🌾',
    labelMain: '#ca8a04',
    labelAccent: '#fef08a',
    labelRing: '#713f12',
    badgeBg: '#fef9c3',
    badgeText: '#854d0e',
  },
  station: {
    emoji: '🚂',
    labelMain: '#be123c',
    labelAccent: '#fecdd3',
    labelRing: '#881337',
    badgeBg: '#ffe4e6',
    badgeText: '#9f1239',
  },
  seaside: {
    emoji: '🌊',
    labelMain: '#0284c7',
    labelAccent: '#7dd3fc',
    labelRing: '#0c4a6e',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
  },
  hotspring: {
    emoji: '🌸',
    labelMain: '#ec4899',
    labelAccent: '#fbcfe8',
    labelRing: '#831843',
    badgeBg: '#fce7f3',
    badgeText: '#9d174d',
  },
  market: {
    emoji: '🏮',
    labelMain: '#ea580c',
    labelAccent: '#fed7aa',
    labelRing: '#7c2d12',
    badgeBg: '#ffedd5',
    badgeText: '#9a3412',
  },
};

const SKY_OPTIONS: readonly {
  readonly id: WorldBgmSky;
  readonly label: string;
  readonly shortDesc: string;
}[] = [
  { id: 'day', label: '白昼', shortDesc: '晴朗通透 · 6.8kHz' },
  { id: 'sunset', label: '黄昏', shortDesc: '暖阳回响 · 3.6kHz' },
  { id: 'night', label: '星夜', shortDesc: '微风细雨 · 2.1kHz' },
];

const CANVAS_W = 560;
const CANVAS_H = 156;
const BAR_COUNT = 16;
const LED_SEGMENTS = 12;

/** Draws a crisp pixelated filled circle without anti-aliased blur. */
function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  px = 2
): void {
  ctx.fillStyle = color;
  const r2 = radius * radius;
  const startY = Math.floor(-radius / px) * px;
  const endY = Math.ceil(radius / px) * px;
  for (let dy = startY; dy <= endY; dy += px) {
    const inside = r2 - dy * dy;
    if (inside < 0) continue;
    const span = Math.floor(Math.sqrt(inside) / px) * px;
    if (span >= 0) {
      ctx.fillRect(cx - span, cy + dy, span * 2 + px, px);
    }
  }
}

/** Draws a crisp pixelated ring outline. */
function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
  px = 2
): void {
  ctx.fillStyle = color;
  const out2 = outerR * outerR;
  const in2 = innerR * innerR;
  const bound = Math.ceil(outerR / px) * px;
  for (let dy = -bound; dy <= bound; dy += px) {
    const dy2 = dy * dy;
    if (dy2 > out2) continue;
    const xOut = Math.floor(Math.sqrt(out2 - dy2) / px) * px;
    if (dy2 >= in2) {
      ctx.fillRect(cx - xOut, cy + dy, xOut * 2 + px, px);
    } else {
      const xIn = Math.floor(Math.sqrt(in2 - dy2) / px) * px;
      const sideW = xOut - xIn;
      if (sideW > 0) {
        ctx.fillRect(cx - xOut, cy + dy, sideW, px);
        ctx.fillRect(cx + xIn + px, cy + dy, sideW, px);
      }
    }
  }
}

/** Draws a pixelated line using stepped integer blocks. */
function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  const half = Math.floor(thickness / 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = Math.round((x0 + dx * t) / 2) * 2;
    const py = Math.round((y0 + dy * t) / 2) * 2;
    ctx.fillRect(px - half, py - half, thickness, thickness);
  }
}

export function TownJukeboxModal({
  open,
  currentSky,
  onClose,
  onOpenMusicBox,
}: TownJukeboxModalProps) {
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() =>
    worldBgmEngine.getStatus()
  );
  const [bgmVolume, setBgmVolume] = useState<number>(() =>
    worldBgmEngine.getVolume()
  );
  const [ambienceVolume, setAmbienceVolume] = useState<number>(() =>
    worldBgmEngine.getAmbienceVolume()
  );
  const [sfxVolume, setSfxVolume] = useState<number>(() =>
    soundEngine.getSfxVolume()
  );
  const [sfxPreviewHint, setSfxPreviewHint] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmStatusRef = useRef<WorldBgmStatus>(bgmStatus);
  const bgmVolumeRef = useRef<number>(bgmVolume);
  const sfxPreviewIdxRef = useRef(0);
  const sfxHintTimerRef = useRef<number | null>(null);

  // Persistent animation state refs across frames
  const vinylAngleRef = useRef(0);
  const vinylSpeedRef = useRef(0);
  const tonearmProgressRef = useRef(0);
  const smoothBarsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const peakCapsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const peakHoldRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const notePhaseRef = useRef(0);

  useEffect(() => {
    bgmStatusRef.current = bgmStatus;
  }, [bgmStatus]);

  useEffect(() => {
    bgmVolumeRef.current = bgmVolume;
  }, [bgmVolume]);

  // Subscribe to live World BGM status changes & sync volumes when opened
  useEffect(() => {
    if (!open) return;
    setBgmVolume(worldBgmEngine.getVolume());
    setAmbienceVolume(worldBgmEngine.getAmbienceVolume());
    setSfxVolume(soundEngine.getSfxVolume());
    const unsub = worldBgmEngine.subscribe((next) => {
      setBgmStatus(next);
      setBgmVolume(next.volume);
      setAmbienceVolume(next.ambienceVolume);
    });
    return unsub;
  }, [open]);

  // Cleanup hint timer on unmount
  useEffect(() => {
    return () => {
      if (sfxHintTimerRef.current !== null) {
        window.clearTimeout(sfxHintTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    soundEngine.playClick();
    onClose();
  }, [onClose]);

  // ESC dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  const activeCatalogItem = useMemo<WorldBgmCatalogItem>(() => {
    const zoneId = bgmStatus.zone ?? bgmStatus.lockedZone ?? 'yard';
    return (
      WORLD_BGM_CATALOG.find((item) => item.id === zoneId) ?? WORLD_BGM_CATALOG[0]
    );
  }, [bgmStatus.zone, bgmStatus.lockedZone]);

  const activeAmbienceOption = useMemo(() => {
    return (
      TOWN_AMBIENCE_OPTIONS.find((opt) => opt.id === bgmStatus.ambience) ??
      TOWN_AMBIENCE_OPTIONS[0]
    );
  }, [bgmStatus.ambience]);

  // Animated Spinning Pixel Vinyl Turntable + 16-Bar Live Pixel Visualizer Canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const status = bgmStatusRef.current;
      const vol = bgmVolumeRef.current;
      const isSpinning = status.playing && !status.muted && vol > 0.001;
      const activeZone: WorldBgmZone = status.zone ?? status.lockedZone ?? 'yard';
      const theme = ZONE_THEMES[activeZone];
      const trackMeta =
        WORLD_BGM_CATALOG.find((t) => t.id === activeZone) ?? WORLD_BGM_CATALOG[0];

      // Smooth platter inertia & brass tonearm sweep
      const targetSpeed = isSpinning ? 1.85 : 0;
      vinylSpeedRef.current += (targetSpeed - vinylSpeedRef.current) * Math.min(1, dt * 4.5);
      vinylAngleRef.current = (vinylAngleRef.current + vinylSpeedRef.current * dt) % (Math.PI * 2);

      const targetArm = isSpinning ? 1 : 0;
      tonearmProgressRef.current +=
        (targetArm - tonearmProgressRef.current) * Math.min(1, dt * 5.2);

      if (isSpinning) {
        notePhaseRef.current += dt * (trackMeta.bpm / 60);
      }

      // Compute 16 visualizer bars from live Web Audio AnalyserNode + gentle floor pulse
      const liveBars = worldBgmEngine.getVisualizerBars(BAR_COUNT);
      const tSec = now * 0.001;
      const beatHz = trackMeta.bpm / 60;
      let liveEnergySum = 0;
      for (let i = 0; i < BAR_COUNT; i++) {
        liveEnergySum += liveBars[i];
      }

      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0;
        if (isSpinning) {
          const liveVal = liveBars[i];
          // Subtle musical wave keeps the meter lively during soft rests or warm-up
          const harmonic =
            0.22 +
            0.16 * Math.sin(tSec * beatHz * Math.PI + i * 0.55) +
            0.12 * Math.cos(tSec * beatHz * 1.5 + i * 0.92);
          const arch = 1 - Math.abs((i - 6.5) / 10.5) * 0.42;
          const fallback = Math.max(0.08, harmonic * arch * (0.45 + vol * 0.55));
          target =
            liveEnergySum > 0.25
              ? Math.min(1, Math.max(liveVal * 1.15, fallback * 0.58))
              : Math.min(1, fallback);
        }

        const prev = smoothBarsRef.current[i];
        const riseRate = target > prev ? 18 : 7.5;
        const nextVal = prev + (target - prev) * Math.min(1, dt * riseRate);
        smoothBarsRef.current[i] = nextVal;

        if (nextVal >= peakCapsRef.current[i]) {
          peakCapsRef.current[i] = nextVal;
          peakHoldRef.current[i] = 0.42;
        } else if (peakHoldRef.current[i] > 0) {
          peakHoldRef.current[i] -= dt;
        } else {
          peakCapsRef.current[i] = Math.max(0, peakCapsRef.current[i] - dt * 0.85);
        }
      }

      // ---- Render Crisp Pixel Scene ----
      ctx.imageSmoothingEnabled = false;

      // 1. Dark Mahogany & Walnut Cabinet Backdrop
      ctx.fillStyle = '#241108';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Horizontal pixel wood grain bands
      ctx.fillStyle = '#2d160b';
      for (let y = 4; y < CANVAS_H; y += 10) {
        ctx.fillRect(4, y, CANVAS_W - 8, 4);
      }

      // Outer brushed-brass inner trim border
      ctx.fillStyle = '#8c5828';
      ctx.fillRect(0, 0, CANVAS_W, 4);
      ctx.fillRect(0, CANVAS_H - 4, CANVAS_W, 4);
      ctx.fillRect(0, 0, 4, CANVAS_H);
      ctx.fillRect(CANVAS_W - 4, 0, 4, CANVAS_H);

      ctx.fillStyle = '#d99b38';
      ctx.fillRect(4, 4, CANVAS_W - 8, 2);
      ctx.fillRect(4, CANVAS_H - 6, CANVAS_W - 8, 2);

      // Vertical brass divider between Turntable Platter & Tube Amplifier
      const splitX = 186;
      ctx.fillStyle = '#5c3114';
      ctx.fillRect(splitX, 6, 4, CANVAS_H - 12);
      ctx.fillStyle = '#c88a2e';
      ctx.fillRect(splitX + 1, 8, 2, CANVAS_H - 16);

      // 2. Left Bay: Spinning Pixel Vinyl Turntable
      const cx = 86;
      const cy = 78;

      // Recessed turntable deck mat
      ctx.fillStyle = '#1b0d06';
      ctx.fillRect(10, 10, splitX - 16, CANVAS_H - 20);
      ctx.fillStyle = '#472512';
      ctx.fillRect(10, 10, splitX - 16, 2);
      ctx.fillRect(10, CANVAS_H - 12, splitX - 16, 2);

      // Brass platter rim
      drawPixelDisc(ctx, cx, cy, 58, '#784819', 2);
      drawPixelDisc(ctx, cx, cy, 56, '#d99b38', 2);
      // Vinyl body
      drawPixelDisc(ctx, cx, cy, 52, '#141316', 2);
      drawPixelRing(ctx, cx, cy, 48, 46, '#232128', 2);
      drawPixelRing(ctx, cx, cy, 40, 38, '#1f1d24', 2);
      drawPixelRing(ctx, cx, cy, 32, 30, '#27242e', 2);

      // Rotating pixel vinyl sheen arcs & groove markers
      const ang = vinylAngleRef.current;
      for (let k = 0; k < 2; k++) {
        const baseA = ang + k * Math.PI;
        for (let r = 28; r <= 46; r += 6) {
          for (let step = -2; step <= 2; step++) {
            const a = baseA + step * 0.14;
            const sx = Math.round((cx + Math.cos(a) * r) / 2) * 2;
            const sy = Math.round((cy + Math.sin(a) * r) / 2) * 2;
            ctx.fillStyle = step === 0 ? '#575366' : '#3a3645';
            ctx.fillRect(sx, sy, 2, 2);
          }
        }
      }

      // Zone-themed colored vinyl center label
      drawPixelDisc(ctx, cx, cy, 22, theme.labelRing, 2);
      drawPixelDisc(ctx, cx, cy, 20, theme.labelMain, 2);
      drawPixelRing(ctx, cx, cy, 16, 14, theme.labelAccent, 2);

      // Spinning pixel label emblem dots so rotation is vividly legible
      for (let d = 0; d < 4; d++) {
        const a = ang + (d * Math.PI) / 2;
        const dx = Math.round((cx + Math.cos(a) * 10) / 2) * 2;
        const dy = Math.round((cy + Math.sin(a) * 10) / 2) * 2;
        ctx.fillStyle = d === 0 ? '#fffbeb' : theme.labelAccent;
        ctx.fillRect(dx - 1, dy - 1, 4, 4);
      }

      // Brass spindle pin
      drawPixelDisc(ctx, cx, cy, 4, '#f59e0b', 2);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 2, cy - 2, 2, 2);

      // Turntable speed strobe LED (bottom-left)
      const strobeOn = isSpinning && Math.sin(now * 0.012) > -0.3;
      ctx.fillStyle = '#3b1d0d';
      ctx.fillRect(16, CANVAS_H - 26, 22, 10);
      ctx.fillStyle = strobeOn ? '#fbbf24' : '#78350f';
      ctx.fillRect(18, CANVAS_H - 24, 6, 6);
      ctx.fillStyle = isSpinning ? '#4ade80' : '#ef4444';
      ctx.fillRect(28, CANVAS_H - 24, 6, 6);

      // Articulated Brass Tonearm (pivot at top-right of platter bay)
      const pivotX = 160;
      const pivotY = 30;
      drawPixelDisc(ctx, pivotX, pivotY, 10, '#6e4016', 2);
      drawPixelDisc(ctx, pivotX, pivotY, 8, '#d99b38', 2);
      drawPixelDisc(ctx, pivotX, pivotY, 4, '#fef08a', 2);

      // Tonearm angle sweeps from resting cradle (~1.58 rad) onto record (~2.16 rad)
      const armT = tonearmProgressRef.current;
      const armAngle = 1.56 + armT * 0.54;
      const elbowX = pivotX + Math.cos(armAngle) * 58;
      const elbowY = pivotY + Math.sin(armAngle) * 58;
      const headAngle = armAngle + 0.34;
      const headX = elbowX + Math.cos(headAngle) * 20;
      const headY = elbowY + Math.sin(headAngle) * 20;

      // Subtle dark contact line offset (no blur)
      drawPixelLine(ctx, pivotX + 2, pivotY + 4, elbowX + 2, elbowY + 4, 4, '#120804');
      drawPixelLine(ctx, pivotX, pivotY, elbowX, elbowY, 4, '#eab308');
      drawPixelLine(ctx, pivotX, pivotY - 1, elbowX, elbowY - 1, 2, '#fef08a');
      drawPixelLine(ctx, elbowX, elbowY, headX, headY, 6, '#92400e');
      drawPixelLine(ctx, elbowX, elbowY, headX, headY, 2, '#fde047');

      // Ruby stylus indicator dot
      const hx = Math.round(headX / 2) * 2;
      const hy = Math.round(headY / 2) * 2;
      ctx.fillStyle = isSpinning ? '#fb7185' : '#78350f';
      ctx.fillRect(hx - 2, hy - 2, 4, 4);

      // Tiny rising pixel musical notes when spinning
      if (isSpinning) {
        for (let n = 0; n < 3; n++) {
          const p = (notePhaseRef.current * 0.45 + n * 0.33) % 1;
          const nx = Math.round((hx - 6 - p * 18 + Math.sin(p * 6 + n) * 4) / 2) * 2;
          const ny = Math.round((hy - 6 - p * 38) / 2) * 2;
          if (ny > 14) {
            ctx.fillStyle = p < 0.7 ? '#fde047' : '#f59e0b';
            ctx.fillRect(nx, ny + 4, 4, 4);
            ctx.fillRect(nx + 2, ny - 2, 2, 6);
            ctx.fillRect(nx + 4, ny - 2, 4, 2);
          }
        }
      }

      // 3. Right Bay: Brass Vacuum-Tube Amp & 16-Bar Live Pixel Visualizer
      const ampX = splitX + 12;
      const ampW = CANVAS_W - ampX - 12;

      // Top Tube-Amp Status Strip + Dual Glowing Vacuum Tubes
      ctx.fillStyle = '#1b0d06';
      ctx.fillRect(ampX, 10, ampW, 34);
      ctx.fillStyle = '#5c3114';
      ctx.fillRect(ampX, 10, ampW, 2);
      ctx.fillRect(ampX, 42, ampW, 2);

      // Dual Retro Vacuum Tubes (top-right inside amp header)
      const filamentPulse = isSpinning
        ? 0.8 + 0.2 * Math.sin(now * 0.008)
        : 0.2;
      for (let tIdx = 0; tIdx < 2; tIdx++) {
        const tx = ampX + ampW - 56 + tIdx * 26;
        const ty = 14;
        // Brass tube socket
        ctx.fillStyle = '#a16207';
        ctx.fillRect(tx, ty + 20, 16, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(tx + 2, ty + 20, 12, 2);
        // Glass dome
        ctx.fillStyle = '#3b2418';
        ctx.fillRect(tx + 2, ty + 2, 12, 18);
        ctx.fillRect(tx + 4, ty, 8, 2);
        // Warm glowing filament core (pure pixel rectangles)
        ctx.fillStyle = isSpinning
          ? filamentPulse > 0.88
            ? '#fef08a'
            : '#fbbf24'
          : '#57270e';
        ctx.fillRect(tx + 6, ty + 6, 4, 12);
        ctx.fillStyle = isSpinning ? '#f97316' : '#3a1a0a';
        ctx.fillRect(tx + 4, ty + 10, 2, 8);
        ctx.fillRect(tx + 10, ty + 10, 2, 8);
        // Crisp glass pixel highlight
        ctx.fillStyle = '#a8a29e';
        ctx.fillRect(tx + 4, ty + 4, 2, 6);
      }

      // LCD Track Readout on top-left of amp strip
      ctx.fillStyle = isSpinning ? '#fde68a' : '#a8845c';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(
        isSpinning ? '▶ HI-FI STEREO' : status.muted ? '■ MUTED' : '❚❚ STANDBY',
        ampX + 10,
        24
      );
      ctx.fillStyle = '#d6b484';
      ctx.font = '11px monospace';
      const bpmStr = `${trackMeta.bpm} BPM  ·  VOL ${Math.round(vol * 100)}%`;
      ctx.fillText(bpmStr, ampX + 10, 38);

      // Recessed Obsidian 16-Bar LED Visualizer Bay
      const vizX = ampX;
      const vizY = 50;
      const vizW = ampW;
      const vizH = 94;

      ctx.fillStyle = '#120a06';
      ctx.fillRect(vizX, vizY, vizW, vizH);
      ctx.fillStyle = '#6b3e1b';
      ctx.fillRect(vizX, vizY, vizW, 2);
      ctx.fillRect(vizX, vizY + vizH - 2, vizW, 2);
      ctx.fillRect(vizX, vizY, 2, vizH);
      ctx.fillRect(vizX + vizW - 2, vizY, 2, vizH);

      // Subtle horizontal dB scale ticks
      ctx.fillStyle = '#23140c';
      for (let row = 0; row < 4; row++) {
        const gy = vizY + 14 + row * 16;
        ctx.fillRect(vizX + 6, gy, vizW - 12, 1);
      }

      // Draw 16 Crisp Segmented Pixel Bars
      const padX = 12;
      const innerW = vizW - padX * 2;
      const slotW = Math.floor(innerW / BAR_COUNT);
      const barW = Math.max(10, slotW - 5);
      const totalBarsW = slotW * BAR_COUNT - (slotW - barW);
      const startX = vizX + Math.floor((vizW - totalBarsW) / 2);

      const segH = 4;
      const segGap = 2;
      const baseY = vizY + vizH - 18;

      for (let i = 0; i < BAR_COUNT; i++) {
        const bx = startX + i * slotW;
        const level = smoothBarsRef.current[i];
        const litSegs = Math.round(level * LED_SEGMENTS);
        const peakSeg = Math.min(
          LED_SEGMENTS - 1,
          Math.floor(peakCapsRef.current[i] * LED_SEGMENTS)
        );

        for (let s = 0; s < LED_SEGMENTS; s++) {
          const sy = baseY - s * (segH + segGap);
          const isLit = s < litSegs;

          if (isLit) {
            if (s >= 9) {
              ctx.fillStyle = '#fb7185'; // Warm coral top peak
            } else if (s >= 5) {
              ctx.fillStyle = '#fbbf24'; // Honey gold mid
            } else {
              ctx.fillStyle = '#4ade80'; // Cozy emerald low
            }
          } else {
            ctx.fillStyle = '#261710'; // Unlit LED cell
          }
          ctx.fillRect(bx, sy, barW, segH);

          // Crisp 2px inner highlight pip on lit LED blocks
          if (isLit) {
            ctx.fillStyle = s >= 9 ? '#ffe4e6' : s >= 5 ? '#fef9c3' : '#bbf7d0';
            ctx.fillRect(bx + 2, sy, 2, 2);
          }
        }

        // Peak-hold pixel cap
        if (peakCapsRef.current[i] > 0.04) {
          const py = baseY - peakSeg * (segH + segGap);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(bx, py, barW, 2);
        }
      }

      // Frequency Scale Legend along bottom of LED bay
      ctx.fillStyle = '#8b6a46';
      ctx.font = '10px monospace';
      const freqTicks = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'];
      for (let f = 0; f < freqTicks.length; f++) {
        const fx = startX + Math.round((f / (freqTicks.length - 1)) * (totalBarsW - 28));
        ctx.fillText(freqTicks[f], fx, vizY + vizH - 5);
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  const handleToggleMute = () => {
    worldBgmEngine.unlock();
    worldBgmEngine.toggleMute();
    soundEngine.playClick();
  };

  const handleBgmVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setBgmVolume(clamped);
    worldBgmEngine.unlock();
    worldBgmEngine.setVolume(clamped);
    if (clamped > 0 && bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
  };

  const handleSfxVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setSfxVolume(clamped);
    soundEngine.setSfxVolume(clamped);
  };

  const handleSelectAmbience = (id: TownAmbienceId) => {
    soundEngine.playClick();
    worldBgmEngine.unlock();
    if (id !== 'off' && bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
    if (id !== 'off' && ambienceVolume <= 0.001) {
      setAmbienceVolume(0.45);
      worldBgmEngine.setAmbienceVolume(0.45);
    }
    worldBgmEngine.setAmbience(id);
  };

  const handleAmbienceVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setAmbienceVolume(clamped);
    worldBgmEngine.unlock();
    worldBgmEngine.setAmbienceVolume(clamped);
    if (clamped > 0 && bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
  };

  const handlePreviewSfx = () => {
    if (sfxVolume <= 0.001) {
      setSfxPreviewHint('当前音效为 0%');
    } else {
      const idx = sfxPreviewIdxRef.current % 3;
      sfxPreviewIdxRef.current += 1;
      if (idx === 0) {
        soundEngine.playSecretUnlock();
        setSfxPreviewHint('✨ 叮咚·解锁音');
      } else if (idx === 1) {
        soundEngine.playDoorOpen();
        setSfxPreviewHint('🚪 门铃·欢迎音');
      } else {
        soundEngine.playCatMeow();
        setSfxPreviewHint('🐾 喵呜·互动音');
      }
    }

    if (sfxHintTimerRef.current !== null) {
      window.clearTimeout(sfxHintTimerRef.current);
    }
    sfxHintTimerRef.current = window.setTimeout(() => {
      setSfxPreviewHint(null);
      sfxHintTimerRef.current = null;
    }, 1800);
  };

  const handleSelectTrack = (track: WorldBgmCatalogItem) => {
    soundEngine.playClick();
    worldBgmEngine.unlock();
    if (bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
    worldBgmEngine.lockZone(track.id);
  };

  const handleUnlockAutoSwitch = () => {
    soundEngine.playClick();
    worldBgmEngine.unlock();
    worldBgmEngine.lockZone(null);
  };

  const handleSelectSkyTone = (sky: WorldBgmSky) => {
    soundEngine.playClick();
    worldBgmEngine.unlock();
    worldBgmEngine.setSky(sky);
  };

  const handleOpenMusicBoxWorkshop = () => {
    soundEngine.playClick();
    onClose();
    onOpenMusicBox?.();
  };

  if (!open) return null;

  const isLocked = bgmStatus.lockedZone !== null;
  const lockedTrack = isLocked
    ? WORLD_BGM_CATALOG.find((t) => t.id === bgmStatus.lockedZone) ?? null
    : null;
  const activeTheme = ZONE_THEMES[activeCatalogItem.id];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="全局音量调音台与小镇黑胶点唱机"
    >
      <div
        className="relative w-full max-w-[52rem] max-h-[92vh] flex flex-col rounded-2xl overflow-hidden select-none"
        style={{
          background: 'linear-gradient(180deg, #faecc8 0%, #f1d7a4 100%)',
          border: '4px solid #593318',
          boxShadow:
            '0 22px 60px rgba(0,0,0,0.68), inset 0 0 0 2px #c89454, inset 0 0 0 4px #fdf3d8',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />

        {/* ==================== Retro Mahogany & Brass Header ==================== */}
        <div
          className="relative px-4 sm:px-5 py-3 border-b-[3px] border-[#593318] shrink-0"
          style={{
            background:
              'linear-gradient(135deg, #643018 0%, #4a210f 55%, #38170a 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center border-2 border-[#fef08a] shrink-0"
                style={{
                  background:
                    'linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #b45309 100%)',
                }}
              >
                <PixelUiIcon name="jukebox" size={22} />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black tracking-wide text-[#fef3c7]">
                    小镇黑胶点唱机 &amp; 调音台
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fbbf24]/20 text-[#fde68a] border border-[#fbbf24]/50">
                    <PixelUiIcon name="sparkle" size={13} />
                    9 首场景原声
                  </span>
                </div>
                <p className="text-[11px] text-[#e7c79a]/90 mt-0.5">
                  正在旋转：{activeTheme.emoji} 《{bgmStatus.title}》 ·{' '}
                  {bgmStatus.instruments} · {bgmStatus.skyLabel}
                  {bgmStatus.ambience !== 'off' && (
                    <>
                      {' '}
                      · {activeAmbienceOption.emoji} {activeAmbienceOption.label}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black border-2 transition-colors cursor-pointer ${
                  bgmStatus.muted
                    ? 'bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fecaca] border-[#fca5a5]/70'
                    : 'bg-[#14532d] hover:bg-[#166534] text-[#bbf7d0] border-[#86efac]/70'
                }`}
                title={bgmStatus.muted ? '取消静音' : '静音背景音乐'}
              >
                {bgmStatus.muted ? (
                  <>
                    <PixelUiIcon name="mute" size={15} />
                    <span>已静音</span>
                  </>
                ) : (
                  <>
                    <PixelUiIcon name="volume" size={15} />
                    <span>播放中</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#2a120a]/85 hover:bg-[#7c2d12] text-[#fde68a] border-2 border-[#b4741a]/70 hover:border-[#fbbf24] transition-colors cursor-pointer"
                aria-label="关闭黑胶点唱机"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ==================== Scrollable Body ==================== */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-3.5 space-y-3.5">
          {/* 1. Spinning Pixel Vinyl Record + 16-Bar Live Pixel Visualizer Deck */}
          <div className="rounded-xl overflow-hidden border-[3px] border-[#593318] bg-[#241108] p-2">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full h-auto block rounded-lg"
              style={{ imageRendering: 'pixelated' }}
              aria-label="旋转像素黑胶唱片与16段实时音频频谱"
            />
          </div>

          {/* 2. Triple Mixer Sliders (BGM + SFX + Cozy Ambience) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {/* BGM Volume Mixer */}
            <div className="rounded-xl p-2.5 sm:p-3 bg-[#e9c88b]/75 border-2 border-[#8c5828] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#451a03]">
                  <PixelUiIcon name="music" size={16} />
                  <span>场景 BGM 音量</span>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums bg-[#4a210f] text-[#fde68a] border border-[#b4741a]">
                  {bgmStatus.muted ? '静音' : `${Math.round(bgmVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#593318] hover:bg-[#783f1b] text-[#fde68a] border border-[#c88a2e] shrink-0 transition-colors cursor-pointer"
                  aria-label={bgmStatus.muted ? '开启 BGM' : '静音 BGM'}
                >
                  {bgmStatus.muted || bgmVolume <= 0.001 ? (
                    <PixelUiIcon name="mute" size={15} />
                  ) : (
                    <PixelUiIcon name="volume" size={15} />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(bgmVolume * 100)}
                  onChange={(e) => handleBgmVolumeChange(Number(e.target.value) / 100)}
                  className="flex-1 min-w-0 h-2.5 rounded-lg appearance-none cursor-pointer accent-[#b45309] bg-[#593318]/30"
                  aria-label="场景 BGM 音量滑块"
                />
              </div>

              <div className="flex items-center justify-between text-[10.5px] font-bold text-[#78350f]">
                <span>默认 75% · 自动记忆</span>
                <button
                  type="button"
                  onClick={() => handleBgmVolumeChange(0.75)}
                  className="underline hover:text-[#451a03] cursor-pointer shrink-0"
                >
                  重置 75%
                </button>
              </div>
            </div>

            {/* SFX Volume Mixer */}
            <div className="rounded-xl p-2.5 sm:p-3 bg-[#e9c88b]/75 border-2 border-[#8c5828] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#451a03]">
                  <PixelUiIcon name="volume" size={16} />
                  <span>互动音效 SFX 音量</span>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums bg-[#4a210f] text-[#fde68a] border border-[#b4741a]">
                  {sfxVolume <= 0.001 ? '静音' : `${Math.round(sfxVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                  className="flex-1 min-w-0 h-2.5 rounded-lg appearance-none cursor-pointer accent-[#b45309] bg-[#593318]/30"
                  aria-label="互动音效 SFX 音量滑块"
                />
                <button
                  type="button"
                  onClick={handlePreviewSfx}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black bg-[#b45309] hover:bg-[#92400e] text-[#fef3c7] border-2 border-[#593318] shrink-0 transition-colors cursor-pointer"
                >
                  <PixelUiIcon name="volume" size={13} />
                  <span>试听</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[#78350f]">
                <span className="truncate">
                  {sfxPreviewHint ?? '按键、门铃与互动生效'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSfxVolumeChange(0.8)}
                  className="underline hover:text-[#451a03] cursor-pointer shrink-0"
                >
                  重置 80%
                </button>
              </div>
            </div>

            {/* Cozy Ambience Volume Mixer */}
            <div className="rounded-xl p-2.5 sm:p-3 bg-[#e9c88b]/75 border-2 border-[#8c5828] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#451a03]">
                  <PixelUiIcon name="musicbox" size={16} />
                  <span>氛围音量</span>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums bg-[#4a210f] text-[#fde68a] border border-[#b4741a]">
                  {bgmStatus.ambience === 'off'
                    ? '关闭'
                    : bgmStatus.muted || ambienceVolume <= 0.001
                      ? '静音'
                      : `${Math.round(ambienceVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(ambienceVolume * 100)}
                  onChange={(e) => handleAmbienceVolumeChange(Number(e.target.value) / 100)}
                  className="flex-1 min-w-0 h-2.5 rounded-lg appearance-none cursor-pointer accent-[#b45309] bg-[#593318]/30"
                  aria-label="氛围白噪音音量滑块"
                />
              </div>

              <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[#78350f]">
                <span className="truncate">
                  {activeAmbienceOption.emoji} {activeAmbienceOption.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleAmbienceVolumeChange(0.45)}
                  className="underline hover:text-[#451a03] cursor-pointer shrink-0"
                >
                  重置 45%
                </button>
              </div>
            </div>
          </div>

          {/* 2.5 Cozy Ambient Soundscape Mixer Layer Preset Bar */}
          <div className="rounded-xl p-2.5 sm:p-3 bg-[#e9c88b]/65 border-2 border-[#8c5828] flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#451a03]">
                  <PixelUiIcon name="musicbox" size={16} />
                  <span>氛围白噪音混音层</span>
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                    bgmStatus.ambience === 'off'
                      ? 'bg-[#fef3c7] text-[#92400e] border-[#d99b38]'
                      : 'bg-[#dcfce7] text-[#166534] border-[#86efac]'
                  }`}
                >
                  {bgmStatus.ambience === 'off'
                    ? '未叠加 · 纯净原声'
                    : `混音中 · ${activeAmbienceOption.emoji} ${activeAmbienceOption.label}`}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#78350f]">
                {activeAmbienceOption.desc}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {TOWN_AMBIENCE_OPTIONS.map((opt) => {
                const active = bgmStatus.ambience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectAmbience(opt.id)}
                    aria-pressed={active}
                    title={opt.desc}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black border-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#4a210f] text-[#fef08a] border-[#d97706]'
                        : 'bg-[#fdf3d8] hover:bg-[#fef9c3] text-[#593318] border-[#b4741a]/60'
                    }`}
                  >
                    <span>{opt.emoji}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Sky Tone Acoustic Preview Bar */}
          <div className="rounded-xl p-2.5 sm:p-3 bg-[#e9c88b]/60 border-2 border-[#8c5828] flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <div className="text-xs font-black text-[#451a03] flex items-center gap-1.5">
                <PixelUiIcon name="sun" size={16} />
                <span>天色声学滤镜预览</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#fef3c7] text-[#92400e] border border-[#d99b38]">
                  实时真空管调色
                </span>
              </div>
              <p className="text-[11px] text-[#78350f] mt-0.5">
                不同天色会动态改变温暖低通截止频率、大厅回响与星夜微风细雨底噪
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {SKY_OPTIONS.map((opt) => {
                const active = bgmStatus.sky === opt.id;
                const isWorldSky = currentSky === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectSkyTone(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black border-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#4a210f] text-[#fef08a] border-[#d97706]'
                        : 'bg-[#fdf3d8] hover:bg-[#fef9c3] text-[#593318] border-[#b4741a]/60'
                    }`}
                    title={opt.shortDesc}
                  >
                    {opt.id === 'day' ? (
                      <PixelUiIcon name="sun" size={15} />
                    ) : opt.id === 'sunset' ? (
                      <PixelUiIcon name="sunset" size={15} />
                    ) : (
                      <PixelUiIcon name="star" size={15} />
                    )}
                    <span>{opt.label}</span>
                    {isWorldSky && (
                      <span
                        className={`text-[9px] px-1 rounded font-bold ${
                          active
                            ? 'bg-[#fbbf24]/25 text-[#fde68a]'
                            : 'bg-[#d97706]/15 text-[#92400e]'
                        }`}
                      >
                        当前
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Full 9-Zone Town Vinyl Catalog */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-black text-[#451a03]">
                  <PixelUiIcon name="jukebox" size={17} />
                  <span>全镇 9 大生态原声黑胶曲库</span>
                </h3>
                {isLocked && lockedTrack ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-[#b45309] text-[#fef3c7] border border-[#593318]">
                    <PixelUiIcon name="lock" size={13} />
                    已锁定：{lockedTrack.title}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#dcfce7] text-[#166534] border border-[#86efac]">
                    <PixelUiIcon name="map" size={13} />
                    <span>随地图自动切换</span>
                  </span>
                )}
              </div>

              {isLocked && (
                <button
                  type="button"
                  onClick={handleUnlockAutoSwitch}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black bg-[#fdf3d8] hover:bg-[#fef08a] text-[#593318] border-2 border-[#8c5828] transition-colors cursor-pointer"
                >
                  <PixelUiIcon name="unlock" size={14} />
                  <span>恢复随地图自动切换</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {WORLD_BGM_CATALOG.map((track) => {
                const theme = ZONE_THEMES[track.id];
                const isTrackLocked = bgmStatus.lockedZone === track.id;
                const isTrackPlaying = bgmStatus.zone === track.id;

                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(track)}
                    className={`group text-left rounded-xl p-2.5 border-2 transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isTrackLocked
                        ? 'bg-[#4a210f] text-[#fef3c7] border-[#f59e0b]'
                        : isTrackPlaying
                          ? 'bg-[#fef9c3] text-[#451a03] border-[#b45309]'
                          : 'bg-[#fdf4dc]/90 hover:bg-[#fffbeb] text-[#451a03] border-[#a16c37]/60 hover:border-[#b45309]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {/* Mini Colored Vinyl Disc Emblem */}
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center border-2 shrink-0 text-[11px]"
                            style={{
                              backgroundColor: '#18181b',
                              borderColor: theme.labelMain,
                            }}
                          >
                            <span
                              className="w-3 h-3 rounded-full block"
                              style={{ backgroundColor: theme.labelAccent }}
                            />
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-black truncate"
                            style={
                              isTrackLocked
                                ? {
                                    backgroundColor: 'rgba(251, 191, 36, 0.22)',
                                    color: '#fde68a',
                                  }
                                : {
                                    backgroundColor: theme.badgeBg,
                                    color: theme.badgeText,
                                  }
                            }
                          >
                            {theme.emoji} {track.zoneLabel}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                            isTrackLocked
                              ? 'bg-[#2a120a] text-[#fde68a]'
                              : 'bg-[#593318]/12 text-[#78350f]'
                          }`}
                        >
                          {track.bpm} BPM
                        </span>
                      </div>

                      <div
                        className={`mt-1.5 text-[13px] font-black leading-snug ${
                          isTrackLocked ? 'text-[#fef3c7]' : 'text-[#451a03]'
                        }`}
                      >
                        {track.title}
                      </div>

                      <div
                        className={`text-[11px] font-bold mt-0.5 ${
                          isTrackLocked ? 'text-[#fcd34d]' : 'text-[#92400e]'
                        }`}
                      >
                        {track.instruments}
                      </div>

                      <p
                        className={`text-[10.5px] leading-relaxed mt-1 line-clamp-2 ${
                          isTrackLocked ? 'text-[#e7c79a]/90' : 'text-[#78350f]/90'
                        }`}
                      >
                        {track.moodDesc}
                      </p>
                    </div>

                    <div className="pt-1 border-t border-current/15 flex items-center justify-between text-[10.5px] font-black">
                      {isTrackLocked ? (
                        <span className="inline-flex items-center gap-1 text-[#fde047]">
                          <PixelUiIcon name="lock" size={12} />
                          <span>已锁定此曲目</span>
                        </span>
                      ) : isTrackPlaying ? (
                        <span className="inline-flex items-center gap-1 text-[#15803d]">
                          <PixelUiIcon name="play" size={12} />
                          <span>当前场景原声</span>
                        </span>
                      ) : (
                        <span className="text-[#92400e] group-hover:text-[#451a03]">
                          点击试听并锁定
                        </span>
                      )}
                      <span className="opacity-75">~2:00</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== Cozy Wooden Footer Bar ==================== */}
        <div
          className="px-4 sm:px-5 py-2.5 border-t-[3px] border-[#593318] flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          style={{
            background: 'linear-gradient(180deg, #e7c689 0%, #d8ae68 100%)',
          }}
        >
          <div className="text-[11px] font-bold text-[#593318] flex items-center gap-1.5">
            <PixelUiIcon name="music" size={15} />
            <span>
              {isLocked
                ? '已开启全镇曲目锁定：漫步到任意场景都不会切歌'
                : '提示：点击任意黑胶即可立即试听并在全镇锁定循环播放'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onOpenMusicBox && (
              <button
                type="button"
                onClick={handleOpenMusicBoxWorkshop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black bg-[#4a210f] hover:bg-[#643018] text-[#fef08a] border-2 border-[#d99b38] transition-colors cursor-pointer"
              >
                <PixelUiIcon name="musicbox" size={16} />
                <span>打开像素八音盒作曲工坊</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
