import { rect, bevelRect } from './pixelRenderer';
import type { BiomeBackdropStyle, BiomeDef } from './dungeonBiomes';
import type { RoguelikeRoomDef } from './roguelikeDungeon';
import type { EarshotSfxId } from './earshotAudio';
import { drawModularDestructible } from './modularHdSprites';

// ============================================================================
// 24-Biome Skinned Breakable Props (可破坏物 · 雕像/灯柱/火盆/陶罐/木箱/晶簇)
// 18 bespoke pixel-art variants with intact AND persistent broken-rubble sprites,
// plus material-specific Earshot break SFX!
// ============================================================================

export type DestructibleVariant =
  | 'stoneStatue'
  | 'goldenStatue'
  | 'streetLamp'
  | 'crystalLamp'
  | 'oilBrazier'
  | 'vaseUrn'
  | 'woodCrate'
  | 'clayPot'
  | 'sporeJar'
  | 'candyJar'
  | 'bookStack'
  | 'chalkBox'
  | 'officeBox'
  | 'cyberPod'
  | 'iceUrn'
  | 'crystalPot'
  | 'brassKeg'
  | 'boneUrn';

export type DestructibleMaterial = 'stone' | 'glass' | 'wood' | 'pottery' | 'crystal';

export interface RoomDestructible {
  id: string;
  x: number; // bottom-center X
  y: number; // resting surface Y
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  variant: DestructibleVariant;
  hurtFlash: number;
  wobbleMs: number;
  broken: boolean;
  breakAnimMs?: number;
  flipDir?: 1 | -1;
}

export type DestructibleDropResult =
  | { kind: 'none' }
  | { kind: 'energy'; orbs: number }
  | { kind: 'gold'; coins: number };

/**
 * Exact drop odds:
 * - ~72% nothing
 * - ~22% small energy orbs (1-2 orbs)
 * - ~6% gold coin burst (1-2 coins)
 */
export function rollDestructibleDrop(): DestructibleDropResult {
  const r = Math.random();
  if (r < 0.06) {
    return { kind: 'gold', coins: Math.random() < 0.4 ? 2 : 1 };
  }
  if (r < 0.28) {
    return { kind: 'energy', orbs: Math.random() < 0.4 ? 2 : 1 };
  }
  return { kind: 'none' };
}

export function getDestructibleMaterial(variant: DestructibleVariant): DestructibleMaterial {
  switch (variant) {
    case 'stoneStatue':
    case 'goldenStatue':
      return 'stone';
    case 'streetLamp':
    case 'crystalLamp':
    case 'oilBrazier':
    case 'sporeJar':
    case 'candyJar':
    case 'iceUrn':
      return 'glass';
    case 'woodCrate':
    case 'brassKeg':
    case 'bookStack':
    case 'chalkBox':
    case 'officeBox':
      return 'wood';
    case 'clayPot':
    case 'vaseUrn':
    case 'boneUrn':
      return 'pottery';
    case 'crystalPot':
    case 'cyberPod':
      return 'crystal';
  }
}

export function getDestructibleBreakSfx(variant: DestructibleVariant): EarshotSfxId {
  const mat = getDestructibleMaterial(variant);
  switch (mat) {
    case 'stone':
      return 'break_stone';
    case 'glass':
      return 'break_glass';
    case 'wood':
      return 'break_wood';
    case 'pottery':
      return 'break_pottery';
    case 'crystal':
      return 'break_crystal';
  }
}

const BIOME_DESTRUCTIBLES: Record<BiomeBackdropStyle, readonly DestructibleVariant[]> = {
  forest: ['stoneStatue', 'streetLamp', 'woodCrate', 'clayPot', 'oilBrazier'],
  temple: ['goldenStatue', 'stoneStatue', 'oilBrazier', 'vaseUrn', 'clayPot'],
  snow: ['stoneStatue', 'crystalLamp', 'iceUrn', 'streetLamp', 'woodCrate'],
  fungal: ['stoneStatue', 'crystalLamp', 'sporeJar', 'oilBrazier', 'woodCrate'],
  swamp: ['stoneStatue', 'streetLamp', 'sporeJar', 'oilBrazier', 'clayPot'],
  candy: ['goldenStatue', 'crystalLamp', 'candyJar', 'vaseUrn', 'woodCrate'],
  sakura: ['stoneStatue', 'streetLamp', 'vaseUrn', 'clayPot', 'oilBrazier'],
  toybox: ['goldenStatue', 'streetLamp', 'candyJar', 'woodCrate', 'brassKeg'],
  castle: ['stoneStatue', 'oilBrazier', 'streetLamp', 'woodCrate', 'vaseUrn'],
  crystal: ['stoneStatue', 'crystalLamp', 'crystalPot', 'vaseUrn', 'oilBrazier'],
  school: ['stoneStatue', 'streetLamp', 'chalkBox', 'bookStack', 'vaseUrn'],
  office: ['goldenStatue', 'streetLamp', 'officeBox', 'bookStack', 'crystalLamp'],
  prison: ['stoneStatue', 'oilBrazier', 'streetLamp', 'boneUrn', 'woodCrate'],
  pyramid: ['goldenStatue', 'oilBrazier', 'vaseUrn', 'clayPot', 'boneUrn'],
  steampunk: ['goldenStatue', 'streetLamp', 'brassKeg', 'oilBrazier', 'woodCrate'],
  library: ['stoneStatue', 'streetLamp', 'bookStack', 'vaseUrn', 'crystalLamp'],
  volcano: ['stoneStatue', 'oilBrazier', 'brassKeg', 'clayPot', 'vaseUrn'],
  alien: ['stoneStatue', 'crystalLamp', 'cyberPod', 'sporeJar', 'crystalPot'],
  cyber: ['goldenStatue', 'crystalLamp', 'cyberPod', 'streetLamp', 'officeBox'],
  ocean: ['stoneStatue', 'crystalLamp', 'vaseUrn', 'woodCrate', 'clayPot'],
  astral: ['goldenStatue', 'crystalLamp', 'crystalPot', 'vaseUrn', 'cyberPod'],
  graveyard: ['stoneStatue', 'streetLamp', 'oilBrazier', 'boneUrn', 'vaseUrn'],
  palace: ['goldenStatue', 'crystalLamp', 'vaseUrn', 'crystalPot', 'oilBrazier'],
  matrix: ['stoneStatue', 'crystalLamp', 'cyberPod', 'officeBox', 'streetLamp'],
};

