import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, TrainFront, Volume2, VolumeX, X } from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import { worldBgmEngine } from '../lib/worldBgm';

const FALLBACK_LOUNGE_PET: PetConfig = {
  name: '小橘',
  species: 'cat',
  furColor: '#f97316',
  accentColor: '#fef3c7',
  outfit: 'bowtie',
};
import { drawWorldCharacter, drawWorldPet, hash2d } from '../lib/pixelRenderer';
import {
  computeWalkPath,
  moveWithCollision,
  type WalkPoint,
  type ZoneCollisionMap,
} from '../lib/collision';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  hasClaimedDailyActivityToday,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface K404LuxuryLoungeModalProps {
  open: boolean;
  character: CharacterConfig;
  pet?: PetConfig;
  onClose: () => void;
  onTravelTo?: (zone: 'station' | 'seaside') => void;
  currentZone?: 'station' | 'seaside';
}

type WindowSceneMode = 'aurora' | 'rose_dawn' | 'azure_sea';
type LoungeSeatId = 'sofa' | 'chair' | null;

interface LoungeHotspotDef {
  readonly id: 'gramophone' | 'sofa' | 'chair' | 'bar' | 'window';
  readonly glyph: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tagX: number;
  readonly tagY: number;
  readonly walkX: number;
  readonly walkY: number;
}

const LOUNGE_COLLISION: ZoneCollisionMap = {
  // Strictly bounded inside the royal crimson-purple velvet carpet runner (x: 42..598, y: 294..350),
  // cleanly south of gramophone (y<=292), sofa/chair (y<=284), cocktail table & bar stools (y<=299).
  bounds: { x: 56, y: 300, w: 528, h: 44 },
  blocked: [],
};

const LOUNGE_HOTSPOTS: readonly LoungeHotspotDef[] = [
  {
    id: 'gramophone',
    glyph: '✦',
    label: '星辉留声机',
    x: 24,
    y: 184,
    w: 64,
    h: 108,
    tagX: 58,
    tagY: 168,
    walkX: 90,
    walkY: 306,
  },
  {
    id: 'sofa',
    glyph: '◆',
    label: '丝绒观景沙发',
    x: 98,
    y: 204,
    w: 114,
    h: 82,
    tagX: 155,
    tagY: 188,
    walkX: 156,
    walkY: 302,
  },
  {
    id: 'chair',
    glyph: '◆',
    label: '星夜卡座',
    x: 328,
    y: 210,
    w: 68,
    h: 76,
    tagX: 362,
    tagY: 194,
    walkX: 362,
    walkY: 302,
  },
  {
    id: 'bar',
    glyph: '★',
    label: '星穹特调吧台',
    x: 422,
    y: 148,
    w: 194,
    h: 148,
    tagX: 518,
    tagY: 132,
    walkX: 486,
    walkY: 312,
  },
  {
    id: 'window',
    glyph: '✦',
    label: '切换全景窗景',
    x: 110,
    y: 52,
    w: 310,
    h: 138,
    tagX: 320,
    tagY: 108,
    walkX: 300,
    walkY: 304,
  },
];

interface LoungeDrinkDef {
  readonly id: string;
  readonly icon: PixelUiIconName;
  readonly name: string;
  readonly tagline: string;
  readonly tasteNote: string;
  readonly liquidTop: string;
  readonly liquidMid: string;
  readonly accent: string;
}

const LOUNGE_W = 640;
const LOUNGE_H = 360;

const WINDOW_SCENES: readonly {
  id: WindowSceneMode;
  icon: PixelUiIconName;
  glyph: string;
  label: string;
  desc: string;
}[] = [
  { id: 'aurora', icon: 'sparkle', glyph: '✦', label: '极光星海', desc: '翡翠极光与银河倒映月夜深海' },
  { id: 'rose_dawn', icon: 'sunset', glyph: '★', label: '玫瑰破晓', desc: '绯金晨曦点亮海面薄雾与云霞' },
  { id: 'azure_sea', icon: 'sun', glyph: '◆', label: '碧海晴空', desc: '湛蓝浪花与海鸥掠过阳光海岸' },
];

const K404_DRINKS: readonly LoungeDrinkDef[] = [
  {
    id: 'aurora_blueberry',
    icon: 'sparkle',
    name: '极光蓝莓星沙饮',
    tagline: '蓝莓蝶豆花 × 食用银星砂',
    tasteNote: '杯中流转着极光般的靛紫与青绿光晕，入口是清甜冰爽的蓝莓海盐微泡！',
    liquidTop: '#67e8f9',
    liquidMid: '#7c3aed',
    accent: '#a855f7',
  },
  {
    id: 'rose_gold_fizz',
    icon: 'spring',
    name: '玫瑰金晨曦气泡',
    tagline: '白桃玫瑰露 × 细密香槟气泡',
    tasteNote: '柔粉金泽的细密气泡在水晶杯沿轻跃，像把破晓时分的海风温柔捧在手心。',
    liquidTop: '#fde68a',
    liquidMid: '#f472b6',
    accent: '#fb7185',
  },
  {
    id: 'galaxy_caramel',
    icon: 'honey',
    name: '银河焦糖玛奇朵',
    tagline: '海盐焦糖 × 绵密云朵奶盖',
    tasteNote: '浓郁烘焙香伴着微咸焦糖与丝滑奶泡，在星穹列车缓缓摇曳中格外治愈暖心。',
    liquidTop: '#fef3c7',
    liquidMid: '#b45309',
    accent: '#f59e0b',
  },
];

// ============================================================================
// Koi-Fish-Density Micro-Pixel Drawing Helpers (Pure Layered Alpha)
// ============================================================================

function fillR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, Math.round(w * 2) / 2, Math.round(h * 2) / 2);
}

function drawBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  sh: string,
  outline = '#0d081a'
) {
  fillR(ctx, x, y, w, h, outline);
  if (w > 2 && h > 2) {
    fillR(ctx, x + 1, y + 1, w - 2, h - 2, base);
    fillR(ctx, x + 1, y + 1, w - 2, 1, hi);
    fillR(ctx, x + 1, y + 1, 1, h - 2, hi);
    fillR(ctx, x + 1, y + h - 2, w - 2, 1, sh);
    fillR(ctx, x + w - 2, y + 2, 1, h - 3, sh);
  }
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  rgb: string,
  peakAlpha: number,
  rings = 4
) {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    const r = maxR * frac;
    const a = peakAlpha * (1 - frac * 0.7) * (1 / rings) * 2.1;
    ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPixelStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  fillR(ctx, x - size, y, size * 2 + 1, 1, color);
  fillR(ctx, x, y - size, 1, size * 2 + 1, color);
  fillR(ctx, x, y, 1, 1, '#ffffff');
}

function drawPixelNote(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, doubleNote: boolean) {
  fillR(ctx, x, y, 2.5, 2, color);
  fillR(ctx, x + 1.5, y - 5, 1, 6, color);
  fillR(ctx, x + 2.5, y - 5, 3, 1.5, color);
  if (doubleNote) {
    fillR(ctx, x + 4.5, y - 4, 1, 5.5, color);
    fillR(ctx, x + 3, y + 1, 2.5, 2, color);
  }
}

// ============================================================================
// Panoramic Window Backdrop Renderer (Aurora / Rose Dawn / Azure Sea)
// ============================================================================

