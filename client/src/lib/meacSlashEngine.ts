/**
 * Terraria tModLoader MEAC / MeleeWeaponEffects / StarlightRiver Inspired VFX Engine
 * ----------------------------------------------------------------------------------
 * Translates iconic tModLoader shader & animation techniques studied directly from:
 *  - MEAC (KnifeLight.fx, SCCut.fx, ZenithSwordTrail.fx, RainbowLaser.fx, Vortex.fx)
 *  - MeleeWeaponEffects (tapered HeroSlash crescent ribbons & SlashBlink edge glints)
 * into pure, crisp, ZERO-shadowBlur native-2x pixel-art Canvas2D routines!
 */

import type { SlashMotif } from './weaponSignatureVfx';

export type MeacElementTheme =
  | 'flame'
  | 'frost'
  | 'lightning'
  | 'sakura'
  | 'cosmic'
  | 'void'
  | 'nature'
  | 'ink'
  | 'neon'
  | 'holy'
  | 'water'
  | 'blood'
  | 'stationery'
  | 'fruit'
  | 'music'
  | 'rainbow';

const MEAC_RAINBOW = [
  '#ff4d6d',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#a855f7',
] as const;

/** Fast deterministic FNV-1a hash so every single weapon gets its own unique micro-variation. */
export function hashWeaponSeed(key: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Resolves a weapon's distinct elemental & artistic VFX theme from its ID, name, motif, and palette. */
export function resolveMeacElementTheme(opts: {
  weaponId?: string;
  weaponName?: string;
  slashMotif?: SlashMotif;
  colorOuter?: string;
  colorCore?: string;
  rainbow?: boolean;
  burn?: boolean;
}): MeacElementTheme {
  if (opts.rainbow) return 'rainbow';
  const tag = `${opts.weaponId ?? ''} ${opts.weaponName ?? ''} ${opts.slashMotif ?? ''}`.toLowerCase();

  if (/sakura|blossom|petal|cherry|rose|桃|樱|花/.test(tag)) return 'sakura';
  if (/thunder|volt|spark|storm|rail|tesla|shock|plasma|lightning|bolt|雷|电|磁/.test(tag)) return 'lightning';
  if (/frost|ice|snow|glacier|blizzard|cryo|winter|冰|霜|雪|寒/.test(tag)) return 'frost';
  if (opts.burn || /flame|fire|blaze|inferno|ember|magma|solar|sun|chili|lava|火|炎|焰|焚|阳|椒/.test(tag)) return 'flame';
  if (/star|cosmic|nebula|galaxy|astro|moon|lunar|comet|stardust|星|月|宇|苍穹|银河/.test(tag)) return 'cosmic';
  if (/void|shadow|abyss|dark|night|eclipse|reaper|phantom|ghost|深渊|虚空|暗|影|夜|死神/.test(tag)) return 'void';
  if (/leaf|vine|thorn|forest|wood|acorn|pine|bamboo|clover|moss|叶|林|木|藤|竹|森/.test(tag)) return 'nature';
  if (/music|guitar|trumpet|horn|whistle|drum|flute|melody|sonic|megaphone|note|音|乐|琴|号|笛|哨|歌/.test(tag)) return 'music';
  if (/chalk|pencil|ruler|eraser|book|exam|math|compass|scissor|pen|brush|ink|study|campus|粉笔|铅笔|尺|橡皮|试卷|数学|课本|毛笔|墨|圆规|剪刀|学/.test(tag)) {
    return /brush|ink|毛笔|墨|水墨/.test(tag) ? 'ink' : 'stationery';
  }
  if (/watermelon|banana|apple|berry|peach|lemon|orange|durian|pineapple|fruit|pizza|donut|boba|carrot|melon|瓜|蕉|果|苹|莓|梨|椰|披萨|奶茶|萝卜/.test(tag)) return 'fruit';
  if (/water|aqua|ocean|bubble|tide|coral|sea|rain|foam|水|海|浪|泡|雨|泉/.test(tag)) return 'water';
  if (/blood|crimson|vamp|fang|ruby|scarlet|血|猩|绯|牙/.test(tag)) return 'blood';
  if (/cyber|neon|laser|holo|pixel|glitch|mech|tech|code|赛博|霓虹|激光|量子|机甲/.test(tag)) return 'neon';
  if (/holy|angel|divine|gold|crown|sacred|paladin|light|圣|光|神|金|皇/.test(tag)) return 'holy';

  // Fallback to hue inference from colorOuter so even unnamed effects stay vibrant & distinct
  const col = (opts.colorOuter ?? '').toLowerCase();
  if (col.startsWith('#f9') || col.startsWith('#ef') || col.startsWith('#ea')) return 'flame';
  if (col.startsWith('#38') || col.startsWith('#06') || col.startsWith('#22d')) return 'frost';
  if (col.startsWith('#fa') || col.startsWith('#ea') || col.startsWith('#fb')) return 'holy';
  if (col.startsWith('#22c') || col.startsWith('#10') || col.startsWith('#4a')) return 'nature';
  if (col.startsWith('#f4') || col.startsWith('#ec')) return 'sakura';
  if (col.startsWith('#a8') || col.startsWith('#93') || col.startsWith('#7e')) return 'void';
  return 'cosmic';
}

export interface MeacKnifeLightOpts {
  cx: number;
  cy: number;
  radius: number;
  aStart: number;
  aEnd: number;
  maxWidth: number;
  colOuter: string;
  colCore: string;
  lifeRatio: number; // 1 at start -> 0 at fade out
  theme: MeacElementTheme;
  now: number;
  flipDir?: -1 | 1;
  perspectiveY?: number; // < 1 creates 3D tilted melee swing plane!
  planeAngle?: number; // rotation of 3D swing plane
  seed?: number;
}

/**
 * Authentic MEAC `KnifeLight.fx` + MeleeWeaponEffects tapered crescent ribbon renderer!
 * Builds a true variable-width crescent polygon (razor tip -> wide blazing belly -> feathered tail)
 * with 4-tier color-ramp luminance bands, SlashBlink glint runner, and koi-fish-grade 2x elemental edge art.
 */
export function drawMeacTaperedKnifeLight(
  ctx: CanvasRenderingContext2D,
  opts: MeacKnifeLightOpts
) {
  const {
    cx,
    cy,
    radius,
    aStart,
    aEnd,
    maxWidth,
    colOuter,
    colCore,
    lifeRatio,
    theme,
    now,
    flipDir = 1,
    perspectiveY = 1,
    planeAngle = 0,
    seed = 7,
  } = opts;

  if (
    !Number.isFinite(lifeRatio) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(maxWidth) ||
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(aStart) ||
    !Number.isFinite(aEnd)
  ) {
    return;
  }
  const safeRadius = Math.max(0.01, radius);
  const safeMaxWidth = Math.max(0.01, maxWidth);
  if (radius <= 0 || maxWidth <= 0) return;
  const safePerspectiveY = Number.isFinite(perspectiveY) ? Math.max(0.05, perspectiveY) : 1;
  const safePlaneAngle = Number.isFinite(planeAngle) ? planeAngle : 0;

  const t = Math.max(0, Math.min(1, lifeRatio));
  if (t <= 0.01) return;
  const progress = 1 - t;
  const segs = 26;
  const span = aEnd - aStart;
  const shift = Math.floor(now / 45) % MEAC_RAINBOW.length;

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    ctx.translate(cx, cy);
    if (safePerspectiveY < 0.99) {
      ctx.rotate(safePlaneAngle);
      ctx.scale(1, safePerspectiveY);
      ctx.rotate(-safePlaneAngle);
    }

    // Helper: construct a closed tapered crescent polygon for any band scale & radial offset
    const buildCrescentPath = (bandWidthScale: number, radialOffset: number, uMin = 0, uMax = 1) => {
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];

      for (let i = 0; i <= segs; i++) {
        const uRaw = i / segs;
        const u = uMin + (uMax - uMin) * uRaw;
        // If flipDir === -1, mirror the thick leading edge to the opposite end of the arc
        const uLead = flipDir >= 0 ? u : 1 - u;
        // MEAC asymmetrical taper: feathered trailing tail (0) -> broad blazing belly (0.76) -> razor needle tip (1)
        const sinEnv = Math.sin(Math.max(0, Math.min(1, uRaw)) * Math.PI);
        const asym = 0.28 + 0.72 * Math.pow(uLead, 0.58);
        const w = safeMaxWidth * bandWidthScale * Math.pow(sinEnv, 0.72) * asym * (0.42 + 0.58 * t);

        // Subtle elemental edge ripple along the outer perimeter
        let ripple = 0;
        if (theme === 'flame') {
          ripple = Math.sin(u * 26 + now * 0.03 + seed) * 2.6 * sinEnv;
        } else if (theme === 'lightning') {
          ripple = (((i + Math.floor(now / 38) + seed) % 3) - 1) * 2.4 * sinEnv;
        } else if (theme === 'water') {
          ripple = Math.sin(u * 18 - now * 0.024) * 2.0 * sinEnv;
        } else if (theme === 'neon') {
          ripple = (i % 4 < 2 ? 1.8 : -1.2) * sinEnv;
        } else if (theme === 'blood' || theme === 'void') {
          ripple = Math.sin(u * 22 + seed) * 1.9 * sinEnv;
        }

        const ang = aStart + span * u;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const rOut = safeRadius + radialOffset + w * 0.58 + ripple;
        const rIn = Math.max(4, safeRadius + radialOffset - w * 0.42);
        outerPts.push({ x: ca * rOut, y: sa * rOut });
        innerPts.push({ x: ca * rIn, y: sa * rIn });
      }

      ctx.beginPath();
      ctx.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i < outerPts.length; i++) {
        ctx.lineTo(outerPts[i].x, outerPts[i].y);
      }
      for (let i = innerPts.length - 1; i >= 0; i--) {
        ctx.lineTo(innerPts[i].x, innerPts[i].y);
      }
      ctx.closePath();
    };

    // Layer 1: Wide translucent elemental aura sheath (zero shadowBlur!)
    if (theme === 'rainbow') {
      for (let b = 0; b < 4; b++) {
        buildCrescentPath(1.38 - b * 0.24, (b - 1.5) * 2.8);
        ctx.fillStyle = MEAC_RAINBOW[(shift + b) % MEAC_RAINBOW.length];
        ctx.globalAlpha = baseAlpha * (b === 0 ? 0.34 : 0.78) * t;
        ctx.fill();
      }
    } else {
      buildCrescentPath(1.52, 0);
      ctx.fillStyle = colOuter;
      ctx.globalAlpha = baseAlpha * 0.28 * t;
      ctx.fill();

      // Optional crisp dark contrast under-rim for ink / void / blood (StarlightRiver & MEAC RedBlack style!)
      if (theme === 'ink' || theme === 'void' || theme === 'blood') {
        buildCrescentPath(1.06, -1.5);
        ctx.fillStyle = theme === 'blood' ? '#450a0a' : '#090d16';
        ctx.globalAlpha = baseAlpha * 0.85 * t;
        ctx.fill();
      }

      // Layer 2: Rich saturated elemental body crescent
      buildCrescentPath(0.95, 1.5);
      ctx.fillStyle = colOuter;
      ctx.globalAlpha = baseAlpha * Math.min(1, 0.92 * t);
      ctx.fill();

      // Layer 3: Luminous inner core band pushed toward the leading blade edge
      buildCrescentPath(0.54, safeMaxWidth * 0.16);
      ctx.fillStyle = colCore;
      ctx.globalAlpha = baseAlpha * Math.min(1, 1.05 * t);
      ctx.fill();
    }

    // Layer 4: Razor scorching pure-white leading edge (MEAC KnifeLight hot highlight!)
    buildCrescentPath(0.22, safeMaxWidth * 0.34, 0.12, 0.96);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = baseAlpha * Math.min(1, 1.25 * t);
    ctx.fill();

    // Layer 5: Koi-Fish-Grade Native 2x Per-Theme Elemental Edge Micro-Details!
    // Drawn at 2x crisp pixel precision along the ribbon arc so every weapon family feels unmistakably handcrafted!
    const detailCount = Math.min(10, Math.max(5, Math.round(safeRadius / 11)));
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      for (let d = 0; d < detailCount; d++) {
        const u = 0.14 + (d / Math.max(1, detailCount - 1)) * 0.78;
        const ang = aStart + span * u;
        const radialJitter = Math.sin(d * 3.7 + seed) * (safeMaxWidth * 0.45);
        const px = Math.round(Math.cos(ang) * (safeRadius + radialJitter + progress * 7) * 2);
        const py = Math.round(Math.sin(ang) * (safeRadius + radialJitter + progress * 7) * 2);
        ctx.globalAlpha = baseAlpha * Math.min(1, t * (0.72 + 0.28 * Math.sin(now * 0.02 + d)));

        if (theme === 'flame') {
          // Licking 2x pixel flame tongues + golden core embers
          const fh = Math.round((6 + (d % 3) * 3) * t);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px - 3, py - fh, 6, fh + 2);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(px - 2, py - fh + 2, 4, Math.max(2, fh - 1));
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(px - 1, py - Math.max(2, fh - 4), 2, Math.max(2, fh - 4));
        } else if (theme === 'frost') {
          // Faceted hexagonal 2x ice shards & diamond frost glints
          ctx.fillStyle = '#0c4a6e';
          ctx.fillRect(px - 5, py - 2, 10, 4);
          ctx.fillRect(px - 2, py - 5, 4, 10);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(px - 4, py - 1, 8, 2);
          ctx.fillRect(px - 1, py - 4, 2, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 1, py - 1, 2, 2);
        } else if (theme === 'lightning') {
          // Crackling 2x jagged Tesla micro-bolts leaping off the crescent!
          const nextU = Math.min(0.96, u + 0.11);
          const nextAng = aStart + span * nextU;
          const nx = Math.round(Math.cos(nextAng) * (safeRadius + 4) * 2);
          const ny = Math.round(Math.sin(nextAng) * (safeRadius + 4) * 2);
          const mx = Math.round((px + nx) * 0.5 + (((d + Math.floor(now / 40)) % 2 === 0 ? 1 : -1) * 9));
          const my = Math.round((py + ny) * 0.5 + (((d + Math.floor(now / 40)) % 3 - 1) * 8));
          ctx.strokeStyle = colOuter;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(mx, my);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (theme === 'sakura') {
          // Notched 2x pink cherry blossom petals spinning off the slash
          ctx.fillStyle = '#9d174d';
          ctx.fillRect(px - 4, py - 3, 8, 6);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(px - 3, py - 2, 6, 4);
          ctx.fillStyle = '#fbcfe8';
          ctx.fillRect(px - 2, py - 2, 3, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 1, py - 1, 1, 1);
        } else if (theme === 'cosmic' || theme === 'rainbow') {
          // Crisp 2x twin 4-point constellation stars sparkling inside the ribbon
          const sc = theme === 'rainbow' ? MEAC_RAINBOW[(shift + d) % MEAC_RAINBOW.length] : colCore;
          const sz = d % 2 === 0 ? 6 : 4;
          ctx.fillStyle = sc;
          ctx.fillRect(px - sz, py - 1, sz * 2, 2);
          ctx.fillRect(px - 1, py - sz, 2, sz * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 2, py - 2, 4, 4);
        } else if (theme === 'void' || theme === 'blood') {
          // Jagged dark dimensional rift shards & bright core flecks
          ctx.fillStyle = theme === 'blood' ? '#7f1d1d' : '#1e1b4b';
          ctx.fillRect(px - 5, py - 2, 10, 4);
          ctx.fillStyle = theme === 'blood' ? '#fb7185' : '#c084fc';
          ctx.fillRect(px - 3, py - 1, 6, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py - 1, 2, 2);
        } else if (theme === 'nature') {
          // Tiny serrated 2x pixel leaf with bright central vein
          ctx.fillStyle = '#052e16';
          ctx.fillRect(px - 5, py - 3, 10, 6);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(px - 4, py - 2, 8, 4);
          ctx.fillStyle = '#dcfce7';
          ctx.fillRect(px - 3, py, 6, 1);
        } else if (theme === 'ink') {
          // Sumi-e calligraphic black ink droplets + crisp white paper highlight
          const rDot = d % 2 === 0 ? 4 : 3;
          ctx.fillStyle = '#090d16';
          ctx.fillRect(px - rDot, py - rDot, rDot * 2, rDot * 2);
          ctx.fillStyle = colCore;
          ctx.fillRect(px - rDot + 1, py - rDot + 1, 2, 2);
        } else if (theme === 'neon') {
          // Cybernetic stepped pixel glitch bars (cyan / magenta offset)
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(px - 7, py - 2, 10, 2);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(px - 3, py + 1, 10, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 2, py - 1, 4, 2);
        } else if (theme === 'holy') {
          // Radiant golden 4-point cross glints
          ctx.fillStyle = '#eab308';
          ctx.fillRect(px - 5, py - 1, 10, 2);
          ctx.fillRect(px - 1, py - 7, 2, 14);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 2, py - 2, 4, 4);
        } else if (theme === 'water') {
          // Translucent foam bubbles with crisp white specular dot
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 3.5 + (d % 2) * 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 2, py - 2, 2, 2);
        } else if (theme === 'stationery') {
          // Precision millimeter ruler ticks + colorful pastel chalk dust specks!
          const chalkCols = ['#f8fafc', '#f472b6', '#facc15', '#38bdf8', '#4ade80'];
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(px - 1, py - 5, 2, 10);
          ctx.fillStyle = chalkCols[(d + seed) % chalkCols.length];
          ctx.fillRect(px + 3, py - 2, 3, 3);
          ctx.fillRect(px - 4, py + 2, 2, 2);
        } else if (theme === 'fruit') {
          // Glossy juice droplets & crisp dark seeds!
          ctx.fillStyle = colOuter;
          ctx.fillRect(px - 3, py - 3, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 2, py - 2, 2, 2);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(px + 2, py + 1, 2, 3);
        } else if (theme === 'music') {
          // Miniature pixel eighth-note dancing along the arc!
          ctx.fillStyle = colOuter;
          ctx.fillRect(px - 4, py + 1, 4, 3);
          ctx.fillRect(px - 1, py - 6, 2, 9);
          ctx.fillRect(px + 1, py - 6, 4, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 3, py + 2, 2, 1);
        }
      }
    } finally {
      ctx.restore();
    }

    // Layer 6: MeleeWeaponEffects `SlashBlink` Glint Runner at the leading razor tip!
    const leadU = flipDir >= 0 ? 0.88 - progress * 0.14 : 0.12 + progress * 0.14;
    const tipAng = aStart + span * leadU;
    const tipX = Math.cos(tipAng) * (safeRadius + safeMaxWidth * 0.32);
    const tipY = Math.sin(tipAng) * (safeRadius + safeMaxWidth * 0.32);
    const glintArm = (7 + safeMaxWidth * 0.45) * t;
    ctx.globalAlpha = baseAlpha * Math.min(1, t * 1.35);
    ctx.fillStyle = colCore;
    ctx.fillRect(tipX - glintArm, tipY - 1.5, glintArm * 2, 3);
    ctx.fillRect(tipX - 1.5, tipY - glintArm, 3, glintArm * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(tipX - glintArm * 0.75, tipY - 0.8, glintArm * 1.5, 1.6);
    ctx.fillRect(tipX - 0.8, tipY - glintArm * 0.75, 1.6, glintArm * 1.5);
  } finally {
    ctx.restore();
  }
}