export function getDestructibleDebrisColors(
  variant: DestructibleVariant,
  biome: BiomeDef
): [string, string] {
  switch (variant) {
    case 'stoneStatue':
      return ['#94a3b8', '#e2e8f0'];
    case 'goldenStatue':
      return ['#f59e0b', '#fef08a'];
    case 'streetLamp':
      return ['#fbbf24', '#fef9c3'];
    case 'crystalLamp':
      return ['#38bdf8', '#e0f2fe'];
    case 'oilBrazier':
      return ['#fb923c', '#fde047'];
    case 'vaseUrn':
      return ['#ea580c', '#fde68a'];
    case 'woodCrate':
      return ['#b45309', '#fde68a'];
    case 'clayPot':
      return ['#c2410c', '#fed7aa'];
    case 'sporeJar':
      return ['#4ade80', '#bbf7d0'];
    case 'candyJar':
      return ['#f472b6', '#fef08a'];
    case 'bookStack':
      return ['#f8fafc', '#38bdf8'];
    case 'chalkBox':
      return ['#f8fafc', '#facc15'];
    case 'officeBox':
      return ['#d97706', '#f1f5f9'];
    case 'cyberPod':
      return ['#22d3ee', '#e879f9'];
    case 'iceUrn':
      return ['#7dd3fc', '#f0f9ff'];
    case 'crystalPot':
      return ['#c084fc', '#f5d0fe'];
    case 'brassKeg':
      return ['#eab308', '#92400e'];
    case 'boneUrn':
      return ['#e2e8f0', '#94a3b8'];
    default:
      return [biome.palette.midAccent, '#f8fafc'];
  }
}

function getDestructibleMetrics(variant: DestructibleVariant): { w: number; h: number; maxHp: number } {
  switch (variant) {
    case 'stoneStatue':
    case 'goldenStatue':
      return { w: 26, h: 36, maxHp: 2 };
    case 'streetLamp':
      return { w: 18, h: 38, maxHp: 1 };
    case 'crystalLamp':
      return { w: 20, h: 34, maxHp: 1 };
    case 'oilBrazier':
      return { w: 22, h: 26, maxHp: 2 };
    case 'vaseUrn':
      return { w: 18, h: 26, maxHp: 1 };
    case 'woodCrate':
    case 'officeBox':
      return { w: 22, h: 22, maxHp: 2 };
    case 'brassKeg':
      return { w: 20, h: 24, maxHp: 2 };
    case 'bookStack':
      return { w: 22, h: 20, maxHp: 1 };
    case 'clayPot':
    case 'iceUrn':
    case 'boneUrn':
      return { w: 18, h: 21, maxHp: 1 };
    default:
      return { w: 22, h: 22, maxHp: 1 };
  }
}

