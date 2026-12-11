/**
 * Interactive Wandering Town NPCs Engine (`640×360` world coordinates matching
 * `OUTDOOR_COLLISIONS` and `drawWorldCharacter`).
 *
 * Zero `ctx.shadowBlur` anywhere — sprites are pre-baked with crisp 1px pixel
 * outlines and cached offscreen for silky 60fps performance.
 */

import { isPositionWalkable, OUTDOOR_COLLISIONS } from './collision';

export type TownNpcId = 'fox_shopkeeper' | 'corgi_instructor' | 'bear_scrub_master';

export type TownNpcZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market';

export type TownNpcActionKey =
  | 'arcade'
  | 'dungeon'
  | 'map'
  | 'fireworks'
  | 'guide'
  | 'study';

export interface TownNpcRuntime {
  id: TownNpcId;
  name: string;
  emoji: string;
  title: string;
  zone: TownNpcZone;
  x: number;
  y: number;
  facing: 'left' | 'right';
  walkPhase: number;
  homeX: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: 1 | -1;
  pauseTimer: number;
  greeting: string;
}

export interface TownNpcDialogue {
  speaker: string;
  emoji: string;
  text: string;
  actionLabel?: string;
  actionKey?: TownNpcActionKey;
  dailyGiftCoins?: number;
}

const DAILY_GIFT_STORAGE_KEY = 'dongdong_npc_gift_v1';
const DAILY_GIFT_AMOUNT = 10;

interface ZonePlacement {
  id: TownNpcId;
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  initialDir: 1 | -1;
}

/**
 * Every patrol segment `[minX, maxX]` at `y` has been verified 100% collision-free
 * against `OUTDOOR_COLLISIONS` in `collision.ts` (640×360 world coordinates).
 */
const ZONE_PLACEMENTS: Record<TownNpcZone, readonly ZonePlacement[]> = {
  // Fox Shopkeeper (yard, market, hotspring)
  yard: [
    {
      id: 'fox_shopkeeper',
      homeX: 478,
      y: 294,
      minX: 432,
      maxX: 528,
      initialDir: -1,
    },
  ],
  market: [
    {
      id: 'fox_shopkeeper',
      homeX: 176,
      y: 282,
      minX: 112,
      maxX: 248,
      initialDir: 1,
    },
  ],
  hotspring: [
    {
      id: 'bear_scrub_master',
      homeX: 374,
      y: 292,
      minX: 356,
      maxX: 396,
      initialDir: -1,
    },
    {
      id: 'fox_shopkeeper',
      homeX: 454,
      y: 314,
      minX: 422,
      maxX: 504,
      initialDir: -1,
    },
  ],
  // Corgi Instructor (station, pond, farm)
  station: [
    {
      id: 'corgi_instructor',
      homeX: 228,
      y: 296,
      minX: 168,
      maxX: 292,
      initialDir: 1,
    },
  ],
  pond: [
    {
      id: 'corgi_instructor',
      homeX: 312,
      y: 326,
      minX: 232,
      maxX: 388,
      initialDir: -1,
    },
  ],
  farm: [
    {
      id: 'corgi_instructor',
      homeX: 510,
      y: 296,
      minX: 456,
      maxX: 566,
      initialDir: -1,
    },
  ],
};

interface NpcProfile {
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  speed: number;
  greeting: string;
}

const NPC_PROFILES: Record<TownNpcId, NpcProfile> = {
  fox_shopkeeper: {
    name: '狐狸店主·阿东',
    shortName: '阿东',
    emoji: '🦊',
    title: '小镇杂货与夜市掌柜',
    speed: 22,
    greeting: '哟～欢迎光临东东小镇！今天也要开心逛逛哦～',
  },
  corgi_instructor: {
    name: '柯基教官·旺财',
    shortName: '旺财',
    emoji: '🐶',
    title: '冒险与实训总教官',
    speed: 26,
    greeting: '立正！冒险者精神满满！随时准备迎接新挑战！',
  },
  bear_scrub_master: {
    name: '壮熊搓澡师·大熊师傅',
    shortName: '大熊师傅',
    emoji: '🐻',
    title: '樱花温泉金牌搓澡大师',
    speed: 14,
    greeting: '哈哈！欢迎来樱花温泉！刚泡暖和了吧？要不要让师傅给你搓个背松松筋骨？',
  },
};

// Track per-NPC dialogue cycle index across clicks
const dialogueCursor: Record<TownNpcId, number> = {
  fox_shopkeeper: 0,
  corgi_instructor: 0,
  bear_scrub_master: 0,
};

/**
 * Spawns the wandering NPCs assigned to a given outdoor zone.
 */
export function createZoneNpcs(zone: TownNpcZone): TownNpcRuntime[] {
  const placements = ZONE_PLACEMENTS[zone];
  const colMap = OUTDOOR_COLLISIONS[zone];

  return placements.map((p) => {
    const profile = NPC_PROFILES[p.id];
    const safeX = isPositionWalkable(p.homeX, p.y, colMap)
      ? p.homeX
      : Math.max(p.minX, Math.min(p.maxX, p.homeX));

    return {
      id: p.id,
      name: profile.name,
      emoji: profile.emoji,
      title: profile.title,
      zone,
      x: safeX,
      y: p.y,
      facing: p.initialDir < 0 ? 'left' : 'right',
      walkPhase: 0,
      homeX: safeX,
      minX: p.minX,
      maxX: p.maxX,
      speed: profile.speed,
      dir: p.initialDir,
      pauseTimer: 0.9,
      greeting: profile.greeting,
    };
  });
}

/**
 * Advances gentle horizontal patrol with friendly periodic pauses while staying
 * strictly within `[minX, maxX]` and collision-free walkable ground.
 */
export function updateZoneNpcs(npcs: TownNpcRuntime[], dtSec: number): void {
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0.016));
  if (dt <= 0) return;

  for (const npc of npcs) {
    if (npc.pauseTimer > 0) {
      npc.pauseTimer = Math.max(0, npc.pauseTimer - dt);
      npc.walkPhase = 0;
      continue;
    }

    const colMap = OUTDOOR_COLLISIONS[npc.zone];
    const prevX = npc.x;
    const step = npc.dir * npc.speed * dt;
    const nextX = prevX + step;

    const hitBoundary = nextX <= npc.minX || nextX >= npc.maxX;
    const clampedX = Math.max(npc.minX, Math.min(npc.maxX, nextX));
    const walkable = isPositionWalkable(clampedX, npc.y, colMap);

    if (!walkable || hitBoundary) {
      if (walkable) {
        npc.x = clampedX;
      }
      npc.dir = npc.dir === 1 ? -1 : 1;
      npc.facing = npc.dir < 0 ? 'left' : 'right';
      npc.pauseTimer = 1.5 + Math.random() * 1.4;
      npc.walkPhase = 0;
      continue;
    }

    npc.x = clampedX;
    npc.facing = npc.dir < 0 ? 'left' : 'right';
    npc.walkPhase = (npc.walkPhase + dt * 6.4) % 4;

    // Occasional friendly pause when strolling past homeX
    const crossedHome =
      (prevX < npc.homeX && nextX >= npc.homeX) ||
      (prevX > npc.homeX && nextX <= npc.homeX);
    if (crossedHome && Math.random() < 0.35) {
      npc.pauseTimer = 1.2 + Math.random() * 1.2;
      npc.walkPhase = 0;
    }
  }
}

// =========================================================================
// HI-RES 72×96 PIXEL-ART NPC SPRITE GENERATOR & CACHE (ZERO shadowBlur)
// 1:1 native pixel density on 1280×720, matching hiResCharacterSprites.ts!
// =========================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;

