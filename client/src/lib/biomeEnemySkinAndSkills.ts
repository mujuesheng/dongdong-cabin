import { bevelRect, rect, shadeHex } from './pixelRenderer';
import type { ActiveEnemy, EnemyProjectile } from './dungeonEnemies';
import type { RoguelikeRoomDef } from './roguelikeDungeon';
import {
  getFloorDifficultyProfile,
  type BiomeAuraStyle,
  type BiomeBackProp,
  type BiomeEnemySpec,
  type BiomeHeadgear,
  type BiomeSignatureSkill,
  type BiomeWeaponProp,
} from './biomeEnemyTypes';

// ============================================================================
// High-Resolution Crisp Pixel-Art Biome Enemy Costume Renderer & 20-Skill Engine
// Pure Canvas 2D rect / bevelRect / paths · #0f172a outlines · ZERO shadowBlur
// ============================================================================

const OUTLINE = '#0f172a';
const WHITE = '#f8fafc';

function assertNever(_x: never): void {
  // Compile-time exhaustiveness guard
}

/** Stable lightweight hash from enemy id so particle/prop animations desync cleanly */
function enemySeed(en: ActiveEnemy): number {
  let h = 0;
  for (let i = 0; i < en.id.length; i++) {
    h = (h * 31 + en.id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 997);
}

/** Outlined pixel box helper with crisp #0f172a border */
function oRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  rect(ctx, rx - 1, ry - 1, rw + 2, rh + 2, outline);
  rect(ctx, rx, ry, rw, rh, fill);
}

/** 2-tone outlined pixel box with top highlight rim */
function hiRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  hi?: string,
  outline = OUTLINE
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  rect(ctx, rx - 1, ry - 1, rw + 2, rh + 2, outline);
  rect(ctx, rx, ry, rw, rh, fill);
  if (rh >= 2) {
    rect(ctx, rx, ry, rw, 1, hi ?? shadeHex(fill, 0.28));
  }
}