function createHashRng(seed: number) {
  let a = seed >>> 0 || 1337;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Spawns 4-8 biome-skinned breakable props (including statues, glowing lamps, braziers, pots, crates)
 * strictly on solid floors or wide platforms, clear of doors, shafts, chests, benches, shrines, portals & spikes.
 * Preserves already-broken props as persistent rubble ruins on re-entry!
 */
export function spawnRoomDestructibles(
  room: RoguelikeRoomDef,
  biome: BiomeDef,
  seed: number,
  brokenIds?: ReadonlySet<string>
): RoomDestructible[] {
  if (room.kind === 'parkour') return [];

  const rng = createHashRng((seed ^ hashStr(room.id) ^ 0x51f15e) >>> 0);
  const pool = BIOME_DESTRUCTIBLES[biome.backdropStyle] ?? ['stoneStatue', 'streetLamp', 'woodCrate', 'clayPot'];
  const floorY = room.height - 48;
  const targetCount =
    room.kind === 'boss'
      ? 3
      : room.kind === 'start' || room.kind === 'treasure' || room.kind === 'event'
      ? 4 + Math.floor(rng() * 2)
      : 5 + Math.floor(rng() * 4);

  // Build candidate resting surfaces: main floor segments + wide interior platforms
  const surfaces: Array<{ minX: number; maxX: number; y: number }> = [];
  for (const p of room.platforms) {
    if (p.bounce) continue;
    if (p.y <= 32 || p.w < 92) continue;
    const isFloor = p.y >= floorY - 2;
    const margin = isFloor ? 86 : 24;
    const minX = p.x + margin;
    const maxX = p.x + p.w - margin;
    if (maxX - minX >= 36) {
      surfaces.push({ minX, maxX, y: p.y });
    }
  }
  if (surfaces.length === 0) return [];

  const isSpotSafe = (x: number, y: number, placed: RoomDestructible[]): boolean => {
    if (x < 120 || x > room.width - 120) return false;
    if (room.exits.up && x > (room.exits.up.minX ?? 0) - 68 && x < (room.exits.up.maxX ?? 0) + 68) {
      return false;
    }
    if (room.exits.down && x > (room.exits.down.minX ?? 0) - 68 && x < (room.exits.down.maxX ?? 0) + 68) {
      return false;
    }
    if (room.bench && Math.abs(x - room.bench.x) < 72 && Math.abs(y - room.bench.y) < 50) return false;
    if (room.portal && Math.abs(x - room.portal.x) < 88 && Math.abs(y - room.portal.y) < 60) return false;
    if (room.eventShrine && Math.abs(x - room.eventShrine.x) < 84 && Math.abs(y - room.eventShrine.y) < 60) {
      return false;
    }
    for (const ch of room.chests) {
      if (Math.abs(x - ch.x) < 62 && Math.abs(y - ch.y) < 52) return false;
    }
    for (const ped of room.weaponPedestals ?? []) {
      if (Math.abs(x - ped.x) < 62 && Math.abs(y - ped.y) < 52) return false;
    }
    for (const sp of room.spikes) {
      if (x + 22 > sp.x && x - 22 < sp.x + sp.w && Math.abs(y - (sp.y + sp.h)) < 36) return false;
    }
    for (const p of room.platforms) {
      if (p.y === y) continue;
      if (x + 16 > p.x && x - 16 < p.x + p.w && y - 42 < p.y + p.h && y - 2 > p.y) {
        return false;
      }
    }
    for (const d of placed) {
      if (Math.abs(x - d.x) < 42 && Math.abs(y - d.y) < 36) return false;
    }
    return true;
  };

  const out: RoomDestructible[] = [];
  let attempts = 0;
  while (out.length < targetCount && attempts < 110) {
    attempts++;
    const surf = surfaces[Math.floor(rng() * surfaces.length)];
    const x = Math.round(surf.minX + rng() * (surf.maxX - surf.minX));
    const y = surf.y;
    if (!isSpotSafe(x, y, out)) continue;

    const id = `destr_${room.id}_${out.length}`;
    // Guarantee slot 0 = statue, slot 1 = lamp/brazier, remaining = full pool variety!
    const variant =
      out.length === 0
        ? pool[0]
        : out.length === 1 && pool.length > 1
        ? pool[1]
        : pool[Math.floor(rng() * pool.length)];
    const { w, h, maxHp } = getDestructibleMetrics(variant);
    const flipDir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    const isBroken = Boolean(brokenIds?.has(id));

    out.push({
      id,
      x,
      y,
      w,
      h,
      hp: isBroken ? 0 : maxHp,
      maxHp,
      variant,
      hurtFlash: 0,
      wobbleMs: 0,
      broken: isBroken,
      breakAnimMs: 0,
      flipDir,
    });
  }

  return out;
}

// ============================================================================
// Persistent Broken-State Rubble Sprites (破坏后残留贴图!)
// ============================================================================
function drawBrokenDestructible(
  ctx: CanvasRenderingContext2D,
  d: RoomDestructible,
  biome: BiomeDef,
  now: number
): void {
  const cx = Math.round(d.x);
  const by = Math.round(d.y);
  const dir = d.flipDir ?? 1;
  const ink = '#0f172a';
  const settle = d.breakAnimMs && d.breakAnimMs > 0 ? Math.min(1, d.breakAnimMs / 220) : 0;

  ctx.save();
  // Grounded debris shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
  ctx.fillRect(cx - Math.round(d.w * 0.55) - 2, by - 2, Math.round(d.w * 1.1) + 4, 3);

  // Brief dust puff right after shattering
  if (settle > 0.05) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.globalAlpha = settle * 0.6;
    const spread = Math.round((1 - settle) * 10);
    ctx.fillRect(cx - 12 - spread, by - 8, 6, 4);
    ctx.fillRect(cx + 6 + spread, by - 6, 6, 4);
    ctx.globalAlpha = 1;
  }

  // Modular HD shattered rubble sprite (18 bespoke broken-state pixel-art pairs!)
  if (drawModularDestructible(ctx, d.variant, cx, by, d.h, true, dir, false)) {
    ctx.restore();
    return;
  }

  switch (d.variant) {
    case 'stoneStatue':
    case 'goldenStatue': {
      const isGold = d.variant === 'goldenStatue';
      const base = isGold ? '#b45309' : '#475569';
      const mid = isGold ? '#f59e0b' : '#94a3b8';
      const hi = isGold ? '#fef08a' : '#cbd5e1';
      // Cracked plinth still standing on ground
      bevelRect(ctx, cx - 12, by - 8, 24, 8, base, ink);
      rect(ctx, cx - 10, by - 7, 20, 3, mid);
      // Jagged snapped stone stump on pedestal
      rect(ctx, cx - 6, by - 13, 5, 5, mid);
      rect(ctx, cx - 5, by - 12, 3, 2, hi);
      rect(ctx, cx + 1, by - 11, 5, 3, base);
      // Toppled carved furry/guardian statue head lying on the ground beside plinth!
      const hx = cx + dir * 13;
      bevelRect(ctx, hx - 5, by - 9, 10, 9, mid, ink);
      rect(ctx, hx - 3, by - 8, 6, 3, hi);
      // Tiny carved ear & darkened eye sockets on fallen head
      rect(ctx, hx - 4, by - 11, 3, 3, base);
      rect(ctx, hx + 1, by - 11, 3, 3, base);
      rect(ctx, hx - 2, by - 5, 2, 2, ink);
      rect(ctx, hx + 1, by - 5, 2, 2, ink);
      // Scattered stone / gold chips
      rect(ctx, cx - dir * 14, by - 3, 4, 3, mid);
      rect(ctx, cx - dir * 9, by - 2, 3, 2, hi);
      rect(ctx, cx + dir * 5, by - 2, 3, 2, base);
      break;
    }

    case 'streetLamp': {
      // Snapped & bent iron lamp post stump
      bevelRect(ctx, cx - 5, by - 4, 10, 4, '#334155', ink);
      rect(ctx, cx - 2, by - 14, 4, 10, '#475569');
      rect(ctx, cx - 1, by - 14, 1.5, 9, '#94a3b8');
      // Fallen lamp head on the ground
      const lx = cx + dir * 10;
      bevelRect(ctx, lx - 5, by - 7, 10, 7, '#1e293b', ink);
      rect(ctx, lx - 3, by - 5, 6, 3, '#475569');
      // Shattered amber glass shards & tiny fading ember flicker
      rect(ctx, lx + dir * 5, by - 3, 3, 2, '#fde68a');
      rect(ctx, cx - dir * 8, by - 2, 3, 2, '#fef9c3');
      rect(ctx, cx + dir * 4, by - 2, 2, 2, '#fbbf24');
      if (Math.floor(now / 360 + cx) % 3 === 0) {
        rect(ctx, lx - 1, by - 5, 2, 2, '#f97316');
      }
      break;
    }

    case 'crystalLamp': {
      // Fractured arcane pedestal base
      bevelRect(ctx, cx - 8, by - 6, 16, 6, '#1e293b', ink);
      rect(ctx, cx - 6, by - 5, 12, 2, '#475569');
      // Broken glowing crystal stub + scattered cyan crystal shards
      rect(ctx, cx - 3, by - 11, 4, 5, '#0284c7');
      rect(ctx, cx - 2, by - 10, 2, 3, '#bae6fd');
      rect(ctx, cx + dir * 9, by - 4, 5, 3, '#38bdf8');
      rect(ctx, cx + dir * 10, by - 4, 2, 2, '#e0f2fe');
      rect(ctx, cx - dir * 10, by - 3, 4, 2, '#7dd3fc');
      break;
    }

    case 'oilBrazier': {
      // Overturned iron brazier bowl + tripod leg sticking up
      bevelRect(ctx, cx - 8, by - 7, 15, 7, '#334155', ink);
      rect(ctx, cx - 6, by - 6, 11, 2, '#64748b');
      rect(ctx, cx - dir * 8, by - 10, 2, 6, '#475569');
      // Spilled glowing charcoal & ember sparks
      const ember = Math.floor(now / 280 + cx) % 2 === 0;
      rect(ctx, cx + dir * 8, by - 3, 5, 3, '#1e293b');
      rect(ctx, cx + dir * 9, by - 3, 2, 2, ember ? '#fb923c' : '#dc2626');
      rect(ctx, cx + dir * 13, by - 2, 3, 2, ember ? '#fde047' : '#ea580c');
      rect(ctx, cx - dir * 4, by - 2, 4, 2, '#0f172a');
      break;
    }

    case 'woodCrate':
    case 'brassKeg':
    case 'officeBox':
    case 'chalkBox': {
      const isKeg = d.variant === 'brassKeg';
      const isChalk = d.variant === 'chalkBox';
      const plankA = d.variant === 'officeBox' ? '#d97706' : isChalk ? '#ca8a04' : '#92400e';
      const plankB = d.variant === 'officeBox' ? '#f59e0b' : isChalk ? '#eab308' : '#b45309';
      // Splintered horizontal & tilted wooden planks
      bevelRect(ctx, cx - 12, by - 4, 13, 4, plankA, ink);
      bevelRect(ctx, cx - 1, by - 5, 13, 4, plankB, ink);
      rect(ctx, cx - 8, by - 8, 9, 3, plankB);
      if (isKeg) {
        // Loose golden brass hoop
        rect(ctx, cx + dir * 6, by - 7, 6, 2, '#eab308');
        rect(ctx, cx - dir * 11, by - 2, 4, 2, '#facc15');
      } else if (isChalk) {
        // Broken pastel chalk sticks on the floor
        rect(ctx, cx - 7, by - 2, 4, 2, '#ffffff');
        rect(ctx, cx + 2, by - 2, 4, 2, '#7dd3fc');
        rect(ctx, cx + 8, by - 2, 3, 2, '#fda4af');
      } else {
        rect(ctx, cx - 11, by - 3, 2, 2, '#64748b');
        rect(ctx, cx + 9, by - 3, 2, 2, '#64748b');
      }
      break;
    }

    case 'bookStack': {
      // Scattered open parchment pages & fallen covers!
      bevelRect(ctx, cx - 12, by - 4, 11, 4, '#2563eb', ink);
      rect(ctx, cx - 10, by - 4, 7, 2, '#f8fafc');
      bevelRect(ctx, cx + 1, by - 5, 11, 5, '#dc2626', ink);
      rect(ctx, cx + 3, by - 4, 7, 2, '#fef9c3');
      // Loose fluttering white pages on ground
      rect(ctx, cx - 4, by - 2, 6, 2, '#ffffff');
      rect(ctx, cx + dir * 11, by - 2, 5, 2, '#f1f5f9');
      break;
    }

    case 'clayPot':
    case 'vaseUrn':
    case 'boneUrn': {
      const cA = d.variant === 'boneUrn' ? '#64748b' : '#c2410c';
      const cB = d.variant === 'boneUrn' ? '#cbd5e1' : '#f59e0b';
      // Jagged cracked bottom bowl + scattered ceramic/bone shards
      bevelRect(ctx, cx - 7, by - 6, 12, 6, cA, ink);
      rect(ctx, cx - 5, by - 5, 4, 2, cB);
      rect(ctx, cx + dir * 7, by - 4, 5, 4, cA);
      rect(ctx, cx + dir * 8, by - 3, 2, 2, cB);
      rect(ctx, cx - dir * 11, by - 3, 4, 3, cA);
      rect(ctx, cx + dir * 3, by - 2, 3, 2, cB);
      break;
    }

    case 'sporeJar':
    case 'candyJar':
    case 'iceUrn': {
      const puddle =
        d.variant === 'sporeJar'
          ? '#4ade80'
          : d.variant === 'candyJar'
          ? '#f472b6'
          : '#7dd3fc';
      const glint =
        d.variant === 'sporeJar'
          ? '#dcfce7'
          : d.variant === 'candyJar'
          ? '#fef08a'
          : '#f0f9ff';
      // Glowing puddle / spilled candies / frost pool + jagged glass rim
      ctx.fillStyle = puddle;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(cx - 11, by - 3, 22, 3);
      ctx.globalAlpha = 1;
      bevelRect(ctx, cx - 6, by - 6, 10, 5, puddle, ink);
      rect(ctx, cx + dir * 6, by - 4, 4, 3, glint);
      rect(ctx, cx - dir * 9, by - 3, 3, 2, glint);
      break;
    }

    case 'crystalPot':
    case 'cyberPod': {
      const isCyber = d.variant === 'cyberPod';
      const base = isCyber ? '#1e293b' : '#581c87';
      const glow = isCyber ? '#22d3ee' : '#c084fc';
      const hi = isCyber ? '#e879f9' : '#f5d0fe';
      bevelRect(ctx, cx - 8, by - 6, 16, 6, base, ink);
      rect(ctx, cx - 4, by - 9, 4, 4, glow);
      rect(ctx, cx + dir * 7, by - 4, 5, 3, glow);
      rect(ctx, cx + dir * 8, by - 4, 2, 2, hi);
      rect(ctx, cx - dir * 10, by - 3, 4, 2, hi);
      if (isCyber && Math.floor(now / 310 + cx) % 3 === 0) {
        rect(ctx, cx - 1, by - 8, 2, 2, '#ecfeff');
      }
      break;
    }

    default: {
      rect(ctx, cx - 8, by - 4, 16, 4, biome.palette.midAccent);
      break;
    }
  }

  ctx.restore();
}