const npcSpriteCache = new Map<string, HTMLCanvasElement>();

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean;
  const n = parseInt(full || '23140e', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

/**
 * 5-tone hue-shifted pixel-art color ramp: warm sunlit highlights, cool deep shadows.
 */
function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.4,
      b + (255 - b) * (f * 0.88)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.5,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.7
    );
  return {
    hi2: lift(0.42, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string
): void {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.35;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const off = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(ix0 - off, iy0 - off, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillSculptedShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yTop: number,
  yBot: number,
  halfWidthFn: (t: number) => number,
  ramp: ColorRamp,
  options?: { highlightRows?: number; shadowRows?: number; rimLeftHi?: boolean }
): void {
  const h = Math.max(1, yBot - yTop);
  const hiRows = options?.highlightRows ?? 3;
  const shRows = options?.shadowRows ?? 3;
  const rimLeftHi = options?.rimLeftHi ?? true;

  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const hw = Math.round(halfWidthFn(t));
    if (hw <= 0) continue;
    const lx = cx - hw;
    const rx = cx + hw - 1;
    hline(ctx, lx, rx, y, ramp.base);
    if (y - yTop < hiRows && hw >= 3) {
      const inset = y === yTop ? 1 : 2;
      hline(ctx, lx + inset, rx - inset - 1, y, y === yTop ? ramp.hi2 : ramp.hi);
    }
    if (rimLeftHi && hw >= 4 && t > 0.12 && t < 0.78) {
      px(ctx, lx + 1, y, ramp.hi);
    }
    if (hw >= 4 && t > 0.14) {
      px(ctx, rx, y, ramp.sh);
      if (hw >= 7 && t > 0.28) px(ctx, rx - 1, y, ramp.sh);
    }
    if (yBot - y < shRows && hw >= 2) {
      const col = y === yBot ? ramp.sh2 : ramp.sh;
      hline(ctx, lx + 1, rx - 1, y, col);
    }
  }
}

function applyPixelOutline(src: HTMLCanvasElement, outlineHex = '#23140e'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const sCtx = src.getContext('2d')!;
  const sData = sCtx.getImageData(0, 0, w, h).data;
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return (sData[(y * w + x) * 4 + 3] ?? 0) > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i]!;
        dData[i + 1] = sData[i + 1]!;
        dData[i + 2] = sData[i + 2]!;
        dData[i + 3] = sData[i + 3]!;
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

type NpcPose = 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'idle0' | 'idle1';

/**
 * Fox Shopkeeper ("🦊 狐狸店主·阿东"): Native 72×96 hi-res pixel sprite facing RIGHT.
 * Lithe, charming red-fox merchant with V-shaped diamond fox head, fluffy snowy-white
 * cheek tufts, elongated pointed orange-to-cream muzzle, huge charcoal-tipped ears,
 * warm amber/espresso eyes (with gentle blink), rolled-sleeve cream linen shirt,
 * dark fox-stocking forearms/paws, rich emerald canvas grocer apron with pocket
 * (wooden pencil + coin pouch), brass nameplate pin, knotted crimson neckerchief,
 * dark trousers, polished brown leather boots, and a massive lush swaying plume tail.
 */
function buildFoxShopkeeperSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `fox72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = npcSpriteCache.get(key);
  if (cached) return cached;

  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d')!;
  c.imageSmoothingEnabled = false;

  const cx = 37;
  const isWave = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway =
    pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -3 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -3 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  // 5-tone hue-shifted palettes
  const fur = makeRamp('#ea580c');
  const cream = makeRamp('#fff7ed');
  const linen = makeRamp('#f8ecd4');
  const apron = makeRamp('#15803d');
  const scarf = makeRamp('#dc2626');
  const pants = makeRamp('#334155');
  const boot = makeRamp('#6e3514');
  const stocking = makeRamp('#27272a');

  // -----------------------------------------------------------------------
  // 1. MASSIVE LUSH CURVING ORANGE-AND-CREAM FOX PLUME TAIL (behind body)
  // -----------------------------------------------------------------------
  const ty = 64 + bobY + tailSway;
  // Tail root connecting neatly to lower back
  fillEllipse(c, cx - 9, 68 + bobY, 6, 5, fur.sh);
  // Sweeping lush body of the plume
  fillEllipse(c, cx - 16, 67 + bobY + Math.round(tailSway * 0.5), 11, 7, fur.base);
  fillEllipse(c, cx - 21, ty - 2, 10, 8, fur.base);
  // Upper sunlit fluffy fur curve
  fillEllipse(c, cx - 19, ty - 6, 8, 4, fur.hi);
  rect(c, cx - 22, ty - 8, 6, 2, fur.hi2);
  // Deep warm underside shadow
  fillEllipse(c, cx - 17, 71 + bobY + Math.round(tailSway * 0.5), 9, 3, fur.sh);
  rect(c, cx - 22, 72 + bobY + Math.round(tailSway * 0.5), 8, 2, fur.sh2);
  // Individual layered fur tufts along plume
  rect(c, cx - 14, ty, 4, 2, fur.hi);
  rect(c, cx - 23, ty + 2, 5, 2, fur.sh);
  rect(c, cx - 17, ty - 4, 4, 2, fur.hi2);
  // Lush snowy-cream tail tip with jagged fur seam!
  fillEllipse(c, cx - 27, ty - 6, 5, 6, cream.base);
  fillEllipse(c, cx - 28, ty - 9, 3, 3, '#ffffff');
  // Jagged cream-into-orange fur interlock
  rect(c, cx - 23, ty - 9, 3, 2, cream.base);
  rect(c, cx - 22, ty - 5, 3, 2, cream.base);
  rect(c, cx - 24, ty - 2, 3, 2, cream.sh);
  rect(c, cx - 26, ty, 3, 2, cream.sh2);
  // Upturned snowy tip curl
  rect(c, cx - 31, ty - 12, 3, 3, '#ffffff');
  px(c, cx - 31, ty - 13, '#ffffff');

  // -----------------------------------------------------------------------
  // 2. SLENDER LEGS, DARK TROUSERS & POLISHED BROWN LEATHER BOOTS
  // -----------------------------------------------------------------------
  const drawFoxLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 69 + dy;
    const bootTop = 81 + dy;
    // Tailored dark trousers (slim build)
    rect(c, lx, legTop, 6, 13, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 12, isFront ? pants.hi : pants.base);
    rect(c, lx + 5, legTop, 1, 12, pants.sh2);
    // Trouser hem cuff
    hline(c, lx, lx + 5, bootTop - 1, pants.sh2);

    // Polished brown leather shopkeeper boot (sleek toe facing right)
    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 8, boot.base);
    rect(c, bx + 7, bootTop + 3, 3, 5, boot.base); // Sleek extended leather toe cap
    // Boot collar trim
    rect(c, bx, bootTop, 8, 2, boot.sh);
    hline(c, bx + 1, bx + 6, bootTop, boot.hi);
    // Polished leather specular highlights
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    rect(c, bx + 6, bootTop + 4, 3, 2, '#d97706');
    px(c, bx + 7, bootTop + 4, '#fbbf24'); // Bright polished toe glint
    // Tiny brass side ankle buckle
    rect(c, bx + 1, bootTop + 2, 2, 2, '#facc15');
    // Dark heel & crisp leather sole (ends at y = 89 -> outline y = 90)
    rect(c, bx, bootTop + 7, 10, 2, '#2a1206');
    px(c, bx + 4, bootTop + 7, '#451a03'); // Slight heel arch cut
  };

  drawFoxLeg(cx - 7 + backLegX, backLegY, false);
  drawFoxLeg(cx + 1 + frontLegX, frontLegY, true);

  // -----------------------------------------------------------------------
  // 3. SLEEK TORSO: CREAM LINEN SHIRT + EMERALD CANVAS GROCER APRON
  // -----------------------------------------------------------------------
  const torsoTop = 47 + bobY;
  const torsoBot = 70 + bobY;

  // Slender fox neck
  rect(c, cx - 3, torsoTop - 4, 6, 5, fur.base);
  rect(c, cx - 2, torsoTop - 4, 4, 2, fur.sh); // Cast shadow under chin
  rect(c, cx - 1, torsoTop - 2, 3, 3, cream.base); // Soft cream throat

  // Crisp cream linen shirt (lithe narrow shoulders & slim waist)
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 9.2 - t * 0.9,
    linen,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Subtle shirt collar edge & button placket
  rect(c, cx + 1, torsoTop + 2, 1, 7, linen.sh);

  // Rich emerald-green canvas barista/grocer apron
  // Apron waist tie fluttering slightly on left hip
  rect(c, cx - 11, torsoTop + 14, 3, 4, apron.sh);
  rect(c, cx - 12, torsoTop + 17, 2, 4, apron.base);
  // Dual shoulder straps with brass rivets
  rect(c, cx - 6, torsoTop, 2, 6, apron.base);
  rect(c, cx - 6, torsoTop, 1, 5, apron.hi);
  rect(c, cx + 5, torsoTop, 2, 6, apron.base);
  rect(c, cx + 5, torsoTop, 1, 5, apron.hi);
  // Apron chest bib
  rect(c, cx - 6, torsoTop + 4, 13, 11, apron.base);
  hline(c, cx - 6, cx + 6, torsoTop + 4, apron.hi);
  rect(c, cx - 5, torsoTop + 5, 2, 9, apron.hi);
  rect(c, cx + 5, torsoTop + 5, 2, 10, apron.sh);
  // Brass strap rivets
  px(c, cx - 5, torsoTop + 5, '#fde047');
  px(c, cx + 5, torsoTop + 5, '#fde047');

  // Brass shopkeeper nameplate pin on upper-right apron chest!
  rect(c, cx + 1, torsoTop + 7, 5, 3, '#b45309');
  rect(c, cx + 2, torsoTop + 7, 3, 2, '#facc15');
  px(c, cx + 2, torsoTop + 7, '#fef9c3');

  // Apron waist sash & lower canvas skirt
  rect(c, cx - 8, torsoTop + 14, 17, 2, apron.sh2);
  hline(c, cx - 8, cx + 8, torsoTop + 14, apron.hi);
  fillSculptedShape(
    c,
    cx,
    torsoTop + 15,
    torsoTop + 26,
    (t) => 8.5 + t * 1.4,
    apron,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Subtle woven canvas vertical crease shadows on skirt
  rect(c, cx - 4, torsoTop + 16, 1, 9, apron.sh);
  rect(c, cx + 5, torsoTop + 16, 1, 9, apron.sh);
  // Stitched light-emerald bottom hem trim
  hline(c, cx - 8, cx + 8, torsoTop + 24, apron.hi);

  // Stitched front apron pocket + TINY WOODEN PENCIL & COIN POUCH peeking out!
  const pX = cx - 4;
  const pY = torsoTop + 16;
  // Tiny wooden pencil peeking up-left out of pocket
  drawPixelLine(c, pX + 1, pY + 1, pX - 1, pY - 4, 1, '#facc15'); // Yellow wood shaft
  px(c, pX, pY - 2, '#fde047');
  px(c, pX - 1, pY - 4, '#cbd5e1'); // Metal ferrule
  px(c, pX - 2, pY - 5, '#fda4af'); // Cute pink eraser tip!
  // Plump leather coin pouch + gleaming honey coin peeking up-right out of pocket
  rect(c, pX + 5, pY - 3, 4, 4, '#92400e');
  rect(c, pX + 6, pY - 3, 2, 2, '#d97706');
  rect(c, pX + 6, pY - 4, 2, 1, '#facc15'); // Drawstring gold knot
  rect(c, pX + 8, pY - 2, 2, 2, '#fde047'); // Gleaming honey coin peeking!
  px(c, pX + 8, pY - 2, '#ffffff');
  // Pocket front cloth covering lower half of pencil & pouch
  rect(c, pX, pY, 10, 7, apron.sh);
  rect(c, pX + 1, pY + 1, 8, 5, apron.base);
  hline(c, pX, pX + 9, pY, apron.hi2); // Crisp stitched pocket lip
  rect(c, pX + 4, pY + 1, 1, 5, apron.sh); // Center pocket divider stitch

  // -----------------------------------------------------------------------
  // 4. COZY CRIMSON NECKERCHIEF KNOTTED AT NECK (with fluttering ends)
  // -----------------------------------------------------------------------
  const ny = torsoTop - 1;
  // Fluttering crimson kerchief tails trailing left
  const scarfFlutter = tailSway < 0 ? -1 : 0;
  rect(c, cx - 12, ny + 3 + scarfFlutter, 5, 4, scarf.base);
  rect(c, cx - 14, ny + 5 + scarfFlutter, 4, 4, scarf.sh);
  rect(c, cx - 11, ny + 3 + scarfFlutter, 3, 1, scarf.hi);
  px(c, cx - 13, ny + 8 + scarfFlutter, '#fde047'); // Tiny gold corner trim
  // Neck wrap band
  rect(c, cx - 8, ny, 16, 4, scarf.base);
  hline(c, cx - 7, cx + 6, ny, scarf.hi);
  hline(c, cx - 7, cx + 7, ny + 3, scarf.sh);
  // Crisp front-right knot + triangular folded neckerchief bib point
  rect(c, cx + 1, ny + 2, 5, 4, scarf.sh);
  rect(c, cx + 2, ny + 2, 3, 3, scarf.hi);
  rect(c, cx + 2, ny + 5, 4, 3, scarf.base);
  rect(c, cx + 3, ny + 7, 2, 2, scarf.sh);

  // -----------------------------------------------------------------------
  // 5. ARMS: ROLLED CREAM LINEN SLEEVES + DARK FOX-STOCKING FOREARMS/PAWS
  // -----------------------------------------------------------------------
  // Left (near-side) arm swinging naturally
  const lArmX = cx - 11;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  // Rolled linen upper sleeve
  rect(c, lArmX, lArmY, 4, 8, linen.base);
  rect(c, lArmX, lArmY, 2, 7, linen.hi);
  rect(c, lArmX + 3, lArmY + 1, 1, 7, linen.sh);
  // Rolled linen cuff fold
  rect(c, lArmX - 1, lArmY + 7, 5, 2, linen.hi2);
  hline(c, lArmX - 1, lArmX + 3, lArmY + 8, linen.sh);
  // Dark fox-stocking forearm & dainty paw
  rect(c, lArmX, lArmY + 9, 4, 6, stocking.base);
  rect(c, lArmX + 1, lArmY + 9, 1, 5, stocking.hi);
  rect(c, lArmX, lArmY + 14, 4, 3, stocking.sh2);
  px(c, lArmX + 2, lArmY + 16, '#52525b'); // Subtle dainty toe highlight

  // Right (forward) arm: waves warmly in idle1, swings briskly during walk!
  if (isWave) {
    // Raised rolled cream linen sleeve extending outward-up
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 14, torsoTop - 1, 4, linen.base);
    drawPixelLine(c, cx + 9, torsoTop + 3, cx + 13, torsoTop - 2, 2, linen.hi);
    // Crisp rolled cuff
    rect(c, cx + 13, torsoTop - 3, 3, 4, linen.hi2);
    // Dark fox-stocking forearm raised cheerfully
    drawPixelLine(c, cx + 15, torsoTop - 2, cx + 18, torsoTop - 8, 4, stocking.base);
    drawPixelLine(c, cx + 15, torsoTop - 3, cx + 17, torsoTop - 8, 1, stocking.hi);
    // Open welcoming fox paw
    fillEllipse(c, cx + 19, torsoTop - 10, 3, 3, stocking.base);
    rect(c, cx + 18, torsoTop - 11, 2, 2, '#52525b');
    px(c, cx + 18, torsoTop - 13, '#71717a'); // Dainty waving finger tips
    px(c, cx + 20, torsoTop - 12, '#71717a');
  } else {
    const rArmX = cx + 8;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 8, linen.base);
    rect(c, rArmX, rArmY, 2, 7, linen.hi);
    rect(c, rArmX + 3, rArmY + 1, 1, 7, linen.sh);
    rect(c, rArmX, rArmY + 7, 5, 2, linen.hi2);
    hline(c, rArmX, rArmX + 4, rArmY + 8, linen.sh);
    rect(c, rArmX + 1, rArmY + 9, 4, 6, stocking.base);
    rect(c, rArmX + 1, rArmY + 9, 1, 5, stocking.hi);
    rect(c, rArmX + 1, rArmY + 14, 4, 3, stocking.sh2);
    px(c, rArmX + 3, rArmY + 16, '#52525b');
  }

  // -----------------------------------------------------------------------
  // 6. HUGE CHARCOAL-TIPPED TRIANGULAR FOX EARS WITH SNOWY INNER FUR
  // -----------------------------------------------------------------------
  const headTop = 22 + bobY;
  const headBot = 44 + bobY;
  const headCx = cx + 1;

  // Back (left) tall triangular fox ear (17px tall, swept slightly back!)
  for (let row = 0; row < 17; row++) {
    const y = headTop - 15 + row;
    const w = Math.max(2, Math.round(2 + (row / 16) * 10));
    const x = headCx - 14 + Math.round((row / 16) * 3) - Math.floor(w * 0.15);
    const col = row < 5 ? '#1e293b' : row < 7 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 15) {
      px(c, x, y, fur.hi); // Sunlit outer ear rim
    }
    if (row >= 6 && w >= 5) {
      const iw = Math.max(2, w - 4);
      rect(c, x + 3, y, iw, 1, row > 11 ? '#ffffff' : cream.base);
    }
  }
  // Fluffy snowy inner ear tuft on left ear
  rect(c, headCx - 9, headTop - 3, 3, 2, '#ffffff');

  // Front (right) tall triangular fox ear (16px tall, perky forward!)
  for (let row = 0; row < 16; row++) {
    const y = headTop - 14 + row;
    const w = Math.max(2, Math.round(2 + (row / 15) * 9));
    const x = headCx + 3 + Math.round((1 - row / 15) * 4);
    const col = row < 4 ? '#1e293b' : row < 6 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 14) {
      px(c, x + w - 1, y, fur.sh);
    }
    if (row >= 6 && w >= 5) {
      const iw = Math.max(2, w - 4);
      rect(c, x + 1, y, iw, 1, row > 10 ? '#ffffff' : cream.base);
    }
  }
  rect(c, headCx + 5, headTop - 2, 2, 2, '#ffffff');

  // -----------------------------------------------------------------------
  // 7. V-SHAPED DIAMOND FOX HEAD, FLUFFY WHITE CHEEKS & POINTED MUZZLE
  // -----------------------------------------------------------------------
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      // Unmistakable V-shaped diamond fox head: sleek brow -> wide cheeks -> narrow chin!
      if (t < 0.28) return 13 * (0.58 + (t / 0.28) * 0.30);
      if (t < 0.62) return 13 * (0.88 + ((t - 0.28) / 0.34) * 0.16);
      const u = (t - 0.62) / 0.38;
      return 13 * (1.04 * (1 - u * 0.68));
    },
    fur,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );

  // Charming fox forelock hair tuft on crown
  rect(c, headCx - 4, headTop - 2, 7, 3, fur.hi);
  rect(c, headCx - 2, headTop - 3, 3, 2, fur.hi2);
  px(c, headCx + 2, headTop - 1, fur.base);

  // WIDE FLUFFY SNOWY-WHITE CHEEK TUFTS flaring dramatically!
  // Left (back) cheek plume (3 layered fur spikes!)
  rect(c, headCx - 16, headTop + 10, 6, 3, fur.base);
  rect(c, headCx - 18, headTop + 11, 4, 2, fur.hi);
  rect(c, headCx - 17, headTop + 13, 10, 4, cream.base);
  rect(c, headCx - 19, headTop + 14, 5, 2, '#ffffff');
  rect(c, headCx - 15, headTop + 17, 9, 3, cream.base);
  rect(c, headCx - 13, headTop + 19, 8, 2, cream.sh);

  // Lower snowy-white cheek & chin mask sweeping up toward snout
  fillSculptedShape(
    c,
    headCx + 1,
    headTop + 14,
    headBot,
    (t) => Math.max(3, 12.5 * (1 - t * 0.65)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );

  // ELONGATED POINTED ORANGE-TO-CREAM FOX MUZZLE projecting distinctly RIGHT!
  const snoutY = headTop + 12;
  // Upper orange nose bridge tapering outward to tip
  rect(c, headCx + 7, snoutY, 9, 3, fur.base);
  hline(c, headCx + 8, headCx + 14, snoutY, fur.hi);
  rect(c, headCx + 14, snoutY + 1, 4, 2, fur.base);
  // Lower snowy-cream pointed muzzle tapering smoothly
  rect(c, headCx + 6, snoutY + 3, 12, 4, cream.base);
  hline(c, headCx + 8, headCx + 17, snoutY + 3, '#ffffff');
  rect(c, headCx + 15, snoutY + 3, 4, 3, cream.base);
  rect(c, headCx + 7, snoutY + 7, 9, 2, cream.sh);
  // Cute dark button nose right at the tip of the pointed fox muzzle!
  rect(c, headCx + 16, snoutY + 1, 4, 3, '#1c1917');
  rect(c, headCx + 17, snoutY + 4, 2, 1, '#1c1917');
  px(c, headCx + 17, snoutY + 1, '#78716c'); // Glossy wet nose catchlight
  // Warm welcoming friendly smile along muzzle
  hline(c, headCx + 9, headCx + 15, snoutY + 6, '#7c2d12');
  px(c, headCx + 8, snoutY + 5, '#7c2d12'); // Upward smile corner
  px(c, headCx + 16, snoutY + 5, '#7c2d12');

  // -----------------------------------------------------------------------
  // 8. BRIGHT WARM AMBER/ESPRESSO EXPRESSIVE EYES (WITH GENTLE BLINK)
  // -----------------------------------------------------------------------
  const eyeY = headTop + 9;
  if (blink) {
    // Gentle warm smiling closed-eye arcs!
    hline(c, headCx - 5, headCx - 1, eyeY + 2, '#23140e');
    px(c, headCx - 6, eyeY + 3, '#23140e');
    px(c, headCx, eyeY + 3, '#23140e');

    hline(c, headCx + 5, headCx + 8, eyeY + 2, '#23140e');
    px(c, headCx + 4, eyeY + 3, '#23140e');
    px(c, headCx + 9, eyeY + 3, '#23140e');
  } else {
    // Left (near) expressive eye (4×5px, espresso pupil + warm amber iris + bright catchlight)
    rect(c, headCx - 5, eyeY, 4, 5, '#1c120c');
    hline(c, headCx - 6, headCx - 1, eyeY, '#1c120c'); // Subtle fox eyelash wing
    rect(c, headCx - 4, eyeY + 3, 3, 2, '#d97706'); // Warm amber iris
    rect(c, headCx - 3, eyeY + 4, 2, 1, '#fbbf24'); // Luminous gold iris glow
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff'); // Crisp top catchlight
    px(c, headCx - 2, eyeY + 3, '#fef3c7'); // Tiny lower sparkle

    // Right (forward) expressive eye (3×5px for crisp 3/4 perspective!)
    rect(c, headCx + 5, eyeY, 3, 5, '#1c120c');
    hline(c, headCx + 5, headCx + 8, eyeY, '#1c120c');
    rect(c, headCx + 5, eyeY + 3, 3, 2, '#d97706');
    rect(c, headCx + 6, eyeY + 4, 2, 1, '#fbbf24');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }

  // Expressive gentle fox eyebrows
  hline(c, headCx - 5, headCx - 2, eyeY - 2, fur.sh2);
  hline(c, headCx + 5, headCx + 7, eyeY - 2, fur.sh2);
  // Warm rosy cheek blushes
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 7, eyeY + 5, 2, 2, '#fda4af');

  const outlined = applyPixelOutline(raw, '#23140e');
  npcSpriteCache.set(key, outlined);
  return outlined;
}

/**
 * Corgi Instructor ("🐶 柯基教官·旺财"): Native 72×96 hi-res pixel sprite facing RIGHT.
 * Stout, broad-chested, lower-center-of-gravity athletic corgi build (visibly shorter &
 * wider than 阿东!), huge perky rounded-tip corgi ears with soft blush interiors, iconic
 * creamy-white forehead blaze & plump golden-ginger cheeks, determined cheerful eyes with
 * tiny white maro eyebrow dots, crisp forest-green peaked officer cap with glossy visor &
 * gold star insignia, tailored olive-emerald tactical training jacket with brass buttons &
 * golden shoulder epaulettes, plush snowy-white chest ruff with silver coach whistle on
 * lanyard, tan utility belt with brass buckle, sturdy laced field boots, and a cute
 * plump wiggling corgi nub tail!
 */
function buildCorgiInstructorSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `corgi72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = npcSpriteCache.get(key);
  if (cached) return cached;

  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d')!;
  c.imageSmoothingEnabled = false;

  const cx = 36;
  const isSalute = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailWag =
    pose === 'walk1' || pose === 'idle1' ? -3 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  // 5-tone hue-shifted palettes
  const fur = makeRamp('#f59e0b'); // Golden-ginger corgi coat
  const white = makeRamp('#fffbf5'); // Plush snowy-white blaze & chest ruff
  const jacket = makeRamp('#047857'); // Tailored olive-emerald tactical jacket
  const cap = makeRamp('#065f46'); // Crisp forest-green officer cap
  const pants = makeRamp('#3f4f3c'); // Olive-khaki field trousers
  const belt = makeRamp('#b45309'); // Tan leather utility belt
  const boot = makeRamp('#573014'); // Sturdy brown laced field boots

  // -----------------------------------------------------------------------
  // 1. CUTE PLUMP WIGGLING CORGI NUB TAIL (behind stout hip, left side)
  // -----------------------------------------------------------------------
  const nubY = 69 + bobY + tailWag;
  fillEllipse(c, cx - 16, nubY, 5, 5, fur.base);
  fillEllipse(c, cx - 17, nubY - 2, 4, 2, fur.hi);
  fillEllipse(c, cx - 19, nubY - 1, 3, 3, '#ffffff'); // Fluffy white tip puff
  rect(c, cx - 19, nubY + 3, 6, 2, fur.sh);
  px(c, cx - 21, nubY - 2, '#ffffff');

  // -----------------------------------------------------------------------
  // 2. STURDY SHORT CORGI LEGS & LACED FIELD BOOTS
  // -----------------------------------------------------------------------
  const drawCorgiLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 75 + dy;
    const bootTop = 81 + dy;
    // Short sturdy field trousers (thick athletic corgi thighs!)
    rect(c, lx, legTop, 8, 6, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 3, 5, isFront ? pants.hi : pants.base);
    rect(c, lx + 7, legTop, 1, 5, pants.sh2);
    // Cute snowy-white corgi ankle fur peek above boot cuff!
    rect(c, lx + 1, bootTop - 1, 6, 2, '#ffffff');

    // Sturdy laced field boot (chunky rugged profile!)
    const bx = lx - 1;
    rect(c, bx, bootTop, 9, 8, boot.base);
    rect(c, bx + 8, bootTop + 3, 3, 5, boot.base); // Sturdy rounded field toe
    // Padded leather collar cuff
    rect(c, bx, bootTop, 9, 2, boot.sh);
    hline(c, bx + 1, bx + 7, bootTop, boot.hi);
    // Highlight on leather vamp
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    rect(c, bx + 8, bootTop + 4, 2, 2, boot.hi2);
    // Crisp tan shoelace cross-stitches down instep!
    hline(c, bx + 5, bx + 7, bootTop + 2, '#fde68a');
    hline(c, bx + 6, bx + 8, bootTop + 4, '#fde68a');
    px(c, bx + 5, bootTop + 3, '#d97706');
    px(c, bx + 7, bootTop + 5, '#d97706');
    // Rugged dark tread sole (bottom at y = 89 -> outline y = 90)
    rect(c, bx, bootTop + 7, 11, 2, '#1c1917');
    px(c, bx + 3, bootTop + 8, '#3f3f46');
    px(c, bx + 7, bootTop + 8, '#3f3f46');
  };

  drawCorgiLeg(cx - 10 + backLegX, backLegY, false);
  drawCorgiLeg(cx + 2 + frontLegX, frontLegY, true);

  // -----------------------------------------------------------------------
  // 3. BROAD STOUT TORSO, TACTICAL JACKET, SNOWY CHEST RUFF, WHISTLE & BELT
  // -----------------------------------------------------------------------
  const torsoTop = 52 + bobY;
  const torsoBot = 76 + bobY;

  // Broad muscular barrel-chested tactical training jacket (visibly wider than fox!)
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 13 + Math.sin(t * Math.PI) * 2.2,
    jacket,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Tailored dark-emerald jacket lapel trim & center placket
  rect(c, cx - 2, torsoTop + 2, 2, 16, jacket.sh2);
  // Flap chest pocket on left jacket breast
  rect(c, cx - 10, torsoTop + 6, 7, 6, jacket.sh);
  rect(c, cx - 9, torsoTop + 7, 5, 4, jacket.base);
  hline(c, cx - 10, cx - 4, torsoTop + 6, jacket.hi);
  px(c, cx - 7, torsoTop + 8, '#fde047'); // Tiny brass pocket button

  // Gleaming brass buttons down jacket front
  for (const by of [torsoTop + 5, torsoTop + 9, torsoTop + 13]) {
    rect(c, cx - 3, by, 2, 2, '#facc15');
    px(c, cx - 3, by, '#fef9c3');
  }

  // PLUSH FLUFFY SNOWY-WHITE CORGI CHEST RUFF billowing out of jacket V-collar!
  fillSculptedShape(
    c,
    cx + 6,
    torsoTop,
    torsoTop + 15,
    (t) => {
      if (t < 0.3) return 7 + t * 5;
      return Math.max(2, 8.5 * (1 - ((t - 0.3) / 0.7) * 0.72));
    },
    white,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
  );
  // Layered fluffy white chest-ruff fur tufts!
  rect(c, cx + 1, torsoTop + 3, 3, 3, '#ffffff');
  rect(c, cx + 10, torsoTop + 4, 4, 4, '#ffffff');
  rect(c, cx + 12, torsoTop + 6, 3, 3, white.base);
  rect(c, cx + 4, torsoTop + 12, 4, 3, '#ffffff');
  px(c, cx + 3, torsoTop + 8, '#cbd5e1'); // Soft fur tuft groove
  px(c, cx + 9, torsoTop + 10, '#cbd5e1');

  // Crisp angled olive-emerald collar lapels framing the snowy chest ruff
  drawPixelLine(c, cx - 1, torsoTop + 1, cx + 1, torsoTop + 13, 2, jacket.hi);
  drawPixelLine(c, cx + 11, torsoTop + 1, cx + 12, torsoTop + 9, 2, jacket.sh);

  // SILVER COACH WHISTLE ON A LANYARD resting prominently on his chest ruff!
  drawPixelLine(c, cx + 2, torsoTop + 1, cx + 6, torsoTop + 7, 1, '#64748b'); // Left lanyard cord
  drawPixelLine(c, cx + 9, torsoTop + 1, cx + 7, torsoTop + 7, 1, '#94a3b8'); // Right lanyard cord
  // Metallic silver whistle body (crisp pea chamber + spout!)
  rect(c, cx + 5, torsoTop + 7, 4, 4, '#94a3b8');
  rect(c, cx + 5, torsoTop + 7, 3, 3, '#e2e8f0');
  rect(c, cx + 6, torsoTop + 7, 2, 1, '#ffffff'); // Bright metallic glint!
  rect(c, cx + 9, torsoTop + 8, 3, 2, '#cbd5e1'); // Whistle mouthpiece
  px(c, cx + 10, torsoTop + 8, '#ffffff');
  px(c, cx + 7, torsoTop + 9, '#334155'); // Whistle sound-slot detail

  // GOLDEN SHOULDER EPAULETTES on BOTH broad shoulders!
  // Left shoulder epaulette
  rect(c, cx - 14, torsoTop, 7, 3, '#d97706');
  hline(c, cx - 13, cx - 8, torsoTop, '#fde047');
  px(c, cx - 13, torsoTop + 1, '#ffffff');
  px(c, cx - 8, torsoTop + 1, '#fef08a'); // Gold pip
  // Right shoulder epaulette
  rect(c, cx + 8, torsoTop, 7, 3, '#d97706');
  hline(c, cx + 9, cx + 14, torsoTop, '#fde047');
  px(c, cx + 10, torsoTop + 1, '#ffffff');
  px(c, cx + 13, torsoTop + 1, '#fef08a');

  // TAN UTILITY BELT WITH GLEAMING BRASS BUCKLE & HIP POUCH!
  const beltY = torsoTop + 16;
  rect(c, cx - 14, beltY, 28, 4, belt.base);
  hline(c, cx - 13, cx + 13, beltY, belt.hi);
  hline(c, cx - 13, cx + 13, beltY + 3, belt.sh2);
  // Tan utility belt pouch on left hip
  rect(c, cx - 12, beltY, 6, 6, belt.sh);
  rect(c, cx - 11, beltY + 1, 4, 4, belt.hi);
  px(c, cx - 9, beltY + 3, '#fde047'); // Tiny brass clasp
  // Square gleaming brass buckle on front-right
  rect(c, cx + 1, beltY - 1, 6, 6, '#b45309');
  rect(c, cx + 2, beltY, 4, 4, '#facc15');
  rect(c, cx + 3, beltY + 1, 2, 2, belt.sh2);
  hline(c, cx + 2, cx + 5, beltY, '#fef9c3'); // Bright brass top shine

  // -----------------------------------------------------------------------
  // 4. STURDY ATHLETIC ARMS & SNOWY-WHITE CORGI PAWS
  // -----------------------------------------------------------------------
  // Left (near-side) arm with olive jacket sleeve, gold cuff stripe & snowy paw
  const lArmX = cx - 17;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 5, 11, jacket.base);
  rect(c, lArmX, lArmY, 2, 10, jacket.hi);
  rect(c, lArmX + 4, lArmY + 1, 1, 10, jacket.sh);
  hline(c, lArmX, lArmX + 4, lArmY + 9, '#fde047'); // Gold rank cuff stripe!
  // Plump snowy-white corgi paw
  fillEllipse(c, lArmX + 2, lArmY + 13, 3, 3, '#ffffff');
  rect(c, lArmX, lArmY + 14, 4, 2, white.sh);

  // Right (forward) arm: crisp drill-instructor salute in idle1!
  if (isSalute) {
    // Upper arm angled smartly outward-up
    drawPixelLine(c, cx + 12, torsoTop + 5, cx + 18, torsoTop - 1, 5, jacket.base);
    drawPixelLine(c, cx + 12, torsoTop + 4, cx + 17, torsoTop - 2, 2, jacket.hi);
    // Forearm bent crisply up toward officer cap visor!
    drawPixelLine(c, cx + 18, torsoTop - 2, cx + 16, torsoTop - 12, 5, jacket.base);
    drawPixelLine(c, cx + 17, torsoTop - 3, cx + 15, torsoTop - 11, 2, jacket.hi);
    hline(c, cx + 14, cx + 18, torsoTop - 10, '#fde047'); // Gold rank cuff stripe
    // Crisp saluting snowy-white corgi paw
    rect(c, cx + 12, torsoTop - 15, 6, 4, '#ffffff');
    hline(c, cx + 12, cx + 17, torsoTop - 12, white.sh);
    px(c, cx + 13, torsoTop - 15, '#ffffff');
  } else {
    const rArmX = cx + 11;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 5, 11, jacket.base);
    rect(c, rArmX, rArmY, 2, 10, jacket.hi);
    rect(c, rArmX + 4, rArmY + 1, 1, 10, jacket.sh);
    hline(c, rArmX, rArmX + 4, rArmY + 9, '#fde047');
    fillEllipse(c, rArmX + 3, rArmY + 13, 3, 3, '#ffffff');
    rect(c, rArmX + 1, rArmY + 14, 4, 2, white.sh);
  }

  // -----------------------------------------------------------------------
  // 5. HUGE PERKY ROUNDED-TIP CORGI EARS WITH SOFT BLUSH INTERIORS
  // -----------------------------------------------------------------------
  const headTop = 29 + bobY;
  const headBot = 52 + bobY;
  const headCx = cx + 1;

  // Left (back) HUGE rounded-tip corgi ear (18px tall, wide & adorably rounded at tip!)
  for (let row = 0; row < 18; row++) {
    const y = headTop - 14 + row;
    const t = row / 17;
    // Rounded broad corgi ear width profile (soft rounded dome tip, not sharp!)
    const w = Math.round(5 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.78) * 7.5);
    const x = headCx - 20 + Math.round(t * 5);
    rect(c, x, y, w, 1, row < 3 ? fur.hi : fur.base);
    px(c, x, y, fur.hi);
    px(c, x + w - 1, y, fur.sh);
    // Soft blush-pink inner ear!
    if (row >= 3 && row <= 15 && w >= 6) {
      const iw = Math.max(3, w - 5);
      rect(c, x + 3, y, iw, 1, row < 8 ? '#fda4af' : '#fecdd3');
    }
  }
  // Fluffy snowy ear-base tuft
  rect(c, headCx - 13, headTop - 1, 3, 3, '#fff7ed');

  // Right (front) HUGE rounded-tip corgi ear!
  for (let row = 0; row < 17; row++) {
    const y = headTop - 13 + row;
    const t = row / 16;
    const w = Math.round(4 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.78) * 6.5);
    const x = headCx + 8 + Math.round((1 - t) * 3);
    rect(c, x, y, w, 1, row < 3 ? fur.hi : fur.base);
    px(c, x + w - 1, y, fur.sh);
    if (row >= 3 && row <= 14 && w >= 6) {
      const iw = Math.max(2, w - 4);
      rect(c, x + 1, y, iw, 1, row < 8 ? '#fda4af' : '#fecdd3');
    }
  }
  rect(c, headCx + 9, headTop - 1, 2, 2, '#fff7ed');

  // -----------------------------------------------------------------------
  // 6. WIDE ADORABLE CORGI HEAD, WHITE BLAZE, MARO EYEBROW DOTS & MUZZLE
  // -----------------------------------------------------------------------
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      // Wide plump corgi head with generous chubby cheeks!
      if (t < 0.3) return 15.5 * (0.64 + (t / 0.3) * 0.28);
      if (t < 0.68) return 15.5 * (0.92 + ((t - 0.3) / 0.38) * 0.12);
      const u = (t - 0.68) / 0.32;
      return 15.5 * (1.04 * (1 - u * 0.42));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Plump golden-ginger lateral cheek tufts
  rect(c, headCx - 17, headTop + 10, 3, 5, fur.base);
  rect(c, headCx - 18, headTop + 12, 2, 3, fur.hi);

  // Iconic creamy-white corgi forehead blaze running smoothly down between the eyes!
  rect(c, headCx + 1, headTop + 2, 4, 11, '#ffffff');
  rect(c, headCx + 2, headTop + 1, 2, 2, white.hi);

  // Broad creamy-white corgi lower cheeks & cheerful rounded snout!
  fillSculptedShape(
    c,
    headCx + 2,
    headTop + 12,
    headBot,
    (t) => Math.max(5, 13.5 * (1 - t * 0.36)),
    white,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  // Sturdy friendly rounded corgi muzzle projecting right
  const snoutY = headTop + 12;
  rect(c, headCx + 10, snoutY, 9, 8, '#ffffff');
  rect(c, headCx + 11, snoutY + 7, 7, 2, white.sh);
  hline(c, headCx + 11, headCx + 17, snoutY, '#ffffff');

  // Broad shiny dark dog button nose!
  rect(c, headCx + 15, snoutY, 4, 4, '#1c1917');
  rect(c, headCx + 16, snoutY + 4, 2, 1, '#1c1917');
  rect(c, headCx + 16, snoutY, 2, 1, '#71717a'); // Wet glossy shine
  px(c, headCx + 16, snoutY + 1, '#a1a1aa');

  // Determined cheerful corgi grin (+ adorable pink tongue during salute idle1!)
  hline(c, headCx + 9, headCx + 16, snoutY + 6, '#573014');
  px(c, headCx + 8, snoutY + 5, '#573014');
  px(c, headCx + 16, snoutY + 5, '#573014');
  if (isSalute) {
    rect(c, headCx + 11, snoutY + 7, 4, 3, '#fb7185'); // Cheerful corgi pink tongue!
    rect(c, headCx + 12, snoutY + 7, 2, 1, '#fda4af');
    px(c, headCx + 12, snoutY + 9, '#e11d48');
  }

  // Expressive determined dark eyes + TINY WHITE MARO EYEBROW DOTS!
  const eyeY = headTop + 9;
  // Iconic creamy-white maro eyebrow dots perched right above both eyes!
  rect(c, headCx - 5, eyeY - 3, 3, 2, '#fff7ed');
  px(c, headCx - 4, eyeY - 3, '#ffffff');
  rect(c, headCx + 6, eyeY - 3, 3, 2, '#fff7ed');
  px(c, headCx + 7, eyeY - 3, '#ffffff');

  if (blink) {
    // Cheerful confident squinting smile arcs
    hline(c, headCx - 6, headCx - 2, eyeY + 2, '#1c1917');
    px(c, headCx - 7, eyeY + 3, '#1c1917');
    px(c, headCx - 1, eyeY + 3, '#1c1917');

    hline(c, headCx + 6, headCx + 9, eyeY + 2, '#1c1917');
    px(c, headCx + 5, eyeY + 3, '#1c1917');
    px(c, headCx + 10, eyeY + 3, '#1c1917');
  } else {
    // Left (near) sparkling dark corgi eye (4×5px)
    rect(c, headCx - 6, eyeY, 4, 5, '#1c1410');
    rect(c, headCx - 5, eyeY + 3, 3, 2, '#78350f'); // Warm chestnut iris glow
    rect(c, headCx - 6, eyeY + 1, 2, 2, '#ffffff'); // Crisp top catchlight
    px(c, headCx - 3, eyeY + 4, '#fde68a');

    // Right (forward) sparkling dark corgi eye (3×5px)
    rect(c, headCx + 6, eyeY, 3, 5, '#1c1410');
    rect(c, headCx + 6, eyeY + 3, 3, 2, '#78350f');
    rect(c, headCx + 6, eyeY + 1, 2, 2, '#ffffff');
  }

  // Rosy enthusiastic cheek blushes
  rect(c, headCx - 9, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 5, 2, 2, '#fda4af');

  // -----------------------------------------------------------------------
  // 7. CRISP FOREST-GREEN PEAKED OFFICER CAP, GLOSSY VISOR & GOLD STAR!
  // -----------------------------------------------------------------------
  const capTop = headTop - 10;
  // Structured peaked officer cap crown (flared wider at top!)
  fillSculptedShape(
    c,
    headCx,
    capTop,
    capTop + 9,
    (t) => {
      if (t < 0.35) return 11.5 + t * 5.5; // Flared crisp officer crown!
      return 13.4 - ((t - 0.35) / 0.65) * 2.2;
    },
    cap,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Dark-emerald rigid cap band + gleaming gold braid cord
  rect(c, headCx - 11, capTop + 9, 22, 3, '#022c22');
  hline(c, headCx - 11, headCx + 10, capTop + 9, '#facc15'); // Gold officer cord
  hline(c, headCx - 9, headCx + 6, capTop + 9, '#fef08a');

  // Golden star insignia centered on front-right of cap crown!
  rect(c, headCx + 3, capTop + 3, 3, 3, '#facc15');
  px(c, headCx + 4, capTop + 2, '#fde047'); // Top star point
  px(c, headCx + 2, capTop + 4, '#fde047'); // Left star point
  px(c, headCx + 6, capTop + 4, '#fde047'); // Right star point
  px(c, headCx + 3, capTop + 6, '#eab308'); // Bottom-left point
  px(c, headCx + 5, capTop + 6, '#eab308'); // Bottom-right point
  px(c, headCx + 4, capTop + 4, '#ffffff'); // Crisp center gleam!

  // Glossy dark peaked visor projecting smartly forward-right!
  rect(c, headCx + 1, capTop + 11, 15, 2, '#0f172a');
  rect(c, headCx + 4, capTop + 13, 14, 2, '#0f172a');
  rect(c, headCx + 10, capTop + 14, 9, 1, '#1e293b');
  // Glossy angled specular sheen across visor!
  hline(c, headCx + 5, headCx + 11, capTop + 12, '#475569');
  hline(c, headCx + 7, headCx + 10, capTop + 12, '#94a3b8');
  px(c, headCx + 13, capTop + 13, '#64748b');

  const outlined = applyPixelOutline(raw, '#23140e');
  npcSpriteCache.set(key, outlined);
  return outlined;
}

/**
 * Muscular Bear Scrub Master ("🐻 壮熊搓澡师·大熊师傅"): Native 72×96 hi-res pixel sprite facing RIGHT.
 * Burly, tall, broad-shouldered muscular bear physique (visibly taller & much broader than
 * both 阿东 and 旺财!) with warm chestnut-brown 5-tone fur, sculpted chest pecs & fuzzy tan
 * chest tuft, snow-white terrycloth bath towel (`浴巾`) with cobalt-blue onsen stripes wrapped
 * around waist with diagonal fold creases & tucked hip knot, folded white hand towel draped over
 * one broad shoulder, textured pink-and-cream bath scrub mitt (`搓澡巾`) on right paw, cute folded
 * mini onsen towel balanced on top of his jovial round bear head, steam-flushed rosy cheeks,
 * sparkling expressive eyes (with gentle blink), and sturdy hinoki-wood Japanese geta sandals!
 */
function buildBearScrubMasterSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `bear72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = npcSpriteCache.get(key);
  if (cached) return cached;

  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d')!;
  c.imageSmoothingEnabled = false;

  const cx = 36;
  const isFlexScrub = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  // 5-tone hue-shifted palettes
  const fur = makeRamp('#7c3f1d'); // Rich warm chestnut-brown bear fur
  const tan = makeRamp('#e9c297'); // Plush creamy-tan snout, chest tuft & inner ears
  const towel = makeRamp('#f1f5f9'); // Crisp snow-white terrycloth bath towel
  const stripe = makeRamp('#2563eb'); // Classic cobalt-blue Japanese onsen stripes
  const mitt = makeRamp('#f472b6'); // Textured rosy-pink bath scrub mitt (搓澡巾)
  const wood = makeRamp('#b45309'); // Warm hinoki-cedar wooden geta sandals

  // -----------------------------------------------------------------------
  // 1. PLUSH ROUND BEAR POM TAIL (peeking subtly behind towel on back-left)
  // -----------------------------------------------------------------------
  fillEllipse(c, cx - 16, 67 + bobY, 4, 4, fur.sh);
  fillEllipse(c, cx - 17, 66 + bobY, 3, 2, fur.base);
  px(c, cx - 18, 65 + bobY, fur.hi);

  // -----------------------------------------------------------------------
  // 2. STURDY FURRY BEAR LEGS & WOODEN JAPANESE GETA BATH SANDALS (下駄)
  // -----------------------------------------------------------------------
  const drawBearLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 73 + dy;
    const footY = 82 + dy;
    // Thick muscular furry bear calves
    rect(c, lx, legTop, 8, 10, isFront ? fur.base : fur.sh);
    rect(c, lx + 1, legTop, 3, 9, isFront ? fur.hi : fur.base);
    rect(c, lx + 7, legTop, 1, 9, fur.sh2);

    // Padded brown bear foot resting atop wooden hinoki geta sandal
    const bx = lx - 1;
    rect(c, bx, footY, 10, 4, fur.base);
    rect(c, bx + 2, footY, 6, 2, fur.hi);
    // Cute bear toe nails / pads
    px(c, bx + 9, footY + 1, tan.base);
    px(c, bx + 9, footY + 3, tan.sh);
    // Classic cobalt-blue cloth hanao thong strap across bear foot
    drawPixelLine(c, bx + 3, footY + 2, bx + 8, footY, 2, stripe.base);
    px(c, bx + 6, footY, stripe.hi2);

    // Hinoki-cedar wooden geta platform + twin dark stilts (ends at y = 89 -> outline y = 90)
    rect(c, bx - 1, footY + 4, 12, 2, wood.base);
    hline(c, bx - 1, bx + 9, footY + 4, wood.hi2);
    hline(c, bx - 1, bx + 10, footY + 5, wood.sh);
    // Twin wooden geta ha (teeth stilts)
    rect(c, bx + 1, footY + 6, 3, 2, '#5c2d0c');
    rect(c, bx + 7, footY + 6, 3, 2, '#5c2d0c');
    px(c, bx + 1, footY + 6, wood.base);
    px(c, bx + 7, footY + 6, wood.base);
  };

  drawBearLeg(cx - 10 + backLegX, backLegY, false);
  drawBearLeg(cx + 2 + frontLegX, frontLegY, true);

  // -----------------------------------------------------------------------
  // 3. MASSIVE BROAD-SHOULDERED MUSCULAR BEAR TORSO (SCULPTED PECS & TUFT)
  // -----------------------------------------------------------------------
  const torsoTop = 40 + bobY;
  const waistY = 59 + bobY;

  // Thick muscular bear neck & trapezius muscles
  rect(c, cx - 9, torsoTop - 3, 18, 5, fur.base);
  hline(c, cx - 8, cx + 7, torsoTop - 3, fur.hi);
  rect(c, cx - 6, torsoTop - 3, 12, 2, fur.sh2); // Chin cast shadow

  // Broad muscular V-tapered bear upper torso (shoulderHalfW = 16.5 — visibly huge!)
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    waistY + 4,
    (t) => 16.5 - t * 2.0 + Math.sin(t * Math.PI) * 1.2,
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Sculpted broad muscular pectoral contours (left & right pecs!)
  // Left (near) broad pec
  fillEllipse(c, cx - 6, torsoTop + 8, 6, 4, fur.hi);
  hline(c, cx - 10, cx - 3, torsoTop + 5, fur.hi2);
  hline(c, cx - 11, cx - 2, torsoTop + 12, fur.sh2); // Crisp under-pec muscle line
  // Right (forward) broad pec
  fillEllipse(c, cx + 6, torsoTop + 8, 6, 4, fur.base);
  hline(c, cx + 3, cx + 9, torsoTop + 5, fur.hi);
  hline(c, cx + 2, cx + 11, torsoTop + 12, fur.sh2);
  // Subtle sternum centerline crease & athletic ab definition above towel
  rect(c, cx, torsoTop + 6, 1, 7, fur.sh);
  hline(c, cx - 5, cx + 5, torsoTop + 16, fur.sh);

  // Plush creamy-tan fuzzy bear chest tuft curving across center chest!
  fillSculptedShape(
    c,
    cx + 1,
    torsoTop + 3,
    torsoTop + 15,
    (t) => {
      if (t < 0.35) return 5.5 + t * 5;
      return Math.max(2, 7.2 * (1 - ((t - 0.35) / 0.65) * 0.72));
    },
    tan,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
  );
  // Fluffy jagged chest-fur tuft highlights
  rect(c, cx - 3, torsoTop + 4, 2, 3, tan.hi2);
  rect(c, cx + 3, torsoTop + 5, 3, 2, tan.hi);
  px(c, cx + 1, torsoTop + 10, tan.sh);
  px(c, cx - 2, torsoTop + 9, tan.sh);

  // -----------------------------------------------------------------------
  // 4. SIGNATURE SNOW-WHITE WRAPPED BATH TOWEL (`浴巾`) WITH COBALT STRIPES
  // -----------------------------------------------------------------------
  const towelTop = waistY;
  const towelBot = 76 + bobY;

  // Main wrapped terrycloth bath towel silhouette around waist & hips
  fillSculptedShape(
    c,
    cx,
    towelTop,
    towelBot,
    (t) => 14.8 + t * 1.0,
    towel,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Plush thick rolled top waistband of towel (`y = towelTop..towelTop + 3`)
  rect(c, cx - 15, towelTop, 30, 3, '#ffffff');
  hline(c, cx - 14, cx + 14, towelTop + 3, '#cbd5e1'); // Under-roll shadow crease
  hline(c, cx - 14, cx + 13, towelTop + 2, '#e2e8f0');

  // Classic Japanese onsen DOUBLE COBALT-BLUE horizontal stripes!
  // Upper stripe band
  rect(c, cx - 15, towelTop + 5, 30, 2, stripe.base);
  hline(c, cx - 13, cx + 8, towelTop + 5, stripe.hi);
  rect(c, cx + 11, towelTop + 5, 4, 2, stripe.sh);
  // Lower double hem stripe band
  rect(c, cx - 16, towelBot - 4, 32, 2, stripe.base);
  hline(c, cx - 14, cx + 9, towelBot - 4, stripe.hi);
  rect(c, cx + 11, towelBot - 4, 5, 2, stripe.sh);
  hline(c, cx - 15, cx + 14, towelBot - 1, '#94a3b8'); // Crisp terrycloth bottom hem shadow

  // Diagonal layered fabric fold creases & overlapping front-right hip flap!
  drawPixelLine(c, cx - 11, towelTop + 4, cx - 4, towelBot - 2, 1, '#cbd5e1');
  drawPixelLine(c, cx - 3, towelTop + 6, cx + 2, towelBot - 2, 1, '#e2e8f0');
  // Overlapping vertical tucked towel flap seam on right hip
  rect(c, cx + 5, towelTop + 3, 2, towelBot - towelTop - 3, '#cbd5e1');
  rect(c, cx + 6, towelTop + 3, 1, towelBot - towelTop - 3, '#94a3b8');
  // Plump tucked knotted hip fold at front-right waist!
  rect(c, cx + 4, towelTop - 1, 6, 5, '#ffffff');
  rect(c, cx + 5, towelTop + 3, 5, 3, '#e2e8f0');
  hline(c, cx + 4, cx + 9, towelTop + 4, '#94a3b8');
  rect(c, cx + 6, towelTop + 1, 3, 1, stripe.base); // Tiny blue stripe peeking in tuck knot!

  // -----------------------------------------------------------------------
  // 5. FOLDED WHITE HAND TOWEL DRAPED OVER BROAD LEFT SHOULDER
  // -----------------------------------------------------------------------
  rect(c, cx - 16, torsoTop - 1, 8, 17, '#ffffff');
  rect(c, cx - 15, torsoTop, 5, 14, '#f8fafc');
  rect(c, cx - 9, torsoTop, 2, 16, '#cbd5e1'); // Soft fold edge shadow
  // Matching cobalt-blue end stripe & cute terrycloth fringe pixels
  rect(c, cx - 16, torsoTop + 12, 8, 2, stripe.base);
  hline(c, cx - 15, cx - 10, torsoTop + 12, stripe.hi);
  px(c, cx - 15, torsoTop + 16, '#cbd5e1');
  px(c, cx - 12, torsoTop + 16, '#cbd5e1');
  px(c, cx - 9, torsoTop + 16, '#94a3b8');

  // -----------------------------------------------------------------------
  // 6. THICK MUSCULAR BEAR ARMS + TEXTURED ROSY BATH SCRUB MITT (`搓澡巾`)!
  // -----------------------------------------------------------------------
  // Left (near-side) thick muscular bear arm swinging steadily
  const lArmX = cx - 22;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  // Broad muscular deltoid & bicep
  fillEllipse(c, lArmX + 4, lArmY + 3, 4, 4, fur.base);
  fillEllipse(c, lArmX + 3, lArmY + 1, 3, 2, fur.hi);
  rect(c, lArmX, lArmY + 4, 7, 13, fur.base);
  rect(c, lArmX + 1, lArmY + 4, 2, 11, fur.hi);
  rect(c, lArmX + 6, lArmY + 5, 1, 11, fur.sh2);
  // Strong rounded bear paw
  fillEllipse(c, lArmX + 3, lArmY + 18, 4, 3, fur.sh);
  rect(c, lArmX + 1, lArmY + 16, 4, 3, fur.base);
  px(c, lArmX + 1, lArmY + 19, tan.base);
  px(c, lArmX + 3, lArmY + 20, tan.base);

  // Right (forward) thick muscular arm wearing the TEXTURED BATH SCRUB MITT (`搓澡巾`)!
  if (isFlexScrub) {
    // Hearty proud flex raising his bath scrub mitt with sparkling soap bubbles!
    fillEllipse(c, cx + 16, torsoTop + 6, 4, 4, fur.base);
    fillEllipse(c, cx + 15, torsoTop + 4, 3, 2, fur.hi);
    // Thick muscular bicep curving outward
    drawPixelLine(c, cx + 15, torsoTop + 7, cx + 21, torsoTop + 4, 6, fur.base);
    drawPixelLine(c, cx + 15, torsoTop + 5, cx + 20, torsoTop + 2, 2, fur.hi);
    // Forearm raised briskly upward
    drawPixelLine(c, cx + 21, torsoTop + 4, cx + 20, torsoTop - 5, 5, fur.base);
    drawPixelLine(c, cx + 19, torsoTop + 3, cx + 18, torsoTop - 4, 2, fur.hi);
    // White elastic cuff of bath scrub mitt
    rect(c, cx + 17, torsoTop - 6, 7, 2, '#ffffff');
    hline(c, cx + 17, cx + 23, torsoTop - 5, '#cbd5e1');
    // Textured rosy-pink & cream bath scrub mitt (`搓澡巾`)!
    rect(c, cx + 16, torsoTop - 13, 8, 7, mitt.base);
    rect(c, cx + 17, torsoTop - 14, 6, 2, mitt.hi);
    rect(c, cx + 15, torsoTop - 10, 2, 3, mitt.base); // Mitt thumb
    // Woven crisscross scrub-cloth texture pixels!
    px(c, cx + 18, torsoTop - 12, '#fbcfe8');
    px(c, cx + 21, torsoTop - 12, '#fbcfe8');
    px(c, cx + 19, torsoTop - 10, '#fbcfe8');
    px(c, cx + 22, torsoTop - 10, '#db2777');
    px(c, cx + 18, torsoTop - 8, '#db2777');
    px(c, cx + 21, torsoTop - 8, '#fbcfe8');
    // Two sparkling pixel soap bubbles floating by the scrub mitt!
    rect(c, cx + 24, torsoTop - 16, 3, 3, '#bae6fd');
    px(c, cx + 24, torsoTop - 16, '#ffffff');
    rect(c, cx + 26, torsoTop - 11, 2, 2, '#e0f2fe');
  } else {
    const rArmX = cx + 14;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    fillEllipse(c, rArmX + 2, rArmY + 3, 4, 4, fur.base);
    fillEllipse(c, rArmX + 2, rArmY + 1, 3, 2, fur.hi);
    rect(c, rArmX, rArmY + 4, 7, 10, fur.base);
    rect(c, rArmX + 1, rArmY + 4, 2, 9, fur.hi);
    rect(c, rArmX + 6, rArmY + 5, 1, 9, fur.sh2);
    // White elastic cuff + rosy-pink textured bath scrub mitt (`搓澡巾`) on right paw!
    rect(c, rArmX, rArmY + 13, 7, 2, '#ffffff');
    hline(c, rArmX, rArmX + 6, rArmY + 14, '#cbd5e1');
    rect(c, rArmX, rArmY + 15, 8, 7, mitt.base);
    rect(c, rArmX + 1, rArmY + 15, 6, 2, mitt.hi);
    rect(c, rArmX + 7, rArmY + 17, 2, 3, mitt.base); // Mitt thumb
    rect(c, rArmX + 1, rArmY + 21, 6, 1, mitt.sh);
    // Crisscross scrub-cloth texture pixels
    px(c, rArmX + 2, rArmY + 16, '#fbcfe8');
    px(c, rArmX + 5, rArmY + 16, '#fbcfe8');
    px(c, rArmX + 3, rArmY + 18, '#db2777');
    px(c, rArmX + 6, rArmY + 18, '#fbcfe8');
    px(c, rArmX + 2, rArmY + 20, '#db2777');
    px(c, rArmX + 5, rArmY + 20, '#db2777');
  }

  // -----------------------------------------------------------------------
  // 7. PLUSH CUPPED BEAR EARS & WIDE JOVIAL ROUND BEAR HEAD
  // -----------------------------------------------------------------------
  const headTop = 17 + bobY;
  const headBot = 40 + bobY;
  const headCx = cx + 1;

  // Plush cupped round bear ears on upper corners
  // Left (back) bear ear
  fillEllipse(c, headCx - 13, headTop + 3, 5, 5, fur.base);
  fillEllipse(c, headCx - 14, headTop + 1, 3, 2, fur.hi);
  fillEllipse(c, headCx - 12, headTop + 4, 3, 3, tan.base);
  px(c, headCx - 12, headTop + 4, tan.sh);
  // Right (front) bear ear
  fillEllipse(c, headCx + 11, headTop + 3, 5, 5, fur.base);
  fillEllipse(c, headCx + 10, headTop + 1, 3, 2, fur.hi);
  fillEllipse(c, headCx + 11, headTop + 4, 3, 3, tan.base);
  px(c, headCx + 11, headTop + 4, tan.sh);

  // Wide jovial round sculpted bear head!
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      const dome = Math.sin(t * Math.PI);
      return 15.5 * (0.56 + dome * 0.46);
    },
    fur,
    { highlightRows: 3, shadowRows: 3, rimLeftHi: true }
  );

  // Soft lateral bear cheek fur tufts
  rect(c, headCx - 17, headTop + 12, 3, 5, fur.base);
  rect(c, headCx - 18, headTop + 14, 2, 3, fur.hi);

  // Prominent warm creamy-tan rounded bear snout projecting right!
  const snoutY = headTop + 10;
  fillEllipse(c, headCx + 9, snoutY + 5, 8, 6, tan.base);
  fillEllipse(c, headCx + 10, snoutY + 3, 6, 3, tan.hi2);
  rect(c, headCx + 5, snoutY + 9, 10, 2, tan.sh);

  // Large glossy dark-chocolate bear button nose!
  rect(c, headCx + 12, snoutY + 1, 6, 4, '#29150c');
  rect(c, headCx + 13, snoutY + 5, 4, 1, '#29150c');
  rect(c, headCx + 13, snoutY + 1, 3, 1, '#78523d'); // Wet glossy nose shine
  px(c, headCx + 14, snoutY + 2, '#a8836b');

  // Hearty warm friendly bear smile (joyful big grin during idle1!)
  if (isFlexScrub) {
    hline(c, headCx + 7, headCx + 15, snoutY + 7, '#451a03');
    rect(c, headCx + 9, snoutY + 8, 5, 3, '#fb7185'); // Hearty laughing smile!
    hline(c, headCx + 9, headCx + 13, snoutY + 8, '#ffffff');
    px(c, headCx + 6, snoutY + 6, '#451a03');
  } else {
    hline(c, headCx + 8, headCx + 15, snoutY + 7, '#451a03');
    px(c, headCx + 7, snoutY + 6, '#451a03');
    px(c, headCx + 16, snoutY + 6, '#451a03');
    px(c, headCx + 14, snoutY + 6, '#451a03'); // Nose-to-mouth philtrum line
  }

  // Expressive sparkling bear eyes + thick warm friendly brows!
  const eyeY = headTop + 8;
  // Thick reassuring bear eyebrows
  rect(c, headCx - 6, eyeY - 3, 5, 2, fur.sh2);
  rect(c, headCx + 5, eyeY - 3, 4, 2, fur.sh2);

  if (blink || isFlexScrub) {
    // Hearty warm laughing/blinking closed-eye arcs (^ ^)
    hline(c, headCx - 6, headCx - 2, eyeY + 1, '#1c120c');
    px(c, headCx - 7, eyeY + 2, '#1c120c');
    px(c, headCx - 1, eyeY + 2, '#1c120c');

    hline(c, headCx + 5, headCx + 8, eyeY + 1, '#1c120c');
    px(c, headCx + 4, eyeY + 2, '#1c120c');
    px(c, headCx + 9, eyeY + 2, '#1c120c');
  } else {
    // Left (near) sparkling dark bear eye
    rect(c, headCx - 6, eyeY, 4, 4, '#1c120c');
    rect(c, headCx - 5, eyeY + 2, 3, 2, '#78350f');
    rect(c, headCx - 6, eyeY, 2, 2, '#ffffff'); // Bright catchlight
    // Right (forward) sparkling dark bear eye
    rect(c, headCx + 5, eyeY, 3, 4, '#1c120c');
    rect(c, headCx + 5, eyeY + 2, 3, 2, '#78350f');
    rect(c, headCx + 5, eyeY, 2, 2, '#ffffff');
  }

  // Warm steam-flushed rosy bathhouse cheeks!
  rect(c, headCx - 9, eyeY + 5, 4, 2, '#fb7185');
  px(c, headCx - 8, eyeY + 5, '#fda4af');
  rect(c, headCx + 7, eyeY + 5, 3, 2, '#fb7185');
  px(c, headCx + 8, eyeY + 5, '#fda4af');

  // -----------------------------------------------------------------------
  // 8. CUTE FOLDED WHITE MINI ONSEN TOWEL BALANCED ON TOP OF HIS HEAD!
  // -----------------------------------------------------------------------
  const htY = headTop - 6;
  // Folded fluffy snow-white mini bath towel resting snugly between bear ears
  rect(c, headCx - 7, htY + 1, 14, 6, '#ffffff');
  hline(c, headCx - 6, headCx + 5, htY, '#ffffff'); // Rounded top terrycloth puff
  hline(c, headCx - 7, headCx + 6, htY + 3, '#cbd5e1'); // Layered middle fold crease!
  hline(c, headCx - 7, headCx + 6, htY + 6, '#94a3b8'); // Bottom cast shadow onto crown
  // Matching cobalt-blue mini onsen stripe accent on towel edge
  rect(c, headCx + 3, htY + 1, 2, 2, stripe.base);
  rect(c, headCx + 3, htY + 4, 2, 2, stripe.sh);
  // Subtle rising hot-spring steam wisp pixels above head towel when flexing!
  if (isFlexScrub) {
    px(c, headCx - 3, htY - 2, '#e0f2fe');
    px(c, headCx - 2, htY - 4, '#ffffff');
    px(c, headCx + 4, htY - 3, '#e0f2fe');
  }

  const outlined = applyPixelOutline(raw, '#23140e');
  npcSpriteCache.set(key, outlined);
  return outlined;
}

function getNpcSprite(id: TownNpcId, pose: NpcPose, blink: boolean): HTMLCanvasElement {
  if (id === 'fox_shopkeeper') return buildFoxShopkeeperSprite(pose, blink);
  if (id === 'bear_scrub_master') return buildBearScrubMasterSprite(pose, blink);
  return buildCorgiInstructorSprite(pose, blink);
}

/**
 * Draws a wandering Town NPC at feet-centered `(npc.x, npc.y)` in `640×360`
 * world coordinates (matching `drawWorldCharacter`), rendering native `72×96`
 * sprites into the exact `36×48` world footprint (1:1 density on `1280×720`),
 * plus a crisp floating nameplate tag clamped strictly inside `[38, 602]`.
 * Zero `ctx.shadowBlur`.
 */
export function drawTownNpc(
  ctx: CanvasRenderingContext2D,
  npc: TownNpcRuntime,
  timeMs: number,
  isHovered = false
): void {
  const isPaused = npc.pauseTimer > 0;
  let pose: NpcPose;
  if (isPaused) {
    pose = Math.floor(timeMs / 560) % 2 === 0 ? 'idle0' : 'idle1';
  } else {
    const step = Math.floor(npc.walkPhase) % 4;
    pose =
      step === 0
        ? 'walk0'
        : step === 1
          ? 'walk1'
          : step === 2
            ? 'walk2'
            : 'walk3';
  }

  // Gentle staggered natural eye blink (~every 3.6-4.1s for 160ms)
  const blink =
    npc.id === 'fox_shopkeeper'
      ? timeMs % 3600 > 3440
      : npc.id === 'bear_scrub_master'
        ? (timeMs + 900) % 4100 > 3940
        : (timeMs + 1700) % 3900 > 3740;

  const sprite = getNpcSprite(npc.id, pose, blink);
  const drawX = Math.round(npc.x);
  const drawY = Math.round(npc.y);

  // 1. Crisp pixel ground contact shadow
  const shadowHalfW =
    npc.id === 'bear_scrub_master' ? 13 : npc.id === 'corgi_instructor' ? 11 : 10;
  ctx.fillStyle = 'rgba(20, 12, 8, 0.30)';
  ctx.fillRect(drawX - shadowHalfW, drawY - 2, shadowHalfW * 2, 4);
  ctx.fillRect(drawX - shadowHalfW + 2, drawY - 3, (shadowHalfW - 2) * 2, 6);

  // 2. Crisp pixel hover selection brackets under feet (zero shadowBlur!)
  if (isHovered) {
    const pulse = Math.floor(timeMs / 240) % 2;
    ctx.fillStyle = pulse === 0 ? '#fde047' : '#f59e0b';
    const rx = shadowHalfW + 3;
    ctx.fillRect(drawX - rx, drawY - 3, 4, 1);
    ctx.fillRect(drawX + rx - 4, drawY - 3, 4, 1);
    ctx.fillRect(drawX - rx, drawY + 2, 4, 1);
    ctx.fillRect(drawX + rx - 4, drawY + 2, 4, 1);
    ctx.fillRect(drawX - rx - 1, drawY - 2, 1, 4);
    ctx.fillRect(drawX + rx, drawY - 2, 1, 4);
  }

  // 3. Draw native 72×96 crisp hi-res pixel sprite into exact 36×48 world footprint
  const gentleIdleBounce = isPaused && Math.floor(timeMs / 560) % 2 === 1 ? -1 : 0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (npc.facing === 'left') {
    ctx.translate(
      Math.round(drawX + NPC_WORLD_W / 2),
      Math.round(drawY - NPC_WORLD_H + 3 + gentleIdleBounce)
    );
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, 0, 0, NPC_WORLD_W, NPC_WORLD_H);
  } else {
    ctx.drawImage(
      sprite,
      Math.round(drawX - NPC_WORLD_W / 2),
      Math.round(drawY - NPC_WORLD_H + 3 + gentleIdleBounce),
      NPC_WORLD_W,
      NPC_WORLD_H
    );
  }
  ctx.restore();

  // 4. Crisp floating wood/parchment nameplate badge (clamped inside [38, 602], 16:10-safe!)
  ctx.save();
  const profile = NPC_PROFILES[npc.id];
  const label = isHovered
    ? `💬 ${profile.shortName} · 点击聊天`
    : `${npc.emoji} ${profile.shortName}`;
  ctx.font = isHovered
    ? 'bold 9px "Microsoft YaHei", "PingFang SC", sans-serif'
    : 'bold 8px "Microsoft YaHei", "PingFang SC", sans-serif';

  const textW = Math.ceil(ctx.measureText(label).width);
  const padX = isHovered ? 6 : 5;
  const boxW = Math.max(isHovered ? 74 : 44, textW + padX * 2);
  const boxH = isHovered ? 16 : 13;
  const bobPhaseOffset =
    npc.id === 'fox_shopkeeper' ? 0 : npc.id === 'corgi_instructor' ? 1.8 : 3.4;
  const bob = Math.round(Math.sin(timeMs / 340 + bobPhaseOffset) * 1.2);
  const headWorldH = npc.id === 'corgi_instructor' ? 39 : 43;
  const bx = Math.max(38, Math.min(602 - boxW, Math.round(drawX - boxW / 2)));
  const by = Math.max(6, Math.round(drawY - headWorldH - (isHovered ? 18 : 14) + bob));

  // Crisp 1px pixel drop shadow (zero shadowBlur)
  ctx.fillStyle = 'rgba(30, 15, 6, 0.36)';
  ctx.fillRect(bx + 1, by + 2, boxW, boxH);

  // Outer pixel wood / warm-gold border
  ctx.fillStyle = isHovered ? '#b45309' : '#593318';
  ctx.fillRect(bx, by, boxW, boxH);

  // Warm parchment fill
  ctx.fillStyle = isHovered ? '#fef9c3' : '#fffbeb';
  ctx.fillRect(bx + 1, by + 1, boxW - 2, boxH - 2);

  // Crisp top highlight bevel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 1, by + 1, boxW - 2, 1);

  // Small pointer triangle toward NPC head
  const tailX = Math.max(bx + 5, Math.min(bx + boxW - 6, drawX));
  ctx.fillStyle = isHovered ? '#b45309' : '#593318';
  ctx.fillRect(tailX - 2, by + boxH, 5, 1);
  ctx.fillRect(tailX - 1, by + boxH + 1, 3, 2);
  ctx.fillStyle = isHovered ? '#fef9c3' : '#fffbeb';
  ctx.fillRect(tailX - 1, by + boxH - 1, 3, 2);

  // Tag text
  ctx.fillStyle = isHovered ? '#78350f' : '#451a03';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);

  // Tiny twinkling pixel star on hover
  if (isHovered && Math.floor(timeMs / 280) % 2 === 0) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx + boxW - 2, by - 3, 3, 1);
    ctx.fillRect(bx + boxW - 1, by - 4, 1, 3);
  }

  ctx.restore();
}

// =========================================================================
// CONTEXTUAL DIALOGUE ENGINE + ONCE-DAILY +10 HONEY COIN GREETING GIFT
// =========================================================================

function getLocalCalendarDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function tryClaimDailyNpcGift(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const today = getLocalCalendarDateKey();
    const lastClaimed = window.localStorage.getItem(DAILY_GIFT_STORAGE_KEY);
    if (lastClaimed === today) {
      return undefined;
    }
    window.localStorage.setItem(DAILY_GIFT_STORAGE_KEY, today);
    return DAILY_GIFT_AMOUNT;
  } catch {
    return undefined;
  }
}

interface DialogueTemplate {
  text: string;
  actionLabel?: string;
  actionKey?: TownNpcActionKey;
}

function getFoxDialoguePool(
  zone: TownNpcZone,
  skyMode: 'day' | 'sunset' | 'night'
): DialogueTemplate[] {
  const skyFireworkTip: DialogueTemplate =
    skyMode === 'night'
      ? {
          text: '今晚的星空雨夜美极啦！直接点击夜空就能燃放樱花、爱心或赛博霓虹像素烟花，点我也能一键放一场烟花秀哦～',
          actionLabel: '🎆 来一场星空烟花秀',
          actionKey: 'fireworks',
        }
      : {
          text: '悄悄告诉你：切到黄昏或星空夜晚再点击天空，就能亲手燃放 5 种图案的像素烟花！现在也可以先放一轮庆祝烟花试试手气～',
          actionLabel: '🎆 立刻燃放像素烟花',
          actionKey: 'fireworks',
        };

  const zoneFlavor: DialogueTemplate =
    zone === 'market'
      ? {
          text: '欢迎来福瑞夜市逛吃！摊位上的狐狸拉面和扭蛋机都是小镇招牌，想俯瞰整个像素小镇的话，记得坐电梯去「3D 浮空像素岛」打卡哦！',
          actionLabel: '🗺️ 打开世界地图·去3D浮空岛',
          actionKey: 'map',
        }
      : zone === 'hotspring'
        ? {
            text: '泡完樱花温泉整个人都轻飘飘的～如果你还不知道小镇藏了哪些宝藏玩法，翻翻我整理的《小镇游玩指南》绝对不亏！',
            actionLabel: '📖 查看小镇游玩指南',
            actionKey: 'guide',
          }
        : {
            text: '欢迎来到小屋庭院！推开门就能进客厅与学习书房，往高处还能直达「3D 浮空像素岛」，从空中俯瞰整座像素世界超治愈～',
            actionLabel: '🗺️ 打开小镇全景地图',
            actionKey: 'map',
          };

  const pool: DialogueTemplate[] =
    skyMode === 'night'
      ? [
          skyFireworkTip,
          zoneFlavor,
          {
            text: '听说阁楼那扇神秘的「404 门」里藏着超上头的猛鬼躺平发育玩法！建炮塔、升铁门、守到天亮，晚上玩氛围感直接拉满～',
            actionLabel: '🎮 去街机厅 / 探索秘密玩法',
            actionKey: 'arcade',
          },
          {
            text: '逛累了就回屋里翻翻「学习书房」吧！里面整理了满满的编程技术笔记，还有 CS 知识问答挑战可以一边刷题一边赚蜜罐币！',
            actionLabel: '📚 前往学习书房 & CS 问答',
            actionKey: 'study',
          },
          {
            text: '我们街机厅已经收齐了整整 24 款复古像素小游戏！从俄罗斯方块、贪吃蛇到节奏音游应有尽有，要不要去刷新一下高分榜？',
            actionLabel: '🕹️ 打开 24 合一像素街机厅',
            actionKey: 'arcade',
          },
        ]
      : [
          zoneFlavor,
          skyFireworkTip,
          {
            text: '街机厅里整整 24 款经典像素小游戏全部免投币畅玩！而且二楼阁楼的「404 秘密门」还能触发猛鬼躺平发育模式，胆大就去试试看～',
            actionLabel: '🕹️ 前往 24 款像素街机厅',
            actionKey: 'arcade',
          },
          {
            text: '学习与摸鱼要两手抓！去「学习书房」不仅能逛技术笔记库，还能挑战 CS 计算机知识问答，答对题目有丰厚蜜罐币奖励哦！',
            actionLabel: '📚 打开学习书房',
            actionKey: 'study',
          },
          {
            text: '第一次来东东小镇？点开游玩指南可以一眼看清钓鱼、种田、地牢、3D 浮空岛和隐藏星穹宝藏的全部秘密路线！',
            actionLabel: '📖 打开小镇游玩指南',
            actionKey: 'guide',
          },
        ];

  return pool;
}

function getCorgiDialoguePool(
  zone: TownNpcZone,
  skyMode: 'day' | 'sunset' | 'night'
): DialogueTemplate[] {
  const dungeonTip: DialogueTemplate = {
    text: '立正！冒险者注意：像素地牢里不仅有刺激的「Boss Rush 连战」模式，墙面出现细微裂纹的地方还藏着「隐藏暗墙秘室」，一拳轰开必有惊喜！',
    actionLabel: '⚔️ 出发挑战像素地牢',
    actionKey: 'dungeon',
  };

  const atticTip: DialogueTemplate = {
    text: '特训情报汇报！小屋阁楼角落的「404 门」可不是普通彩蛋——推开它就能进入猛鬼躺平发育攻防战，记得优先升床和修大门！',
    actionLabel: '🕹️ 打开街机 / 挑战模式',
    actionKey: 'arcade',
  };

  const studyTip: DialogueTemplate = {
    text: '头脑和身手一样重要！去学习书房刷几道「CS 知识问答」或者复习技术笔记，既能涨经验又能拿蜜罐币，教官给你打满分！',
    actionLabel: '📚 进入学习书房 & CS 问答',
    actionKey: 'study',
  };

  const skyIslandTip: DialogueTemplate = {
    text: '站台列车快进站啦！顺便一提，打开小镇世界地图可以直接传送到「3D 浮空像素岛」和各大景点，省腿又拉风！',
    actionLabel: '🗺️ 打开世界地图传送',
    actionKey: 'map',
  };

  const fireworkTip: DialogueTemplate = {
    text:
      skyMode === 'night'
        ? '夜晚巡逻完毕，天空视野极佳！随时可以发射一波信号烟花点亮夜空，五种像素礼花轮番绽放超带感！'
        : '虽然现在天还亮着，但教官特批演习礼花！点一下就能朝天空发射一组彩色像素烟花，切到夜晚看更是绝美！',
    actionLabel: '🎆 发射庆祝烟花秀',
    actionKey: 'fireworks',
  };

  const arcadeTip: DialogueTemplate = {
    text: '想练反应速度和手速？街机厅里足足 24 款硬核与休闲像素游戏任你挑，每天来热身五分钟，地牢走位直接起飞！',
    actionLabel: '🎮 启动 24 游戏街机厅',
    actionKey: 'arcade',
  };

  if (skyMode === 'night') {
    return [fireworkTip, dungeonTip, atticTip, studyTip, arcadeTip, skyIslandTip];
  }
  if (zone === 'station') {
    return [skyIslandTip, dungeonTip, atticTip, studyTip, arcadeTip, fireworkTip];
  }
  if (zone === 'pond') {
    return [dungeonTip, studyTip, arcadeTip, skyIslandTip, atticTip, fireworkTip];
  }
  // farm
  return [dungeonTip, atticTip, arcadeTip, studyTip, skyIslandTip, fireworkTip];
}

function getBearDialoguePool(
  skyMode: 'day' | 'sunset' | 'night'
): DialogueTemplate[] {
  const scrubWelcome: DialogueTemplate =
    skyMode === 'night'
      ? {
          text: '哈哈！星空下的樱花温泉最解乏啦！刚泡软身子吧？来木台边坐会儿，大熊师傅用独门搓澡巾给你松松肩颈——顺便点点夜空还能看烟花秀呢！',
          actionLabel: '🎆 在温泉夜空放一轮烟花',
          actionKey: 'fireworks',
        }
      : {
          text: '哈哈，小友欢迎光临樱花温泉！走累了就先下池子泡透，再让大熊师傅给你来套「招牌樱花搓澡＋熊掌肩颈推拿」，保准搓完浑身轻飘飘！',
          actionLabel: '📖 查看温泉与小镇游玩指南',
          actionKey: 'guide',
        };

  const soakTip: DialogueTemplate = {
    text: '听大熊师傅一句劝：泡温泉讲究“先暖后松”！直接点旁边的竹石汤池就能下水泡汤，四十二度樱花泉水热气腾腾，连疲惫都能一起泡化掉～',
    actionLabel: '📖 打开小镇游玩指南',
    actionKey: 'guide',
  };

  const stargazeTip: DialogueTemplate = {
    text: '搓完澡吹着晚风看星星才叫享受！切到星空夜色就能在木栈道仰望银河，想站得更高看全景的话，打开世界地图还能直达「3D 浮空像素岛」哦！',
    actionLabel: '🗺️ 打开世界地图·去浮空岛',
    actionKey: 'map',
  };

  const muscleBanter: DialogueTemplate = {
    text: '别看师傅整天系着浴巾守在汤池边，这身结实熊掌可是天天帮冒险者搓背练出来的！下像素地牢前记得先来泡个汤活络筋骨，走位包你稳如泰山！',
    actionLabel: '⚔️ 精神满满去挑战像素地牢',
    actionKey: 'dungeon',
  };

  const honeyMilkTip: DialogueTemplate = {
    text: '搓完澡喝一杯冰镇蜂蜜牛奶，再去小屋书房看看技术笔记、刷两道 CS 知识问答，劳逸结合才是真正的高手养生之道！哈哈！',
    actionLabel: '📚 前往学习书房 & CS 问答',
    actionKey: 'study',
  };

  return skyMode === 'night'
    ? [scrubWelcome, stargazeTip, soakTip, muscleBanter, honeyMilkTip]
    : [scrubWelcome, soakTip, stargazeTip, muscleBanter, honeyMilkTip];
}

/**
 * Returns the next charming contextual dialogue line for an NPC, cycling smoothly
 * through lore & gameplay tips. Grants a once-per-calendar-day `+10 🍯` greeting gift
 * tracked via `localStorage` key `dongdong_npc_gift_v1`.
 */
export function getNpcDialogue(
  npc: TownNpcRuntime,
  skyMode: 'day' | 'sunset' | 'night'
): TownNpcDialogue {
  const pool =
    npc.id === 'fox_shopkeeper'
      ? getFoxDialoguePool(npc.zone, skyMode)
      : npc.id === 'bear_scrub_master'
        ? getBearDialoguePool(skyMode)
        : getCorgiDialoguePool(npc.zone, skyMode);

  const idx = dialogueCursor[npc.id] % pool.length;
  dialogueCursor[npc.id] = (idx + 1) % pool.length;
  const chosen = pool[idx]!;

  const dailyGiftCoins = tryClaimDailyNpcGift();
  const giftSuffix = dailyGiftCoins
    ? npc.id === 'bear_scrub_master'
      ? ` ✨（温泉元气问候奖励：+${dailyGiftCoins} 🍯 蜜罐币已送达！）`
      : ` ✨（每日初次问候奖励：+${dailyGiftCoins} 🍯 蜜罐币已送达！）`
    : '';

  return {
    speaker: `${npc.name} · ${npc.title}`,
    emoji: npc.emoji,
    text: `${chosen.text}${giftSuffix}`,
    actionLabel: chosen.actionLabel,
    actionKey: chosen.actionKey,
    ...(dailyGiftCoins !== undefined ? { dailyGiftCoins } : {}),
  };
}
