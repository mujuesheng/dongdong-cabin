import { useEffect, useRef, useState } from 'react';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import { loadTownSeason, type TownSeason } from '../lib/townSeason';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';

const OUTDOOR_ATMOSPHERE_ZONES: ReadonlySet<WorldZone> = new Set([
  'yard',
  'pond',
  'farm',
  'station',
  'hotspring',
  'market',
  'seaside',
  'aurora',
  'maple_town',
  'coral_island',
  'zoo_plaza',
]);

interface PixelMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  size: number;
  colorIdx: number;
}

interface NightStar {
  x: number;
  y: number;
  size: 1 | 2;
  phase: number;
  speed: number;
  color: string;
  cross: boolean;
}

interface GlowAnchor {
  x: number;
  y: number;
  radius: number;
  phase: number;
}

interface AmbientSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  color: string;
}

const BASE_BUF_W = 320;
const BUF_H = 180;

function computeBufferWidth(canvas?: HTMLCanvasElement | null): number {
  if (typeof window === 'undefined') return BASE_BUF_W;
  const rect = canvas?.getBoundingClientRect();
  const vw = rect && rect.width > 0 ? rect.width : window.innerWidth;
  const vh = rect && rect.height > 0 ? rect.height : window.innerHeight;
  return Math.max(120, Math.min(480, Math.round(BUF_H * (vw / Math.max(1, vh)))));
}

const NIGHT_STARS: readonly NightStar[] = [
  { x: 14, y: 8, size: 1, phase: 0.4, speed: 1.8, color: '#ffffff', cross: false },
  { x: 31, y: 18, size: 1, phase: 1.7, speed: 2.3, color: '#e0f2fe', cross: true },
  { x: 48, y: 7, size: 2, phase: 2.9, speed: 1.4, color: '#fef08a', cross: false },
  { x: 64, y: 26, size: 1, phase: 0.9, speed: 2.6, color: '#ffffff', cross: false },
  { x: 82, y: 12, size: 1, phase: 3.5, speed: 1.9, color: '#bae6fd', cross: false },
  { x: 96, y: 31, size: 1, phase: 4.1, speed: 2.1, color: '#ffffff', cross: false },
  { x: 112, y: 9, size: 1, phase: 5.0, speed: 1.6, color: '#fef9c3', cross: true },
  { x: 129, y: 22, size: 1, phase: 2.2, speed: 2.4, color: '#e0f2fe', cross: false },
  { x: 145, y: 6, size: 2, phase: 0.6, speed: 1.5, color: '#ffffff', cross: false },
  { x: 162, y: 19, size: 1, phase: 3.8, speed: 2.0, color: '#fef08a', cross: false },
  { x: 178, y: 11, size: 1, phase: 1.2, speed: 2.7, color: '#ffffff', cross: false },
  { x: 194, y: 28, size: 1, phase: 4.7, speed: 1.7, color: '#bae6fd', cross: true },
  { x: 211, y: 8, size: 1, phase: 2.5, speed: 2.2, color: '#ffffff', cross: false },
  { x: 226, y: 21, size: 2, phase: 5.4, speed: 1.3, color: '#fef08a', cross: false },
  { x: 243, y: 13, size: 1, phase: 0.8, speed: 2.5, color: '#e0f2fe', cross: false },
  { x: 259, y: 33, size: 1, phase: 3.1, speed: 1.9, color: '#ffffff', cross: false },
  { x: 274, y: 10, size: 1, phase: 1.9, speed: 2.1, color: '#fef9c3', cross: true },
  { x: 289, y: 24, size: 1, phase: 4.4, speed: 1.6, color: '#ffffff', cross: false },
  { x: 304, y: 9, size: 1, phase: 5.8, speed: 2.3, color: '#bae6fd', cross: false },
  { x: 22, y: 38, size: 1, phase: 2.1, speed: 1.5, color: '#e0f2fe', cross: false },
  { x: 72, y: 42, size: 1, phase: 0.3, speed: 2.4, color: '#ffffff', cross: false },
  { x: 119, y: 40, size: 1, phase: 3.9, speed: 1.8, color: '#fef08a', cross: false },
  { x: 169, y: 37, size: 1, phase: 5.2, speed: 2.2, color: '#ffffff', cross: false },
  { x: 219, y: 43, size: 1, phase: 1.4, speed: 1.7, color: '#e0f2fe', cross: false },
  { x: 267, y: 41, size: 1, phase: 4.0, speed: 2.6, color: '#fef9c3', cross: false },
  { x: 309, y: 32, size: 1, phase: 2.8, speed: 1.9, color: '#ffffff', cross: false },
];