/**
 * Crisp 60-FPS pixel-art renderer for all 18 biome-skinned destructible prop variants
 * (both intact AND persistent broken-rubble aftermath states!).
 */
export function drawDestructible(
  ctx: CanvasRenderingContext2D,
  d: RoomDestructible,
  biome: BiomeDef,
  now: number
): void {
  if (d.broken || d.hp <= 0) {
    drawBrokenDestructible(ctx, d, biome, now);
    return;
  }

  const wobble = d.wobbleMs > 0 ? Math.sin(now * 0.085) * 2.5 : 0;
  const cx = Math.round(d.x + wobble);
  const by = Math.round(d.y);
  const flash = d.hurtFlash > 0;
  const cracked = d.hp < d.maxHp;
  const ink = '#0f172a';

  ctx.save();
  // Grounded drop shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.fillRect(cx - Math.round(d.w * 0.5) - 1, by - 2, d.w + 2, 3);

  // Modular HD intact destructible sprite (falls back cleanly to procedural while loading)
  if (drawModularDestructible(ctx, d.variant, cx, by, d.h, false, d.flipDir ?? 1, flash)) {
    if (cracked && !flash) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 4, by - d.h + 5);
      ctx.lineTo(cx, by - d.h * 0.5);
      ctx.lineTo(cx + 5, by - 6);
      ctx.stroke();
      ctx.strokeStyle = biome.palette.midAccent;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  switch (d.variant) {
    case 'stoneStatue':
    case 'goldenStatue': {
      const isGold = d.variant === 'goldenStatue';
      const dark = isGold ? '#92400e' : '#475569';
      const mid = isGold ? '#eab308' : '#94a3b8';
      const hi = isGold ? '#fef08a' : '#e2e8f0';
      // Stepped pedestal base
      bevelRect(ctx, cx - 12, by - 8, 24, 8, flash ? '#ffffff' : dark, ink);
      if (!flash) rect(ctx, cx - 10, by - 7, 20, 3, mid);
      // Robed torso / stone guardian body
      bevelRect(ctx, cx - 8, by - 23, 16, 16, flash ? '#ffffff' : mid, ink);
      if (!flash) {
        rect(ctx, cx - 6, by - 21, 5, 12, hi);
        rect(ctx, cx + 1, by - 19, 5, 10, dark);
        // Crossed paws / emblem on chest
        rect(ctx, cx - 3, by - 17, 6, 4, isGold ? '#fef9c3' : '#cbd5e1');
      }
      // Carved furry-guardian head with pointed ears!
      bevelRect(ctx, cx - 7, by - 34, 14, 12, flash ? '#ffffff' : mid, ink);
      if (!flash) {
        rect(ctx, cx - 5, by - 32, 6, 8, hi);
        // Sculpted fox/wolf ears
        bevelRect(ctx, cx - 7, by - 38, 5, 5, mid, ink);
        bevelRect(ctx, cx + 2, by - 38, 5, 5, mid, ink);
        rect(ctx, cx - 6, by - 36, 2, 2, hi);
        rect(ctx, cx + 3, by - 36, 2, 2, hi);
        // Carved eyes (subtle glow on golden statue)
        const eyeCol = isGold ? '#38bdf8' : ink;
        rect(ctx, cx - 4, by - 29, 2, 2, eyeCol);
        rect(ctx, cx + 2, by - 29, 2, 2, eyeCol);
      }
      break;
    }

    case 'streetLamp': {
      const flicker = 0.72 + 0.28 * Math.sin(now * 0.009 + cx * 0.3);
      // Warm soft pixel light halo behind lantern
      if (!flash) {
        ctx.fillStyle = '#fbbf24';
        ctx.globalAlpha = 0.14 * flicker;
        ctx.fillRect(cx - 14, by - 40, 28, 22);
        ctx.globalAlpha = 0.24 * flicker;
        ctx.fillRect(cx - 9, by - 37, 18, 16);
        ctx.globalAlpha = 1;
      }
      // Cast-iron base & slender pole
      bevelRect(ctx, cx - 6, by - 5, 12, 5, flash ? '#ffffff' : '#334155', ink);
      rect(ctx, cx - 2, by - 26, 4, 21, flash ? '#ffffff' : '#475569');
      if (!flash) rect(ctx, cx - 1, by - 25, 1.5, 20, '#94a3b8');
      // Ornate lantern cage & glowing amber glass
      bevelRect(ctx, cx - 6, by - 36, 12, 11, flash ? '#ffffff' : '#1e293b', ink);
      if (!flash) {
        rect(ctx, cx - 4, by - 34, 8, 7, '#f59e0b');
        rect(ctx, cx - 3, by - 33, 6, 5, '#fef08a');
        rect(ctx, cx - 1, by - 32, 2, 3, '#ffffff');
        // Pointed iron cap
        bevelRect(ctx, cx - 7, by - 39, 14, 3, '#334155', ink);
        rect(ctx, cx - 2, by - 41, 4, 2, '#64748b');
      }
      break;
    }

    case 'crystalLamp': {
      const pulse = 0.7 + 0.3 * Math.sin(now * 0.007 + cx);
      const bob = Math.round(Math.sin(now * 0.005 + cx) * 1.5);
      if (!flash) {
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.16 * pulse;
        ctx.fillRect(cx - 13, by - 38 + bob, 26, 20);
        ctx.globalAlpha = 1;
      }
      // Stone/iron sconce base
      bevelRect(ctx, cx - 8, by - 8, 16, 8, flash ? '#ffffff' : '#1e293b', ink);
      if (!flash) {
        rect(ctx, cx - 6, by - 7, 12, 3, '#475569');
        rect(ctx, cx - 5, by - 14, 10, 6, '#334155');
      }
      // Floating glowing arcane crystal orb/prism!
      bevelRect(ctx, cx - 5, by - 30 + bob, 10, 14, flash ? '#ffffff' : '#0284c7', ink);
      if (!flash) {
        rect(ctx, cx - 3, by - 28 + bob, 6, 10, '#38bdf8');
        rect(ctx, cx - 2, by - 27 + bob, 3, 6, '#e0f2fe');
        rect(ctx, cx - 2, by - 33 + bob, 4, 3, '#7dd3fc');
      }
      break;
    }

    case 'oilBrazier': {
      const flick = Math.floor(now / 110 + cx) % 3;
      if (!flash) {
        ctx.fillStyle = '#fb923c';
        ctx.globalAlpha = 0.18;
        ctx.fillRect(cx - 14, by - 32, 28, 18);
        ctx.globalAlpha = 1;
      }
      // Iron tripod legs & hammered bowl
      rect(ctx, cx - 8, by - 10, 3, 10, flash ? '#ffffff' : '#334155');
      rect(ctx, cx + 5, by - 10, 3, 10, flash ? '#ffffff' : '#334155');
      bevelRect(ctx, cx - 10, by - 17, 20, 9, flash ? '#ffffff' : '#1e293b', ink);
      if (!flash) {
        rect(ctx, cx - 8, by - 16, 16, 3, '#64748b');
        // Animated pixel fire!
        rect(ctx, cx - 7, by - 21, 14, 4, '#ea580c');
        rect(ctx, cx - 5, by - 25 - (flick === 0 ? 2 : 0), 10, 5, '#f97316');
        rect(ctx, cx - 3, by - 27 - (flick === 1 ? 2 : 0), 6, 5, '#facc15');
        rect(ctx, cx - 1, by - 24, 3, 3, '#fef9c3');
      }
      break;
    }

    case 'vaseUrn': {
      // Tall decorative amphora vase
      bevelRect(ctx, cx - 8, by - 18, 16, 18, flash ? '#ffffff' : '#c2410c', ink);
      bevelRect(ctx, cx - 5, by - 24, 10, 7, flash ? '#ffffff' : '#ea580c', ink);
      bevelRect(ctx, cx - 6, by - 27, 12, 3, flash ? '#ffffff' : '#f59e0b', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 13, 14, 3, '#fde047');
        rect(ctx, cx - 7, by - 7, 14, 2, '#9a3412');
        rect(ctx, cx - 5, by - 17, 3, 8, '#fed7aa');
      }
      break;
    }

    case 'woodCrate': {
      bevelRect(ctx, cx - 11, by - 22, 22, 22, flash ? '#ffffff' : '#92400e', ink);
      if (!flash) {
        rect(ctx, cx - 9, by - 20, 18, 18, '#b45309');
        rect(ctx, cx - 9, by - 14, 18, 2, '#78350f');
        rect(ctx, cx - 9, by - 8, 18, 2, '#78350f');
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 8, by - 19);
        ctx.lineTo(cx + 8, by - 3);
        ctx.stroke();
        rect(ctx, cx - 10, by - 21, 3, 3, '#64748b');
        rect(ctx, cx + 7, by - 21, 3, 3, '#64748b');
        rect(ctx, cx - 10, by - 5, 3, 3, '#64748b');
        rect(ctx, cx + 7, by - 5, 3, 3, '#64748b');
      }
      break;
    }

    case 'clayPot': {
      bevelRect(ctx, cx - 8, by - 17, 16, 17, flash ? '#ffffff' : '#c2410c', ink);
      bevelRect(ctx, cx - 6, by - 21, 12, 5, flash ? '#ffffff' : '#ea580c', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 11, 14, 3, '#f59e0b');
        rect(ctx, cx - 5, by - 15, 3, 4, '#fed7aa');
      }
      break;
    }

    case 'sporeJar': {
      const pulse = 0.65 + 0.35 * Math.sin(now * 0.006 + cx);
      bevelRect(ctx, cx - 9, by - 20, 18, 20, flash ? '#ffffff' : '#14532d', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 18, 14, 15, '#166534');
        ctx.fillStyle = '#4ade80';
        ctx.globalAlpha = pulse;
        ctx.fillRect(cx - 5, by - 15, 10, 10);
        ctx.globalAlpha = 1;
        rect(ctx, cx - 3, by - 13, 3, 3, '#dcfce7');
        rect(ctx, cx - 6, by - 22, 12, 3, '#854d0e');
      }
      break;
    }

    case 'candyJar': {
      bevelRect(ctx, cx - 9, by - 20, 18, 20, flash ? '#ffffff' : '#fbcfe8', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 18, 14, 16, '#f472b6');
        rect(ctx, cx - 7, by - 14, 14, 3, '#fef08a');
        rect(ctx, cx - 7, by - 8, 14, 3, '#38bdf8');
        bevelRect(ctx, cx - 7, by - 23, 14, 4, '#ef4444', ink);
        rect(ctx, cx - 5, by - 17, 2, 10, '#ffffff');
      }
      break;
    }

    case 'bookStack': {
      bevelRect(ctx, cx - 11, by - 7, 22, 7, flash ? '#ffffff' : '#2563eb', ink);
      bevelRect(ctx, cx - 10, by - 14, 20, 7, flash ? '#ffffff' : '#dc2626', ink);
      bevelRect(ctx, cx - 9, by - 20, 18, 6, flash ? '#ffffff' : '#16a34a', ink);
      if (!flash) {
        rect(ctx, cx - 9, by - 5, 16, 2, '#f8fafc');
        rect(ctx, cx - 8, by - 12, 14, 2, '#fef9c3');
        rect(ctx, cx - 7, by - 18, 12, 2, '#f8fafc');
      }
      break;
    }

    case 'chalkBox': {
      bevelRect(ctx, cx - 11, by - 18, 22, 18, flash ? '#ffffff' : '#ca8a04', ink);
      if (!flash) {
        rect(ctx, cx - 9, by - 16, 18, 14, '#eab308');
        rect(ctx, cx - 7, by - 22, 3, 6, '#ffffff');
        rect(ctx, cx - 2, by - 23, 3, 7, '#7dd3fc');
        rect(ctx, cx + 3, by - 21, 3, 5, '#fda4af');
        rect(ctx, cx - 6, by - 11, 12, 5, '#1e293b');
        rect(ctx, cx - 4, by - 9, 8, 1.5, '#f8fafc');
      }
      break;
    }

    case 'officeBox': {
      bevelRect(ctx, cx - 11, by - 20, 22, 20, flash ? '#ffffff' : '#d97706', ink);
      if (!flash) {
        rect(ctx, cx - 9, by - 18, 18, 16, '#f59e0b');
        rect(ctx, cx - 10, by - 13, 20, 2, '#92400e');
        rect(ctx, cx - 6, by - 10, 12, 6, '#f8fafc');
        rect(ctx, cx - 4, by - 8, 8, 1.5, '#475569');
        rect(ctx, cx - 4, by - 6, 6, 1.5, '#94a3b8');
      }
      break;
    }

    case 'cyberPod': {
      const glow = Math.floor(now / 220) % 2 === 0;
      bevelRect(ctx, cx - 9, by - 22, 18, 22, flash ? '#ffffff' : '#1e293b', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 20, 14, 3, '#475569');
        rect(ctx, cx - 7, by - 5, 14, 3, '#475569');
        rect(ctx, cx - 6, by - 16, 12, 10, glow ? '#22d3ee' : '#06b6d4');
        rect(ctx, cx - 4, by - 14, 3, 6, '#ecfeff');
        rect(ctx, cx + 2, by - 14, 2, 6, '#e879f9');
      }
      break;
    }

    case 'iceUrn': {
      bevelRect(ctx, cx - 8, by - 19, 16, 19, flash ? '#ffffff' : '#38bdf8', ink);
      if (!flash) {
        rect(ctx, cx - 6, by - 17, 12, 15, '#7dd3fc');
        rect(ctx, cx - 5, by - 16, 4, 12, '#e0f2fe');
        rect(ctx, cx - 6, by - 22, 12, 4, '#bae6fd');
      }
      break;
    }

    case 'crystalPot': {
      bevelRect(ctx, cx - 9, by - 18, 18, 18, flash ? '#ffffff' : '#7e22ce', ink);
      if (!flash) {
        rect(ctx, cx - 7, by - 16, 14, 14, '#a855f7');
        rect(ctx, cx - 4, by - 23, 4, 7, '#e879f9');
        rect(ctx, cx + 1, by - 21, 4, 5, '#c084fc');
        rect(ctx, cx - 3, by - 21, 2, 4, '#ffffff');
      }
      break;
    }

    case 'brassKeg': {
      bevelRect(ctx, cx - 10, by - 24, 20, 24, flash ? '#ffffff' : '#92400e', ink);
      if (!flash) {
        rect(ctx, cx - 8, by - 22, 16, 20, '#b45309');
        rect(ctx, cx - 10, by - 18, 20, 3, '#eab308');
        rect(ctx, cx - 10, by - 8, 20, 3, '#eab308');
        rect(ctx, cx - 3, by - 14, 6, 5, '#facc15');
        rect(ctx, cx - 1, by - 13, 2, 3, '#0f172a');
      }
      break;
    }

    case 'boneUrn': {
      bevelRect(ctx, cx - 8, by - 19, 16, 19, flash ? '#ffffff' : '#64748b', ink);
      if (!flash) {
        rect(ctx, cx - 6, by - 17, 12, 15, '#94a3b8');
        rect(ctx, cx - 5, by - 22, 10, 4, '#cbd5e1');
        rect(ctx, cx - 3, by - 13, 6, 5, '#f8fafc');
        rect(ctx, cx - 2, by - 11, 1.5, 1.5, ink);
        rect(ctx, cx + 0.5, by - 11, 1.5, 1.5, ink);
      }
      break;
    }
  }

  // Visible crack lines when damaged (1 HP remaining on 2-HP props like statues/crates/braziers)
  if (cracked && !flash) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 4, by - d.h + 5);
    ctx.lineTo(cx, by - d.h * 0.5);
    ctx.lineTo(cx + 5, by - 6);
    ctx.stroke();
    ctx.strokeStyle = biome.palette.midAccent;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.restore();
}