/**
 * Authentic MEAC `SCCut.fx` Spatial Dimension-Cut Flash Line!
 * Draws a razor-sharp dark void split flanked by dual blazing white/colored rails + chromatic offset echo.
 */
export function drawMeacDimensionCut(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  thickness: number,
  colOuter: string,
  colCore: string,
  lifeRatio: number,
  now: number
) {
  if (
    !Number.isFinite(lifeRatio) ||
    !Number.isFinite(length) ||
    !Number.isFinite(thickness) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(angle)
  ) {
    return;
  }
  if (length <= 0 || thickness <= 0) return;
  const t = Math.max(0, Math.min(1, lifeRatio));
  if (t <= 0.01) return;
  const halfL = Math.max(0.01, length) * (0.55 + (1 - t) * 0.12);
  const w = Math.max(1.5, Math.max(0.01, thickness) * t);

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Chromatic split echo (cyan/magenta or outer/core micro-offset inspired by SCCut.fx)
    ctx.globalAlpha = baseAlpha * 0.42 * t;
    ctx.fillStyle = colOuter;
    ctx.beginPath();
    ctx.moveTo(-halfL, 0);
    ctx.lineTo(0, -w * 1.65);
    ctx.lineTo(halfL, 0);
    ctx.lineTo(0, w * 1.65);
    ctx.closePath();
    ctx.fill();

    // Sharp dark spatial rift core
    ctx.globalAlpha = baseAlpha * 0.92 * t;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.92, 0);
    ctx.lineTo(0, -w * 0.72);
    ctx.lineTo(halfL * 0.92, 0);
    ctx.lineTo(0, w * 0.72);
    ctx.closePath();
    ctx.fill();

    // Dual scorching white razor rails along upper & lower split borders
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = baseAlpha * Math.min(1, t * 1.35);
    ctx.lineWidth = Math.max(1, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.96, 0);
    ctx.lineTo(0, -w * 0.78);
    ctx.lineTo(halfL * 0.96, 0);
    ctx.lineTo(0, w * 0.78);
    ctx.closePath();
    ctx.stroke();

    // Center diamond flash star
    const fs = (6 + w * 1.8) * (0.85 + Math.sin(now * 0.04) * 0.15);
    ctx.fillStyle = colCore;
    ctx.fillRect(-fs * 1.2, -1, fs * 2.4, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.5, -fs, 3, fs * 2);
  } finally {
    ctx.restore();
  }
}