const SUNSET_LANTERN_GLOWS: readonly GlowAnchor[] = [
  { x: 44, y: 112, radius: 18, phase: 0.3 },
  { x: 108, y: 106, radius: 16, phase: 1.5 },
  { x: 174, y: 114, radius: 20, phase: 2.8 },
  { x: 238, y: 108, radius: 17, phase: 4.0 },
  { x: 288, y: 118, radius: 16, phase: 5.1 },
];

const NIGHT_LANTERN_GLOWS: readonly GlowAnchor[] = [
  { x: 38, y: 110, radius: 20, phase: 0.4 },
  { x: 96, y: 104, radius: 18, phase: 1.7 },
  { x: 152, y: 116, radius: 22, phase: 2.6 },
  { x: 208, y: 108, radius: 19, phase: 3.9 },
  { x: 262, y: 112, radius: 21, phase: 4.8 },
  { x: 300, y: 120, radius: 16, phase: 5.7 },
];

const DAY_SUNBEAMS: readonly { baseX: number; width: number; driftAmp: number; phase: number; alpha: number }[] = [
  { baseX: 210, width: 22, driftAmp: 6, phase: 0.2, alpha: 0.085 },
  { baseX: 256, width: 28, driftAmp: 8, phase: 1.6, alpha: 0.105 },
  { baseX: 298, width: 18, driftAmp: 5, phase: 3.1, alpha: 0.075 },
  { baseX: 162, width: 15, driftAmp: 6, phase: 4.4, alpha: 0.07 },
];

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number
) {
  if (radius <= 0 || alpha <= 0.001) return;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  const r2 = radius * radius;
  const step = 2;
  for (let dy = -radius; dy <= radius; dy += step) {
    const span = Math.floor(Math.sqrt(Math.max(0, r2 - dy * dy)));
    if (span <= 0) continue;
    ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2, step);
  }
}