/** Crisp outlined pixel diamond centered at (cx, cy) */
function pixelDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  outline = OUTLINE
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const rad = Math.max(2, Math.round(r));
  ctx.beginPath();
  ctx.moveTo(x, y - rad);
  ctx.lineTo(x + rad, y);
  ctx.lineTo(x, y + rad);
  ctx.lineTo(x - rad, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

/** Crisp outlined pixel triangle */
function pixelTri(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  fill: string,
  outline = OUTLINE
): void {
  ctx.beginPath();
  ctx.moveTo(Math.round(x1), Math.round(y1));
  ctx.lineTo(Math.round(x2), Math.round(y2));
  ctx.lineTo(Math.round(x3), Math.round(y3));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** Crisp outlined pixel circle */
function pixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  outline = OUTLINE
): void {
  ctx.beginPath();
  ctx.arc(Math.round(cx), Math.round(cy), r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// ============================================================================
// 1A. BACK PROP RENDERER (ALL 25 BiomeBackProp VALUES)
// ============================================================================

function drawBackProp(
  ctx: CanvasRenderingContext2D,
  prop: BiomeBackProp,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number,
  seed: number
): void {
  if (prop === 'none') return;

  const { primary, secondary, accent, glow } = spec.skin;
  const cx = Math.round(en.x);
  const cy = Math.round(en.y - en.h * 0.52);
  const hw = Math.max(8, Math.round(en.w * 0.5));
  const hh = Math.max(8, Math.round(en.h * 0.5));
  const dir = en.facing; // +1 right, -1 left; back side is -dir
  const bx = cx - dir * (hw - 2);
  const t = now * 0.0045 + seed * 0.37;
  const sway = Math.round(Math.sin(t) * 2.2);
  const flap = Math.sin(now * 0.0085 + seed) * 3.5;

  switch (prop) {
    case 'leafCape': {
      const x0 = bx;
      const tipX = bx - dir * (10 + sway);
      pixelTri(ctx, x0, cy - 6, x0 - dir * 5, cy + 7, tipX, cy + 3, primary);
      pixelTri(ctx, x0, cy - 2, x0 - dir * 3, cy + 10, tipX - dir * 2, cy + 8, secondary);
      rect(ctx, Math.min(x0, tipX + dir * 2), cy + 1, Math.abs(tipX - x0) - 2, 1, accent);
      break;
    }

    case 'stoneWings': {
      for (const side of [-1, 1] as const) {
        const wx = cx + side * (hw + 1);
        const wy = cy - 4 + Math.round(flap * 0.45);
        pixelTri(ctx, wx, wy + 2, wx + side * 12, wy - 7, wx + side * 9, wy + 6, secondary);
        pixelTri(ctx, wx + side * 2, wy + 1, wx + side * 10, wy - 5, wx + side * 7, wy + 3, primary);
        rect(ctx, wx + side * 4, wy - 1, 2, 2, accent);
      }
      break;
    }

    case 'iceSpikes': {
      const spikes = [
        { ox: -hw - 2, oy: -4, dx: -7, dy: -8 },
        { ox: -hw, oy: 2, dx: -8, dy: -2 },
        { ox: hw + 2, oy: -4, dx: 7, dy: -8 },
        { ox: hw, oy: 2, dx: 8, dy: -2 },
      ];
      const pulse = Math.round(Math.sin(t * 1.4));
      for (const s of spikes) {
        pixelTri(
          ctx,
          cx + s.ox,
          cy + s.oy - 2,
          cx + s.ox,
          cy + s.oy + 3,
          cx + s.ox + s.dx,
          cy + s.oy + s.dy + pulse,
          primary
        );
        rect(ctx, cx + s.ox + Math.round(s.dx * 0.45), cy + s.oy + Math.round(s.dy * 0.45), 2, 2, WHITE);
      }
      break;
    }

    case 'sporeGlowSac': {
      const r = 6 + Math.sin(t * 1.6) * 1.2;
      const sx = bx - dir * 5;
      const sy = cy - 1;
      pixelDisc(ctx, sx, sy, r, primary);
      pixelDisc(ctx, sx - dir, sy - 1, r * 0.55, glow, secondary);
      rect(ctx, sx - 2, sy - 3, 2, 2, WHITE);
      rect(ctx, sx + 1, sy + 1, 2, 2, accent);
      break;
    }

    case 'swampReeds': {
      for (let i = -1; i <= 1; i++) {
        const rx = cx + i * 7 - dir * 3;
        const topX = rx + Math.round(Math.sin(t + i * 1.2) * 2.5);
        const topY = cy - hh - 4 - Math.abs(i) * 2;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(rx, cy + 6);
        ctx.lineTo(topX, topY);
        ctx.stroke();
        ctx.strokeStyle = i === 0 ? primary : secondary;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rx, cy + 6);
        ctx.lineTo(topX, topY);
        ctx.stroke();
        oRect(ctx, topX - 2, topY - 3, 4, 5, accent);
      }
      break;
    }

    case 'candyRibbon': {
      const rx = bx - dir * 3;
      // Bow loops + fluttering tails
      pixelTri(ctx, rx, cy - 2, rx - dir * 9, cy - 8 + sway, rx - dir * 8, cy + 1, primary);
      pixelTri(ctx, rx, cy - 1, rx - dir * 10, cy + 2, rx - dir * 7, cy + 10 + sway, accent);
      oRect(ctx, rx - 2, cy - 4, 4, 4, secondary);
      rect(ctx, rx - dir * 5, cy - 4, 2, 2, WHITE);
      break;
    }

    case 'sakuraBranches': {
      for (const side of [-1, 1] as const) {
        const sx = cx + side * (hw - 1);
        const ex = cx + side * (hw + 11);
        const ey = cy - 9 + Math.round(Math.sin(t + side) * 2);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(sx, cy + 2);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#5c3a21';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx, cy + 2);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        // Sakura blossoms
        oRect(ctx, ex - 2, ey - 2, 4, 4, primary);
        rect(ctx, ex - 1, ey - 1, 2, 2, WHITE);
        oRect(ctx, Math.round((sx + ex) * 0.5) - 1, Math.round((cy + ey) * 0.5) - 2, 3, 3, accent);
      }
      break;
    }

    case 'toyKeyGear': {
      const gx = bx - dir * 7;
      const gy = cy - 1;
      const ang = now * 0.005 + seed;
      ctx.save();
      try {
        ctx.translate(gx, gy);
        ctx.rotate(ang);
        // 4 gear teeth + hub
        oRect(ctx, -7, -2, 14, 4, accent);
        oRect(ctx, -2, -7, 4, 14, accent);
        pixelDisc(ctx, 0, 0, 5, primary);
        pixelDisc(ctx, 0, 0, 2, secondary);
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'royalCloak': {
      const capeW = 10 + sway;
      const x1 = bx;
      const x2 = bx - dir * capeW;
      pixelTri(ctx, x1, cy - 8, x1, cy + 8, x2, cy + 10, primary);
      pixelTri(ctx, x1, cy - 6, x2, cy + 10, x2 - dir * 3, cy + 2, secondary);
      // Gold trim & fur collar
      rect(ctx, Math.min(x1, x2), cy + 8, Math.abs(x2 - x1), 2, accent);
      hiRect(ctx, x1 - 3, cy - 9, 6, 3, WHITE);
      break;
    }

    case 'crystalClusters': {
      const shards = [
        { ox: -hw - 1, oy: 1, dx: -8, dy: -9, col: primary },
        { ox: -hw + 2, oy: -4, dx: -4, dy: -11, col: accent },
        { ox: hw + 1, oy: 1, dx: 8, dy: -9, col: primary },
        { ox: hw - 2, oy: -4, dx: 4, dy: -11, col: glow },
      ];
      for (const s of shards) {
        pixelTri(
          ctx,
          cx + s.ox - 2,
          cy + s.oy,
          cx + s.ox + 2,
          cy + s.oy + 2,
          cx + s.ox + s.dx,
          cy + s.oy + s.dy,
          s.col
        );
        rect(ctx, cx + s.ox + Math.round(s.dx * 0.55), cy + s.oy + Math.round(s.dy * 0.55), 1, 2, WHITE);
      }
      break;
    }

    case 'schoolBackpack': {
      const px = dir === 1 ? bx - 9 : bx + 1;
      const py = cy - 6 + Math.round(Math.sin(t * 2) * 0.8);
      bevelRect(ctx, px, py, 9, 13, primary, OUTLINE);
      rect(ctx, px + 2, py + 2, 5, 3, secondary);
      rect(ctx, px + 2, py + 7, 5, 4, accent);
      rect(ctx, px + 3, py + 6, 3, 1, WHITE);
      break;
    }

    case 'officeCape': {
      // Flowing necktie / blazer coattail cape
      const x0 = bx;
      const tailX = bx - dir * (11 + sway);
      pixelTri(ctx, x0, cy - 6, x0 - dir * 3, cy + 9, tailX, cy + 7, secondary);
      pixelTri(ctx, x0, cy - 4, x0 - dir * 2, cy + 4, tailX + dir * 2, cy + 3, primary);
      rect(ctx, tailX - (dir === 1 ? 0 : 2), cy + 5, 3, 2, accent);
      break;
    }

    case 'ironChains': {
      for (let i = 0; i < 4; i++) {
        const lx = bx - dir * (3 + i * 3) + Math.round(Math.sin(t + i * 0.9) * 1.8);
        const ly = cy - 4 + i * 4;
        oRect(ctx, lx - 2, ly - 1, 4, 3, i % 2 === 0 ? primary : secondary);
        rect(ctx, lx - 1, ly, 2, 1, accent);
      }
      // Heavy shackle cuff at chain end
      const ex = bx - dir * 13 + Math.round(Math.sin(t + 3) * 2);
      oRect(ctx, ex - 2, cy + 9, 5, 4, secondary);
      break;
    }

    case 'goldenScarab': {
      const wingSpread = 7 + Math.round(Math.abs(flap) * 0.9);
      for (const side of [-1, 1] as const) {
        pixelTri(
          ctx,
          cx + side * 3,
          cy - 3,
          cx + side * (hw + wingSpread),
          cy - 9,
          cx + side * (hw + wingSpread - 3),
          cy + 4,
          accent
        );
        rect(ctx, cx + side * (hw + 2), cy - 4, 4, 2, glow);
      }
      pixelDisc(ctx, cx, cy - 2, 4, primary);
      rect(ctx, cx - 1, cy - 3, 2, 2, WHITE);
      break;
    }

    case 'steamPipes': {
      for (const side of [-1, 1] as const) {
        const px = cx + side * (hw - 1) - (side === 1 ? 0 : 4);
        hiRect(ctx, px, cy - hh - 4, 4, 12, secondary, accent);
        oRect(ctx, px - 1, cy - hh - 6, 6, 3, primary);
        // Animated steam puff
        const puffPhase = ((now * 0.002 + seed * 0.1 + (side === 1 ? 0.5 : 0)) % 1);
        const py = Math.round(cy - hh - 8 - puffPhase * 9);
        const pr = Math.max(1, Math.round(3 - puffPhase * 2));
        ctx.save();
        try {
          ctx.globalAlpha = 0.7 * (1 - puffPhase);
          rect(ctx, px + 1 - pr, py, pr * 2, pr * 2, WHITE);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'orbitPages': {
      for (let i = 0; i < 3; i++) {
        const ang = now * 0.0032 + seed + (i * Math.PI * 2) / 3;
        const ox = Math.round(cx + Math.cos(ang) * (hw + 8));
        const oy = Math.round(cy - 3 + Math.sin(ang) * 7);
        hiRect(ctx, ox - 3, oy - 4, 6, 7, '#fef3c7', WHITE);
        rect(ctx, ox - 2, oy - 2, 4, 1, primary);
        rect(ctx, ox - 2, oy, 3, 1, accent);
      }
      break;
    }

    case 'lavaMantle': {
      const flick = Math.floor(now / 90) % 2;
      for (let i = -2; i <= 2; i++) {
        const mx = cx + i * 5;
        const mh = 8 + ((Math.abs(i) + flick) % 2) * 4;
        pixelTri(ctx, mx - 3, cy + 4, mx + 3, cy + 4, mx, cy - hh - mh * 0.3, primary);
        rect(ctx, mx - 1, cy - hh * 0.5 - flick * 2, 2, 4, glow);
      }
      break;
    }

    case 'alienTendrils': {
      for (let i = -1; i <= 1; i++) {
        const side = i === 0 ? -dir : i;
        const baseY = cy - 4 + i * 4;
        const midX = cx + side * (hw + 6);
        const midY = baseY + Math.round(Math.sin(t * 1.8 + i * 1.7) * 4);
        const tipX = cx + side * (hw + 12);
        const tipY = baseY - 3 + Math.round(Math.cos(t * 1.8 + i) * 4);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx + side * (hw - 2), baseY);
        ctx.quadraticCurveTo(midX, midY, tipX, tipY);
        ctx.stroke();
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + side * (hw - 2), baseY);
        ctx.quadraticCurveTo(midX, midY, tipX, tipY);
        ctx.stroke();
        oRect(ctx, tipX - 1, tipY - 1, 3, 3, glow);
      }
      break;
    }

    case 'cyberWings': {
      const f = Math.round(flap * 0.7);
      for (const side of [-1, 1] as const) {
        const sx = cx + side * hw;
        // Upper holo fin
        pixelTri(ctx, sx, cy - 4, sx + side * 14, cy - 11 + f, sx + side * 10, cy - 2, glow);
        // Lower holo fin
        pixelTri(ctx, sx, cy + 1, sx + side * 11, cy + 4 - f, sx + side * 6, cy + 7, accent);
        rect(ctx, sx + side * 5, cy - 6 + Math.round(f * 0.5), 3, 1, WHITE);
      }
      break;
    }

    case 'kelpFins': {
      for (const side of [-1, 1] as const) {
        const fx = cx + side * hw;
        const wv = Math.round(Math.sin(t * 1.5 + side) * 2.5);
        pixelTri(ctx, fx, cy - 5, fx + side * 11, cy - 8 + wv, fx + side * 8, cy + 4, primary);
        pixelTri(ctx, fx, cy + 1, fx + side * 9, cy + 6 - wv, fx + side * 5, cy + 9, secondary);
        rect(ctx, fx + side * 4, cy - 3, 2, 4, glow);
      }
      break;
    }

    case 'zodiacRing': {
      const r = Math.max(hw, hh) + 7;
      ctx.save();
      try {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      for (let i = 0; i < 6; i++) {
        const a = now * 0.0022 + seed + (i * Math.PI) / 3;
        const sx = Math.round(cx + Math.cos(a) * r);
        const sy = Math.round(cy + Math.sin(a) * r);
        oRect(ctx, sx - 1, sy - 1, 3, 3, i % 2 === 0 ? glow : WHITE);
      }
      break;
    }

    case 'soulLanterns': {
      for (const side of [-1, 1] as const) {
        const lx = cx + side * (hw + 7);
        const ly = cy - 4 + Math.round(Math.sin(t * 1.4 + side * 1.8) * 3.5);
        oRect(ctx, lx - 3, ly - 4, 6, 8, secondary);
        rect(ctx, lx - 2, ly - 2, 4, 4, glow);
        rect(ctx, lx - 1, ly - 1, 2, 2, WHITE);
        rect(ctx, lx - 1, ly - 6, 2, 2, accent);
      }
      break;
    }

    case 'silkRibbons': {
      for (const side of [-1, 1] as const) {
        const rx = cx + side * (hw + 2);
        const w1 = Math.round(Math.sin(t * 1.6 + side) * 4);
        const w2 = Math.round(Math.cos(t * 1.6 + side) * 4);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rx, cy - 6);
        ctx.bezierCurveTo(rx + side * 10, cy - 12 + w1, rx + side * 13, cy + 4 + w2, rx + side * 6, cy + 11);
        ctx.stroke();
        ctx.strokeStyle = side === 1 ? primary : accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx, cy - 6);
        ctx.bezierCurveTo(rx + side * 10, cy - 12 + w1, rx + side * 13, cy + 4 + w2, rx + side * 6, cy + 11);
        ctx.stroke();
      }
      break;
    }

    case 'glitchTrail': {
      const jitter = Math.floor(now / 75) % 3;
      for (let i = 1; i <= 3; i++) {
        const gx = bx - dir * (i * 5 + jitter);
        const gy = cy - 6 + ((i * 5 + jitter * 3) % 10);
        const col = i === 1 ? '#22d3ee' : i === 2 ? '#f43f5e' : glow;
        ctx.save();
        try {
          ctx.globalAlpha = 0.72 - i * 0.16;
          rect(ctx, gx - 3, gy, 7, 3, col);
          rect(ctx, gx - 1, gy + 4, 4, 2, accent);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    default:
      assertNever(prop);
  }
}

// ============================================================================
// 1B. AMBIENT AURA PARTICLE RENDERER (ALL 25 BiomeAuraStyle VALUES)
// ============================================================================

function drawBiomeAura(
  ctx: CanvasRenderingContext2D,
  aura: BiomeAuraStyle,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number,
  seed: number
): void {
  if (aura === 'none') return;

  const { primary, secondary, accent, glow } = spec.skin;
  const cx = Math.round(en.x);
  const cy = Math.round(en.y - en.h * 0.5);
  const rx = Math.max(12, en.w * 0.65 + 4);
  const ry = Math.max(12, en.h * 0.58 + 4);

  switch (aura) {
    case 'leaves': {
      for (let i = 0; i < 4; i++) {
        const a = now * 0.0024 + seed + i * 1.57;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a * 1.3) * ry * 0.8);
        oRect(ctx, px - 1, py - 1, 3, 2, i % 2 === 0 ? primary : accent);
      }
      break;
    }

    case 'goldDust': {
      for (let i = 0; i < 5; i++) {
        const p = ((now * 0.0014 + seed * 0.07 + i * 0.2) % 1);
        const px = Math.round(cx + Math.sin(now * 0.004 + i * 1.7 + seed) * rx * 0.85);
        const py = Math.round(en.y - 2 - p * (en.h + 14));
        rect(ctx, px, py, 2, 2, i % 2 === 0 ? '#fde047' : accent);
      }
      break;
    }

    case 'snowflakes': {
      for (let i = 0; i < 4; i++) {
        const p = ((now * 0.0011 + seed * 0.09 + i * 0.25) % 1);
        const px = Math.round(cx + Math.sin(now * 0.003 + i * 2.1) * rx);
        const py = Math.round(en.y - en.h - 10 + p * (en.h + 14));
        rect(ctx, px - 1, py, 3, 1, WHITE);
        rect(ctx, px, py - 1, 1, 3, glow);
      }
      break;
    }

    case 'spores': {
      for (let i = 0; i < 4; i++) {
        const a = now * 0.002 + seed + i * 1.6;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a * 0.8) * ry - 2);
        pixelDisc(ctx, px, py, 2, i % 2 === 0 ? glow : accent);
      }
      break;
    }

    case 'bubbles': {
      for (let i = 0; i < 4; i++) {
        const p = ((now * 0.0016 + seed * 0.11 + i * 0.25) % 1);
        const px = Math.round(cx + Math.sin(now * 0.005 + i * 1.9) * rx * 0.8);
        const py = Math.round(en.y - 3 - p * (en.h + 12));
        oRect(ctx, px - 1, py - 1, 3, 3, glow, primary);
        rect(ctx, px - 1, py - 1, 1, 1, WHITE);
      }
      break;
    }

    case 'sprinkles': {
      const cols = ['#f472b6', '#fde047', '#38bdf8', '#4ade80'];
      for (let i = 0; i < 4; i++) {
        const a = now * 0.0028 + seed + i * 1.57;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a) * ry * 0.75);
        oRect(ctx, px - 1, py, 3, 1, cols[i % cols.length]);
      }
      break;
    }

    case 'petals': {
      for (let i = 0; i < 4; i++) {
        const p = ((now * 0.0013 + seed * 0.13 + i * 0.25) % 1);
        const px = Math.round(cx + Math.cos(now * 0.0035 + i * 1.8) * rx);
        const py = Math.round(en.y - en.h - 8 + p * (en.h + 12));
        oRect(ctx, px - 1, py - 1, 3, 2, i % 2 === 0 ? '#fbcfe8' : primary);
      }
      break;
    }

    case 'confetti': {
      const cols = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ec4899'];
      for (let i = 0; i < 5; i++) {
        const p = ((now * 0.0017 + seed * 0.05 + i * 0.2) % 1);
        const px = Math.round(cx + Math.sin(now * 0.006 + i * 1.5) * rx);
        const py = Math.round(en.y - en.h - 10 + p * (en.h + 14));
        rect(ctx, px, py, 2, 2, cols[(i + Math.floor(now / 220)) % cols.length]);
      }
      break;
    }

    case 'embers': {
      for (let i = 0; i < 5; i++) {
        const p = ((now * 0.0022 + seed * 0.08 + i * 0.2) % 1);
        const px = Math.round(cx + Math.sin(now * 0.007 + i * 2.3) * rx * 0.8);
        const py = Math.round(en.y - 2 - p * (en.h + 14));
        rect(ctx, px, py, 2, 2, p < 0.5 ? '#fde047' : '#f97316');
      }
      break;
    }

    case 'prisms': {
      const cols = ['#f472b6', '#38bdf8', '#c084fc', '#fde047'];
      for (let i = 0; i < 4; i++) {
        const a = now * 0.003 + seed + i * 1.57;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a) * ry * 0.7);
        pixelDiamond(ctx, px, py, 2.5, cols[i % cols.length]);
      }
      break;
    }

    case 'chalkDust': {
      ctx.save();
      try {
        for (let i = 0; i < 5; i++) {
          const p = ((now * 0.0015 + seed * 0.12 + i * 0.2) % 1);
          const px = Math.round(cx + Math.cos(now * 0.003 + i * 2.1) * rx * 0.9);
          const py = Math.round(en.y - 4 - p * (en.h + 8));
          ctx.globalAlpha = 0.75 * (1 - p);
          rect(ctx, px, py, 2, 2, i % 2 === 0 ? WHITE : '#cbd5e1');
        }
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'coffeeSteam': {
      ctx.save();
      try {
        for (let i = 0; i < 3; i++) {
          const p = ((now * 0.0015 + seed * 0.09 + i * 0.33) % 1);
          const px = Math.round(cx + (i - 1) * 6 + Math.sin(p * 6 + i) * 2.5);
          const py = Math.round(en.y - en.h - 4 - p * 16);
          ctx.globalAlpha = 0.68 * (1 - p);
          rect(ctx, px - 1, py, 3, 2, '#f1f5f9');
        }
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'sparks': {
      const tick = Math.floor(now / 80);
      for (let i = 0; i < 4; i++) {
        const a = (tick * 0.9 + seed + i * 1.57) % (Math.PI * 2);
        const px = Math.round(cx + Math.cos(a) * (rx - 1));
        const py = Math.round(cy + Math.sin(a) * (ry - 2));
        rect(ctx, px - 1, py, 3, 1, '#fde047');
        rect(ctx, px, py - 1, 1, 3, accent);
      }
      break;
    }

    case 'sandSwirl': {
      for (let i = 0; i < 5; i++) {
        const a = now * 0.0045 + seed + i * 1.25;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a) * 5 + (i - 2) * 3);
        rect(ctx, px, py, 3, 1, i % 2 === 0 ? '#fde68a' : '#d97706');
      }
      break;
    }

    case 'steamPuff': {
      ctx.save();
      try {
        for (let i = 0; i < 4; i++) {
          const p = ((now * 0.0018 + seed * 0.1 + i * 0.25) % 1);
          const px = Math.round(cx + Math.sin(i * 2.3 + p * 3) * rx * 0.7);
          const py = Math.round(en.y - en.h * 0.5 - p * 18);
          ctx.globalAlpha = 0.65 * (1 - p);
          rect(ctx, px - 2, py - 1, 4, 3, '#e2e8f0');
        }
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'runes': {
      for (let i = 0; i < 3; i++) {
        const a = now * 0.0022 + seed + i * 2.09;
        const px = Math.round(cx + Math.cos(a) * (rx + 1));
        const py = Math.round(cy + Math.sin(a) * (ry * 0.65));
        // Tiny glowing pixel rune glyph
        rect(ctx, px - 1, py - 2, 3, 5, OUTLINE);
        rect(ctx, px, py - 2, 1, 5, glow);
        rect(ctx, px - 1, py - 1, 3, 1, accent);
        rect(ctx, px - 1, py + 1, 2, 1, WHITE);
      }
      break;
    }

    case 'lavaSparks': {
      for (let i = 0; i < 5; i++) {
        const p = ((now * 0.0025 + seed * 0.14 + i * 0.2) % 1);
        const px = Math.round(cx + Math.sin(now * 0.008 + i * 1.9) * rx);
        const py = Math.round(en.y - 2 - p * (en.h + 16));
        oRect(ctx, px, py, 2, 2, p < 0.4 ? '#fef08a' : '#ef4444');
      }
      break;
    }

    case 'plasmaRings': {
      const p = ((now * 0.0018 + seed * 0.1) % 1);
      ctx.save();
      try {
        ctx.globalAlpha = 0.72 * (1 - p);
        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * (0.65 + p * 0.55), ry * (0.35 + p * 0.35), 0, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'neonGlitch': {
      const phase = Math.floor(now / 90);
      for (let i = 0; i < 3; i++) {
        const gy = Math.round(cy - ry * 0.7 + ((phase * 7 + i * 11 + seed) % Math.max(10, Math.round(en.h))));
        const gx = Math.round(cx - rx + ((phase * 13 + i * 17) % 10));
        const gw = 6 + ((i + phase) % 4) * 2;
        rect(ctx, gx, gy, gw, 2, i % 2 === 0 ? '#22d3ee' : '#f43f5e');
      }
      break;
    }

    case 'waterDrops': {
      for (let i = 0; i < 4; i++) {
        const p = ((now * 0.002 + seed * 0.11 + i * 0.25) % 1);
        const px = Math.round(cx + Math.sin(i * 2.1 + seed) * rx * 0.85);
        const py = Math.round(en.y - en.h - 4 + p * (en.h + 8));
        rect(ctx, px, py - 1, 1, 1, WHITE);
        oRect(ctx, px, py, 2, 3, '#38bdf8', '#0284c7');
      }
      break;
    }

    case 'starlight': {
      for (let i = 0; i < 4; i++) {
        const a = now * 0.0025 + seed + i * 1.57;
        const px = Math.round(cx + Math.cos(a) * (rx + 1));
        const py = Math.round(cy + Math.sin(a) * (ry * 0.8));
        const tw = Math.floor(now / 160 + i) % 2;
        rect(ctx, px - 1 - tw, py, 3 + tw * 2, 1, '#fef08a');
        rect(ctx, px, py - 1 - tw, 1, 3 + tw * 2, WHITE);
      }
      break;
    }

    case 'soulWisps': {
      for (let i = 0; i < 3; i++) {
        const a = now * 0.0028 + seed + i * 2.09;
        const px = Math.round(cx + Math.cos(a) * rx);
        const py = Math.round(cy + Math.sin(a * 1.4) * (ry * 0.75));
        pixelDisc(ctx, px, py, 2.5, glow, secondary);
        rect(ctx, px - 1, py - 3, 2, 2, WHITE);
      }
      break;
    }

    case 'holyGlow': {
      const pulse = 0.45 + 0.35 * Math.sin(now * 0.006 + seed);
      ctx.save();
      try {
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      for (let i = 0; i < 3; i++) {
        const p = ((now * 0.0014 + i * 0.33 + seed * 0.07) % 1);
        const px = Math.round(cx + (i - 1) * (rx * 0.55));
        const py = Math.round(en.y - 3 - p * (en.h + 12));
        rect(ctx, px - 1, py, 3, 1, '#fef08a');
        rect(ctx, px, py - 1, 1, 3, WHITE);
      }
      break;
    }

    case 'binaryBits': {
      const tick = Math.floor(now / 180);
      for (let i = 0; i < 4; i++) {
        const p = ((now * 0.0018 + seed * 0.1 + i * 0.25) % 1);
        const px = Math.round(cx + Math.sin(i * 1.9 + seed) * rx);
        const py = Math.round(en.y - 2 - p * (en.h + 14));
        const bit = (tick + i + seed) % 2;
        if (bit === 0) {
          // Tiny crisp pixel '0'
          rect(ctx, px - 1, py - 2, 3, 4, '#22c55e');
          rect(ctx, px, py - 1, 1, 2, OUTLINE);
        } else {
          // Tiny crisp pixel '1'
          rect(ctx, px, py - 2, 1, 4, '#4ade80');
          rect(ctx, px - 1, py - 1, 1, 1, '#bbf7d0');
        }
      }
      break;
    }

    default:
      assertNever(aura);
  }
}

// ============================================================================
// EXPORT 1: BACK LAYER RENDERER
// ============================================================================

export function drawBiomeEnemyBackLayer(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number
): void {
  const seed = enemySeed(en);
  drawBiomeAura(ctx, spec.skin.aura, en, spec, now, seed);
  drawBackProp(ctx, spec.skin.backProp, en, spec, now, seed);
}

// ============================================================================
// 2A. BIOME COSTUME SASH / CHEST CREST / PAULDRON TRIM
// ============================================================================

function drawBiomeCostumeOverlay(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number
): void {
  const { primary, secondary, accent, glow } = spec.skin;
  const cx = Math.round(en.x);
  const bodyTop = Math.round(en.y - en.h * 0.68);
  const bodyMid = Math.round(en.y - en.h * 0.44);
  const torsoW = Math.max(10, Math.round(en.w * 0.66));
  const halfT = Math.round(torsoW * 0.5);
  const pulse = Math.sin(now * 0.008 + en.x * 0.04) > 0.35;

  // Shoulder pauldrons (crisp beveled biome armor pads)
  bevelRect(ctx, cx - halfT - 3, bodyTop, 5, 4, secondary, OUTLINE);
  bevelRect(ctx, cx + halfT - 2, bodyTop, 5, 4, secondary, OUTLINE);
  rect(ctx, cx - halfT - 2, bodyTop + 1, 2, 1, accent);
  rect(ctx, cx + halfT, bodyTop + 1, 2, 1, accent);

  // Diagonal biome sash across torso
  const sashStart = en.facing === 1 ? -halfT + 1 : halfT - 3;
  const sashStep = en.facing === 1 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const sx = cx + sashStart + sashStep * Math.round((i * (torsoW - 4)) / 3);
    const sy = bodyTop + 2 + i * 2;
    oRect(ctx, sx, sy, 3, 2, i % 2 === 0 ? primary : secondary);
  }

  // Waist belt + central glowing biome crest emblem
  oRect(ctx, cx - halfT, bodyMid + 3, torsoW, 3, secondary);
  oRect(ctx, cx - 2, bodyMid + 2, 4, 4, accent);
  rect(ctx, cx - 1, bodyMid + 3, 2, 2, pulse ? WHITE : glow);
}

// ============================================================================
// 2B. HEADGEAR RENDERER (ALL 58 BiomeHeadgear VALUES)
// ============================================================================

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  gear: BiomeHeadgear,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number,
  seed: number
): void {
  const { primary, secondary, accent, glow } = spec.skin;
  const cx = Math.round(en.x);
  const topY = Math.round(en.y - en.h);
  const dir = en.facing;
  const bob = Math.round(Math.sin(now * 0.006 + seed) * 1);

  switch (gear) {
    // --- STAGE 1 ---
    case 'leafCrown': {
      hiRect(ctx, cx - 7, topY - 3, 14, 3, secondary, primary);
      pixelTri(ctx, cx - 6, topY - 3, cx - 9, topY - 9, cx - 2, topY - 4, primary);
      pixelTri(ctx, cx - 2, topY - 3, cx, topY - 10, cx + 2, topY - 3, accent);
      pixelTri(ctx, cx + 2, topY - 4, cx + 9, topY - 9, cx + 6, topY - 3, primary);
      rect(ctx, cx - 1, topY - 3, 2, 2, glow);
      break;
    }

    case 'mushroomCap': {
      hiRect(ctx, cx - 9, topY - 6, 18, 6, primary, shadeHex(primary, 0.25));
      hiRect(ctx, cx - 6, topY - 9, 12, 4, primary, shadeHex(primary, 0.3));
      rect(ctx, cx - 7, topY - 1, 14, 2, '#fef3c7');
      rect(ctx, cx - 5, topY - 6, 3, 2, WHITE);
      rect(ctx, cx + 2, topY - 7, 3, 2, WHITE);
      rect(ctx, cx - 1, topY - 4, 2, 2, accent);
      break;
    }

    case 'antlerCrest': {
      for (const side of [-1, 1] as const) {
        const bx = cx + side * 4;
        hiRect(ctx, bx - 1, topY - 7, 2, 7, '#a16207', '#eab308');
        hiRect(ctx, bx + side * 2 - 1, topY - 10, 2, 5, '#854d0e', '#facc15');
        hiRect(ctx, bx + side * 4 - 1, topY - 7, 2, 3, '#a16207', '#fde047');
      }
      oRect(ctx, cx - 3, topY - 3, 6, 3, primary);
      rect(ctx, cx - 1, topY - 2, 2, 2, glow);
      break;
    }

    case 'vineHood': {
      hiRect(ctx, cx - 8, topY - 5, 16, 6, secondary, primary);
      pixelTri(ctx, cx - 7, topY - 5, cx, topY - 11, cx + 7, topY - 5, primary);
      rect(ctx, cx - 5, topY - 4, 10, 1, accent);
      oRect(ctx, cx + dir * 5, topY - 3, 3, 3, glow);
      break;
    }

    case 'sunHeaddress': {
      // Sunburst rays behind gold band
      for (let i = -2; i <= 2; i++) {
        const rx = cx + i * 4;
        const ry = topY - 10 + Math.abs(i) * 2;
        pixelTri(ctx, rx - 2, topY - 3, rx + 2, topY - 3, rx, ry, i % 2 === 0 ? accent : primary);
      }
      hiRect(ctx, cx - 7, topY - 4, 14, 4, '#f59e0b', '#fef08a');
      rect(ctx, cx - 1, topY - 3, 2, 2, glow);
      break;
    }

    case 'jadeMask': {
      hiRect(ctx, cx - 6, topY - 4, 12, 7, '#10b981', '#6ee7b7');
      rect(ctx, cx - 4, topY - 1, 3, 2, OUTLINE);
      rect(ctx, cx + 1, topY - 1, 3, 2, OUTLINE);
      rect(ctx, cx - 3, topY - 1, 1, 1, glow);
      rect(ctx, cx + 2, topY - 1, 1, 1, glow);
      oRect(ctx, cx - 2, topY - 7, 4, 3, accent);
      break;
    }

    case 'templePlume': {
      hiRect(ctx, cx - 7, topY - 4, 14, 4, secondary, accent);
      pixelTri(ctx, cx - 3, topY - 4, cx - 8, topY - 11, cx - 1, topY - 9, primary);
      pixelTri(ctx, cx, topY - 4, cx, topY - 13, cx + 3, topY - 8, glow);
      pixelTri(ctx, cx + 3, topY - 4, cx + 8, topY - 11, cx + 1, topY - 9, accent);
      break;
    }

    case 'furHood': {
      hiRect(ctx, cx - 8, topY - 6, 16, 7, primary, secondary);
      // Fluffy white fur trim
      hiRect(ctx, cx - 9, topY - 2, 18, 3, '#e2e8f0', WHITE);
      oRect(ctx, cx - 6, topY - 9, 4, 3, primary);
      oRect(ctx, cx + 2, topY - 9, 4, 3, primary);
      break;
    }

    case 'iceCrown': {
      hiRect(ctx, cx - 7, topY - 3, 14, 3, '#0ea5e9', '#bae6fd');
      pixelTri(ctx, cx - 7, topY - 3, cx - 5, topY - 9, cx - 2, topY - 3, '#38bdf8');
      pixelTri(ctx, cx - 3, topY - 3, cx, topY - 12, cx + 3, topY - 3, '#e0f2fe');
      pixelTri(ctx, cx + 2, topY - 3, cx + 5, topY - 9, cx + 7, topY - 3, '#38bdf8');
      rect(ctx, cx - 1, topY - 6, 2, 2, WHITE);
      break;
    }

    case 'frostHorns': {
      for (const side of [-1, 1] as const) {
        pixelTri(ctx, cx + side * 4, topY - 1, cx + side * 8, topY - 2, cx + side * 10, topY - 11, '#38bdf8');
        rect(ctx, cx + side * 7, topY - 7, 2, 3, WHITE);
      }
      hiRect(ctx, cx - 5, topY - 3, 10, 3, secondary, glow);
      break;
    }

    case 'sporeCap': {
      hiRect(ctx, cx - 10, topY - 5, 20, 5, primary, glow);
      hiRect(ctx, cx - 6, topY - 9, 12, 4, secondary, primary);
      oRect(ctx, cx - 6, topY - 5, 3, 2, glow);
      oRect(ctx, cx + 2, topY - 7, 3, 2, accent);
      rect(ctx, cx - 1, topY - 4, 2, 2, WHITE);
      break;
    }

    case 'biolumAntenna': {
      for (const side of [-1, 1] as const) {
        const ax = cx + side * 6 + Math.round(Math.sin(now * 0.008 + side) * 1.5);
        const ay = topY - 10;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + side * 3, topY);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        ctx.strokeStyle = secondary;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + side * 3, topY);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        pixelDisc(ctx, ax, ay, 3, glow);
        rect(ctx, ax - 1, ay - 1, 1, 1, WHITE);
      }
      break;
    }

    case 'lilyPadHat': {
      hiRect(ctx, cx - 10, topY - 3, 20, 4, '#22c55e', '#86efac');
      rect(ctx, cx + dir * 4, topY - 3, 3, 2, OUTLINE); // notch
      // Pink lotus flower on top
      pixelTri(ctx, cx - 4, topY - 3, cx, topY - 9, cx + 4, topY - 3, '#f472b6');
      rect(ctx, cx - 1, topY - 6, 2, 2, '#fde047');
      break;
    }

    case 'boneMask': {
      hiRect(ctx, cx - 7, topY - 5, 14, 7, '#f1f5f9', WHITE);
      rect(ctx, cx - 4, topY - 2, 3, 3, OUTLINE);
      rect(ctx, cx + 1, topY - 2, 3, 3, OUTLINE);
      rect(ctx, cx - 3, topY - 1, 1, 1, glow);
      rect(ctx, cx + 2, topY - 1, 1, 1, glow);
      pixelTri(ctx, cx - 6, topY - 5, cx - 9, topY - 10, cx - 3, topY - 5, '#e2e8f0');
      pixelTri(ctx, cx + 6, topY - 5, cx + 9, topY - 10, cx + 3, topY - 5, '#e2e8f0');
      break;
    }

    case 'frostingSwirl': {
      hiRect(ctx, cx - 8, topY - 4, 16, 4, '#fdf2f8', WHITE);
      hiRect(ctx, cx - 6, topY - 7, 12, 3, '#fbcfe8', WHITE);
      hiRect(ctx, cx - 3, topY - 10, 6, 3, '#fdf2f8', WHITE);
      // Red cherry on top
      pixelDisc(ctx, cx, topY - 11, 2.5, '#ef4444');
      rect(ctx, cx - 1, topY - 12, 1, 1, WHITE);
      break;
    }

    case 'lollipopCrown': {
      hiRect(ctx, cx - 7, topY - 3, 14, 3, accent, '#fef08a');
      for (const ox of [-5, 0, 5]) {
        rect(ctx, cx + ox, topY - 7, 1, 4, WHITE);
        pixelDisc(ctx, cx + ox, topY - 9 + Math.abs(ox) * 0.25, 2.8, ox === 0 ? primary : secondary);
        rect(ctx, cx + ox - 1, topY - 10 + Math.abs(ox) * 0.25, 2, 1, WHITE);
      }
      break;
    }

    case 'waferHat': {
      hiRect(ctx, cx - 9, topY - 2, 18, 3, '#d97706', '#fde68a');
      hiRect(ctx, cx - 6, topY - 8, 12, 6, '#f59e0b', '#fef3c7');
      // Crisscross waffle grid
      rect(ctx, cx - 4, topY - 7, 1, 4, '#92400e');
      rect(ctx, cx, topY - 7, 1, 4, '#92400e');
      rect(ctx, cx + 3, topY - 7, 1, 4, '#92400e');
      rect(ctx, cx - 5, topY - 5, 10, 1, '#92400e');
      break;
    }

    case 'foxMask': {
      // Kitsune mask with pointed ears & red markings
      pixelTri(ctx, cx - 6, topY - 4, cx - 8, topY - 11, cx - 2, topY - 5, WHITE);
      pixelTri(ctx, cx + 6, topY - 4, cx + 8, topY - 11, cx + 2, topY - 5, WHITE);
      hiRect(ctx, cx - 7, topY - 5, 14, 7, WHITE, '#ffffff');
      // Red kitsune stripes & slit eyes
      rect(ctx, cx - 6, topY - 8, 1, 2, '#ef4444');
      rect(ctx, cx + 5, topY - 8, 1, 2, '#ef4444');
      rect(ctx, cx - 5, topY - 2, 3, 1, '#ef4444');
      rect(ctx, cx + 2, topY - 2, 3, 1, '#ef4444');
      rect(ctx, cx - 4, topY - 1, 2, 1, OUTLINE);
      rect(ctx, cx + 2, topY - 1, 2, 1, OUTLINE);
      rect(ctx, cx - 1, topY - 4, 2, 2, '#ef4444');
      break;
    }

    case 'roninStrawHat': {
      pixelTri(ctx, cx - 12, topY - 1, cx + 12, topY - 1, cx, topY - 10, '#eab308');
      rect(ctx, cx - 11, topY - 2, 22, 2, '#a16207');
      rect(ctx, cx - 6, topY - 4, 12, 2, primary);
      rect(ctx, cx - 3, topY - 7, 6, 1, '#fef08a');
      break;
    }

    case 'sakuraRibbon': {
      pixelTri(ctx, cx - 1, topY - 4, cx - 9, topY - 9, cx - 7, topY - 1, primary);
      pixelTri(ctx, cx + 1, topY - 4, cx + 9, topY - 9, cx + 7, topY - 1, primary);
      oRect(ctx, cx - 2, topY - 6, 4, 4, accent);
      rect(ctx, cx - 1, topY - 5, 2, 2, WHITE);
      break;
    }

    case 'windupKey': {
      const spin = Math.abs(Math.cos(now * 0.007 + seed));
      const loopW = Math.max(2, Math.round(5 * spin));
      hiRect(ctx, cx - 1, topY - 7, 2, 7, '#eab308', '#fef08a');
      oRect(ctx, cx - 1 - loopW, topY - 11, loopW, 4, '#facc15');
      oRect(ctx, cx + 1, topY - 11, loopW, 4, '#facc15');
      break;
    }

    case 'paperCrown': {
      hiRect(ctx, cx - 7, topY - 4, 14, 4, '#facc15', '#fef9c3');
      pixelTri(ctx, cx - 7, topY - 4, cx - 5, topY - 9, cx - 2, topY - 4, '#fde047');
      pixelTri(ctx, cx - 2, topY - 4, cx, topY - 10, cx + 2, topY - 4, '#fef08a');
      pixelTri(ctx, cx + 2, topY - 4, cx + 5, topY - 9, cx + 7, topY - 4, '#fde047');
      rect(ctx, cx - 1, topY - 3, 2, 2, primary);
      break;
    }

    case 'clownPom': {
      pixelTri(ctx, cx - 6, topY - 1, cx + 6, topY - 1, cx, topY - 11, primary);
      rect(ctx, cx - 4, topY - 3, 8, 2, accent);
      rect(ctx, cx - 2, topY - 6, 4, 1, WHITE);
      pixelDisc(ctx, cx, topY - 12, 2.8, secondary);
      break;
    }

    // --- STAGE 2 ---
    case 'knightPlume': {
      hiRect(ctx, cx - 7, topY - 6, 14, 6, '#94a3b8', '#e2e8f0');
      rect(ctx, cx - 5, topY - 3, 10, 2, OUTLINE);
      // Sweeping plume crest
      pixelTri(ctx, cx, topY - 6, cx - dir * 10, topY - 12, cx - dir * 3, topY - 12, primary);
      rect(ctx, cx - dir * 5, topY - 11, 4, 2, accent);
      break;
    }

    case 'ironCrown': {
      hiRect(ctx, cx - 7, topY - 4, 14, 4, '#475569', '#94a3b8');
      oRect(ctx, cx - 7, topY - 8, 3, 4, '#64748b');
      oRect(ctx, cx - 2, topY - 10, 4, 6, '#94a3b8');
      oRect(ctx, cx + 4, topY - 8, 3, 4, '#64748b');
      rect(ctx, cx - 1, topY - 7, 2, 2, glow);
      break;
    }

    case 'jesterBells': {
      pixelTri(ctx, cx, topY - 2, cx - 10, topY - 9, cx - 4, topY - 1, primary);
      pixelTri(ctx, cx, topY - 2, cx + 10, topY - 9, cx + 4, topY - 1, secondary);
      pixelDisc(ctx, cx - 10, topY - 9, 2.2, '#facc15');
      pixelDisc(ctx, cx + 10, topY - 9, 2.2, '#facc15');
      oRect(ctx, cx - 5, topY - 3, 10, 3, accent);
      break;
    }

    case 'prismTiara': {
      hiRect(ctx, cx - 7, topY - 3, 14, 3, '#c084fc', '#f5d0fe');
      pixelDiamond(ctx, cx, topY - 8, 4.5, '#38bdf8');
      pixelDiamond(ctx, cx - 5, topY - 6, 2.5, '#f472b6');
      pixelDiamond(ctx, cx + 5, topY - 6, 2.5, '#fde047');
      rect(ctx, cx - 1, topY - 9, 2, 2, WHITE);
      break;
    }

    case 'quartzSpikes': {
      pixelTri(ctx, cx - 6, topY - 1, cx - 8, topY - 9, cx - 2, topY - 2, primary);
      pixelTri(ctx, cx - 2, topY - 1, cx, topY - 12, cx + 2, topY - 1, glow);
      pixelTri(ctx, cx + 2, topY - 2, cx + 8, topY - 9, cx + 6, topY - 1, accent);
      rect(ctx, cx, topY - 9, 1, 4, WHITE);
      break;
    }

    case 'gradCap': {
      // Mortarboard base + flat diamond board + dangling gold tassel
      hiRect(ctx, cx - 5, topY - 4, 10, 4, '#1e293b', '#475569');
      hiRect(ctx, cx - 10, topY - 7, 20, 3, '#0f172a', '#334155');
      rect(ctx, cx - 1, topY - 7, 2, 2, '#facc15');
      // Tassel
      const tx = cx + dir * 9;
      rect(ctx, tx, topY - 5, 2, 6, '#facc15');
      rect(ctx, tx, topY + 1, 2, 2, '#fde047');
      break;
    }

    case 'monitorCap': {
      hiRect(ctx, cx - 8, topY - 10, 16, 10, '#475569', '#94a3b8');
      rect(ctx, cx - 6, topY - 8, 12, 6, '#0f172a');
      rect(ctx, cx - 5, topY - 7, 10, 4, '#0284c7');
      // Animated scanline / smile pixels
      const blink = Math.floor(now / 350) % 2;
      rect(ctx, cx - 3, topY - 6, 2, 2, blink ? '#38bdf8' : WHITE);
      rect(ctx, cx + 1, topY - 6, 2, 2, blink ? '#38bdf8' : WHITE);
      break;
    }

    case 'paperPlaneHat': {
      const tipX = cx + dir * 11;
      const tailX = cx - dir * 9;
      pixelTri(ctx, tipX, topY - 5 + bob, tailX, topY - 10 + bob, tailX + dir * 3, topY - 2 + bob, WHITE);
      pixelTri(ctx, tipX, topY - 5 + bob, tailX + dir * 3, topY - 2 + bob, tailX + dir * 5, topY - 5 + bob, '#cbd5e1');
      rect(ctx, cx - 2, topY - 6 + bob, 4, 1, accent);
      break;
    }

    case 'headsetMic': {
      // Headband + earcups + boom mic
      hiRect(ctx, cx - 7, topY - 7, 14, 2, '#334155', '#64748b');
      oRect(ctx, cx - 9, topY - 5, 3, 6, primary);
      oRect(ctx, cx + 6, topY - 5, 3, 6, primary);
      // Boom mic pointing forward
      rect(ctx, cx + dir * 6, topY + 1, dir * 5, 1, '#94a3b8');
      oRect(ctx, cx + dir * 10 - 1, topY, 3, 2, glow);
      break;
    }

    case 'coffeeMugHat': {
      hiRect(ctx, cx - 6, topY - 8, 11, 8, WHITE, '#ffffff');
      rect(ctx, cx - 5, topY - 7, 9, 2, '#78350f'); // coffee top
      rect(ctx, cx - 4, topY - 4, 7, 2, primary); // band logo
      oRect(ctx, cx + 5, topY - 6, 3, 4, '#e2e8f0'); // handle
      // Rising steam pixel wisps
      const st = Math.floor(now / 180) % 2;
      rect(ctx, cx - 3, topY - 11 - st, 2, 2, '#cbd5e1');
      rect(ctx, cx + 1, topY - 12 + st, 2, 2, WHITE);
      break;
    }

    case 'stripedCap': {
      // Prison / warden striped cap
      hiRect(ctx, cx - 7, topY - 6, 14, 6, WHITE, '#ffffff');
      rect(ctx, cx - 7, topY - 4, 14, 2, '#1e293b');
      rect(ctx, cx - 7, topY - 1, 14, 1, '#1e293b');
      hiRect(ctx, cx + (dir === 1 ? 1 : -10), topY - 2, 9, 2, '#0f172a', '#334155');
      break;
    }

    case 'sirenLight': {
      const redOn = Math.floor(now / 150) % 2 === 0;
      hiRect(ctx, cx - 6, topY - 3, 12, 3, '#334155', '#64748b');
      hiRect(ctx, cx - 5, topY - 8, 5, 5, redOn ? '#ef4444' : '#7f1d1d', redOn ? '#fecaca' : '#991b1b');
      hiRect(ctx, cx, topY - 8, 5, 5, redOn ? '#1e3a8a' : '#3b82f6', redOn ? '#1d4ed8' : '#bfdbfe');
      // Crisp pixel flash rays (zero shadowBlur!)
      rect(ctx, cx + (redOn ? -9 : 7), topY - 7, 3, 1, redOn ? '#fca5a5' : '#93c5fd');
      rect(ctx, cx + (redOn ? -3 : 2), topY - 11, 1, 2, WHITE);
      break;
    }

    case 'pharaohNemes': {
      // Iconic gold & lapis blue striped pharaoh headdress
      hiRect(ctx, cx - 9, topY - 6, 18, 7, '#f59e0b', '#fef08a');
      rect(ctx, cx - 9, topY - 4, 18, 2, '#1d4ed8');
      rect(ctx, cx - 8, topY - 1, 16, 1, '#1d4ed8');
      // Side lappets
      oRect(ctx, cx - 10, topY, 3, 6, '#f59e0b');
      oRect(ctx, cx + 7, topY, 3, 6, '#f59e0b');
      // Cobra uraeus crest
      oRect(ctx, cx - 1, topY - 10, 3, 4, '#facc15');
      rect(ctx, cx, topY - 9, 1, 1, '#ef4444');
      break;
    }

    case 'anubisEars': {
      for (const side of [-1, 1] as const) {
        pixelTri(ctx, cx + side * 2, topY - 2, cx + side * 7, topY - 2, cx + side * 6, topY - 13, '#1e293b');
        pixelTri(ctx, cx + side * 3, topY - 3, cx + side * 6, topY - 3, cx + side * 5, topY - 10, '#f59e0b');
      }
      hiRect(ctx, cx - 6, topY - 3, 12, 3, '#f59e0b', '#fef08a');
      break;
    }

    case 'mummyWrap': {
      hiRect(ctx, cx - 8, topY - 6, 16, 6, '#fef3c7', '#fffbeb');
      rect(ctx, cx - 8, topY - 4, 16, 1, '#d6d3d1');
      rect(ctx, cx - 8, topY - 2, 16, 1, '#a8a29e');
      // Trailing bandage strip
      const tx = cx - dir * 9;
      oRect(ctx, tx, topY - 3 + bob, 4, 7, '#f5f5f4');
      rect(ctx, cx - 2, topY - 4, 4, 2, glow);
      break;
    }

    case 'brassGoggles': {
      hiRect(ctx, cx - 8, topY - 5, 16, 3, '#78350f', '#b45309');
      pixelDisc(ctx, cx - 4, topY - 4, 3.6, '#d97706');
      pixelDisc(ctx, cx - 4, topY - 4, 2.2, '#38bdf8', '#92400e');
      pixelDisc(ctx, cx + 4, topY - 4, 3.6, '#d97706');
      pixelDisc(ctx, cx + 4, topY - 4, 2.2, '#38bdf8', '#92400e');
      rect(ctx, cx - 5, topY - 5, 1, 1, WHITE);
      rect(ctx, cx + 3, topY - 5, 1, 1, WHITE);
      break;
    }

    case 'topHatGear': {
      hiRect(ctx, cx - 10, topY - 2, 20, 3, '#1e293b', '#475569');
      hiRect(ctx, cx - 6, topY - 11, 12, 9, '#1e293b', '#334155');
      rect(ctx, cx - 6, topY - 4, 12, 2, '#d97706');
      // Brass mini gear pinned on hat
      pixelDisc(ctx, cx + dir * 4, topY - 7, 2.8, '#f59e0b');
      rect(ctx, cx + dir * 4, topY - 7, 1, 1, OUTLINE);
      break;
    }

    case 'floatingBook': {
      const fy = topY - 10 + Math.round(Math.sin(now * 0.006 + seed) * 2);
      // Open levitating grimoire
      hiRect(ctx, cx - 8, fy, 7, 5, '#fef3c7', WHITE);
      hiRect(ctx, cx + 1, fy, 7, 5, '#fef3c7', WHITE);
      oRect(ctx, cx - 1, fy + 1, 2, 5, primary);
      rect(ctx, cx - 6, fy + 2, 4, 1, accent);
      rect(ctx, cx + 2, fy + 2, 4, 1, glow);
      break;
    }

    case 'wizardCone': {
      hiRect(ctx, cx - 10, topY - 2, 20, 3, primary, secondary);
      pixelTri(ctx, cx - 7, topY - 2, cx + 7, topY - 2, cx - dir * 2, topY - 14, primary);
      rect(ctx, cx - 6, topY - 4, 12, 2, accent);
      rect(ctx, cx - 1, topY - 9, 2, 2, '#fef08a');
      break;
    }

    // --- STAGE 3 ---
    case 'magmaHorns': {
      for (const side of [-1, 1] as const) {
        pixelTri(ctx, cx + side * 4, topY - 1, cx + side * 8, topY - 2, cx + side * 11, topY - 12, '#1e293b');
        rect(ctx, cx + side * 8, topY - 8, 2, 3, '#f97316');
        rect(ctx, cx + side * 9, topY - 10, 1, 2, '#fde047');
      }
      oRect(ctx, cx - 4, topY - 3, 8, 3, '#ef4444');
      break;
    }

    case 'obsidianCrown': {
      hiRect(ctx, cx - 8, topY - 4, 16, 4, '#1e1b4b', '#4c1d95');
      pixelTri(ctx, cx - 7, topY - 4, cx - 6, topY - 10, cx - 3, topY - 4, '#312e81');
      pixelTri(ctx, cx - 3, topY - 4, cx, topY - 13, cx + 3, topY - 4, '#1e1b4b');
      pixelTri(ctx, cx + 3, topY - 4, cx + 6, topY - 10, cx + 7, topY - 4, '#312e81');
      rect(ctx, cx - 1, topY - 8, 2, 3, '#f97316');
      rect(ctx, cx - 1, topY - 8, 1, 1, '#fef08a');
      break;
    }

    case 'ufoDome': {
      hiRect(ctx, cx - 10, topY - 3, 20, 3, '#64748b', '#cbd5e1');
      // Translucent glass dome
      ctx.save();
      try {
        ctx.beginPath();
        ctx.arc(cx, topY - 3, 7, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.62)';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      rect(ctx, cx - 3, topY - 8, 3, 2, WHITE);
      // Blinking saucer lights
      const phase = Math.floor(now / 140) % 3;
      rect(ctx, cx - 7, topY - 2, 2, 1, phase === 0 ? '#fde047' : '#22c55e');
      rect(ctx, cx - 1, topY - 2, 2, 1, phase === 1 ? '#fde047' : '#38bdf8');
      rect(ctx, cx + 5, topY - 2, 2, 1, phase === 2 ? '#fde047' : '#f43f5e');
      break;
    }

    case 'triEyeVisor': {
      hiRect(ctx, cx - 8, topY - 5, 16, 5, '#1e293b', '#475569');
      oRect(ctx, cx - 6, topY - 4, 3, 3, glow);
      oRect(ctx, cx - 1, topY - 6, 3, 3, '#fde047');
      oRect(ctx, cx + 3, topY - 4, 3, 3, glow);
      break;
    }

    case 'neonVisor': {
      hiRect(ctx, cx - 8, topY - 5, 16, 5, '#0f172a', '#334155');
      rect(ctx, cx - 7, topY - 4, 14, 3, glow);
      const scan = Math.round(Math.sin(now * 0.01) * 4);
      rect(ctx, cx + scan - 1, topY - 4, 3, 3, WHITE);
      break;
    }

    case 'holoCatEars': {
      for (const side of [-1, 1] as const) {
        pixelTri(ctx, cx + side * 2, topY - 2, cx + side * 8, topY - 2, cx + side * 6, topY - 10, glow);
        pixelTri(ctx, cx + side * 4, topY - 3, cx + side * 7, topY - 3, cx + side * 6, topY - 8, WHITE);
      }
      hiRect(ctx, cx - 6, topY - 3, 12, 2, accent, glow);
      break;
    }

    case 'coralCrown': {
      hiRect(ctx, cx - 7, topY - 3, 14, 3, '#fb7185', '#fecdd3');
      hiRect(ctx, cx - 7, topY - 9, 2, 6, '#f43f5e');
      hiRect(ctx, cx - 9, topY - 8, 2, 3, '#fb7185');
      hiRect(ctx, cx - 1, topY - 11, 2, 8, '#f43f5e');
      hiRect(ctx, cx + 5, topY - 9, 2, 6, '#f43f5e');
      hiRect(ctx, cx + 7, topY - 8, 2, 3, '#fb7185');
      rect(ctx, cx - 1, topY - 3, 2, 2, '#38bdf8');
      break;
    }

    case 'diverHelmet': {
      hiRect(ctx, cx - 8, topY - 9, 16, 10, '#d97706', '#fbbf24');
      pixelDisc(ctx, cx + dir * 1, topY - 4, 4, '#38bdf8', '#78350f');
      // Brass grill bars over viewport
      rect(ctx, cx + dir * 1 - 3, topY - 4, 6, 1, '#92400e');
      rect(ctx, cx + dir * 1, topY - 7, 1, 6, '#92400e');
      rect(ctx, cx + dir * 1 - 2, topY - 6, 2, 1, WHITE);
      break;
    }

    case 'starHalo': {
      const hy = topY - 9 + bob;
      ctx.save();
      try {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(cx, hy, 9, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, hy, 9, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      pixelDiamond(ctx, cx, hy - 3, 3, WHITE);
      break;
    }

    case 'crescentCrown': {
      hiRect(ctx, cx - 6, topY - 3, 12, 3, '#6366f1', '#a5b4fc');
      pixelDisc(ctx, cx, topY - 8, 4.5, '#fde047');
      // Carve crescent cutout
      ctx.beginPath();
      ctx.arc(cx + dir * 2, topY - 9, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = OUTLINE;
      ctx.fill();
      break;
    }

    case 'ghostHood': {
      hiRect(ctx, cx - 8, topY - 6, 16, 7, secondary, primary);
      pixelTri(ctx, cx - 7, topY - 6, cx, topY - 12, cx + 7, topY - 6, primary);
      // Eerie glowing hood eyes
      rect(ctx, cx - 4, topY - 3, 2, 2, glow);
      rect(ctx, cx + 2, topY - 3, 2, 2, glow);
      break;
    }

    case 'pumpkinHead': {
      hiRect(ctx, cx - 8, topY - 8, 16, 9, '#f97316', '#fdba74');
      rect(ctx, cx - 3, topY - 8, 1, 9, '#c2410c');
      rect(ctx, cx + 2, topY - 8, 1, 9, '#c2410c');
      // Green stem
      hiRect(ctx, cx - 1, topY - 11, 3, 3, '#16a34a', '#4ade80');
      // Carved glowing jack-o-lantern face
      rect(ctx, cx - 5, topY - 5, 3, 2, '#fef08a');
      rect(ctx, cx + 2, topY - 5, 3, 2, '#fef08a');
      rect(ctx, cx - 4, topY - 2, 8, 2, '#fde047');
      rect(ctx, cx - 2, topY - 2, 1, 1, '#c2410c');
      rect(ctx, cx + 1, topY - 2, 1, 1, '#c2410c');
      break;
    }

    case 'imperialCrown': {
      hiRect(ctx, cx - 9, topY - 4, 18, 4, '#f59e0b', '#fef08a');
      hiRect(ctx, cx - 6, topY - 8, 12, 4, primary, accent);
      oRect(ctx, cx - 1, topY - 11, 2, 3, '#facc15');
      // Dangling imperial bead tassels
      for (const ox of [-7, -3, 3, 7]) {
        rect(ctx, cx + ox, topY, 1, 3, '#fde047');
      }
      break;
    }

    case 'angelHalo': {
      const hy = topY - 9 + bob;
      ctx.save();
      try {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(cx, hy, 8, 2.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, hy, 8, 2.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      rect(ctx, cx - 4, hy - 2, 3, 1, WHITE);
      break;
    }

    case 'wireframeCube': {
      const cyCube = topY - 9 + bob;
      const rot = now * 0.0035 + seed;
      const dx = Math.round(Math.cos(rot) * 5);
      const dz = Math.round(Math.sin(rot) * 2.5);
      const fx = cx - 5 - Math.round(dx * 0.3);
      const fy = cyCube - 4 - Math.round(dz * 0.3);
      const bx = cx - 3 + Math.round(dx * 0.3);
      const by = cyCube - 6 + Math.round(dz * 0.3);
      ctx.save();
      try {
        ctx.fillStyle = glow;
        // Front & back projected squares
        ctx.fillRect(fx, fy, 8, 1);
        ctx.fillRect(fx, fy + 7, 8, 1);
        ctx.fillRect(fx, fy + 1, 1, 6);
        ctx.fillRect(fx + 7, fy + 1, 1, 6);
        ctx.fillRect(bx, by, 8, 1);
        ctx.fillRect(bx, by + 7, 8, 1);
        ctx.fillRect(bx, by + 1, 1, 6);
        ctx.fillRect(bx + 7, by + 1, 1, 6);
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(bx, by);
        ctx.moveTo(fx + 8, fy + 8);
        ctx.lineTo(bx + 8, by + 8);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'binaryHalo': {
      const hy = topY - 9 + bob;
      const tick = Math.floor(now / 180);
      for (let i = -2; i <= 2; i++) {
        const bx = cx + i * 4;
        const by = hy + Math.abs(i) - 1;
        const bit = (tick + i + 5) % 2;
        if (bit === 0) {
          rect(ctx, bx - 1, by - 2, 3, 4, '#22c55e');
          rect(ctx, bx, by - 1, 1, 2, OUTLINE);
        } else {
          rect(ctx, bx, by - 2, 1, 4, '#86efac');
        }
      }
      break;
    }

    default:
      assertNever(gear);
  }
}

// ============================================================================
// 2C. WEAPON PROP RENDERER (ALL 26 BiomeWeaponProp VALUES)
// ============================================================================

function drawWeaponProp(
  ctx: CanvasRenderingContext2D,
  weapon: BiomeWeaponProp,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number,
  seed: number
): void {
  if (weapon === 'none') return;

  const { primary, secondary, accent, glow } = spec.skin;
  const dir = en.facing;
  const attacking = en.aiState === 'telegraph' || en.aiState === 'attack';
  const flash = attacking && Math.floor(now / 70) % 2 === 0;
  const bob = Math.round(Math.sin(now * 0.007 + seed) * 1.6);
  const thrust = en.aiState === 'attack' ? 5 : en.aiState === 'telegraph' ? -2 : 0;

  // Anchor beside enemy on its facing side; local +X points forward, -Y points up
  const wx = Math.round(en.x + dir * (en.w * 0.5 + 5 + thrust));
  const wy = Math.round(en.y - en.h * 0.45 + bob);

  const bladeCol = flash ? WHITE : accent;
  const mainCol = flash ? WHITE : primary;
  const energyCol = flash ? WHITE : glow;

  ctx.save();
  try {
  ctx.translate(wx, wy);
  ctx.scale(dir, 1);
  if (en.aiState === 'telegraph') {
    ctx.rotate(-0.32);
  } else if (en.aiState === 'attack') {
    ctx.rotate(0.42);
  }

  switch (weapon) {
    case 'vineSpear': {
      hiRect(ctx, -1, -11, 2, 19, '#15803d', '#4ade80');
      pixelTri(ctx, -3, -11, 3, -11, 0, -18, bladeCol);
      oRect(ctx, -2, -5, 4, 2, mainCol);
      break;
    }

    case 'jadeStaff': {
      hiRect(ctx, -1, -12, 2, 20, '#047857', '#34d399');
      pixelDisc(ctx, 0, -14, 3.8, energyCol);
      rect(ctx, -1, -15, 2, 2, WHITE);
      break;
    }

    case 'icicleLance': {
      hiRect(ctx, -2, -3, 4, 9, secondary, primary);
      pixelTri(ctx, -3, -3, 3, -3, 0, -19, flash ? WHITE : '#38bdf8');
      rect(ctx, -1, -14, 1, 8, WHITE);
      break;
    }

    case 'sporeWand': {
      hiRect(ctx, -1, -8, 2, 15, '#78350f', '#a16207');
      pixelDisc(ctx, 0, -11, 4.2, mainCol);
      rect(ctx, -2, -13, 2, 2, energyCol);
      rect(ctx, 1, -10, 2, 2, WHITE);
      break;
    }

    case 'bogClub': {
      hiRect(ctx, -1, -4, 3, 12, '#713f12', '#a16207');
      hiRect(ctx, -4, -14, 8, 10, '#57534e', '#78716c');
      oRect(ctx, -5, -12, 2, 2, bladeCol);
      oRect(ctx, 3, -9, 2, 2, bladeCol);
      break;
    }

    case 'candyCane': {
      hiRect(ctx, -1, -12, 3, 19, WHITE, '#ffffff');
      hiRect(ctx, -1, -15, 7, 3, '#ef4444', '#fca5a5');
      hiRect(ctx, 4, -12, 2, 4, WHITE, '#ffffff');
      rect(ctx, -1, -9, 3, 2, '#ef4444');
      rect(ctx, -1, -3, 3, 2, '#ef4444');
      rect(ctx, -1, 3, 3, 2, '#ef4444');
      break;
    }

    case 'katana': {
      hiRect(ctx, -1, 1, 2, 6, primary, accent); // hilt
      oRect(ctx, -3, 0, 6, 2, '#facc15'); // tsuba guard
      hiRect(ctx, -1, -17, 2, 17, flash ? WHITE : '#e2e8f0', WHITE);
      pixelTri(ctx, -1, -17, 1, -17, 2, -21, WHITE);
      break;
    }

    case 'toyMallet': {
      hiRect(ctx, -1, -6, 2, 14, '#fde047', WHITE);
      hiRect(ctx, -6, -14, 12, 8, mainCol, bladeCol);
      rect(ctx, -6, -14, 2, 8, '#facc15');
      rect(ctx, 4, -14, 2, 8, '#facc15');
      break;
    }

    case 'broadSword': {
      hiRect(ctx, -1, 2, 2, 5, '#78350f', '#d97706');
      hiRect(ctx, -4, 0, 8, 2, '#facc15', '#fef08a');
      hiRect(ctx, -2, -15, 4, 15, flash ? WHITE : '#cbd5e1', WHITE);
      pixelTri(ctx, -2, -15, 2, -15, 0, -19, WHITE);
      break;
    }

    case 'crystalHalberd': {
      hiRect(ctx, -1, -13, 2, 22, secondary, primary);
      pixelTri(ctx, 1, -13, 8, -9, 1, -4, energyCol);
      pixelTri(ctx, -2, -13, 2, -13, 0, -19, bladeCol);
      rect(ctx, 2, -10, 2, 2, WHITE);
      break;
    }

    case 'giantRuler': {
      hiRect(ctx, -2, -16, 5, 23, '#facc15', '#fef08a');
      for (let ry = -14; ry <= 4; ry += 3) {
        rect(ctx, -2, ry, ry % 6 === 0 ? 3 : 2, 1, OUTLINE);
      }
      break;
    }

    case 'chalkRifle': {
      hiRect(ctx, -4, -3, 12, 4, '#334155', '#64748b');
      hiRect(ctx, 6, -2, 6, 2, WHITE, '#ffffff'); // chalk barrel tip
      hiRect(ctx, -3, 1, 3, 4, '#78350f', '#b45309'); // grip
      rect(ctx, 1, -4, 4, 1, energyCol); // scope
      break;
    }

    case 'staplerGun': {
      hiRect(ctx, -4, -4, 11, 5, mainCol, bladeCol);
      hiRect(ctx, -3, 1, 9, 2, '#94a3b8', WHITE);
      oRect(ctx, 7, -3, 2, 3, '#cbd5e1');
      break;
    }

    case 'wardenBaton': {
      hiRect(ctx, -1, -13, 3, 19, '#1e293b', '#475569');
      oRect(ctx, -3, -2, 6, 2, '#64748b');
      rect(ctx, -1, -13, 3, 4, energyCol); // shock tip
      break;
    }

    case 'khopesh': {
      hiRect(ctx, -1, 0, 2, 7, '#78350f', '#f59e0b');
      // Iconic curved sickle-sword blade
      hiRect(ctx, -1, -8, 3, 8, '#f59e0b', '#fef08a');
      hiRect(ctx, 0, -14, 5, 6, '#facc15', WHITE);
      pixelTri(ctx, 0, -14, 5, -14, 2, -18, bladeCol);
      break;
    }

    case 'brassWrench': {
      hiRect(ctx, -1, -9, 3, 16, '#d97706', '#fbbf24');
      // U-shaped wrench jaws
      hiRect(ctx, -4, -15, 3, 6, '#b45309', '#f59e0b');
      hiRect(ctx, 2, -15, 3, 6, '#b45309', '#f59e0b');
      rect(ctx, -2, -11, 5, 2, '#d97706');
      break;
    }

    case 'quillWand': {
      hiRect(ctx, -1, -4, 2, 10, '#f59e0b', '#fef08a');
      // Flowing magic feather plume
      pixelTri(ctx, -1, -4, 5, -14, -4, -15, WHITE);
      pixelTri(ctx, 0, -6, 3, -12, -2, -12, energyCol);
      break;
    }

    case 'magmaAxe': {
      hiRect(ctx, -1, -13, 2, 21, '#334155', '#64748b');
      pixelTri(ctx, 1, -13, 9, -15, 8, -4, '#ef4444');
      pixelTri(ctx, -1, -12, -7, -14, -6, -5, '#f97316');
      rect(ctx, 5, -12, 2, 6, '#fde047');
      break;
    }

    case 'plasmaBlaster': {
      hiRect(ctx, -4, -4, 11, 6, '#1e293b', '#475569');
      hiRect(ctx, -3, 2, 3, 4, '#334155', '#64748b');
      oRect(ctx, 7, -3, 4, 4, energyCol);
      rect(ctx, 0, -3, 5, 2, bladeCol);
      break;
    }

    case 'neonBlade': {
      hiRect(ctx, -1, 1, 2, 6, '#1e293b', '#64748b');
      oRect(ctx, -3, 0, 6, 2, secondary);
      hiRect(ctx, -1, -17, 3, 17, energyCol, WHITE);
      rect(ctx, 0, -16, 1, 15, WHITE);
      break;
    }

    case 'coralTrident': {
      hiRect(ctx, -1, -11, 2, 19, '#0284c7', '#38bdf8');
      hiRect(ctx, -5, -12, 10, 2, mainCol, bladeCol);
      hiRect(ctx, -5, -18, 2, 6, bladeCol, WHITE);
      hiRect(ctx, -1, -20, 2, 8, energyCol, WHITE);
      hiRect(ctx, 3, -18, 2, 6, bladeCol, WHITE);
      break;
    }

    case 'starScepter': {
      hiRect(ctx, -1, -10, 2, 18, '#6366f1', '#a5b4fc');
      pixelDiamond(ctx, 0, -14, 5, '#fde047');
      rect(ctx, -1, -15, 2, 2, WHITE);
      break;
    }

    case 'reaperScythe': {
      hiRect(ctx, -1, -13, 2, 22, '#334155', '#64748b');
      // Sweeping crescent scythe blade
      pixelTri(ctx, 0, -14, 11, -12, 7, -5, flash ? WHITE : '#cbd5e1');
      rect(ctx, 3, -12, 5, 2, energyCol);
      break;
    }

    case 'jadeHalberd': {
      hiRect(ctx, -1, -14, 2, 23, '#b45309', '#facc15');
      pixelTri(ctx, 1, -13, 8, -10, 1, -4, '#10b981');
      pixelTri(ctx, -2, -14, 2, -14, 0, -20, '#34d399');
      // Red tassel under blade
      oRect(ctx, -3, -8, 2, 4, '#ef4444');
      break;
    }

    case 'codeCursor': {
      // Crisp floating pixel arrow cursor
      pixelTri(ctx, -3, -14, -3, -1, 5, -5, energyCol);
      hiRect(ctx, 0, -5, 2, 6, WHITE, energyCol);
      rect(ctx, -2, -11, 2, 4, WHITE);
      break;
    }

    default:
      assertNever(weapon);
  }

  // Telegraph / Attack weapon glint star
  if (attacking) {
    rect(ctx, -2, -14, 5, 1, WHITE);
    rect(ctx, 0, -16, 1, 5, energyCol);
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// EXPORT 2: FRONT LAYER RENDERER
// ============================================================================

export function drawBiomeEnemyFrontLayer(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number
): void {
  const seed = enemySeed(en);
  drawBiomeCostumeOverlay(ctx, en, spec, now);
  drawHeadgear(ctx, spec.skin.headgear, en, spec, now, seed);
  drawWeaponProp(ctx, spec.skin.weaponProp, en, spec, now, seed);
}

// ============================================================================
// 3. ACTIVE 20-SKILL SIGNATURE COMBAT MOVESET ENGINE
// ============================================================================

export interface BiomeSkillUpdateParams {
  en: ActiveEnemy;
  spec: BiomeEnemySpec;
  room: RoguelikeRoomDef;
  px: number;
  py: number;
  dt: number;
  now: number;
  floorDepth?: number;
  activeRoomProjCount?: number;
  cutscenePlaying: boolean;
  spawnProjectile: (p: EnemyProjectile) => void;
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void;
  spawnAfterimage: (x: number, y: number, color: string) => void;
  addCameraShake: (power: number, ms: number) => void;
  playDash: () => void;
  playSlash: () => void;
  playHit: () => void;
}

function clampSafeX(en: ActiveEnemy, room: RoguelikeRoomDef, targetX: number): number {
  const minX = Math.max(36, en.patrolMin);
  const maxX = Math.min(room.width - 36, en.patrolMax);
  if (minX >= maxX) return en.x;
  return Math.max(minX, Math.min(maxX, targetX));
}

export function updateBiomeEnemySignatureSkill(params: BiomeSkillUpdateParams): void {
  const {
    en,
    spec,
    room,
    px,
    py,
    dt,
    now,
    floorDepth,
    activeRoomProjCount,
    cutscenePlaying,
    spawnProjectile,
    spawnRing,
    spawnAfterimage,
    addCameraShake,
    playDash,
    playSlash,
    playHit,
  } = params;

  if (!Number.isFinite(en.hp) || en.hp <= 0) return;
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 100) : 0;

  // Tick down temporary frontal guard from `shieldCounter` before any cooldown early returns
  if (en.shieldFrontTimerMs !== undefined && en.shieldFrontTimerMs > 0) {
    en.shieldFrontTimerMs = Math.max(0, en.shieldFrontTimerMs - safeDt);
    if (en.shieldFrontTimerMs <= 0) {
      en.shieldFrontTimerMs = 0;
      if (en.kind !== 'shieldKnight' && en.kind !== 'mortarTurtle') {
        en.shieldFront = false;
      }
    }
  }

  const diff = getFloorDifficultyProfile(floorDepth ?? 1);
  const scaledCooldown = spec.combat.cooldownMs * diff.signatureCooldownMult;

  // Lazy-initialize independent signature skill timer (generous initial breathing room on Stage 1)
  if (en.biomeSkillTimer === undefined) {
    en.biomeSkillTimer = scaledCooldown * (diff.stage === 1 ? 0.95 : 0.72);
    return;
  }

  en.biomeSkillTimer -= safeDt;
  if (en.biomeSkillTimer > 0) return;

  const targetY = py - 18;
  const bodyY = en.y - en.h * 0.5;
  const dx = px - en.x;
  const dy = targetY - bodyY;
  const dist = Math.hypot(dx, dy);

  // Only trigger when not in cutscene, player is within range, and room isn't already saturated with bullets
  if (
    cutscenePlaying ||
    !Number.isFinite(dist) ||
    dist > 440 ||
    !Number.isFinite(en.x) ||
    !Number.isFinite(en.y) ||
    !Number.isFinite(px) ||
    !Number.isFinite(py) ||
    (activeRoomProjCount !== undefined && activeRoomProjCount >= diff.maxRoomProjectiles)
  ) {
    en.biomeSkillTimer = 320;
    return;
  }

  // Defer signature skills while enemy is mid-telegraph or mid-attack so active AI timers are never clobbered
  if (en.aiState !== 'patrol' && en.aiState !== 'recover') {
    en.biomeSkillTimer = 240;
    return;
  }

  const { skill, projColor, projKind, bulletCount, bulletSpeed } = spec.combat;
  const accent = spec.skin.accent;
  const glow = spec.skin.glow;
  const count = Math.max(1, Math.min(diff.maxBulletsPerWave, Math.round(bulletCount * diff.bulletDensityScale)));
  const ringCount = Math.min(diff.radialRingCount, Math.max(3, Math.round(bulletCount * diff.bulletDensityScale)));
  const spd = Math.max(1.75, bulletSpeed * diff.projSpeedMult);
  const baseAng = Math.atan2(dy, dx);

  en.facing = dx >= 0 ? 1 : -1;
  en.specialPhase = (en.specialPhase ?? 0) + 1;
  // Reset cooldown scaled by floor difficulty with ±12% jitter + stagger base AI so attacks never stack at once
  en.biomeSkillTimer = scaledCooldown * (0.9 + Math.random() * 0.24);
  en.aiTimer = Math.max(en.aiTimer, Math.round(850 / diff.cadenceScale));

  const executeSkill = (s: BiomeSignatureSkill): void => {
    switch (s) {
      case 'shockwaveSlam': {
        // Dual ground-hugging seismic shockwaves along the floor (1 pair on Stage 1, up to 2 on Stage 2+)
        const groundY = en.homeFloorY - 5;
        const pairs = diff.stage >= 2 && count >= 4 ? 2 : 1;
        for (let tier = 0; tier < pairs; tier++) {
          const waveSpd = spd * (tier === 0 ? 1.02 : 0.72);
          for (const dir of [-1, 1] as const) {
            spawnProjectile({
              x: en.x + dir * (10 + tier * 6),
              y: groundY,
              vx: dir * waveSpd,
              vy: 0,
              life: 1850,
              maxLife: 1850,
              color: tier === 0 ? projColor : accent,
              kind: 'wave',
              gravity: 0,
              radius: 8,
            });
          }
        }
        spawnRing(en.x, groundY, 32, projColor, 240);
        addCameraShake(2.6, 130);
        playHit();
        break;
      }

      case 'spiralNova': {
        // Rotating multi-arm spiral volley scaled smoothly from 3 arms (1-1) -> 8 arms (3-5)
        const arms = ringCount;
        const phaseAngle = (en.specialPhase ?? 1) * 0.55 + (now * 0.002);
        for (let i = 0; i < arms; i++) {
          const ang = phaseAngle + (i * Math.PI * 2) / arms;
          const armSpd = spd * (i % 2 === 0 ? 1.0 : 0.8);
          spawnProjectile({
            x: en.x + Math.cos(ang) * 8,
            y: bodyY + Math.sin(ang) * 8,
            vx: Math.cos(ang) * armSpd,
            vy: Math.sin(ang) * armSpd,
            life: 2300,
            maxLife: 2300,
            color: i % 2 === 0 ? projColor : accent,
            kind: projKind,
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY, 26, glow, 220);
        playDash();
        break;
      }

      case 'homingSwarm': {
        // Guided tracking projectiles (flies straight gently on 1-1~1-3, curves softly from 1-4+)
        const n = Math.max(1, Math.min(4, count));
        for (let i = 0; i < n; i++) {
          const spread = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.85;
          const ang = baseAng + spread;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: bodyY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * spd * 0.76,
            vy: Math.sin(ang) * spd * 0.76,
            life: 2500,
            maxLife: 2500,
            color: i % 2 === 0 ? projColor : glow,
            kind: projKind,
            gravity: 0,
            radius: 5,
            homing: diff.allowHoming,
          });
        }
        spawnRing(en.x, bodyY, 22, projColor, 200);
        playDash();
        break;
      }

      case 'boomerangFan': {
        // Returning curved boomerang (1 on 1-1~1-2, 2 on 1-3~2-5, up to 3 on Stage 3)
        const n = Math.max(1, Math.min(3, Math.ceil(count * 0.6)));
        for (let i = 0; i < n; i++) {
          const offset = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.42;
          const ang = baseAng + offset;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 8,
            y: bodyY + Math.sin(ang) * 8,
            vx: Math.cos(ang) * spd * 1.02,
            vy: Math.sin(ang) * spd * 1.02,
            life: 2300,
            maxLife: 2300,
            color: i % 2 === 0 ? projColor : accent,
            kind: projKind,
            gravity: 0,
            radius: 6,
            boomerang: true,
            originX: en.x,
            originY: bodyY,
            ageMs: 0,
          });
        }
        spawnRing(en.x, bodyY, 20, accent, 190);
        playSlash();
        break;
      }

      case 'clusterMortar': {
        // High-arcing shell that splits into scaled radial pellets mid-air (2 on 1-1 -> 6 on Stage 3)
        const shells = diff.stage === 3 && count >= 6 ? 2 : 1;
        for (let sIdx = 0; sIdx < shells; sIdx++) {
          const leadX = dx + (sIdx === 0 ? 0 : en.facing * 42);
          const vx = Math.max(-4.8, Math.min(4.8, (leadX / 54) * diff.projSpeedMult));
          spawnProjectile({
            x: en.x,
            y: bodyY - 8,
            vx,
            vy: -(4.9 + sIdx * 0.6),
            life: 980,
            maxLife: 980,
            color: projColor,
            kind: 'bomb',
            gravity: 0.17,
            radius: 7,
            splitOnExpire: true,
            splitCount: diff.maxSplitCount,
          });
        }
        spawnRing(en.x, bodyY - 8, 22, accent, 200);
        playDash();
        break;
      }

      case 'laserCross': {
        // Fast 4-way (+ or × alternating) laser cross burst (2-way aimed on 1-1, 4-way on 1-2+, 2-layer on Stage 3)
        const diag = (en.specialPhase ?? 0) % 2 === 1;
        const baseOffset = diag ? Math.PI / 4 : 0;
        const arms = diff.floorDepth <= 1 ? 2 : 4;
        const layers = diff.stage === 3 && count >= 6 ? 2 : 1;
        for (let i = 0; i < arms; i++) {
          const ang = arms === 2 ? baseAng + (i === 0 ? -0.22 : 0.22) : baseOffset + (i * Math.PI) / 2;
          for (let l = 0; l < layers; l++) {
            const lSpd = spd * (1.26 - l * 0.24);
            spawnProjectile({
              x: en.x + Math.cos(ang) * 8,
              y: bodyY + Math.sin(ang) * 8,
              vx: Math.cos(ang) * lSpd,
              vy: Math.sin(ang) * lSpd,
              life: 1950,
              maxLife: 1950,
              color: l === 0 ? projColor : glow,
              kind: 'bolt',
              gravity: 0,
              radius: 4,
            });
          }
        }
        spawnRing(en.x, bodyY, 26, projColor, 200);
        playSlash();
        break;
      }

      case 'sineStream': {
        // Undulating sine-wave projectile ribbon (2 on 1-1 -> 5 on Stage 3)
        const n = Math.max(2, Math.min(5, count));
        for (let i = 0; i < n; i++) {
          const pelletSpd = spd * (0.82 + i * 0.1);
          spawnProjectile({
            x: en.x + Math.cos(baseAng) * (6 + i * 5),
            y: bodyY + Math.sin(baseAng) * (6 + i * 5),
            vx: Math.cos(baseAng) * pelletSpd,
            vy: Math.sin(baseAng) * pelletSpd,
            life: 2300,
            maxLife: 2300,
            color: i % 2 === 0 ? projColor : glow,
            kind: projKind,
            gravity: 0,
            radius: 5,
            sineWave: true,
            waveAmp: diff.stage === 1 ? 1.7 : 2.3,
            wavePhase: i * 1.05,
            ageMs: 0,
          });
        }
        spawnRing(en.x, bodyY, 22, glow, 200);
        playDash();
        break;
      }

      case 'ricochetShot': {
        // Wall-bouncing projectiles (1 bounce on Stage 1, 2 on Stage 2, 3 on Stage 3)
        const n = Math.max(1, Math.min(4, count));
        const bounces = diff.stage === 1 ? 1 : diff.stage === 2 ? 2 : 3;
        for (let i = 0; i < n; i++) {
          const offset = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.4;
          const ang = baseAng + offset;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: bodyY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * spd * 1.08,
            vy: Math.sin(ang) * spd * 1.08,
            life: 2800,
            maxLife: 2800,
            color: i % 2 === 0 ? projColor : accent,
            kind: projKind,
            gravity: 0,
            radius: 5,
            bouncesLeft: bounces,
          });
        }
        spawnRing(en.x, bodyY, 22, accent, 190);
        playSlash();
        break;
      }

      case 'dashBlink': {
        // Shadow-step burst dash + scaled radial shot at arrival
        const oldX = en.x;
        const stepDist = Math.min(88, Math.max(42, Math.abs(dx) * 0.52));
        const destX = clampSafeX(en, room, en.x + en.facing * stepDist);
        for (let g = 0; g < 3; g++) {
          const gx = oldX + ((destX - oldX) * g) / 3;
          spawnAfterimage(gx, en.y, glow);
        }
        en.x = destX;
        const shots = Math.max(2, Math.min(6, count));
        for (let i = 0; i < shots; i++) {
          const ang = shots <= 2 ? baseAng + (i === 0 ? -0.18 : 0.18) : baseAng + (i * Math.PI * 2) / shots;
          spawnProjectile({
            x: en.x,
            y: bodyY,
            vx: Math.cos(ang) * spd * 0.94,
            vy: Math.sin(ang) * spd * 0.94,
            life: 2000,
            maxLife: 2000,
            color: i % 2 === 0 ? projColor : accent,
            kind: projKind,
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY, 26, glow, 210);
        playDash();
        break;
      }

      case 'shieldCounter': {
        // Brief frontal guard + scaled counter fan (2 on 1-1 -> 5 on Stage 3)
        en.shieldFront = true;
        en.shieldFrontTimerMs = 900;
        const n = Math.max(2, Math.min(5, count));
        for (let i = 0; i < n; i++) {
          const offset = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.54;
          const ang = baseAng + offset;
          spawnProjectile({
            x: en.x + en.facing * 12,
            y: bodyY,
            vx: Math.cos(ang) * spd * 1.12,
            vy: Math.sin(ang) * spd * 1.12,
            life: 2000,
            maxLife: 2000,
            color: i === Math.floor(n / 2) ? accent : projColor,
            kind: 'bolt',
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x + en.facing * 6, bodyY, 28, '#facc15', 250);
        playHit();
        break;
      }

      case 'venomLob': {
        // High-gravity corrosive droplets fan (2 on 1-1 -> 5 on Stage 3)
        const n = Math.max(2, Math.min(5, count));
        for (let i = 0; i < n; i++) {
          const frac = n === 1 ? 0.5 : i / (n - 1);
          const vx = en.facing * (1.6 + frac * (spd * 0.85));
          const vy = -(3.9 + (1 - Math.abs(frac - 0.5)) * 1.7);
          spawnProjectile({
            x: en.x + en.facing * 6,
            y: bodyY - 4,
            vx,
            vy,
            life: 2300,
            maxLife: 2300,
            color: i % 2 === 0 ? projColor : glow,
            kind: 'venom',
            gravity: 0.21,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY - 4, 20, projColor, 190);
        playDash();
        break;
      }

      case 'frostNova': {
        // Symmetric crystal ring scaled smoothly (3 on 1-1 -> 4 on 1-3 -> 6 in Stage 2 -> 8 in Stage 3)
        const n = ringCount;
        const tilt = ((en.specialPhase ?? 0) % 2) * (Math.PI / n);
        for (let i = 0; i < n; i++) {
          const ang = tilt + (i * Math.PI * 2) / n;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 8,
            y: bodyY + Math.sin(ang) * 8,
            vx: Math.cos(ang) * spd * 0.9,
            vy: Math.sin(ang) * spd * 0.9,
            life: 2200,
            maxLife: 2200,
            color: i % 2 === 0 ? projColor : '#e0f2fe',
            kind: i % 2 === 0 ? 'bolt' : projKind,
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY, 28, '#7dd3fc', 230);
        playSlash();
        break;
      }

      case 'flameBreath': {
        // Short-range fiery cone spray (2 on 1-1 -> 3 on 1-3 -> 5 in Stage 2 -> 7 in Stage 3)
        const n = Math.max(2, Math.min(7, count));
        for (let i = 0; i < n; i++) {
          const spread = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.62;
          const ang = baseAng + spread;
          const pSpd = spd * (0.82 + (i % 3) * 0.12);
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: bodyY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * pSpd,
            vy: Math.sin(ang) * pSpd,
            life: 760,
            maxLife: 760,
            color: i % 2 === 0 ? projColor : '#fde047',
            kind: projKind,
            gravity: -0.02,
            radius: i % 2 === 0 ? 6 : 4,
          });
        }
        spawnRing(en.x + Math.cos(baseAng) * 12, bodyY + Math.sin(baseAng) * 12, 18, projColor, 170);
        playDash();
        break;
      }

      case 'meteorDrop': {
        // Overhead raining shots above the player (2 on 1-1 -> 5 on Stage 3)
        const n = Math.max(2, Math.min(5, count));
        const warnY = Math.max(28, py - 150);
        spawnRing(px, warnY, 28, projColor, 260);
        for (let i = 0; i < n; i++) {
          const offX = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 130;
          const mx = Math.max(28, Math.min(room.width - 28, px + offX));
          const my = Math.max(34, py - 155 - (i % 2) * 26);
          spawnProjectile({
            x: mx,
            y: my,
            vx: (Math.random() - 0.5) * 0.5,
            vy: spd * 0.9,
            life: 2050,
            maxLife: 2050,
            color: i % 2 === 0 ? projColor : accent,
            kind: projKind,
            gravity: 0.08,
            radius: 6,
          });
        }
        addCameraShake(2.0, 120);
        playHit();
        break;
      }

      case 'orbitRing': {
        // Circular ring scaled smoothly from 3 (1-1) -> 5 (1-5) -> 6-7 (Stage 2) -> 8 (Stage 3)
        const n = ringCount;
        const rot = now * 0.0025;
        for (let i = 0; i < n; i++) {
          const ang = rot + (i * Math.PI * 2) / n;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 12,
            y: bodyY + Math.sin(ang) * 12,
            vx: Math.cos(ang) * spd * 0.84,
            vy: Math.sin(ang) * spd * 0.84,
            life: 2400,
            maxLife: 2400,
            color: i % 2 === 0 ? projColor : glow,
            kind: projKind,
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY, 30, projColor, 240);
        playDash();
        break;
      }

      case 'splitDeath': {
        // Mid-fight spread (1 splitting orb on Stage 1, 2 on Stage 2, 3 on Stage 3)
        const n = diff.stage === 1 ? 1 : diff.stage === 2 ? 2 : Math.min(3, count);
        for (let i = 0; i < n; i++) {
          const off = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 0.45;
          const ang = baseAng + off;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 8,
            y: bodyY + Math.sin(ang) * 8,
            vx: Math.cos(ang) * spd * 0.88,
            vy: Math.sin(ang) * spd * 0.88,
            life: 1250,
            maxLife: 1250,
            color: projColor,
            kind: projKind,
            gravity: 0,
            radius: 6,
            splitOnExpire: diff.floorDepth >= 2,
            splitCount: Math.max(2, Math.min(4, diff.maxSplitCount)),
          });
        }
        spawnRing(en.x, bodyY, 22, accent, 200);
        playDash();
        break;
      }

      case 'leapQuake': {
        // High hop + dual seismic shockwaves
        if (en.grounded !== false) {
          en.vy = -7.0;
          en.grounded = false;
          en.vx = en.facing * Math.min(3.2, Math.max(1.4, Math.abs(dx) / 58)) * diff.moveSpeedMult;
          en.skillLeapTimerMs = 1600;
        }
        const floorY = en.homeFloorY - 5;
        for (const dir of [-1, 1] as const) {
          spawnProjectile({
            x: en.x + dir * 10,
            y: floorY,
            vx: dir * spd * 0.98,
            vy: 0,
            life: 1800,
            maxLife: 1800,
            color: projColor,
            kind: 'wave',
            gravity: 0,
            radius: 8,
          });
        }
        spawnRing(en.x, floorY, 28, accent, 230);
        addCameraShake(2.4, 120);
        playDash();
        break;
      }

      case 'sniperBurst': {
        // Aimed lance cadence (1-2 on 1-1~1-2, 3 on 1-3+, up to 4 on Stage 3)
        const n = Math.max(1, Math.min(4, count));
        for (let i = 0; i < n; i++) {
          const lanceSpd = spd * (1.36 - i * 0.12);
          spawnProjectile({
            x: en.x + Math.cos(baseAng) * (10 + i * 4),
            y: bodyY + Math.sin(baseAng) * (10 + i * 4),
            vx: Math.cos(baseAng) * lanceSpd,
            vy: Math.sin(baseAng) * lanceSpd,
            life: 2150,
            maxLife: 2150,
            color: i === 0 ? WHITE : projColor,
            kind: 'bolt',
            gravity: 0,
            radius: 4,
          });
        }
        spawnRing(en.x + Math.cos(baseAng) * 10, bodyY + Math.sin(baseAng) * 10, 20, glow, 190);
        playSlash();
        break;
      }

      case 'glitchWarp': {
        // Phase-shift micro-teleport + scaled X-shot (2 on 1-1 -> 4 on 1-3+ -> 6 on Stage 3)
        spawnAfterimage(en.x, en.y, '#22d3ee');
        const shift = ((en.specialPhase ?? 0) % 2 === 0 ? 1 : -1) * 58;
        en.x = clampSafeX(en, room, en.x + shift);
        spawnAfterimage(en.x, en.y, '#f43f5e');
        const n = diff.floorDepth <= 2 ? 2 : Math.min(6, ringCount);
        for (let i = 0; i < n; i++) {
          const ang = n === 2 ? baseAng + (i === 0 ? -0.25 : 0.25) : Math.PI / 4 + (i * Math.PI * 2) / n;
          spawnProjectile({
            x: en.x,
            y: bodyY,
            vx: Math.cos(ang) * spd * 1.04,
            vy: Math.sin(ang) * spd * 1.04,
            life: 2050,
            maxLife: 2050,
            color: i % 2 === 0 ? '#22d3ee' : projColor,
            kind: 'bolt',
            gravity: 0,
            radius: 5,
          });
        }
        spawnRing(en.x, bodyY, 24, '#22d3ee', 200);
        playDash();
        break;
      }

      case 'twinVolley': {
        // Staggered alternating spread waves (single 2-shot wave on 1-1~1-2, twin 2+3 in Stage 2, 3+4 in Stage 3)
        const waveA = diff.floorDepth <= 2 ? 2 : diff.stage === 1 ? 2 : 3;
        const waveB = diff.floorDepth <= 2 ? 0 : diff.stage === 1 ? 2 : Math.min(4, count);
        for (let i = 0; i < waveA; i++) {
          const ang = baseAng + ((i / (waveA - 1)) - 0.5) * 0.4;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: bodyY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * spd * 1.08,
            vy: Math.sin(ang) * spd * 1.08,
            life: 2200,
            maxLife: 2200,
            color: projColor,
            kind: projKind,
            gravity: 0,
            radius: 5,
          });
        }
        for (let j = 0; j < waveB; j++) {
          const ang = waveB === 1 ? baseAng : baseAng + ((j / (waveB - 1)) - 0.5) * 0.72;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 4,
            y: bodyY + Math.sin(ang) * 4,
            vx: Math.cos(ang) * spd * 0.78,
            vy: Math.sin(ang) * spd * 0.78,
            life: 2350,
            maxLife: 2350,
            color: accent,
            kind: projKind,
            gravity: 0,
            radius: 4,
          });
        }
        spawnRing(en.x, bodyY, 24, accent, 200);
        playSlash();
        break;
      }

      default:
        assertNever(s);
    }
  };

  executeSkill(skill);
}

// ============================================================================
// EXPORT 4: DEATH PARTING SKILL TRIGGER (splitDeath)
// ============================================================================

export function triggerBiomeEnemyDeathSkill(
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  spawnProjectile: (p: EnemyProjectile) => void,
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void,
  floorDepth = 1
): void {
  if (spec.combat.skill !== 'splitDeath') return;
  if (!Number.isFinite(en.x) || !Number.isFinite(en.y) || !Number.isFinite(en.h)) return;

  const diff = getFloorDifficultyProfile(floorDepth);
  const cy = en.y - en.h * 0.5;
  spawnRing(en.x, cy, 36, spec.combat.projColor, 280);
  spawnRing(en.x, cy, 22, spec.skin.glow, 200);

  // On 1-1, keep death feedback purely visual so new players aren't blindsided by parting bullets
  if (diff.floorDepth <= 1) return;

  const count = diff.radialRingCount;
  const spd = Math.max(2.1, spec.combat.bulletSpeed * diff.projSpeedMult * 0.85);

  for (let i = 0; i < count; i++) {
    const ang = (i * Math.PI * 2) / count;
    spawnProjectile({
      x: en.x + Math.cos(ang) * 8,
      y: cy + Math.sin(ang) * 8,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 2000,
      maxLife: 2000,
      color: i % 2 === 0 ? spec.combat.projColor : spec.skin.accent,
      kind: spec.combat.projKind,
      gravity: 0,
      radius: 5,
    });
  }
}
