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

const BUF_W = 320;
const BUF_H = 180;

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

function createMotes(count: number, kind: ReturnType<typeof resolveAtmosphereKind>): PixelMote[] {
  const list: PixelMote[] = [];
  for (let i = 0; i < count; i++) {
    const isFirefly = kind === 'summerNight';
    const isSnow = kind === 'winter';
    list.push({
      x: Math.random() * BUF_W,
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
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [weatherParticlesEnabled, setWeatherParticlesEnabled] = useState<boolean>(
    () => loadGameSettings().weatherParticlesEnabled
  );

  useEffect(() => {
    const onSeasonChange = (ev: Event) => {
      const detail = (ev as CustomEvent<TownSeason> | undefined)?.detail;
      setSeason(detail || loadTownSeason());
    };
    window.addEventListener('dongdong:season-changed', onSeasonChange);
    return () => window.removeEventListener('dongdong:season-changed', onSeasonChange);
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

  const enabled = active && weatherParticlesEnabled && OUTDOOR_ATMOSPHERE_ZONES.has(zone);
  const kind = resolveAtmosphereKind(zone, season, skyMode);

  useEffect(() => {
    if (!enabled) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const palette = SEASON_PALETTES[kind];
    const moteCount = kind === 'winter' ? 38 : kind === 'summerNight' ? 24 : 26;
    const motes = createMotes(moteCount, kind);

    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.visibilityState !== 'visible') {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now * 0.001;

      ctx.clearRect(0, 0, BUF_W, BUF_H);

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const sway = Math.sin(tSec * m.speed + m.phase);
        m.x += (m.vx + sway * (kind === 'summerNight' ? 6 : 7)) * dt;
        m.y += (m.vy + (kind === 'summerNight' ? Math.cos(tSec * m.speed * 0.8 + m.phase) * 5 : 0)) * dt;

        if (m.x < -6) m.x = BUF_W + 4;
        if (m.x > BUF_W + 6) m.x = -4;
        if (m.y > BUF_H + 6) {
          m.y = -4;
          m.x = Math.random() * BUF_W;
        }
        if (m.y < -6) {
          m.y = BUF_H + 4;
          m.x = Math.random() * BUF_W;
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

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, kind]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      width={BUF_W}
      height={BUF_H}
      data-webgl2-ignore="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export default TownAtmosphereOverlay;