function drawDayLighting(ctx: CanvasRenderingContext2D, tSec: number, bufW: number) {
  const scaleX = bufW / BASE_BUF_W;
  // Subtle warm upper-right sunlight corner glow
  drawPixelDisc(ctx, bufW - 14, 10, Math.round(56 * Math.max(0.7, Math.min(1.15, scaleX))), '#fef3c7', 0.055);
  drawPixelDisc(ctx, bufW - 10, 8, Math.round(30 * Math.max(0.7, Math.min(1.15, scaleX))), '#fffbeb', 0.075);

  // Soft warm diagonal pixel sunbeam shafts drifting gently from upper-right
  for (let b = 0; b < DAY_SUNBEAMS.length; b++) {
    const beam = DAY_SUNBEAMS[b];
    const baseX = beam.baseX * scaleX;
    const driftX = Math.sin(tSec * 0.42 + beam.phase) * beam.driftAmp * scaleX;
    const pulse = 0.88 + 0.12 * Math.sin(tSec * 0.65 + beam.phase);
    const maxY = 148;
    for (let y = 0; y < maxY; y += 2) {
      const fade = 1 - y / maxY;
      const alpha = beam.alpha * pulse * fade;
      if (alpha < 0.012) continue;
      const xStart = Math.round(baseX + driftX - y * 0.68);
      const w = Math.max(4, Math.round(beam.width * Math.max(0.55, Math.min(1.25, scaleX)) * (0.78 + (y / maxY) * 0.45)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = y < 48 ? '#fffbeb' : '#fef3c7';
      ctx.fillRect(xStart, y, w, 2);
    }
  }
}

function drawSunsetLighting(ctx: CanvasRenderingContext2D, tSec: number, bufW: number) {
  const scaleX = bufW / BASE_BUF_W;
  const radiusScale = Math.max(0.75, Math.min(1.15, scaleX));
  // Softly feathered golden-amber dusk horizon wash (no harsh mid-screen horizontal cutoff)
  const bands: readonly { y: number; h: number; color: string; alpha: number }[] = [
    { y: 0, h: 16, color: '#7c2d12', alpha: 0.055 },
    { y: 16, h: 16, color: '#c2410c', alpha: 0.065 },
    { y: 32, h: 16, color: '#ea580c', alpha: 0.08 },
    { y: 48, h: 16, color: '#f59e0b', alpha: 0.095 },
    { y: 64, h: 16, color: '#fbbf24', alpha: 0.08 },
    { y: 80, h: 14, color: '#fde68a', alpha: 0.055 },
    { y: 94, h: 14, color: '#fde68a', alpha: 0.032 },
    { y: 108, h: 14, color: '#fef3c7', alpha: 0.015 },
  ];
  for (let i = 0; i < bands.length; i++) {
    const band = bands[i];
    ctx.globalAlpha = band.alpha;
    ctx.fillStyle = band.color;
    ctx.fillRect(0, band.y, bufW, band.h);
  }

  // Soft warm glowing streetlamp / lantern bloom circles along the lower-mid ground
  for (let i = 0; i < SUNSET_LANTERN_GLOWS.length; i++) {
    const g = SUNSET_LANTERN_GLOWS[i];
    const gx = Math.round(g.x * scaleX);
    const radius = Math.max(6, Math.round(g.radius * radiusScale));
    const breath = 0.85 + 0.15 * Math.sin(tSec * 1.65 + g.phase);
    drawPixelDisc(ctx, gx, g.y, radius, '#f97316', 0.065 * breath);
    drawPixelDisc(ctx, gx, g.y, Math.round(radius * 0.58), '#fbbf24', 0.095 * breath);
    drawPixelDisc(ctx, gx, g.y, Math.max(3, Math.round(radius * 0.24)), '#fef08a', 0.14 * breath);
  }
}

function drawNightLighting(ctx: CanvasRenderingContext2D, tSec: number, bufW: number) {
  const scaleX = bufW / BASE_BUF_W;
  const radiusScale = Math.max(0.75, Math.min(1.15, scaleX));
  // Softly feathered deep-indigo starry canopy at the top (no abrupt mid-screen step line)
  const canopy: readonly { y: number; h: number; color: string; alpha: number }[] = [
    { y: 0, h: 14, color: '#090d24', alpha: 0.26 },
    { y: 14, h: 14, color: '#0f1738', alpha: 0.20 },
    { y: 28, h: 14, color: '#172554', alpha: 0.145 },
    { y: 42, h: 14, color: '#1e1b4b', alpha: 0.095 },
    { y: 56, h: 14, color: '#1e1b4b', alpha: 0.055 },
    { y: 70, h: 14, color: '#1e1b4b', alpha: 0.028 },
    { y: 84, h: 14, color: '#1e1b4b', alpha: 0.012 },
  ];
  for (let i = 0; i < canopy.length; i++) {
    const band = canopy[i];
    ctx.globalAlpha = band.alpha;
    ctx.fillStyle = band.color;
    ctx.fillRect(0, band.y, bufW, band.h);
  }

  // Twinkling 1px / 2px pixel stars in the upper canopy
  for (let i = 0; i < NIGHT_STARS.length; i++) {
    const s = NIGHT_STARS[i];
    const sx = Math.round(s.x * scaleX);
    const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tSec * s.speed + s.phase));
    ctx.fillStyle = s.color;
    if (s.cross && twinkle > 0.65) {
      ctx.globalAlpha = twinkle * 0.35;
      ctx.fillRect(sx - 1, s.y, 3, 1);
      ctx.fillRect(sx, s.y - 1, 1, 3);
    }
    ctx.globalAlpha = twinkle * 0.9;
    ctx.fillRect(sx, s.y, s.size, s.size);
  }

  // Warm amber window & lantern glow halos along the lower-mid ground
  for (let i = 0; i < NIGHT_LANTERN_GLOWS.length; i++) {
    const g = NIGHT_LANTERN_GLOWS[i];
    const gx = Math.round(g.x * scaleX);
    const radius = Math.max(6, Math.round(g.radius * radiusScale));
    const flicker = 0.84 + 0.16 * Math.sin(tSec * 2.1 + g.phase);
    drawPixelDisc(ctx, gx, g.y, radius, '#d97706', 0.08 * flicker);
    drawPixelDisc(ctx, gx, g.y, Math.round(radius * 0.6), '#f59e0b', 0.115 * flicker);
    drawPixelDisc(ctx, gx, g.y, Math.max(3, Math.round(radius * 0.26)), '#fef08a', 0.16 * flicker);
  }
}

