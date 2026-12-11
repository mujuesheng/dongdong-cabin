import { rect, bevelRect } from './pixelRenderer';
import type { BiomeBackdropStyle, BiomeDef } from './dungeonBiomes';
import type { RoguelikeRoomDef } from './roguelikeDungeon';

// ============================================================================
// 24-Biome Skinned Breakable Props (可破坏物)
// Break in 1-2 hits: ~74% nothing | ~21% small energy orbs | ~5% gold coin!
// ============================================================================

export type DestructibleVariant =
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
}

export type DestructibleDropResult =
  | { kind: 'none' }
  | { kind: 'energy'; orbs: number }
  | { kind: 'gold'; coins: number };

/**
 * Exact drop odds requested:
 * - ~74% nothing (大概率啥也没有)
 * - ~21% small amount of energy (小概率掉落少量能量: 1-2 orbs)
 * - ~5% gold coin burst (极小概率爆出金币: 1-2 coins)
 */
export function rollDestructibleDrop(): DestructibleDropResult {
  const r = Math.random();
  if (r < 0.05) {
    return { kind: 'gold', coins: Math.random() < 0.35 ? 2 : 1 };
  }
  if (r < 0.26) {
    return { kind: 'energy', orbs: Math.random() < 0.38 ? 2 : 1 };
  }
  return { kind: 'none' };
}

const BIOME_DESTRUCTIBLES: Record<BiomeBackdropStyle, readonly DestructibleVariant[]> = {
  forest: ['woodCrate', 'clayPot'],
  temple: ['clayPot', 'woodCrate'],
  snow: ['iceUrn', 'woodCrate'],
  fungal: ['sporeJar', 'woodCrate'],
  swamp: ['sporeJar', 'woodCrate'],
  candy: ['candyJar', 'woodCrate'],
  sakura: ['clayPot', 'woodCrate'],
  toybox: ['candyJar', 'woodCrate'],
  castle: ['woodCrate', 'clayPot'],
  crystal: ['crystalPot', 'clayPot'],
  school: ['chalkBox', 'bookStack'],
  office: ['officeBox', 'bookStack'],
  prison: ['woodCrate', 'boneUrn'],
  pyramid: ['clayPot', 'boneUrn'],
  steampunk: ['brassKeg', 'woodCrate'],
  library: ['bookStack', 'clayPot'],
  volcano: ['clayPot', 'brassKeg'],
  alien: ['cyberPod', 'sporeJar'],
  cyber: ['cyberPod', 'officeBox'],
  ocean: ['woodCrate', 'clayPot'],
  astral: ['crystalPot', 'cyberPod'],
  graveyard: ['boneUrn', 'woodCrate'],
  palace: ['clayPot', 'crystalPot'],
  matrix: ['cyberPod', 'officeBox'],
};