/**
 * Authentic MEAC `Vortex.fx` Polar Spiral Accretion Vortex!
 * Renders swirling logarithmic spiral arms (`puv.x += puv.y * Rotation`) with crisp pixel motes.
 */
export function drawMeacPolarVortex(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colOuter: string,
  colCore: string,
  rainbow: boolean,
  lifeRatio: number,
  now: number,
  arms = 4
) {
  if (
    !Number.isFinite(lifeRatio) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return;
  }
  if (radius <= 0) return;
  const safeRadius = Math.max(0.01, radius);
  const safeArms = Number.isFinite(arms) ? Math.max(1, Math.floor(arms)) : 4;
  const t = Math.max(0, Math.min(1, lifeRatio));
  if (t <= 0.01) return;
  const shift = Math.floor(now / 55) % MEAC_RAINBOW.length;
  const rotBase = now * 0.0085;

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    ctx.translate(x, y);
    for (let a = 0; a < safeArms; a++) {
      const baseAng = rotBase + (a * Math.PI * 2) / safeArms;
      const armCol = rainbow
        ? MEAC_RAINBOW[(shift + a) % MEAC_RAINBOW.length]
        : a % 2 === 0
        ? colOuter
        : colCore;
      ctx.strokeStyle = armCol;
      ctx.globalAlpha = baseAlpha * 0.78 * t;
      ctx.lineWidth = Math.max(1.4, (2.6 - (a % 2) * 0.6) * t);
      ctx.beginPath();
      for (let s = 0; s <= 12; s++) {
        const f = s / 12;
        const r = safeRadius * (0.28 + f * 0.92);
        const ang = baseAng + f * 1.85;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Authentic MEAC `RainbowLaser.fx` Flowing Sinusoidal Plasma Beam!
 * Multi-band undulating outer energy sheath + pulsing white core + travelling focus rings + 8-ray muzzle/impact star.
 */
export function drawMeacRainbowBeam(
  ctx: CanvasRenderingContext2D,
  len: number,
  scaleW: number,
  beamOuter: string,
  beamCore: string,
  isRainbow: boolean,
  t: number,
  ws: number,
  now: number,
  hitWall: boolean
) {
  if (
    !Number.isFinite(t) ||
    !Number.isFinite(len) ||
    !Number.isFinite(scaleW) ||
    !Number.isFinite(ws)
  ) {
    return;
  }
  if (len <= 0 || scaleW <= 0 || ws <= 0) return;
  const safeT = Math.max(0, Math.min(1, t));
  if (safeT <= 0.01) return;
  const safeLen = Math.max(0.01, len);
  const safeScaleW = Math.max(0.01, scaleW);
  const safeWs = Math.max(0.01, ws);
  const shift = Math.floor(now / 35) % MEAC_RAINBOW.length;
  const outerH = 34 * safeScaleW;

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;

    // 1. Undulating outer plasma ribbon envelope (inspired by RainbowLaser.fx coord.x + t wave!)
    ctx.globalAlpha = baseAlpha * 0.34 * safeT;
    ctx.fillStyle = isRainbow ? MEAC_RAINBOW[shift] : beamOuter;
    const waveSteps = Math.max(8, Math.min(36, Math.round(safeLen / 22)));
    ctx.beginPath();
    for (let i = 0; i <= waveSteps; i++) {
      const fx = (i / waveSteps) * safeLen;
      const swell = 1 + Math.sin(fx * 0.055 - now * 0.025) * 0.16;
      const yTop = -(outerH * 0.5) * swell;
      if (i === 0) ctx.moveTo(fx, yTop);
      else ctx.lineTo(fx, yTop);
    }
    for (let i = waveSteps; i >= 0; i--) {
      const fx = (i / waveSteps) * safeLen;
      const swell = 1 + Math.cos(fx * 0.055 - now * 0.025) * 0.16;
      ctx.lineTo(fx, (outerH * 0.5) * swell);
    }
    ctx.closePath();
    ctx.fill();

    // 2. Flowing color bands
    ctx.globalAlpha = baseAlpha * 0.92 * safeT;
    const bandTotalH = 20 * safeScaleW;
    if (isRainbow) {
      const bandH = bandTotalH / MEAC_RAINBOW.length;
      for (let i = 0; i < MEAC_RAINBOW.length; i++) {
        ctx.fillStyle = MEAC_RAINBOW[(i + shift) % MEAC_RAINBOW.length];
        ctx.fillRect(0, -bandTotalH / 2 + i * bandH, safeLen, bandH + 0.6);
      }
    } else {
      ctx.fillStyle = beamOuter;
      ctx.fillRect(0, -bandTotalH / 2, safeLen, bandTotalH);
      ctx.fillStyle = beamCore;
      ctx.fillRect(0, -bandTotalH * 0.3, safeLen, bandTotalH * 0.6);
    }

    // 3. Harmonic double-helix energy filaments weaving down the beam length!
    ctx.globalAlpha = baseAlpha * 0.85 * safeT;
    ctx.strokeStyle = isRainbow ? '#ffffff' : beamCore;
    ctx.lineWidth = Math.max(1.2, 2.2 * safeWs);
    for (const phaseOff of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i <= waveSteps; i++) {
        const fx = (i / waveSteps) * safeLen;
        const fy = Math.sin(fx * 0.075 - now * 0.032 + phaseOff) * (bandTotalH * 0.42);
        if (i === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }

    // 4. Blinding pure-white inner laser core
    ctx.globalAlpha = baseAlpha * Math.min(1, safeT * 1.4);
    const coreH = Math.max(2.5, 8.5 * safeScaleW);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -coreH / 2, safeLen, coreH);

    // 5. Travelling elliptical focus rings
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, 2 * safeWs);
    ctx.globalAlpha = baseAlpha * 0.72 * safeT;
    const spacing = 44;
    const travel = (now * 0.58) % spacing;
    const ringRx = Math.max(0.01, 4 * safeWs);
    const ringRy = Math.max(0.01, 12 * safeScaleW);
    for (let rx = 14 + travel * 0.45; rx < safeLen - 12; rx += spacing) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, ringRx, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. 8-ray Muzzle & Wall Impact Star Coronas
    const drawCorona = (cx: number, r: number, col: string) => {
      if (!Number.isFinite(cx) || !Number.isFinite(r) || r <= 0) return;
      const safeR = Math.max(0.01, r);
      ctx.save();
      try {
        ctx.translate(cx, 0);
        ctx.globalAlpha = baseAlpha * Math.min(1, safeT * 1.3);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, safeR, 0, Math.PI * 2);
        ctx.fill();
        // 4-point crisp outer rays
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-safeR * 1.45, -1.5, safeR * 2.9, 3);
        ctx.fillRect(-1.5, -safeR * 1.45, 3, safeR * 2.9);
        ctx.rotate(Math.PI / 4 + now * 0.008);
        ctx.fillStyle = isRainbow ? MEAC_RAINBOW[(shift + 2) % MEAC_RAINBOW.length] : beamCore;
        ctx.fillRect(-safeR * 1.1, -1, safeR * 2.2, 2);
        ctx.fillRect(-1, -safeR * 1.1, 2, safeR * 2.2);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.01, safeR * 0.54), 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    };

    drawCorona(0, 16 * safeScaleW, isRainbow ? MEAC_RAINBOW[shift] : beamOuter);
    if (hitWall) {
      drawCorona(safeLen, 19 * safeScaleW, isRainbow ? MEAC_RAINBOW[(shift + 3) % MEAC_RAINBOW.length] : beamOuter);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Authentic MEAC `ZenithSwordTrail.fx` Tapered Polygon Orbit Ribbon!
 * Replaces segmented round strokes with a smooth pointed ribbon + glowing white harmonic spine.
 */
export function drawMeacZenithRibbon(
  ctx: CanvasRenderingContext2D,
  trail: { x: number; y: number }[],
  colorOuter: string,
  colorCore: string,
  now: number
) {
  if (trail.length < 3) return;
  const n = trail.length;
  const leftPts: { x: number; y: number }[] = [];
  const rightPts: { x: number; y: number }[] = [];

  for (let i = 0; i < n; i++) {
    const cur = trail[i];
    const prev = trail[Math.max(0, i - 1)];
    const next = trail[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const u = i / (n - 1);
    const halfW = (1.5 + Math.pow(u, 0.85) * 9.5) * (0.9 + Math.sin(now * 0.02 + i) * 0.1);
    leftPts.push({ x: cur.x + nx * halfW, y: cur.y + ny * halfW });
    rightPts.push({ x: cur.x - nx * halfW, y: cur.y - ny * halfW });
  }

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    // Outer elemental ribbon
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
    ctx.closePath();
    ctx.fillStyle = colorOuter;
    ctx.globalAlpha = baseAlpha * 0.56;
    ctx.fill();

    // Inner bright harmonic core ribbon
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const cur = trail[i];
      const l = leftPts[i];
      const x = cur.x + (l.x - cur.x) * 0.42;
      const y = cur.y + (l.y - cur.y) * 0.42;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = n - 1; i >= 0; i--) {
      const cur = trail[i];
      const r = rightPts[i];
      ctx.lineTo(cur.x + (r.x - cur.x) * 0.42, cur.y + (r.y - cur.y) * 0.42);
    }
    ctx.closePath();
    ctx.fillStyle = colorCore;
    ctx.globalAlpha = baseAlpha * 0.88;
    ctx.fill();

    // Razor white centerline filament
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = baseAlpha * 0.9;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = Math.floor(n * 0.25); i < n; i++) {
      if (i === Math.floor(n * 0.25)) ctx.moveTo(trail[i].x, trail[i].y);
      else ctx.lineTo(trail[i].x, trail[i].y);
    }
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

/**
 * Koi-Fish-Grade Native 2x Per-Weapon Signature Accent Halo for Projectiles!
 * Guarantees that even two weapons sharing a ProjectileKind look visibly distinct in flight.
 */
export function drawHiResProjectileWeaponAccent(
  ctx: CanvasRenderingContext2D,
  weaponId: string | undefined,
  colOuter: string,
  colCore: string,
  rainbow: boolean,
  radius: number,
  now: number
) {
  if (!weaponId || !Number.isFinite(radius) || radius <= 0) return;
  const seed = hashWeaponSeed(weaponId);
  const variant = seed % 6;
  const shift = Math.floor(now / 60) % MEAC_RAINBOW.length;
  const accent = rainbow ? MEAC_RAINBOW[shift] : colCore;
  const outer = rainbow ? MEAC_RAINBOW[(shift + 2) % MEAC_RAINBOW.length] : colOuter;
  const r2 = Math.max(12, Math.round(Math.max(0.01, radius) * 2.2));

  ctx.save();
  try {
    const baseAlpha = ctx.globalAlpha;
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    if (variant === 0) {
      // Twin orbiting 2x star-diamonds
      for (let k = 0; k < 2; k++) {
        const ang = now * 0.011 + k * Math.PI + (seed % 7);
        const sx = Math.round(Math.cos(ang) * (r2 + 4));
        const sy = Math.round(Math.sin(ang) * (r2 + 4));
        ctx.fillStyle = outer;
        ctx.fillRect(sx - 3, sy - 1, 6, 2);
        ctx.fillRect(sx - 1, sy - 3, 2, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    } else if (variant === 1) {
      // Rotating dashed arcane rune bracket ring
      ctx.strokeStyle = accent;
      ctx.globalAlpha = baseAlpha * 0.72;
      ctx.lineWidth = 1.6;
      const a0 = now * 0.009 + (seed % 5);
      ctx.beginPath();
      ctx.arc(0, 0, r2 + 3, a0, a0 + 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r2 + 3, a0 + Math.PI, a0 + Math.PI + 1.1);
      ctx.stroke();
    } else if (variant === 2) {
      // Crisp 4-point corner glint ticks pulsing around core
      const p = Math.round(Math.sin(now * 0.016 + seed) * 2);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = baseAlpha * 0.85;
      ctx.fillRect(-r2 - 3 - p, -1, 4, 2);
      ctx.fillRect(r2 - 1 + p, -1, 4, 2);
      ctx.fillRect(-1, -r2 - 3 - p, 2, 4);
      ctx.fillRect(-1, r2 - 1 + p, 2, 4);
    } else if (variant === 3) {
      // 3 tiny trailing orbital motes
      for (let k = 0; k < 3; k++) {
        const ang = -now * 0.013 + (k * Math.PI * 2) / 3;
        const sx = Math.round(Math.cos(ang) * (r2 + 2));
        const sy = Math.round(Math.sin(ang) * (r2 + 2));
        ctx.fillStyle = k === 0 ? '#ffffff' : accent;
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    } else if (variant === 4) {
      // Subtle diamond prism frame
      const px0 = Math.round(-r2 * 0.75);
      const ps = Math.max(4, Math.round(r2 * 1.5));
      ctx.fillStyle = outer;
      ctx.globalAlpha = baseAlpha * 0.65;
      ctx.rotate(now * 0.006);
      ctx.fillRect(px0, px0, ps, 2);
      ctx.fillRect(px0, px0 + ps - 2, ps, 2);
      ctx.fillRect(px0, px0 + 2, 2, Math.max(0, ps - 4));
      ctx.fillRect(px0 + ps - 2, px0 + 2, 2, Math.max(0, ps - 4));
    } else {
      // Twin chevron wing-fins flanking projectile
      ctx.fillStyle = accent;
      ctx.globalAlpha = baseAlpha * 0.78;
      ctx.fillRect(-r2 - 2, -6, 5, 2);
      ctx.fillRect(-r2 - 2, 4, 5, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-r2, -5, 3, 1);
      ctx.fillRect(-r2, 4, 3, 1);
    }
  } finally {
    ctx.restore();
  }
}