function createAmbientSparks(skyMode: SkyMode, bufW: number): AmbientSpark[] {
  const count = Math.max(8, Math.round(14 * Math.min(1.25, bufW / BASE_BUF_W)));
  if (skyMode === 'sunset') {
    const colors = ['#fef08a', '#fde68a', '#fed7aa', '#fbbf24'];
    return Array.from({ length: count }, (_, i) => ({
      x: Math.random() * bufW,
      y: 34 + Math.random() * 116,
      vx: -3 - Math.random() * 5,
      vy: -1.5 - Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
      speed: 1.5 + Math.random() * 1.8,
      color: colors[i % colors.length],
    }));
  }
  if (skyMode === 'night') {
    const colors = ['#fef08a', '#bef264', '#86efac', '#fde047'];
    return Array.from({ length: count }, (_, i) => ({
      x: Math.random() * bufW,
      y: 66 + Math.random() * 98,
      vx: (Math.random() - 0.5) * 7,
      vy: (Math.random() - 0.5) * 5,
      phase: Math.random() * Math.PI * 2,
      speed: 1.6 + Math.random() * 2.1,
      color: colors[i % colors.length],
    }));
  }
  return [];
}

const SEASON_PALETTES = {
  spring: ['#fbcfe8', '#f9a8d4', '#f472b6', '#fff1f2'],
  summerDay: ['#fef08a', '#fde047', '#ffffff', '#bae6fd'],
  summerNight: ['#fef08a', '#bef264', '#86efac', '#fde047'],
  autumn: ['#fb923c', '#f97316', '#ef4444', '#facc15'],
  winter: ['#ffffff', '#e0f2fe', '#bae6fd', '#f0f9ff'],
  seaside: ['#fef9c3', '#e0f2fe', '#ffffff', '#fde68a'],
} as const;

function resolveAtmosphereKind(
  zone: WorldZone,
  season: TownSeason,
  skyMode: SkyMode
): 'spring' | 'summerDay' | 'summerNight' | 'autumn' | 'winter' | 'seaside' {
  if (zone === 'aurora') return 'winter';
  if (zone === 'maple_town') return 'autumn';
  if (zone === 'seaside' || zone === 'coral_island') {
    return skyMode === 'night' ? 'summerNight' : 'seaside';
  }
  if (season === 'winter') return 'winter';
  if (season === 'autumn') return 'autumn';
  if (season === 'summer') {
    return skyMode === 'day' ? 'summerDay' : 'summerNight';
  }
  return 'spring';
}

function createMotes(
  count: number,
  kind: ReturnType<typeof resolveAtmosphereKind>,
  bufW: number
): PixelMote[] {
  const list: PixelMote[] = [];
  for (let i = 0; i < count; i++) {
    const isFirefly = kind === 'summerNight';
    const isSnow = kind === 'winter';
    list.push({
      x: Math.random() * bufW,
      y: Math.random() * BUF_H,
      vx: isFirefly
        ? (Math.random() - 0.5) * 8
        : isSnow
          ? -4 - Math.random() * 8
          : -8 - Math.random() * 14,
      vy: isFirefly
        ? (Math.random() - 0.5) * 6
        : isSnow
          ? 12 + Math.random() * 14
          : kind === 'seaside' || kind === 'summerDay'
            ? -2 - Math.random() * 4
            : 10 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      speed: 1.2 + Math.random() * 2.2,
      size: Math.random() < 0.35 ? 2 : 1,
      colorIdx: i % 4,
    });
  }
  return list;
}