function drawPanoramicOutside(
  ctx: CanvasRenderingContext2D,
  t: number,
  mode: WindowSceneMode
) {
  // Panoramic window bounding region: x 56..584, y 42..224
  const wx = 56;
  const wy = 42;
  const ww = 528;
  const wh = 182;

  if (mode === 'aurora') {
    const bands = ['#050819', '#09112e', '#0e1b44', '#142758', '#1b346a', '#214075'];
    const bh = 21;
    for (let i = 0; i < bands.length; i++) {
      fillR(ctx, wx, wy + i * bh, ww, bh + 2, bands[i]);
      if (i < bands.length - 1) {
        const sy = wy + (i + 1) * bh - 2;
        ctx.fillStyle = bands[i + 1];
        for (let x = wx; x < wx + ww; x += 4) {
          ctx.fillRect(x + (i % 2) * 2, sy, 2, 1);
        }
      }
    }

    // Diagonal Milky Way nebula band (scrolling gently)
    for (let i = 0; i < 44; i++) {
      const mx = wx + (((i * 15 - t * 6) % (ww + 60) + (ww + 60)) % (ww + 60)) - 20;
      const my = wy + 96 - ((mx - wx) / ww) * 68 + Math.sin(i * 0.9) * 12;
      const r = 8 + (i % 4) * 3.5;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(192, 132, 252, 0.065)'
          : i % 2 === 0
            ? 'rgba(103, 232, 249, 0.055)'
            : 'rgba(253, 224, 71, 0.04)';
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Undulating multi-layered Aurora Borealis ribbons!
    const auroraRibbons = [
      { yBase: 76, amp: 14, freq: 0.016, speed: 0.9, col1: '52, 211, 153', col2: '34, 211, 238', h: 30 },
      { yBase: 92, amp: 11, freq: 0.021, speed: -0.7, col1: '168, 85, 247', col2: '56, 189, 248', h: 24 },
      { yBase: 64, amp: 9, freq: 0.013, speed: 1.15, col1: '103, 232, 249', col2: '244, 114, 182', h: 20 },
    ];
    for (const rb of auroraRibbons) {
      for (let x = wx; x < wx + ww; x += 4) {
        const wave = Math.sin(x * rb.freq + t * rb.speed) * rb.amp + Math.cos(x * rb.freq * 0.5 - t * 0.6) * 5;
        const y0 = rb.yBase + wave;
        const shimmer = 0.55 + 0.45 * Math.sin(x * 0.04 + t * 2.1);
        const col = ((x / 4) % 2 === 0) ? rb.col1 : rb.col2;
        fillR(ctx, x, y0, 4, rb.h * 0.35, `rgba(${col}, ${(0.14 * shimmer).toFixed(3)})`);
        fillR(ctx, x, y0 + rb.h * 0.35, 4, rb.h * 0.4, `rgba(${col}, ${(0.28 * shimmer).toFixed(3)})`);
        fillR(ctx, x, y0 + rb.h * 0.75, 4, rb.h * 0.25, `rgba(${col}, ${(0.11 * shimmer).toFixed(3)})`);
      }
    }

    // Twinkling constellations + scrolling starfield
    for (let i = 0; i < 88; i++) {
      const sx = wx + (((hash2d(i, 13) * ww - t * (3.5 + (i % 3) * 1.5)) % ww + ww) % ww);
      const sy = wy + 4 + hash2d(i, 29) * 110;
      const tw = 0.4 + 0.6 * Math.sin(t * 2.8 + i * 1.9);
      const col =
        i % 5 === 0
          ? `rgba(254, 240, 138, ${tw.toFixed(2)})`
          : i % 7 === 0
            ? `rgba(192, 132, 252, ${tw.toFixed(2)})`
            : `rgba(241, 245, 249, ${tw.toFixed(2)})`;
      fillR(ctx, sx, sy, 1.5, 1.5, col);
      if (hash2d(i, 47) > 0.85 && tw > 0.72) {
        drawPixelStar(ctx, Math.round(sx), Math.round(sy), 2, col);
      }
    }

    // Subtle constellation golden guide threads
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.lineWidth = 0.8;
    const cShift = (t * 4) % ww;
    const constPts: readonly [number, number][] = [
      [130, 68],
      [158, 78],
      [182, 62],
      [208, 72],
      [230, 56],
    ];
    ctx.beginPath();
    constPts.forEach(([px, py], idx) => {
      const rx = wx + (((px - cShift) % ww + ww) % ww);
      if (idx === 0) ctx.moveTo(rx, py);
      else if (Math.abs(rx - (wx + (((constPts[idx - 1][0] - cShift) % ww + ww) % ww))) < 120) {
        ctx.lineTo(rx, py);
      } else {
        ctx.moveTo(rx, py);
      }
    });
    ctx.stroke();

    // Shooting stars (2 staggered cycles)
    for (let s = 0; s < 2; s++) {
      const cyc = (t + s * 3.8) % 6.4;
      if (cyc < 0.85) {
        const p = cyc / 0.85;
        const sx = 490 - s * 150 - p * 160;
        const sy = 52 + s * 16 + p * 48;
        ctx.strokeStyle = `rgba(254, 249, 195, ${((1 - p) * 0.92).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 32, sy - 10);
        ctx.stroke();
        drawPixelStar(ctx, sx, sy, 2, '#fef08a');
      }
    }

    // Luminous full silver-gold moon
    const moonX = 434;
    const moonY = 82;
    drawLayeredHalo(ctx, moonX, moonY, 38, '186, 230, 253', 0.34, 5);
    drawLayeredHalo(ctx, moonX, moonY, 20, '254, 249, 195', 0.45, 3);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
    ctx.fill();
    fillR(ctx, moonX - 4, moonY - 3, 3, 2, '#fde68a');
    fillR(ctx, moonX + 3, moonY + 2, 3, 2.5, '#fde047');

    // Moonlit sparkling ocean below horizon (y: 158..224)
    fillR(ctx, wx, 158, ww, 24, '#081838');
    fillR(ctx, wx, 182, ww, 42, '#0d2650');
    fillR(ctx, wx, 158, ww, 1.5, '#67e8f9');

    // Moon reflection shimmer column on sea
    for (let r = 0; r < 14; r++) {
      const ry = 162 + r * 4.2;
      const wobble = Math.sin(t * 2.6 + r * 0.9) * (3 + r * 0.25);
      const sw = 12 + r * 1.9 + Math.sin(t * 3.4 + r) * 4;
      fillR(ctx, moonX + wobble - sw / 2, ry, sw, 1.5, `rgba(254, 249, 195, ${(0.72 - r * 0.038).toFixed(2)})`);
    }

    // Fast scrolling moonlit sea waves & aurora reflections
    for (let i = 0; i < 34; i++) {
      const waveX = wx + (((hash2d(i, 61) * ww - t * (48 + (i % 4) * 14)) % ww + ww) % ww);
      const waveY = 164 + (i % 10) * 5.6;
      const wLen = 9 + (i % 4) * 4;
      const col = i % 5 === 0 ? '#67e8f9' : i % 3 === 0 ? '#a855f7' : '#e0f2fe';
      fillR(ctx, waveX, waveY, wLen, 1.5, col);
    }
  } else if (mode === 'rose_dawn') {
    const bands = ['#2d1b4e', '#5b2a66', '#9b3d6d', '#d45f6f', '#f29568', '#fcd48b'];
    const bh = 20;
    for (let i = 0; i < bands.length; i++) {
      fillR(ctx, wx, wy + i * bh, ww, bh + 2, bands[i]);
    }
    // Fading morning stars in upper violet band
    for (let i = 0; i < 26; i++) {
      const sx = wx + hash2d(i, 101) * ww;
      const sy = wy + 4 + hash2d(i, 109) * 38;
      const tw = 0.35 + 0.5 * Math.sin(t * 2.5 + i);
      fillR(ctx, sx, sy, 1.5, 1.5, `rgba(255, 247, 237, ${tw.toFixed(2)})`);
    }
    // Rising rose-gold dawn sun on horizon
    const sunX = 330;
    const sunY = 152;
    drawLayeredHalo(ctx, sunX, sunY, 64, '253, 186, 116', 0.45, 6);
    drawLayeredHalo(ctx, sunX, sunY, 32, '254, 240, 138', 0.55, 4);
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 12, 0, Math.PI * 2);
    ctx.fill();

    // Rosy drifting clouds
    for (let i = 0; i < 5; i++) {
      const cx = wx + (((i * 124 - t * 14) % (ww + 90) + (ww + 90)) % (ww + 90)) - 60;
      const cy = 70 + (i % 3) * 22;
      fillR(ctx, cx, cy + 5, 64, 10, '#c0607c');
      fillR(ctx, cx + 8, cy, 42, 11, '#f7a588');
      fillR(ctx, cx + 10, cy, 38, 2.5, '#fef3c7');
    }

    // Rose-gold dawn sea
    fillR(ctx, wx, 158, ww, 24, '#293566');
    fillR(ctx, wx, 182, ww, 42, '#414b7a');
    fillR(ctx, wx, 158, ww, 2, '#fde68a');
    for (let r = 0; r < 14; r++) {
      const ry = 162 + r * 4.2;
      const wobble = Math.sin(t * 2.4 + r) * 4;
      const sw = 18 + r * 2.2;
      fillR(ctx, sunX + wobble - sw / 2, ry, sw, 1.8, `rgba(253, 224, 138, ${(0.82 - r * 0.04).toFixed(2)})`);
    }
    for (let i = 0; i < 30; i++) {
      const waveX = wx + (((hash2d(i, 127) * ww - t * (44 + (i % 3) * 14)) % ww + ww) % ww);
      const waveY = 164 + (i % 10) * 5.6;
      fillR(ctx, waveX, waveY, 12, 1.5, i % 2 === 0 ? '#fde68a' : '#f9a8d4');
    }
  } else {
    // Azure Sea (晴空碧海)
    const bands = ['#1968b8', '#2c88d4', '#4da9e8', '#78caf5', '#a6e0fa', '#d4f3fc'];
    const bh = 20;
    for (let i = 0; i < bands.length; i++) {
      fillR(ctx, wx, wy + i * bh, ww, bh + 2, bands[i]);
    }
    drawLayeredHalo(ctx, 444, 78, 44, '254, 249, 195', 0.45, 5);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(444, 78, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(442, 76, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit puffy cumulus clouds
    for (let i = 0; i < 5; i++) {
      const cx = wx + (((i * 118 - t * 18) % (ww + 90) + (ww + 90)) % (ww + 90)) - 60;
      const cy = 62 + (i % 3) * 20;
      fillR(ctx, cx + 3, cy + 10, 56, 5, '#b8d7eb');
      fillR(ctx, cx, cy + 4, 62, 9, '#eef7fc');
      fillR(ctx, cx + 10, cy, 32, 9, '#ffffff');
    }

    // Gliding coastal seagulls
    for (let g = 0; g < 3; g++) {
      const gx = wx + (((g * 170 + t * 24) % (ww + 40) + (ww + 40)) % (ww + 40)) - 20;
      const gy = 88 + g * 18 + Math.sin(t * 2.4 + g) * 4;
      const flap = Math.sin(t * 6 + g * 2) * 2.5;
      fillR(ctx, gx - 5, gy + flap, 5, 1.5, '#ffffff');
      fillR(ctx, gx + 1, gy + flap, 5, 1.5, '#ffffff');
      fillR(ctx, gx - 1, gy, 3, 1.5, '#e2e8f0');
    }

    // Sparkling turquoise ocean
    fillR(ctx, wx, 158, ww, 24, '#0f5e9c');
    fillR(ctx, wx, 182, ww, 42, '#1a9bc2');
    fillR(ctx, wx, 158, ww, 1.5, '#bae6fd');
    for (let i = 0; i < 34; i++) {
      const waveX = wx + (((hash2d(i, 151) * ww - t * (52 + (i % 4) * 14)) % ww + ww) % ww);
      const waveY = 163 + (i % 10) * 5.6;
      fillR(ctx, waveX, waveY, 13, 1.5, i % 3 === 0 ? '#ffffff' : '#bae6fd');
    }
  }

  // Subtle diagonal luxury crystal glass sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(132, wy);
  ctx.lineTo(164, wy);
  ctx.lineTo(114, wy + wh);
  ctx.lineTo(86, wy + wh);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(436, wy);
  ctx.lineTo(456, wy);
  ctx.lineTo(408, wy + wh);
  ctx.lineTo(392, wy + wh);
  ctx.closePath();
  ctx.fill();
}

// ============================================================================
// Full Purified K404 VIP Starlight Lounge Coach Renderer (640x360)
// ============================================================================

interface LoungeActorState {
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  seated: LoungeSeatId;
  petX: number;
  petY: number;
  petFacing: 'left' | 'right';
  petState: 'idle' | 'walking' | 'happy';
  petHeartUntil: number;
  gramophoneBoostUntil: number;
  clickRipple: { x: number; y: number; until: number } | null;
}

function renderK404LuxuryLounge(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  windowMode: WindowSceneMode,
  character: CharacterConfig,
  pet: PetConfig,
  actor: LoungeActorState,
  activeDrink: LoungeDrinkDef | null,
  celebrateUntilMs: number
) {
  const t = timeMs / 1000;
  const railSway = Math.sin(t * 2.3) * 0.65;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Deep Obsidian-Amethyst Base Fill
    fillR(ctx, 0, 0, LOUNGE_W, LOUNGE_H, '#120b22');

    // 2. Outside Panoramic Scenic Vista (clipped to window area)
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(56, 42, 528, 182);
      ctx.clip();
      drawPanoramicOutside(ctx, t, windowMode);
    } finally {
      ctx.restore();
    }

  // 3. Vaulted Obsidian-Gold Dome Ceiling & Arched Window Frames
  // Top bulkhead vault
  drawBevel(ctx, 0, 0, LOUNGE_W, 44, '#1a1130', '#342459', '#0e081c', '#07040f');
  // Subtle amethyst vaulted ceiling panels
  for (let x = 22; x < LOUNGE_W - 22; x += 64) {
    fillR(ctx, x, 6, 56, 26, '#231740');
    fillR(ctx, x + 2, 8, 52, 1.5, '#4b337d');
    fillR(ctx, x + 26, 16, 4, 4, '#d97706');
    fillR(ctx, x + 27, 17, 2, 2, '#fef08a');
  }
  // Golden cornice trim across entire top
  fillR(ctx, 0, 41, LOUNGE_W, 3, '#b45309');
  fillR(ctx, 0, 41, LOUNGE_W, 1.5, '#fef08a');

  // Left & Right Obsidian-Gold Coach Bulkhead Walls
  drawBevel(ctx, 0, 44, 62, 224, '#18102c', '#2e2050', '#0c0718', '#06030d');
  drawBevel(ctx, 578, 44, 62, 224, '#18102c', '#2e2050', '#0c0718', '#06030d');

  // 3 Panoramic Arched Midnight-Gold Window Bays with Riveted Brass Dome Ribs!
  const bayPillars = [60, 228, 404, 574];
  for (let i = 0; i < bayPillars.length; i++) {
    const px = bayPillars[i];
    drawBevel(ctx, px - 5, 42, 10, 182, '#22183d', '#433073', '#100a21', '#07040f');
    // Vertical burnished-gold rib inset with brass rivets
    fillR(ctx, px - 2, 44, 4, 178, '#b45309');
    fillR(ctx, px - 1, 44, 1.5, 178, '#fde047');
    for (let ry = 54; ry < 214; ry += 20) {
      fillR(ctx, px - 1, ry, 2, 2, '#fef9c3');
    }
    // Art-Deco wall sconce lantern on inner pillars
    if (i === 1 || i === 2) {
      drawBevel(ctx, px - 4, 122, 8, 12, '#fef08a', '#ffffff', '#d97706', '#291508');
      drawLayeredHalo(ctx, px, 128, 22, '254, 240, 138', 0.25, 4);
    }
  }

  // Graceful arched gold spandrels at top of each panoramic bay
  const bays: readonly [number, number][] = [
    [65, 223],
    [233, 399],
    [409, 569],
  ];
  for (const [bx1, bx2] of bays) {
    const mid = (bx1 + bx2) / 2;
    const span = bx2 - bx1;
    // Left & right obsidian corner spandrels forming an arch silhouette
    ctx.fillStyle = '#18102c';
    ctx.beginPath();
    ctx.moveTo(bx1, 44);
    ctx.lineTo(mid, 44);
    ctx.quadraticCurveTo(bx1 + span * 0.14, 46, bx1, 76);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(bx2, 44);
    ctx.lineTo(mid, 44);
    ctx.quadraticCurveTo(bx2 - span * 0.14, 46, bx2, 76);
    ctx.closePath();
    ctx.fill();

    // Burnished gold arch rim + inner highlight
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(bx1, 76);
    ctx.quadraticCurveTo(bx1 + span * 0.14, 46, mid, 45);
    ctx.quadraticCurveTo(bx2 - span * 0.14, 46, bx2, 76);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx1 + 1, 77);
    ctx.quadraticCurveTo(bx1 + span * 0.15, 47.5, mid, 46.5);
    ctx.quadraticCurveTo(bx2 - span * 0.15, 47.5, bx2 - 1, 77);
    ctx.stroke();

    // Plush royal crimson-purple draped side valances inside each bay
    const sway = Math.sin(t * 2 + bx1) * 1.4;
    for (const side of [-1, 1] as const) {
      const edge = side === -1 ? bx1 : bx2;
      ctx.fillStyle = '#581c87';
      ctx.beginPath();
      ctx.moveTo(edge, 64);
      ctx.lineTo(edge - side * 14, 64);
      ctx.quadraticCurveTo(edge - side * (9 + sway), 144, edge - side * (14 - sway), 220);
      ctx.lineTo(edge, 220);
      ctx.closePath();
      ctx.fill();
      // Gold piping edge on velvet curtain
      fillR(ctx, side === -1 ? edge + 11 : edge - 13, 152, 2, 18, '#fbbf24');
      fillR(ctx, side === -1 ? edge + 1 : edge - 13, 166, 12, 3, '#d97706');
    }
  }

  // Lower obsidian-gold dado wainscoting beneath panoramic windows (y: 220..268)
  drawBevel(ctx, 0, 220, LOUNGE_W, 48, '#1e1436', '#3c2a66', '#100a21', '#07040f');
  fillR(ctx, 0, 220, LOUNGE_W, 3, '#d97706');
  fillR(ctx, 0, 220, LOUNGE_W, 1.5, '#fef08a');
  for (let x = 18; x < LOUNGE_W - 18; x += 48) {
    drawBevel(ctx, x, 228, 38, 32, '#251942', '#3c296b', '#140c29', '#0b0617');
    fillR(ctx, x + 17, 241, 4, 4, '#b45309');
    fillR(ctx, x + 18, 242, 2, 2, '#fde047');
  }

  // 4. Glowing Inlaid `K404 · STARLIGHT EXPRESS` Brass Plaque (center top header)
  drawBevel(ctx, 212, 7 + railSway * 0.25, 216, 26, '#140c26', '#fbbf24', '#92400e', '#f59e0b');
  fillR(ctx, 215, 10 + railSway * 0.25, 210, 20, '#1e1238');
  fillR(ctx, 216, 10 + railSway * 0.25, 208, 1, '#fef08a');
  fillR(ctx, 216, 29 + railSway * 0.25, 208, 1, '#b45309');
  // Twin inlaid astral star crests
  drawPixelStar(ctx, 226, Math.round(20 + railSway * 0.25), 3, '#fde047');
  drawPixelStar(ctx, 414, Math.round(20 + railSway * 0.25), 3, '#fde047');
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('K404 · STARLIGHT EXPRESS', 320, 23.5 + railSway * 0.25);

  // 5. Rotating Golden Celestial Compass Chandelier (center ceiling, x: 320, y: 42..98)
  const chX = 320;
  const chY = 74 + railSway * 0.6;
  const rot = t * 0.9;
  // Brass ceiling stem
  fillR(ctx, chX - 2, 34, 4, 24, '#b45309');
  fillR(ctx, chX - 1, 34, 1.5, 24, '#fef08a');
  // Soft warm chandelier luminance (layered translucent alpha circles)
  drawLayeredHalo(ctx, chX, chY, 54, '254, 240, 138', 0.22, 5);
  drawLayeredHalo(ctx, chX, chY, 26, '192, 132, 252', 0.16, 3);
  // Outer astrolabe golden ring
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(chX, chY, 34, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(chX, chY - 0.5, 34, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Rotating tilted celestial compass ring + 4 glowing star tips!
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    const rx = chX + Math.cos(a) * 32;
    const ry = chY + Math.sin(a) * 11;
    // Hanging crystal drop
    fillR(ctx, rx - 1, ry + 1, 2, 5, i % 2 === 0 ? '#fef08a' : '#e0f2fe');
    fillR(ctx, rx - 0.5, ry + 5, 1.5, 2, '#c084fc');
    // Glowing mini candle pearl on rim
    fillR(ctx, rx - 1.5, ry - 4, 3, 4, '#fffbeb');
    fillR(ctx, rx - 1, ry - 6, 2, 2.5, '#fde047');
  }
  // Rotating inner 4-point celestial compass needle
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) {
    const a = -rot * 1.3 + (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(chX, chY);
    ctx.lineTo(chX + Math.cos(a) * 18, chY + Math.sin(a) * 7);
    ctx.stroke();
  }
  // Central luminous amethyst-gold sun orb
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(chX, chY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(chX - 1, chY - 1, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 6. Polished Obsidian Parquet Floor & Royal Amethyst-Gold Starlight Carpet Runner (y: 266..360)
  drawBevel(ctx, 0, 266, LOUNGE_W, 94, '#1b1126', '#2e1f40', '#0c0714', '#06030d');
  // Subtle herringbone dark parquet boards
  for (let py = 272; py < 360; py += 10) {
    fillR(ctx, 0, py, LOUNGE_W, 1, '#120a1c');
    for (let px = ((py / 10) % 2) * 28; px < LOUNGE_W; px += 56) {
      fillR(ctx, px, py, 1, 10, '#120a1c');
    }
  }
  // Royal crimson-purple velvet carpet runner down the center
  drawBevel(ctx, 42, 294, 556, 56, '#4c1143', '#7e2269', '#2b0827', '#140414');
  // Gold embroidered double carpet borders
  fillR(ctx, 46, 298, 548, 2, '#d97706');
  fillR(ctx, 46, 298, 548, 1, '#fef08a');
  fillR(ctx, 46, 344, 548, 2, '#d97706');
  fillR(ctx, 46, 344, 548, 1, '#fef08a');
  // Inlaid golden 4-point star diamonds along carpet
  for (let cx = 86; cx <= 554; cx += 66) {
    drawPixelStar(ctx, cx, 322, 4, '#d97706');
    drawPixelStar(ctx, cx, 322, 2, '#fef08a');
  }

  // 7. Antique Golden Gramophone with Floating Pixel Musical Notes (Left, x: 24..88, y: 184..294)
  // Carved obsidian-mahogany gramophone cabinet
  drawBevel(ctx, 28, 232, 48, 60, '#2a1638', '#4c2b66', '#160a21', '#090412');
  drawBevel(ctx, 33, 240, 38, 44, '#1f102b', '#3a2052', '#12081a', '#b45309');
  // Gold cabinet handles & brass trim
  fillR(ctx, 26, 230, 52, 4, '#d97706');
  fillR(ctx, 27, 230, 50, 1.5, '#fef08a');
  fillR(ctx, 48, 258, 8, 2.5, '#fbbf24');
  // Spinning black vinyl disc + golden label on top
  fillR(ctx, 35, 226, 34, 4, '#0f172a');
  fillR(ctx, 38 + Math.sin(t * 9) * 2, 227, 8, 1, '#475569');
  fillR(ctx, 48, 226.5, 8, 2, '#f59e0b');
  // Brass tonearm & flared antique gramophone horn!
  fillR(ctx, 64, 214, 4, 16, '#b45309');
  fillR(ctx, 65, 214, 1.5, 16, '#fef08a');
  // Flared golden horn polygon
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.moveTo(64, 215);
  ctx.lineTo(44, 189);
  ctx.lineTo(72, 198);
  ctx.lineTo(66, 218);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(64, 215);
  ctx.lineTo(46, 191);
  ctx.lineTo(68, 198);
  ctx.lineTo(65, 216);
  ctx.closePath();
  ctx.fill();
  // Horn mouth opening
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.ellipse(58, 194, 13, 6.5, 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(58, 194, 13, 6.5, 0.32, 0, Math.PI * 2);
  ctx.stroke();

  // Animated Floating Pixel Musical Notes rising from the golden gramophone!
  const noteColors = ['#fef08a', '#c084fc', '#67e8f9', '#f9a8d4'];
  const noteCount = timeMs < actor.gramophoneBoostUntil ? 9 : 5;
  for (let n = 0; n < noteCount; n++) {
    const np = (t * (timeMs < actor.gramophoneBoostUntil ? 0.55 : 0.36) + n / noteCount) % 1;
    const nx = 60 + Math.sin(t * 2.5 + n * 1.8) * 16 + np * 28;
    const ny = 186 - np * 74;
    const alpha = Math.sin(np * Math.PI);
    ctx.save();
    try {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      drawPixelNote(ctx, nx, ny, noteColors[n % noteColors.length], n % 2 === 0);
    } finally {
      ctx.restore();
    }
  }

  // 8. Plush Royal Crimson-Purple Velvet Lounge Booths with Gold Piping (x: 102..354, y: 204..294)
  // Left Booth Sofa (facing right/front)
  drawBevel(ctx, 102, 206, 106, 78, '#6b1448', '#a2296e', '#3d0829', '#140414');
  // Gold piping arch frame around backrest
  fillR(ctx, 104, 207, 102, 2.5, '#f59e0b');
  fillR(ctx, 104, 207, 102, 1, '#fef08a');
  // Quilted diamond velvet tuft buttons
  for (let bx = 118; bx <= 194; bx += 24) {
    fillR(ctx, bx, 222, 3, 3, '#3b0726');
    fillR(ctx, bx + 0.5, 222.5, 2, 2, '#fbbf24');
    fillR(ctx, bx + 12, 236, 3, 3, '#3b0726');
    fillR(ctx, bx + 12.5, 236.5, 2, 2, '#fbbf24');
  }
  // Plush seat cushion + gold tassels
  drawBevel(ctx, 106, 250, 98, 22, '#86195a', '#be3685', '#4c0d34', '#1a0616');
  fillR(ctx, 108, 252, 94, 2, '#f472b6');
  // Carved armrests with brass finials
  drawBevel(ctx, 98, 234, 12, 46, '#58103c', '#8f2463', '#300720', '#12030f');
  drawBevel(ctx, 200, 234, 12, 46, '#58103c', '#8f2463', '#300720', '#12030f');
  fillR(ctx, 101, 232, 6, 3, '#fef08a');
  fillR(ctx, 203, 232, 6, 3, '#fef08a');
  // Gold velvet throw pillow
  drawBevel(ctx, 114, 234, 18, 16, '#d97706', '#fef08a', '#92400e', '#291206');
  drawPixelStar(ctx, 123, 242, 2, '#fffbeb');

  // Center-Left Obsidian-Gold Cocktail Table (between booth and lounge promenade)
  // Brass pedestal base
  fillR(ctx, 240, 266, 26, 4, '#92400e');
  fillR(ctx, 242, 265, 22, 2, '#fef08a');
  fillR(ctx, 250, 244, 6, 22, '#b45309');
  fillR(ctx, 251, 244, 2, 22, '#fde047');
  // Polished obsidian marble tabletop with gold rim
  drawBevel(ctx, 222, 238, 62, 10, '#1e1638', '#433175', '#0e091f', '#d97706');
  fillR(ctx, 224, 239, 58, 1.5, '#fef08a');
  // Mini brass starlight table lamp on cocktail table
  fillR(ctx, 249, 226, 4, 12, '#d97706');
  drawBevel(ctx, 244, 217, 14, 10, '#fef08a', '#ffffff', '#f59e0b', '#451a03');
  drawLayeredHalo(ctx, 251, 222, 22, '254, 240, 138', 0.34, 4);

  // Ordered signature drink resting on the cocktail table if player ordered one!
  if (activeDrink) {
    const gx = 266;
    const gy = 224;
    // Glowing crystal stemware
    fillR(ctx, gx + 1, gy + 11, 7, 1.5, '#e0f2fe');
    fillR(ctx, gx + 4, gy + 7, 1.5, 4, '#bae6fd');
    drawBevel(ctx, gx, gy, 9, 8, activeDrink.liquidMid, activeDrink.liquidTop, '#1e1b4b', '#e0f2fe');
    fillR(ctx, gx + 1.5, gy + 1.5, 6, 2.5, activeDrink.liquidTop);
    drawLayeredHalo(ctx, gx + 4.5, gy + 4, 14, '254, 240, 138', 0.32, 3);
    // Rising iridescent bubbles above glass
    for (let b = 0; b < 3; b++) {
      const bp = (t * 1.3 + b * 0.33) % 1;
      fillR(ctx, gx + 2 + b * 2.5, gy - 2 - bp * 12, 1.5, 1.5, activeDrink.liquidTop);
    }
  }

  // Second Plush Velvet Lounge Chair (center-right, x: 326..396)
  drawBevel(ctx, 330, 212, 64, 72, '#5e144a', '#962875', '#340829', '#140414');
  fillR(ctx, 332, 213, 60, 2, '#f59e0b');
  fillR(ctx, 332, 213, 60, 1, '#fef08a');
  drawBevel(ctx, 334, 250, 56, 20, '#7c1c62', '#b53591', '#450c36', '#1a0616');
  fillR(ctx, 348, 228, 3, 3, '#fbbf24');
  fillR(ctx, 372, 228, 3, 3, '#fbbf24');

  // 9. Gleaming Brass Starlight Bar Counter & Iridescent Crystal Cocktail Glasses (Right, x: 428..618)
  // Backlit crystal elixir display shelf against right wall
  drawBevel(ctx, 450, 148, 120, 74, '#140c29', '#32205c', '#090514', '#b45309');
  // Subtle warm violet-gold shelf backlighting
  drawLayeredHalo(ctx, 510, 184, 58, '168, 85, 247', 0.2, 4);
  drawLayeredHalo(ctx, 510, 184, 34, '254, 240, 138', 0.16, 3);
  // 2 horizontal brass shelves with iridescent elixir bottles
  for (const sy of [174, 202]) {
    fillR(ctx, 454, sy, 112, 3, '#d97706');
    fillR(ctx, 454, sy, 112, 1, '#fef08a');
  }
  const bottleCols = ['#38bdf8', '#c084fc', '#fb7185', '#fbbf24', '#34d399', '#818cf8', '#f472b6'];
  for (let i = 0; i < 7; i++) {
    const bx = 460 + i * 15;
    const col = bottleCols[i];
    // Top shelf slender starlight bottles
    fillR(ctx, bx + 2, 155, 3, 5, '#e2e8f0');
    drawBevel(ctx, bx, 160, 7, 14, col, '#ffffff', '#1e1b4b', '#0f172a');
    // Lower shelf crystal decanters
    const col2 = bottleCols[(i + 3) % bottleCols.length];
    fillR(ctx, bx + 2, 184, 3, 4, '#fef08a');
    drawBevel(ctx, bx - 1, 188, 9, 14, col2, '#ffffff', '#1e1b4b', '#0f172a');
  }

  // Main Curved Brass & Obsidian Marble Bar Counter (x: 426..616, y: 230..298)
  drawBevel(ctx, 428, 236, 186, 62, '#22143d', '#3e276b', '#110821', '#07040f');
  // Fluted vertical burnished-gold art-deco bar ribs
  for (let fx = 436; fx < 608; fx += 12) {
    fillR(ctx, fx, 244, 4, 46, '#92400e');
    fillR(ctx, fx + 1, 244, 1.5, 46, '#fbbf24');
  }
  // Footrail brass bar
  fillR(ctx, 432, 292, 178, 3, '#d97706');
  fillR(ctx, 432, 292, 178, 1, '#fef08a');
  // Polished amethyst-obsidian bar top with golden bevel
  drawBevel(ctx, 422, 228, 196, 11, '#2a1b4f', '#583d99', '#140c29', '#f59e0b');
  fillR(ctx, 424, 229, 192, 1.5, '#fef08a');

  // 3 Gleaming Iridescent Crystal Cocktail Glasses on the Starlight Bar!
  const barGlasses = [
    { x: 446, top: '#67e8f9', mid: '#7c3aed', rgb: '103, 232, 249' },
    { x: 486, top: '#fde68a', mid: '#f472b6', rgb: '244, 114, 182' },
    { x: 526, top: '#fef3c7', mid: '#d97706', rgb: '253, 224, 71' },
  ];
  barGlasses.forEach((g, idx) => {
    const gy = 213;
    drawLayeredHalo(ctx, g.x + 5, gy + 5, 13, g.rgb, 0.3, 3);
    // Stem & crystal base
    fillR(ctx, g.x + 1, gy + 13, 8, 1.5, '#e0f2fe');
    fillR(ctx, g.x + 4.5, gy + 8, 1.5, 5, '#bae6fd');
    // Martini / coupe bowl
    drawBevel(ctx, g.x, gy, 10, 9, g.mid, g.top, '#1e1b4b', '#f8fafc');
    fillR(ctx, g.x + 1.5, gy + 1.5, 7, 2.5, g.top);
    // Tiny garnish star & sparkle bubble
    const bp = (t * 1.1 + idx * 0.4) % 1;
    fillR(ctx, g.x + 4 + Math.sin(t * 4 + idx) * 1.5, gy - 2 - bp * 10, 1.5, 1.5, g.top);
  });

  // Gleaming brass cocktail shaker & starlight bar lamp on right end of counter
  drawBevel(ctx, 566, 211, 10, 17, '#cbd5e1', '#ffffff', '#64748b', '#1e293b');
  fillR(ctx, 568, 208, 6, 3, '#fbbf24');
  drawBevel(ctx, 590, 212, 12, 16, '#fef08a', '#ffffff', '#d97706', '#451a03');
  drawLayeredHalo(ctx, 596, 218, 20, '254, 240, 138', 0.34, 4);

  // Two plush velvet & gold bar stools in front of counter
  for (const sx of [458, 514]) {
    fillR(ctx, sx + 5, 274, 4, 24, '#b45309');
    fillR(ctx, sx + 6, 274, 1.5, 24, '#fef08a');
    fillR(ctx, sx, 296, 14, 3, '#92400e');
    drawBevel(ctx, sx - 2, 266, 18, 9, '#7e2269', '#c044a3', '#450a38', '#f59e0b');
  }

  // Subtle golden click-to-walk target ring on velvet carpet
  if (actor.clickRipple && timeMs < actor.clickRipple.until) {
    const p = 1 - (actor.clickRipple.until - timeMs) / 520;
    ctx.save();
    try {
      ctx.strokeStyle = `rgba(254, 240, 138, ${(1 - p) * 0.85})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(actor.clickRipple.x, actor.clickRipple.y, 4 + p * 12, 2 + p * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // 10. Walkable Player Furry Character & Roaming Companion Pet Inside the VIP Starlight Lounge!
  const isCelebrating = timeMs < celebrateUntilMs;
  const charBob = isCelebrating
    ? -Math.abs(Math.sin(t * 11)) * 4.5
    : actor.seated
      ? Math.sin(t * 2.0) * 0.5
      : actor.moving
        ? 0
        : Math.sin(t * 2.2) * 0.6;
  const drawCharX = actor.seated === 'sofa' ? 156 : actor.seated === 'chair' ? 362 : actor.x;
  const drawCharY =
    (actor.seated === 'sofa' ? 268 : actor.seated === 'chair' ? 270 : actor.y) + charBob;
  const drawFacing: 'left' | 'right' = actor.seated === 'sofa' ? 'right' : actor.seated === 'chair' ? 'left' : actor.facing;

  // Depth-sort character and companion pet naturally by Y!
  if (actor.petY < drawCharY) {
    drawWorldPet(ctx, actor.petX, actor.petY, pet, actor.petFacing, actor.petState, timeMs);
    drawWorldCharacter(ctx, drawCharX, drawCharY, character, drawFacing, actor.moving || isCelebrating, timeMs);
  } else {
    drawWorldCharacter(ctx, drawCharX, drawCharY, character, drawFacing, actor.moving || isCelebrating, timeMs);
    drawWorldPet(ctx, actor.petX, actor.petY, pet, actor.petFacing, actor.petState, timeMs);
  }

  // Cute pixel heart above pet when patted!
  if (timeMs < actor.petHeartUntil) {
    const hy = actor.petY - 26 - Math.sin(t * 6) * 2;
    fillR(ctx, actor.petX - 3, hy, 2, 2, '#fb7185');
    fillR(ctx, actor.petX + 1, hy, 2, 2, '#fb7185');
    fillR(ctx, actor.petX - 4, hy + 1, 8, 2, '#f43f5e');
    fillR(ctx, actor.petX - 2, hy + 3, 4, 2, '#f43f5e');
    fillR(ctx, actor.petX - 1, hy + 5, 2, 1, '#e11d48');
  }

  // Floating cozy speech/drink bubble above player when tasting a signature drink!
  if (activeDrink) {
    const by = drawCharY - 56 + Math.sin(t * 3.5) * 1.8;
    drawBevel(ctx, drawCharX - 14, by - 12, 28, 16, '#1e133b', '#fef08a', '#4c1d95', '#f59e0b');
    fillR(ctx, drawCharX - 2, by + 4, 4, 3, '#f59e0b');
    // Mini glowing drink icon inside bubble
    fillR(ctx, drawCharX - 4, by - 9, 8, 9, activeDrink.liquidMid);
    fillR(ctx, drawCharX - 3, by - 8, 6, 3, activeDrink.liquidTop);
    drawPixelStar(ctx, drawCharX + 7, Math.round(by - 8), 2, '#fef08a');
  }

  // 11. Ambient Drifting Golden & Astral Stardust Motes across the Luxury Carriage
  for (let i = 0; i < 24; i++) {
    const sx = 24 + ((hash2d(i, 701) * 592 + Math.sin(t * 0.9 + i) * 16) % 592);
    const sy = 50 + ((hash2d(i, 709) * 280 - t * (7 + (i % 4) * 2.5)) % 280 + 280) % 280;
    const tw = 0.35 + 0.65 * Math.sin(t * 3.4 + i * 2.1);
    const col =
      i % 3 === 0
        ? `rgba(254, 240, 138, ${tw.toFixed(2)})`
        : i % 3 === 1
          ? `rgba(192, 132, 252, ${tw.toFixed(2)})`
          : `rgba(103, 232, 249, ${tw.toFixed(2)})`;
    fillR(ctx, sx, sy, 1.5, 1.5, col);
    if (tw > 0.85 && i % 4 === 0) {
      drawPixelStar(ctx, Math.round(sx), Math.round(sy), 2, col);
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// React Modal Component (Mobile Landscape 844x390 Safe)
// ============================================================================

export function K404LuxuryLoungeModal({
  open,
  character,
  pet = FALLBACK_LOUNGE_PET,
  onClose,
  onTravelTo,
  currentZone,
}: K404LuxuryLoungeModalProps) {
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const [windowMode, setWindowMode] = useState<WindowSceneMode>('aurora');
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [activeDrink, setActiveDrink] = useState<LoungeDrinkDef | null>(null);
  const [drinkBanner, setDrinkBanner] = useState<{
    drink: LoungeDrinkDef;
    rewarded: boolean;
    coinsEarned: number;
  } | null>(null);
  const [dailyRewardClaimed, setDailyRewardClaimed] = useState<boolean>(() =>
    hasClaimedDailyActivityToday('k404_lounge_drink')
  );
  const [hoveredSpotId, setHoveredSpotId] = useState<LoungeHotspotDef['id'] | null>(null);
  const [nearbySpotId, setNearbySpotId] = useState<LoungeHotspotDef['id'] | null>(null);
  const [seatedSpot, setSeatedSpot] = useState<LoungeSeatId>(null);
  const [loungeToast, setLoungeToast] = useState<string | null>(null);
  const [loungeMuted, setLoungeMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);

  const windowModeRef = useRef<WindowSceneMode>(windowMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const activeDrinkRef = useRef<LoungeDrinkDef | null>(activeDrink);
  const celebrateUntilRef = useRef<number>(0);
  const loungePlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Free walkable movement, A* path queue, pet follow & pending interaction refs
  const actorRef = useRef<LoungeActorState>({
    x: 294,
    y: 312,
    facing: 'right',
    moving: false,
    seated: null,
    petX: 256,
    petY: 316,
    petFacing: 'right',
    petState: 'idle',
    petHeartUntil: 0,
    gramophoneBoostUntil: 0,
    clickRipple: null,
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingSpotRef = useRef<LoungeHotspotDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const touchMovePointersRef = useRef<Map<number, string>>(new Map());
  const drinkCycleIdxRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  windowModeRef.current = windowMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  activeDrinkRef.current = activeDrink;
  onCloseRef.current = onClose;

  const pushToast = useCallback((msg: string) => {
    setLoungeToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setLoungeToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const handleOrderDrink = useCallback((drink: LoungeDrinkDef) => {
    setActiveDrink(drink);
    celebrateUntilRef.current = performance.now() + 1800;

    const result = claimDailyActivityReward(
      'k404_lounge_drink',
      12,
      1
    );
    setCoins(result.coinsTotal);
    setDailyRewardClaimed(result.remainingToday === 0);
    setDrinkBanner({ drink, rewarded: result.granted, coinsEarned: result.coinsEarned });

    if (result.granted) {
      soundEngine.playSecretUnlock();
      koiRef.current?.victoryShower(0.5, 0.34, 40);
      koiRef.current?.burst(0.46, 0.52, drink.accent, { count: 28, withPaw: true });
    } else {
      soundEngine.playHeal();
      koiRef.current?.burst(0.46, 0.52, drink.accent, { count: 22 });
      koiRef.current?.burst(0.74, 0.55, '#fef08a', { count: 16 });
    }
  }, []);

  const [isTouchOrNarrow, setIsTouchOrNarrow] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 768 ||
      Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    );
  });
  const isTouchOrNarrowRef = useRef<boolean>(isTouchOrNarrow);
  isTouchOrNarrowRef.current = isTouchOrNarrow;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    const syncTouchOrNarrow = () => {
      const next = window.innerWidth < 768 || Boolean(coarseMq?.matches);
      isTouchOrNarrowRef.current = next;
      setIsTouchOrNarrow(next);
    };
    syncTouchOrNarrow();
    window.addEventListener('resize', syncTouchOrNarrow);
    if (coarseMq?.addEventListener) {
      coarseMq.addEventListener('change', syncTouchOrNarrow);
    } else if (coarseMq?.addListener) {
      coarseMq.addListener(syncTouchOrNarrow);
    }
    return () => {
      window.removeEventListener('resize', syncTouchOrNarrow);
      if (coarseMq?.removeEventListener) {
        coarseMq.removeEventListener('change', syncTouchOrNarrow);
      } else if (coarseMq?.removeListener) {
        coarseMq.removeListener(syncTouchOrNarrow);
      }
    };
  }, []);

  const handleSceneChange = useCallback((mode: WindowSceneMode) => {
    soundEngine.playClick();
    setWindowMode(mode);
    koiRef.current?.burst(0.5, 0.28, mode === 'aurora' ? '#a855f7' : mode === 'rose_dawn' ? '#fb7185' : '#38bdf8', {
      count: 16,
    });
  }, []);

  const activateSpot = useCallback(
    (spot: LoungeHotspotDef) => {
      const a = actorRef.current;
      if (spot.id === 'gramophone') {
        soundEngine.playSecretUnlock();
        loungePlayerRef.current?.unlock();
        a.gramophoneBoostUntil = performance.now() + 4500;
        celebrateUntilRef.current = performance.now() + 900;
        koiRef.current?.burst(0.14, 0.55, '#fef08a', { count: 20 });
        pushToast('拨动复古黄金留声机，悠扬的星穹夜曲与金色音符飘满车厢～');
      } else if (spot.id === 'sofa' || spot.id === 'chair') {
        soundEngine.playClick();
        if (a.seated === spot.id) {
          a.seated = null;
          setSeatedSpot(null);
          pushToast('起身继续在观景车厢里散步～');
        } else {
          a.seated = spot.id;
          a.x = spot.walkX;
          a.y = spot.walkY;
          pathQueueRef.current = [];
          setSeatedSpot(spot.id);
          celebrateUntilRef.current = performance.now() + 700;
          pushToast(
            spot.id === 'sofa'
              ? isTouchOrNarrowRef.current
                ? '舒舒服服窝进紫金丝绒观景沙发里赏星海啦（点击地毯或方向按钮即可起身）'
                : '舒舒服服窝进紫金丝绒观景沙发里赏星海啦（按 WASD 或点击地毯即可起身）'
              : '坐上了中庭星夜丝绒卡座，伴着列车轻轻摇曳小憩片刻～'
          );
        }
      } else if (spot.id === 'bar') {
        const nextDrink = K404_DRINKS[drinkCycleIdxRef.current % K404_DRINKS.length];
        drinkCycleIdxRef.current += 1;
        handleOrderDrink(nextDrink);
        pushToast(`吧台为你现调了一杯「${nextDrink.name}」！`);
      } else if (spot.id === 'window') {
        const curIdx = WINDOW_SCENES.findIndex((s) => s.id === windowModeRef.current);
        const nextScene = WINDOW_SCENES[(curIdx + 1) % WINDOW_SCENES.length];
        handleSceneChange(nextScene.id);
        pushToast(`已切换车窗星穹景观：${nextScene.glyph} ${nextScene.label}`);
      }
    },
    [handleOrderDrink, handleSceneChange, pushToast]
  );

  const activateSpotRef = useRef(activateSpot);
  activateSpotRef.current = activateSpot;

  const handleHotspotClick = useCallback((spot: LoungeHotspotDef) => {
    const a = actorRef.current;
    if (spot.id === 'window') {
      activateSpotRef.current(spot);
      return;
    }
    if (a.seated && a.seated !== spot.id) {
      a.seated = null;
      setSeatedSpot(null);
    }
    const dist = Math.hypot(a.x - spot.walkX, a.y - spot.walkY);
    if (dist < 42) {
      pathQueueRef.current = [];
      pendingSpotRef.current = null;
      activateSpotRef.current(spot);
      return;
    }
    const path = computeWalkPath(a.x, a.y, spot.walkX, spot.walkY, LOUNGE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingSpotRef.current = spot;
    a.clickRipple = { x: spot.walkX, y: spot.walkY, until: performance.now() + 520 };
    soundEngine.playClick();
  }, []);

  // Seamless Lounge Jazz BGM handoff (ref-counted external mute while open, live settings sync, cleans up on close/unmount!)
  useEffect(() => {
    if (!open) return;
    const status = worldBgmEngine.getStatus();
    setLoungeMuted(status.muted);

    // Ref-counted external mute prevents Town BGM / sky ticks from bleeding over Lounge
    // and guarantees closing from MidnightTrainGame never restarts Town BGM over Train BGM!
    worldBgmEngine.setExternalMute(true, 'k404_lounge');

    const initialEffectiveMuted =
      status.muted || worldBgmEngine.hasExternalMuteOtherThan('k404_lounge');

    if (!loungePlayerRef.current) {
      loungePlayerRef.current = new StudioAudioPlayer({
        volume: worldBgmEngine.getVolume(),
        volumeCeiling: 0.72,
        muted: initialEffectiveMuted,
      });
    }
    const player = loungePlayerRef.current;
    player.setVolume(worldBgmEngine.getVolume(), 0.12);
    player.setMuted(initialEffectiveMuted, 0.12);
    const loungeTrack = STUDIO_WORLD_TRACKS.loft;
    player.play(
      {
        id: 'k404-lounge-jazz',
        primaryUrl: loungeTrack.localPath,
        fallbackUrl: EDITION.allowExternalAudio ? loungeTrack.remoteUrl : undefined,
      },
      0.6
    );

    const unsubBgm = worldBgmEngine.subscribe((s) => {
      player.setVolume(s.volume, 0.08);
      setLoungeMuted(s.muted);
      player.setMuted(
        s.muted || worldBgmEngine.hasExternalMuteOtherThan('k404_lounge'),
        0.12
      );
    });

    return () => {
      unsubBgm();
      player.stop(0.25);
      worldBgmEngine.setExternalMute(false, 'k404_lounge');
    };
  }, [open]);

  const handleToggleLoungeMute = useCallback(() => {
    const nextMuted = !loungeMuted;
    setLoungeMuted(nextMuted);
    worldBgmEngine.setMuted(nextMuted);
    const player = loungePlayerRef.current;
    if (player) {
      const effectiveMuted =
        nextMuted || worldBgmEngine.hasExternalMuteOtherThan('k404_lounge');
      player.setMuted(effectiveMuted, 0.12);
      if (!effectiveMuted) player.unlock();
    }
  }, [loungeMuted]);

  const handleSceneChangeRef = useRef(handleSceneChange);
  handleSceneChangeRef.current = handleSceneChange;
  const handleToggleLoungeMuteRef = useRef(handleToggleLoungeMute);
  handleToggleLoungeMuteRef.current = handleToggleLoungeMute;
  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  // Guarantee zero audio/timer leaks if modal unmounts abruptly
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (loungePlayerRef.current) {
        loungePlayerRef.current.dispose(0.05);
        loungePlayerRef.current = null;
      }
    };
  }, []);

  // Reset slot-scoped lounge state unconditionally on save-slot switch (even when closed)
  useEffect(() => {
    const handleSlotChanged = () => {
      backdropPointerDownRef.current = false;
      setCoins(getTownHoneyCoins());
      setDailyRewardClaimed(hasClaimedDailyActivityToday('k404_lounge_drink'));
      setActiveDrink(null);
      setDrinkBanner(null);
      setLoungeToast(null);
      actorRef.current.seated = null;
      setSeatedSpot(null);
      pathQueueRef.current = [];
      pendingSpotRef.current = null;
      celebrateUntilRef.current = 0;
      drinkCycleIdxRef.current = 0;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
    window.addEventListener('furrytown:save-slot-changed', handleSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSlotChanged);
    };
  }, []);

  // Keep honey coin balance live while open
  useEffect(() => {
    if (!open) return;
    const syncCoins = () => {
      setCoins(getTownHoneyCoins());
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('storage', syncCoins);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('storage', syncCoins);
    };
  }, [open]);

  // Reset character cleanly when opening & bind WASD / Arrows / E / 1-3 / M / Escape (fullscreen-first)
  useEffect(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLoungeToast(null);
    keysRef.current.clear();
    touchMovePointersRef.current.clear();

    if (!open) {
      backdropPointerDownRef.current = false;
      return;
    }
    setCoins(getTownHoneyCoins());
    setDailyRewardClaimed(hasClaimedDailyActivityToday('k404_lounge_drink'));
    pathQueueRef.current = [];
    pendingSpotRef.current = null;
    actorRef.current.seated = null;
    actorRef.current.x = Math.max(56, Math.min(584, actorRef.current.x));
    actorRef.current.y = Math.max(300, Math.min(344, actorRef.current.y));
    setSeatedSpot(null);

    const clearHeldKeys = () => {
      keysRef.current.clear();
      touchMovePointersRef.current.clear();
    };

    const clearTouchMovePointers = (e: PointerEvent) => {
      touchMovePointersRef.current.delete(e.pointerId);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current ?? null)) return;
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        const fsModal =
          modalRef.current?.getAttribute('data-px-fullscreen') === 'true'
            ? modalRef.current
            : null;
        if (fsModal) {
          e.preventDefault();
          e.stopPropagation();
          fsModal.removeAttribute('data-px-fullscreen');
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        e.stopPropagation();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingSpotRef.current = null;
        if (actorRef.current.seated) {
          actorRef.current.seated = null;
          setSeatedSpot(null);
        }
      } else if (k === '1' || k === '2' || k === '3') {
        if (e.repeat) return;
        const scene = WINDOW_SCENES[Number(k) - 1];
        if (scene) {
          e.preventDefault();
          e.stopPropagation();
          handleSceneChangeRef.current(scene.id);
          pushToastRef.current(`已切换车窗星穹景观：${scene.glyph} ${scene.label}`);
        }
      } else if (k === 'm') {
        if (e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        handleToggleLoungeMuteRef.current();
      } else if (k === 'e' || k === 'enter') {
        if (e.repeat) return;
        const activeEl = document.activeElement;
        const focusedInteractive =
          activeEl instanceof HTMLButtonElement ||
          activeEl instanceof HTMLAnchorElement ||
          (activeEl instanceof HTMLElement && activeEl.getAttribute('role') === 'button');
        if (k === 'enter' && focusedInteractive) return;
        const a = actorRef.current;
        let closest: LoungeHotspotDef | null = null;
        let best = 66;
        for (const sp of LOUNGE_HOTSPOTS) {
          if (sp.id === 'window') continue;
          const d = Math.hypot(a.x - sp.walkX, a.y - sp.walkY);
          if (d < best) {
            best = d;
            closest = sp;
          }
        }
        if (closest) {
          e.preventDefault();
          e.stopPropagation();
          activateSpotRef.current(closest);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown, false);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', clearHeldKeys);
    window.addEventListener('pointerup', clearTouchMovePointers);
    window.addEventListener('pointercancel', clearTouchMovePointers);
    return () => {
      keysRef.current.clear();
      touchMovePointersRef.current.clear();
      window.removeEventListener('keydown', onKeyDown, false);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', clearHeldKeys);
      window.removeEventListener('pointerup', clearTouchMovePointers);
      window.removeEventListener('pointercancel', clearTouchMovePointers);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setLoungeToast(null);
    };
  }, [open]);

  // 60fps Koi-Density Walkable Lounge Simulation & Render Loop (2x native 1280x720)
  useEffect(() => {
    if (!open) return;
    const isOccluded = () => isElementOccludedByBlockingDialog(modalRef.current);

    let rafId = 0;
    let lastTs = performance.now();
    let nearAccum = 0;
    let pausedByOcclusion = isOccluded();
    let paused = document.hidden || pausedByOcclusion;

    const tick = (now: number) => {
      rafId = 0;
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const a = actorRef.current;
      const keys = keysRef.current;
      let moveLeft = keys.has('a') || keys.has('arrowleft');
      let moveRight = keys.has('d') || keys.has('arrowright');
      let moveUp = keys.has('w') || keys.has('arrowup');
      let moveDown = keys.has('s') || keys.has('arrowdown');
      for (const touchKey of touchMovePointersRef.current.values()) {
        if (touchKey === 'a') moveLeft = true;
        else if (touchKey === 'd') moveRight = true;
        else if (touchKey === 'w') moveUp = true;
        else if (touchKey === 's') moveDown = true;
      }

      // 1. Player movement (WASD / Touch OR A* click-to-walk waypoints)
      let vx = 0;
      let vy = 0;
      if (moveLeft) vx -= 1;
      if (moveRight) vx += 1;
      if (moveUp) vy -= 1;
      if (moveDown) vy += 1;

      if (vx !== 0 || vy !== 0) {
        if (a.seated) {
          a.seated = null;
          setSeatedSpot(null);
        }
        const len = Math.hypot(vx, vy) || 1;
        const speed = 132 * dt;
        const moved = moveWithCollision(a.x, a.y, (vx / len) * speed, (vy / len) * speed, LOUNGE_COLLISION);
        a.x = moved.x;
        a.y = moved.y;
        a.moving = moved.moved;
        if (vx < 0) a.facing = 'left';
        if (vx > 0) a.facing = 'right';
      } else if (pathQueueRef.current.length > 0 && !a.seated) {
        const wp = pathQueueRef.current[0];
        const dx = wp.x - a.x;
        const dy = wp.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 3.8) {
          a.x = wp.x;
          a.y = wp.y;
          pathQueueRef.current.shift();
          a.moving = pathQueueRef.current.length > 0;
          if (pathQueueRef.current.length === 0 && pendingSpotRef.current) {
            const sp = pendingSpotRef.current;
            pendingSpotRef.current = null;
            activateSpotRef.current(sp);
          }
        } else {
          const speed = Math.min(dist, 138 * dt);
          const moved = moveWithCollision(a.x, a.y, (dx / dist) * speed, (dy / dist) * speed, LOUNGE_COLLISION);
          a.x = moved.x;
          a.y = moved.y;
          a.moving = moved.moved;
          if (dx < -0.5) a.facing = 'left';
          if (dx > 0.5) a.facing = 'right';
          if (!moved.moved) {
            pathQueueRef.current.shift();
          }
        }
      } else {
        a.moving = false;
      }

      // 2. Companion Pet smooth follow on velvet carpet
      const targetPetX = Math.max(
        56,
        Math.min(584, a.seated === 'sofa' ? 196 : a.seated === 'chair' ? 324 : a.x + (a.facing === 'right' ? -30 : 30))
      );
      const targetPetY = a.seated ? 310 : Math.max(300, Math.min(344, a.y + 4));
      const pdx = targetPetX - a.petX;
      const pdy = targetPetY - a.petY;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 8) {
        const pStep = Math.min(pdist, 98 * dt);
        a.petX = Math.max(56, Math.min(584, a.petX + (pdx / pdist) * pStep));
        a.petY = Math.max(300, Math.min(344, a.petY + (pdy / pdist) * pStep));
        a.petFacing = pdx < 0 ? 'left' : 'right';
        a.petState = 'walking';
      } else {
        a.petState = now < a.petHeartUntil || Boolean(a.seated) ? 'happy' : 'idle';
      }

      // 3. Throttled proximity landmark check
      nearAccum += dt;
      if (nearAccum >= 0.14) {
        nearAccum = 0;
        let closestId: LoungeHotspotDef['id'] | null = null;
        let best = 62;
        for (const sp of LOUNGE_HOTSPOTS) {
          if (sp.id === 'window') continue;
          const d = Math.hypot(a.x - sp.walkX, a.y - sp.walkY);
          if (d < best) {
            best = d;
            closestId = sp.id;
          }
        }
        setNearbySpotId((prev) => (prev === closestId ? prev : closestId));
      }

      // 4. Render 2x HiDPI frame
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          renderK404LuxuryLounge(
            ctx,
            now,
            windowModeRef.current,
            characterRef.current,
            petConfigRef.current,
            a,
            activeDrinkRef.current,
            celebrateUntilRef.current
          );
        }
      }
      if (!paused) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const syncPauseState = () => {
      const nextPaused = document.hidden || pausedByOcclusion;
      if (nextPaused === paused) return;
      paused = nextPaused;
      if (paused) {
        keysRef.current.clear();
        touchMovePointersRef.current.clear();
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastTs = performance.now();
        if (!rafId) {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    };

    const onVisibilityChange = () => {
      syncPauseState();
    };

    const onVisibleDialogsChange = () => {
      pausedByOcclusion = isOccluded();
      syncPauseState();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    if (!paused) {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      paused = true;
      keysRef.current.clear();
      touchMovePointersRef.current.clear();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [open]);

  const handleFloorClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * LOUNGE_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOUNGE_H;

    const a = actorRef.current;
    // Pet patting check
    if (Math.hypot(x - a.petX, y - (a.petY - 12)) < 24) {
      soundEngine.playCatMeow();
      a.petHeartUntil = performance.now() + 2000;
      a.petState = 'happy';
      koiRef.current?.burst(x / LOUNGE_W, y / LOUNGE_H, '#f472b6', { count: 14, withPaw: true });
      pushToast(`${pet.name} 在丝绒地毯上开心地摇起了尾巴～`);
      return;
    }

    if (a.seated) {
      a.seated = null;
      setSeatedSpot(null);
    }
    pendingSpotRef.current = null;
    const path = computeWalkPath(a.x, a.y, x, y, LOUNGE_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
      const dest = path[path.length - 1];
      a.clickRipple = { x: dest.x, y: dest.y, until: performance.now() + 520 };
    }
  };

  if (!open) return null;

  const activeSceneIdx = Math.max(0, WINDOW_SCENES.findIndex((s) => s.id === windowMode));
  const activeSceneMeta = WINDOW_SCENES[activeSceneIdx] ?? WINDOW_SCENES[0];

  const startTouchMove = (pointerId: number, key: string) => {
    touchMovePointersRef.current.set(pointerId, key);
    pathQueueRef.current = [];
    pendingSpotRef.current = null;
    if (actorRef.current.seated) {
      actorRef.current.seated = null;
      setSeatedSpot(null);
    }
  };

  const endTouchMove = (pointerId: number) => {
    touchMovePointersRef.current.delete(pointerId);
  };

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-px-theme="lantern"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="K404 星穹豪华观景车厢"
      onPointerDown={(e) => {
        backdropPointerDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropPointerDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropPointerDownRef.current = false;
        if (shouldClose) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="px-modal game-no-select relative flex max-h-[96dvh] w-full max-w-4xl flex-col text-[var(--px-fg)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Koi Stardust Particle Overlay */}
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-50" />

        {/* Header Bar */}
        <div className="px-modal-head flex-nowrap gap-2 px-3.5 py-2 [@media(max-height:660px)]:px-3 [@media(max-height:660px)]:!py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#4a1013] shadow-[inset_0_2px_0_#c9473d,inset_0_-2px_0_#24090c]">
              <PixelUiIcon name="sparkle" size={16} />
            </span>
            <h2 className="truncate whitespace-nowrap text-xs font-black tracking-wide text-[var(--px-head-fg)] sm:text-sm">
              K404 星穹豪华观景车厢 · VIP 净化专列
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="px-plate text-xs tabular-nums">
              <PixelUiIcon name="honey" size={14} />
              <span>{coins}</span>
            </span>
            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={handleToggleLoungeMute}
              aria-pressed={!loungeMuted}
              aria-label={loungeMuted ? '开启留声机爵士配乐 (M)' : '静音留声机配乐 (M)'}
              title={loungeMuted ? '开启留声机爵士配乐 (M)' : '静音留声机配乐 (M)'}
              className="px-btn px-btn-icon shrink-0"
            >
              {loungeMuted ? <VolumeX className="h-4 w-4 text-amber-200" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="离开观景车厢"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body (Safe on 844x390 Mobile Landscape, 1280x610 & Desktop) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3.5 [@media(max-height:660px)]:p-2">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 [@media(max-height:660px)]:gap-2">
            {/* Left / Top: 640x360 Walkable Koi-Density Lounge Canvas + Interactive Hitboxes */}
            <div className="space-y-2 lg:col-span-7 [@media(max-height:660px)]:space-y-1.5">
              <div className="relative overflow-hidden border-2 border-[var(--px-ink)] bg-[#0c0718] shadow-[inset_0_0_0_2px_var(--px-frame-hi),3px_3px_0_rgba(10,6,4,0.55)]">
                <canvas
                  ref={canvasRef}
                  width={LOUNGE_W * 2}
                  height={LOUNGE_H * 2}
                  className="pixel-art block aspect-video w-full"
                  style={{ imageRendering: 'pixelated' }}
                />

                {/* 1:1 Interactive 640x360 Walkable Floor, Landmarks & Compact Tags */}
                <svg
                  viewBox="0 0 640 360"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full"
                >
                  {/* Walkable royal carpet & floor click-to-walk */}
                  <rect
                    x="0"
                    y="264"
                    width="640"
                    height="96"
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={handleFloorClick}
                  />

                  {/* Interactive In-Carriage Landmarks */}
                  {LOUNGE_HOTSPOTS.map((sp) => (
                    <rect
                      key={sp.id}
                      x={sp.x}
                      y={sp.y}
                      width={sp.w}
                      height={sp.h}
                      rx="5"
                      fill="transparent"
                      stroke={hoveredSpotId === sp.id ? '#fde047' : 'transparent'}
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredSpotId(sp.id)}
                      onMouseLeave={() => setHoveredSpotId((prev) => (prev === sp.id ? null : prev))}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleHotspotClick(sp);
                      }}
                    />
                  ))}

                  {/* Compact Floating Interaction Badges (Hovered or Nearby!) */}
                  {LOUNGE_HOTSPOTS.filter((sp) => sp.id === hoveredSpotId || sp.id === nearbySpotId).map((sp) => {
                    const isNear = sp.id === nearbySpotId;
                    const seatLabel =
                      (sp.id === 'sofa' || sp.id === 'chair') && seatedSpot === sp.id
                        ? `${sp.glyph} 点击起身`
                        : sp.id === 'sofa' || sp.id === 'chair'
                          ? `${sp.glyph} 坐下观景`
                          : `${sp.glyph} ${sp.label}`;
                    const text =
                      isNear && sp.id !== 'window' && !isTouchOrNarrow
                        ? `${seatLabel} [E]`
                        : seatLabel;
                    const fs = 5.4;
                    const boxW = Math.max(48, text.length * 5.8 + 12);
                    const boxH = 12.5;
                    const cx = Math.max(boxW / 2 + 8, Math.min(LOUNGE_W - boxW / 2 - 8, sp.tagX));
                    const ty = Math.max(8, Math.min(LOUNGE_H - boxH - 8, sp.tagY));
                    return (
                      <g
                        key={`ltag-${sp.id}`}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleHotspotClick(sp);
                        }}
                      >
                        <rect
                          x={cx - boxW / 2 + 0.8}
                          y={ty + 1.1}
                          width={boxW}
                          height={boxH}
                          rx="3"
                          fill="#05030a"
                          opacity="0.6"
                        />
                        <rect
                          x={cx - boxW / 2}
                          y={ty}
                          width={boxW}
                          height={boxH}
                          rx="3"
                          fill="#1a1033"
                          fillOpacity="0.94"
                          stroke="#fbbf24"
                          strokeWidth="1"
                        />
                        <polygon
                          points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.6}`}
                          fill="#fbbf24"
                        />
                        <text
                          x={cx}
                          y={ty + 8.6}
                          textAnchor="middle"
                          fontSize={fs}
                          fontWeight="800"
                          fill="#fef08a"
                          style={{ userSelect: 'none' }}
                        >
                          {text}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[#24090c]/92 px-2 py-0.5 text-[10px] font-black text-amber-200 tabular-nums">
                  <PixelUiIcon name={activeSceneMeta.icon} size={12} />
                  <span>
                    窗景 {activeSceneIdx + 1}/{WINDOW_SCENES.length} · {activeSceneMeta.label}
                  </span>
                </div>
                {loungeToast ? (
                  <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-center">
                    <div className="border-2 border-amber-300 bg-[#24090c]/95 px-2.5 py-1 text-[10px] font-black text-amber-100">
                      {loungeToast}
                    </div>
                  </div>
                ) : (
                  <div className="pointer-events-none absolute right-2 bottom-2 border-2 border-[var(--px-ink)] bg-[#24090c]/90 px-2 py-0.5 text-[10px] font-bold text-[#ffefd4]">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      {seatedSpot
                        ? '正在卡座赏星海 · 按 WASD 起身'
                        : 'WASD / 点击地毯自由漫步 · 点击沙发可坐下'}
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      {seatedSpot
                        ? '正在卡座赏星海 · 点击地毯起身'
                        : '点击地毯或方向键漫步 · 点击沙发可坐下'}
                    </span>
                  </div>
                )}
              </div>

              {/* Touch & Quick Walk Strip for Tablets / Phones + Desktop Hint */}
              <div className="px-card flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 [@media(max-height:660px)]:py-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors
                      }
                      startTouchMove(e.pointerId, 'a');
                    }}
                    onPointerUp={(e) => endTouchMove(e.pointerId)}
                    onPointerCancel={(e) => endTouchMove(e.pointerId)}
                    onLostPointerCapture={(e) => endTouchMove(e.pointerId)}
                    className="px-btn h-8 w-9 touch-none px-0 text-xs"
                    aria-label="向左走"
                  >
                    ◄
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors
                      }
                      startTouchMove(e.pointerId, 'w');
                    }}
                    onPointerUp={(e) => endTouchMove(e.pointerId)}
                    onPointerCancel={(e) => endTouchMove(e.pointerId)}
                    onLostPointerCapture={(e) => endTouchMove(e.pointerId)}
                    className="px-btn h-8 w-9 touch-none px-0 text-xs"
                    aria-label="向上走"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors
                      }
                      startTouchMove(e.pointerId, 's');
                    }}
                    onPointerUp={(e) => endTouchMove(e.pointerId)}
                    onPointerCancel={(e) => endTouchMove(e.pointerId)}
                    onLostPointerCapture={(e) => endTouchMove(e.pointerId)}
                    className="px-btn h-8 w-9 touch-none px-0 text-xs"
                    aria-label="向下走"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors
                      }
                      startTouchMove(e.pointerId, 'd');
                    }}
                    onPointerUp={(e) => endTouchMove(e.pointerId)}
                    onPointerCancel={(e) => endTouchMove(e.pointerId)}
                    onLostPointerCapture={(e) => endTouchMove(e.pointerId)}
                    className="px-btn h-8 w-9 touch-none px-0 text-xs"
                    aria-label="向右走"
                  >
                    ►
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const spot =
                        LOUNGE_HOTSPOTS.find((s) => s.id === nearbySpotId) ??
                        LOUNGE_HOTSPOTS.find((s) => s.id === 'sofa')!;
                      handleHotspotClick(spot);
                    }}
                    title="与附近地标互动 (E)"
                    className="px-btn px-btn-accent px-2.5 py-1 text-[11px]"
                  >
                    {nearbySpotId ? (
                      <>
                        <span>
                          互动：{LOUNGE_HOTSPOTS.find((s) => s.id === nearbySpotId)?.label}
                        </span>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [E]</span>
                      </>
                    ) : seatedSpot ? (
                      '起身散步'
                    ) : (
                      '坐沙发赏景'
                    )}
                  </button>
                </div>
              </div>

              {/* 观景窗景模式切换 */}
              <div className="px-card p-2.5 [@media(max-height:660px)]:p-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex shrink-0 items-center gap-1.5 text-xs font-black text-amber-200">
                    <PixelUiIcon name="music" size={14} />
                    <span>全景观景窗景模式</span>
                  </div>
                  <span className="truncate text-[10px] font-semibold text-[var(--px-muted)]">
                    {activeSceneMeta.desc}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WINDOW_SCENES.map((sc, idx) => {
                    const active = sc.id === windowMode;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => handleSceneChange(sc.id)}
                        data-active={active ? 'true' : undefined}
                        aria-pressed={active}
                        title={`切换窗景：${sc.label}（快捷键 ${idx + 1}）`}
                        className={`px-btn w-full py-1.5 text-xs ${active ? 'px-btn-accent' : ''}`}
                      >
                        <PixelUiIcon name={sc.icon} size={13} />
                        <span className="truncate">{sc.label}</span>
                        <span className="hidden text-[10px] opacity-70 tabular-nums md:inline [@media(pointer:coarse)]:hidden">
                          [{idx + 1}]
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right / Bottom: Starlight Bar + Express Travel */}
            <div className="flex flex-col justify-between gap-2.5 lg:col-span-5 [@media(max-height:660px)]:gap-2">
              {/* 星穹海盐特调吧台 */}
              <div className="px-card p-2.5 sm:p-3 [@media(max-height:660px)]:p-2">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5 text-xs font-black text-amber-200">
                    <PixelUiIcon name="honey" size={14} />
                    <span className="truncate">星穹海盐特调吧台</span>
                  </div>
                  <span className="px-badge shrink-0 text-[10px] tabular-nums">
                    {dailyRewardClaimed ? '免费无限续杯' : '每日首杯 +12 蜜罐币'}
                  </span>
                </div>

                <div className="mt-2 space-y-1.5 [@media(max-height:660px)]:mt-1.5">
                  {K404_DRINKS.map((drink) => {
                    const selected = activeDrink?.id === drink.id;
                    return (
                      <button
                        key={drink.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleOrderDrink(drink)}
                        className={`group flex w-full cursor-pointer items-center justify-between gap-2 border-2 p-2 text-left transition [@media(max-height:660px)]:p-1.5 ${
                          selected
                            ? 'border-amber-300 bg-[#521d23] shadow-[inset_0_2px_0_rgba(253,224,71,0.22)]'
                            : 'border-[var(--px-ink)] bg-[#290f13] hover:border-amber-300/80 hover:bg-[#42181e]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center border-2 [@media(max-height:660px)]:h-7 [@media(max-height:660px)]:w-7"
                            style={{
                              borderColor: `${drink.accent}cc`,
                              backgroundColor: `${drink.accent}28`,
                            }}
                          >
                            <PixelUiIcon name={drink.icon} size={16} />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-black text-[#ffefd4]">
                              {drink.name}
                            </div>
                            <div className="truncate text-[10px] font-semibold text-[#e6bfa8]">
                              {drink.tagline}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 border border-amber-400/70 bg-[#4a1013] px-2 py-0.5 text-[10px] font-black text-amber-200 group-hover:bg-amber-400 group-hover:text-[#361206]">
                          点单品尝
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Tasting Feedback Box */}
                {drinkBanner ? (
                  <div className="mt-2 border-2 border-amber-400/70 bg-[#240b0e] p-2 text-[11px] leading-relaxed [@media(max-height:660px)]:mt-1.5 [@media(max-height:660px)]:p-1.5">
                    <div className="flex items-center justify-between gap-1 font-black text-amber-200">
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <PixelUiIcon name={drinkBanner.drink.icon} size={13} />
                        <span className="truncate">已奉上「{drinkBanner.drink.name}」</span>
                      </span>
                      {drinkBanner.rewarded ? (
                        <span className="inline-flex shrink-0 items-center gap-1 border border-[var(--px-ink)] bg-amber-400 px-1.5 py-0.5 text-[10px] text-[#241004] tabular-nums">
                          <PixelUiIcon name="honey" size={11} />
                          <span>+{drinkBanner.coinsEarned} 蜜罐币</span>
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] text-[#f7c98e]">VIP 免费畅饮</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[#ffefd4]/95">{drinkBanner.drink.tasteNote}</p>
                  </div>
                ) : (
                  <div className="mt-2 border-2 border-[var(--px-ink)] bg-[#240b0e] px-2.5 py-2 text-[11px] font-semibold text-[#f0d0ba] [@media(max-height:660px)]:mt-1.5 [@media(max-height:660px)]:py-1.5">
                    净化后的 K404 列车不再有规则压迫，挑一杯星穹特调听着留声机小憩吧～
                  </div>
                )}
              </div>

              {/* 快捷发车按钮 */}
              <div className="px-card p-2.5 [@media(max-height:660px)]:p-2">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-amber-200">
                  <TrainFront className="h-3.5 w-3.5 text-amber-300" />
                  <span>K404 星穹专列 · 快捷直达</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onTravelTo && currentZone !== 'seaside' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        loungePlayerRef.current?.stop(0.2);
                        onTravelTo('seaside');
                      }}
                      className="px-btn flex-1 !bg-[#1d5e8a] !text-white"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>直达潮汐海滨镇</span>
                    </button>
                  )}
                  {onTravelTo && currentZone !== 'station' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        loungePlayerRef.current?.stop(0.2);
                        onTravelTo('station');
                      }}
                      className="px-btn px-btn-accent flex-1"
                    >
                      <PixelUiIcon name="map" size={13} />
                      <span>返回森林车站</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                    }}
                    className="px-btn"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>返回站台</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