export function getDestructibleDebrisColors(
  variant: DestructibleVariant,
  biome: BiomeDef
): [string, string] {
  switch (variant) {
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
 * Spawns 3-6 biome-skinned breakable props strictly on solid floors or wide platforms,
 * guaranteed clear of doors, vertical shafts, chests, benches, shrines, portals, spikes, and traps.
 */
export function spawnRoomDestructibles(
  room: RoguelikeRoomDef,
  biome: BiomeDef,
  seed: number,
  brokenIds?: ReadonlySet<string>
): RoomDestructible[] {
  if (room.kind === 'parkour') return [];

  const rng = createHashRng((seed ^ hashStr(room.id) ^ 0x51f15e) >>> 0);
  const pool = BIOME_DESTRUCTIBLES[biome.backdropStyle] ?? ['woodCrate', 'clayPot'];
  const floorY = room.height - 48;
  const targetCount =
    room.kind === 'boss'
      ? 2
      : room.kind === 'start' || room.kind === 'treasure' || room.kind === 'event'
      ? 3 + Math.floor(rng() * 2)
      : 4 + Math.floor(rng() * 3);

  // Build candidate resting surfaces: main floor segments + wide interior oneWay platforms
  const surfaces: Array<{ minX: number; maxX: number; y: number }> = [];
  for (const p of room.platforms) {
    if (p.bounce) continue;
    // Skip walls and ceiling
    if (p.y <= 32 || p.w < 96) continue;
    const isFloor = p.y >= floorY - 2;
    const margin = isFloor ? 92 : 28;
    const minX = p.x + margin;
    const maxX = p.x + p.w - margin;
    if (maxX - minX >= 40) {
      surfaces.push({ minX, maxX, y: p.y });
    }
  }
  if (surfaces.length === 0) return [];

  const isSpotSafe = (x: number, y: number, placed: RoomDestructible[]): boolean => {
    // Keep away from left/right doorways & room walls
    if (x < 130 || x > room.width - 130) return false;
    // Keep away from vertical shaft center columns if up/down exits exist
    if (room.exits.up && x > (room.exits.up.minX ?? 0) - 70 && x < (room.exits.up.maxX ?? 0) + 70) {
      return false;
    }
    if (room.exits.down && x > (room.exits.down.minX ?? 0) - 70 && x < (room.exits.down.maxX ?? 0) + 70) {
      return false;
    }
    // Keep clear of bench, portal, shrine, chests, pedestals
    if (room.bench && Math.abs(x - room.bench.x) < 76 && Math.abs(y - room.bench.y) < 50) return false;
    if (room.portal && Math.abs(x - room.portal.x) < 92 && Math.abs(y - room.portal.y) < 60) return false;
    if (room.eventShrine && Math.abs(x - room.eventShrine.x) < 88 && Math.abs(y - room.eventShrine.y) < 60) {
      return false;
    }
    for (const ch of room.chests) {
      if (Math.abs(x - ch.x) < 64 && Math.abs(y - ch.y) < 52) return false;
    }
    for (const ped of room.weaponPedestals ?? []) {
      if (Math.abs(x - ped.x) < 64 && Math.abs(y - ped.y) < 52) return false;
    }
    // Keep clear of spikes
    for (const sp of room.spikes) {
      if (x + 22 > sp.x && x - 22 < sp.x + sp.w && Math.abs(y - (sp.y + sp.h)) < 36) return false;
    }
    // Keep headroom completely clear of any platform above it
    for (const p of room.platforms) {
      if (p.y === y) continue;
      if (x + 16 > p.x && x - 16 < p.x + p.w && y - 34 < p.y + p.h && y - 2 > p.y) {
        return false;
      }
    }
    // Avoid overlapping already placed destructibles
    for (const d of placed) {
      if (Math.abs(x - d.x) < 42 && Math.abs(y - d.y) < 36) return false;
    }
    return true;
  };

  const out: RoomDestructible[] = [];
  let attempts = 0;
  while (out.length < targetCount && attempts < 70) {
    attempts++;
    const surf = surfaces[Math.floor(rng() * surfaces.length)];
    const x = Math.round(surf.minX + rng() * (surf.maxX - surf.minX));
    const y = surf.y;
    if (!isSpotSafe(x, y, out)) continue;

    const id = `destr_${room.id}_${out.length}`;
    if (brokenIds?.has(id)) {
      // Reserve index deterministically so reloading preserves exact layout, just skip broken ones
      out.push({
        id,
        x,
        y,
        w: 22,
        h: 22,
        hp: 0,
        maxHp: 2,
        variant: pool[out.length % pool.length],
        hurtFlash: 0,
        wobbleMs: 0,
        broken: true,
      });
      continue;
    }

    const variant = pool[Math.floor(rng() * pool.length)];
    const isHeavy = variant === 'woodCrate' || variant === 'brassKeg' || variant === 'officeBox';
    const w = variant === 'clayPot' || variant === 'iceUrn' || variant === 'boneUrn' ? 18 : 22;
    const h = variant === 'bookStack' ? 20 : variant === 'brassKeg' ? 24 : 22;
    const maxHp = isHeavy ? 2 : 1;

    out.push({
      id,
      x,
      y,
      w,
      h,
      hp: maxHp,
      maxHp,
      variant,
      hurtFlash: 0,
      wobbleMs: 0,
      broken: false,
    });
  }

  return out.filter((d) => !d.broken);
}

/**
 * Crisp 60-FPS pixel-art renderer for all 12 biome-skinned destructible prop variants!
 */
export function drawDestructible(
  ctx: CanvasRenderingContext2D,
  d: RoomDestructible,
  biome: BiomeDef,
  now: number
): void {
  if (d.broken || d.hp <= 0) return;

  const wobble = d.wobbleMs > 0 ? Math.sin(now * 0.08) * 2.5 : 0;
  const cx = Math.round(d.x + wobble);
  const by = Math.round(d.y);
  const flash = d.hurtFlash > 0;
  const cracked = d.hp < d.maxHp;
  const ink = '#0f172a';

  ctx.save();
  // Subtle grounded drop shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.fillRect(cx - Math.round(d.w * 0.5) - 1, by - 2, d.w + 2, 3);

  switch (d.variant) {
    case 'woodCrate': {
      bevelRect(ctx, cx - 11, by - 22, 22, 22, flash ? '#ffffff' : '#92400e', ink);
      if (!flash) {
        rect(ctx, cx - 9, by - 20, 18, 18, '#b45309');
        rect(ctx, cx - 9, by - 14, 18, 2, '#78350f');
        rect(ctx, cx - 9, by - 8, 18, 2, '#78350f');
        // Diagonal brace & iron corner rivets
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
      // Three colorful stacked campus textbooks!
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
        // White & pastel chalk sticks poking out the top!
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
        // White shipping label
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
        // Tiny skull emblem
        rect(ctx, cx - 3, by - 13, 6, 5, '#f8fafc');
        rect(ctx, cx - 2, by - 11, 1.5, 1.5, ink);
        rect(ctx, cx + 0.5, by - 11, 1.5, 1.5, ink);
      }
      break;
    }
  }

  // Visible crack lines when damaged (1 HP remaining)
  if (cracked && !flash) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 4, by - d.h + 4);
    ctx.lineTo(cx, by - d.h * 0.5);
    ctx.lineTo(cx + 5, by - 5);
    ctx.stroke();
    ctx.strokeStyle = biome.palette.midAccent;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.restore();
}