export interface TownAtmosphereOverlayProps {
  zone: WorldZone;
  skyMode: SkyMode;
  active?: boolean;
}

/**
 * Crisp 16-bit integer-pixel seasonal & weather atmosphere layer (320×180 scaled
 * with `image-rendering: pixelated`). Adds subtle drifting sakura petals, summer
 * fireflies, autumn maple leaves, winter snowflakes, and sea-breeze sparkles
 * across every outdoor town zone with zero DOM overhead.
 */
export function TownAtmosphereOverlay({
  zone,
  skyMode,
  active = true,
}: TownAtmosphereOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bufW, setBufW] = useState<number>(() => computeBufferWidth());
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [weatherParticlesEnabled, setWeatherParticlesEnabled] = useState<boolean>(
    () => loadGameSettings().weatherParticlesEnabled
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const onSeasonChange = (ev: Event) => {
      const detail = (ev as CustomEvent<TownSeason> | undefined)?.detail;
      setSeason(detail || loadTownSeason());
    };
    const onSlotChange = () => {
      setSeason(loadTownSeason());
    };
    window.addEventListener('dongdong:season-changed', onSeasonChange);
    window.addEventListener('furrytown:save-slot-changed', onSlotChange);
    return () => {
      window.removeEventListener('dongdong:season-changed', onSeasonChange);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChange);
    };
  }, []);

  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setWeatherParticlesEnabled(
        typeof detail?.weatherParticlesEnabled === 'boolean'
          ? detail.weatherParticlesEnabled
          : loadGameSettings().weatherParticlesEnabled
      );
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
  }, []);

  const isOutdoor = active && OUTDOOR_ATMOSPHERE_ZONES.has(zone);
  // Defensively lock permanent Night Market to night lighting regardless of caller skyMode
  const effectiveSkyMode: SkyMode = zone === 'market' ? 'night' : skyMode;
  const kind = resolveAtmosphereKind(zone, season, effectiveSkyMode);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncBufferWidth = () => {
      const nextW = computeBufferWidth(canvasRef.current);
      setBufW((prev) => (prev === nextW ? prev : nextW));
    };
    syncBufferWidth();
    window.addEventListener('resize', syncBufferWidth);
    return () => window.removeEventListener('resize', syncBufferWidth);
  }, [isOutdoor]);

  useEffect(() => {
    if (!isOutdoor) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const renderLighting = (tSec: number) => {
      if (effectiveSkyMode === 'day') {
        drawDayLighting(ctx, tSec, bufW);
      } else if (effectiveSkyMode === 'sunset') {
        drawSunsetLighting(ctx, tSec, bufW);
      } else {
        drawNightLighting(ctx, tSec, bufW);
      }
    };

    // When drifting particles are disabled or reduced motion is active, draw a
    // single lightweight static ambient lighting frame with zero rAF overhead.
    if (!weatherParticlesEnabled || reducedMotion) {
      ctx.clearRect(0, 0, bufW, BUF_H);
      renderLighting(0);
      ctx.globalAlpha = 1;
      return;
    }

    const palette = SEASON_PALETTES[kind];
    const baseMoteCount = kind === 'winter' ? 38 : kind === 'summerNight' ? 24 : 26;
    const moteCount = Math.max(12, Math.round(baseMoteCount * Math.min(1.25, bufW / BASE_BUF_W)));
    const motes = createMotes(moteCount, kind, bufW);
    const ambientSparks =
      effectiveSkyMode === 'night' && kind === 'summerNight'
        ? []
        : createAmbientSparks(effectiveSkyMode, bufW);

    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(draw);
      if (document.visibilityState !== 'visible') {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now * 0.001;

      ctx.clearRect(0, 0, bufW, BUF_H);

      // 1. Dynamic 24-hour day / sunset / night atmospheric lighting pass
      renderLighting(tSec);

      // 2. Dusk golden dust sparkles or universal night fireflies (even outside summer)
      for (let i = 0; i < ambientSparks.length; i++) {
        const sp = ambientSparks[i];
        const sway = Math.sin(tSec * sp.speed + sp.phase);
        sp.x += (sp.vx + sway * (effectiveSkyMode === 'night' ? 5.5 : 3.5)) * dt;
        sp.y += (sp.vy + (effectiveSkyMode === 'night' ? Math.cos(tSec * sp.speed * 0.8 + sp.phase) * 4.5 : 0)) * dt;

        if (sp.x < -4) sp.x = bufW + 3;
        if (sp.x > bufW + 4) sp.x = -3;
        if (effectiveSkyMode === 'night') {
          if (sp.y < 58) sp.y = BUF_H - 10;
          if (sp.y > BUF_H - 6) sp.y = 62;
        } else {
          if (sp.y < 24) sp.y = 152;
          if (sp.y > 158) sp.y = 30;
        }

        const px = Math.round(sp.x);
        const py = Math.round(sp.y);
        const glow = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(tSec * 2.9 + sp.phase));
        ctx.fillStyle = sp.color;
        if (effectiveSkyMode === 'night') {
          ctx.globalAlpha = glow * 0.28;
          ctx.fillRect(px - 1, py, 3, 1);
          ctx.fillRect(px, py - 1, 1, 3);
          ctx.globalAlpha = glow * 0.86;
          ctx.fillRect(px, py, 1, 1);
        } else {
          ctx.globalAlpha = glow * 0.72;
          ctx.fillRect(px, py, 1, 1);
        }
      }

      // 3. Seasonal drifting pixel motes pass
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const sway = Math.sin(tSec * m.speed + m.phase);
        m.x += (m.vx + sway * (kind === 'summerNight' ? 6 : 7)) * dt;
        m.y += (m.vy + (kind === 'summerNight' ? Math.cos(tSec * m.speed * 0.8 + m.phase) * 5 : 0)) * dt;

        if (m.x < -6) m.x = bufW + 4;
        if (m.x > bufW + 6) m.x = -4;
        if (m.y > BUF_H + 6) {
          m.y = -4;
          m.x = Math.random() * bufW;
        }
        if (m.y < -6) {
          m.y = BUF_H + 4;
          m.x = Math.random() * bufW;
        }

        const px = Math.round(m.x);
        const py = Math.round(m.y);
        const color = palette[m.colorIdx];

        if (kind === 'summerNight') {
          const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * 3.1 + m.phase));
          ctx.globalAlpha = glow * 0.32;
          ctx.fillStyle = color;
          ctx.fillRect(px - 1, py, 3, 1);
          ctx.fillRect(px, py - 1, 1, 3);
          ctx.globalAlpha = glow * 0.92;
          ctx.fillRect(px, py, 1, 1);
        } else if (kind === 'spring') {
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, 2, 1);
          if (sway > 0) ctx.fillRect(px + 1, py + 1, 1, 1);
        } else if (kind === 'autumn') {
          ctx.globalAlpha = 0.82;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, 2, 2);
          ctx.fillRect(px + (sway > 0 ? 2 : -1), py + 1, 1, 1);
        } else if (kind === 'winter') {
          ctx.globalAlpha = m.size === 2 ? 0.85 : 0.6;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, m.size, m.size);
        } else {
          // seaside / summerDay warm shimmer motes
          const blink = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 2.4 + m.phase));
          ctx.globalAlpha = blink;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    // Synchronously paint initial/post-resize lighting frame so continuous resize never flashes blank
    ctx.clearRect(0, 0, bufW, BUF_H);
    renderLighting(performance.now() * 0.001);
    ctx.globalAlpha = 1;
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(draw);
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [isOutdoor, weatherParticlesEnabled, reducedMotion, kind, effectiveSkyMode, bufW]);

  if (!isOutdoor) return null;

  return (
    <canvas
      ref={canvasRef}
      width={bufW}
      height={BUF_H}
      data-webgl2-ignore="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export default TownAtmosphereOverlay;
