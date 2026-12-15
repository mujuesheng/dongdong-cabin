/**
 * Crisp 60 FPS Terraria / Dead Cells pixel-art renderer for
 * 《躺平发育：福瑞猛鬼宿舍》 (Lying Flat: Furry Haunted Dormitory).
 *
 * Strictly zero `shadowBlur` — uses 2px pixel geometry, beveled blocks,
 * deterministic tile textures, and translucent layered pixel halos.
 */

import { drawNb3SleepingHead } from './nb3SpriteEngine';
import {
  FOUNTAIN_BOUNDS,
  MAP_COLS,
  MAP_ROWS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileToWorldCenter,
  type DormMapId,
} from './lyingFlatMap';
import {
  SPECIAL_BUILDINGS,
  getBedSpec,
  getConsoleSpec,
  getDoorSpec,
  getTurretSpec,
  type DormBuilding,
  type DormOccupant,
  type DormRoomState,
  type DormSkinId,
  type DormTileType,
  type DreamHunterState,
  type FurrySpecies,
  type LyingFlatParticle,
  type LyingFlatPopup,
  type LyingFlatProjectile,
} from './lyingFlatTypes';
import { bevelRect, hash2d, px, rect, shadeHex } from './pixelRenderer';
import {
  drawDormDarknessAndFlashlights,
  drawHauntedHallwayProps,
  drawHeldFlashlight,
  drawHiResFurryProjectile,
  drawHiResFurrySpecialtyTower,
  drawHiResFurrySupportBuilding,
  drawHiResFurryTurret,
  drawHoneyPuddles,
  type HoneyPuddle,
} from './lyingFlatFurryVfx';

// ---------------------------------------------------------------------------
// 1. Render State Contract & Camera Helpers
// ---------------------------------------------------------------------------

export interface LyingFlatRenderState {
  grid: DormTileType[][];
  rooms: DormRoomState[];
  occupants: DormOccupant[];
  hunter: DreamHunterState;
  projectiles: LyingFlatProjectile[];
  particles: LyingFlatParticle[];
  popups: LyingFlatPopup[];
  camX: number;
  camY: number;
  zoom: number;
  playerRoomId: string | null;
  selectedTile: { tx: number; ty: number } | null;
  hoverTile: { tx: number; ty: number } | null;
  countdownSec: number;
  dawnProgress: number;
  shakeX: number;
  shakeY: number;
  isHunterMode?: boolean;
  turretStunMs?: number;
  mapId?: DormMapId;
  playerSkin?: DormSkinId;
  flashlightAngle?: number;
  spectateKind?: 'self' | 'occupant' | 'hunter' | 'free';
  spectateOccupantId?: string | null;
  honeyPuddles?: HoneyPuddle[];
  /** Exact equipped per-skin NB3 sprite ID for the player occupant */
  playerNb3SpriteId?: string;
}

interface DormSkinPalette {
  floorSheen: string;
  floorSpeckA: string;
  floorSpeckB: string;
  doorJamb: string;
  doorBase: string;
  doorTrim: string;
  doorGlow: string;
  bedTrim: string;
  bedCrown: string;
  bedAccent: string;
  bedBadgeBg: string;
  bedBadgeText: string;
  bedBadgeBorder: string;
  turretBase: string;
  turretTrim: string;
  turretGem: string;
  turretRing: string;
}

const DORM_SKIN_PALETTES: Readonly<Record<Exclude<DormSkinId, 'default'>, DormSkinPalette>> = {
  sakura: {
    floorSheen: 'rgba(249, 168, 212, 0.13)',
    floorSpeckA: '#fbcfe8',
    floorSpeckB: '#fde68a',
    doorJamb: '#702c48',
    doorBase: '#be185d',
    doorTrim: '#f9a8d4',
    doorGlow: '#fef08a',
    bedTrim: '#f472b6',
    bedCrown: '#fde68a',
    bedAccent: '#fff1f2',
    bedBadgeBg: 'rgba(131, 24, 67, 0.92)',
    bedBadgeText: '#fef08a',
    bedBadgeBorder: '#f9a8d4',
    turretBase: '#831843',
    turretTrim: '#f9a8d4',
    turretGem: '#fde68a',
    turretRing: 'rgba(249, 168, 212, 0.42)',
  },
  cyber: {
    floorSheen: 'rgba(34, 211, 238, 0.10)',
    floorSpeckA: '#22d3ee',
    floorSpeckB: '#e879f9',
    doorJamb: '#164e63',
    doorBase: '#0f172a',
    doorTrim: '#22d3ee',
    doorGlow: '#e879f9',
    bedTrim: '#22d3ee',
    bedCrown: '#e879f9',
    bedAccent: '#cffafe',
    bedBadgeBg: 'rgba(8, 51, 68, 0.92)',
    bedBadgeText: '#67e8f9',
    bedBadgeBorder: '#e879f9',
    turretBase: '#1e1b4b',
    turretTrim: '#22d3ee',
    turretGem: '#e879f9',
    turretRing: 'rgba(34, 211, 238, 0.48)',
  },
  magma: {
    floorSheen: 'rgba(249, 115, 22, 0.12)',
    floorSpeckA: '#fb923c',
    floorSpeckB: '#fde047',
    doorJamb: '#292524',
    doorBase: '#1c1917',
    doorTrim: '#f59e0b',
    doorGlow: '#ef4444',
    bedTrim: '#f59e0b',
    bedCrown: '#ef4444',
    bedAccent: '#fef08a',
    bedBadgeBg: 'rgba(67, 20, 7, 0.92)',
    bedBadgeText: '#fde047',
    bedBadgeBorder: '#f97316',
    turretBase: '#1c1917',
    turretTrim: '#f59e0b',
    turretGem: '#fb923c',
    turretRing: 'rgba(249, 115, 22, 0.48)',
  },
};

function getSkinPalette(skin?: DormSkinId): DormSkinPalette | null {
  if (!skin || skin === 'default') return null;
  return DORM_SKIN_PALETTES[skin];
}

export function screenToWorld(
  sx: number,
  sy: number,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  zoom: number
): { x: number; y: number } {
  const safeZoom = Math.max(0.25, zoom);
  return {
    x: (sx - viewW / 2) / safeZoom + camX,
    y: (sy - viewH / 2) / safeZoom + camY,
  };
}

// ---------------------------------------------------------------------------
// 2. Formatting & Small Pixel Primitives
// ---------------------------------------------------------------------------

function formatCompactNum(value: number): string {
  const n = Math.max(0, Math.round(value));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  font: string,
  align: CanvasTextAlign = 'center',
  outlineColor = '#090914'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = outlineColor;
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillText(text, rx + 1, ry + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
}

function drawMiniBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  bgColor = 'rgba(12, 14, 28, 0.88)',
  textColor = '#fef08a',
  borderColor = '#475569'
) {
  const w = Math.max(18, label.length * 5 + 6);
  const h = 10;
  const rx = Math.round(x - w / 2);
  const ry = Math.round(y - h / 2);
  rect(ctx, rx, ry, w, h, borderColor);
  rect(ctx, rx + 1, ry + 1, w - 2, h - 2, bgColor);
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.fillText(label, Math.round(x), Math.round(y + 0.5));
}

function getRoomNumberCode(room: DormRoomState): string {
  const m = room.name.match(/\d{3}/);
  if (m) return m[0];
  return room.id.replace('room_', '').toUpperCase();
}

// ---------------------------------------------------------------------------
// 3. Environment Layer: Hallways, Runner Rugs, Walls, Sconces, Room Floors
// ---------------------------------------------------------------------------

interface RoomLookup {
  roomByTile: Map<string, DormRoomState>;
  roomByDoor: Map<string, DormRoomState>;
  buildingByTile: Map<string, DormBuilding>;
  occupantByRoom: Map<string, DormOccupant>;
}

function buildLookups(rooms: DormRoomState[], occupants: DormOccupant[]): RoomLookup {
  const roomByTile = new Map<string, DormRoomState>();
  const roomByDoor = new Map<string, DormRoomState>();
  const buildingByTile = new Map<string, DormBuilding>();
  const occupantByRoom = new Map<string, DormOccupant>();

  for (const r of rooms) {
    roomByTile.set(`${r.bedTx},${r.bedTy}`, r);
    for (const t of r.tiles) {
      roomByTile.set(`${t.tx},${t.ty}`, r);
    }
    roomByDoor.set(`${r.doorTx},${r.doorTy}`, r);
    for (const b of r.buildings) {
      buildingByTile.set(`${b.tx},${b.ty}`, b);
    }
  }

  for (const occ of occupants) {
    if (occ.roomId && occ.alive && !occ.isMinion) {
      occupantByRoom.set(occ.roomId, occ);
    }
  }

  return { roomByTile, roomByDoor, buildingByTile, occupantByRoom };
}

function isRunnerRugTile(
  tx: number,
  ty: number,
  mapId: DormMapId = 'classic_dorm'
): 'horiz' | 'vert' | 'corner' | null {
  if (mapId === 'twin_manor') {
    const onCrossH = (ty === 11 || ty === 12) && ((tx >= 2 && tx <= 13) || (tx >= 20 && tx <= 31));
    const onRingH = (ty === 9 || ty === 14) && tx >= 14 && tx <= 19;
    const onCrossV = (tx === 14 || tx === 19) && ty >= 2 && ty <= 21;
    if ((tx === 14 || tx === 19) && (ty === 9 || ty === 14)) return 'corner';
    if ((tx === 13 || tx === 20) && (ty === 11 || ty === 12)) return 'horiz';
    if (onCrossV) return 'vert';
    if (onCrossH || onRingH) return 'horiz';
    return null;
  }
  if (mapId === 'grand_campus') {
    const onTop = ty === 8 && tx >= 3 && tx <= 30;
    const onBot = ty === 15 && tx >= 3 && tx <= 30;
    const onLeft = tx === 8 && ty >= 9 && ty <= 14;
    const onRight = tx === 25 && ty >= 9 && ty <= 14;
    if ((onTop || onBot) && (tx === 8 || tx === 25)) return 'corner';
    if (onTop || onBot) return 'horiz';
    if (onLeft || onRight) return 'vert';
    return null;
  }
  const onTop = ty === 8 && tx >= 3 && tx <= 30;
  const onBot = ty === 15 && tx >= 3 && tx <= 30;
  const onLeft = tx === 5 && ty >= 9 && ty <= 14;
  const onRight = tx === 28 && ty >= 9 && ty <= 14;
  if ((onTop || onBot) && (tx === 5 || tx === 28)) return 'corner';
  if (onTop || onBot) return 'horiz';
  if (onLeft || onRight) return 'vert';
  return null;
}

function drawHallwayTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  mapId: DormMapId = 'classic_dorm'
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const isAlt = (tx + ty) % 2 === 0;
  const base = isAlt ? '#1a1f36' : '#15192d';
  const hi = isAlt ? '#232946' : '#1d223b';
  const grout = '#0d101e';

  rect(ctx, x, y, TILE_SIZE, TILE_SIZE, base);
  // Subtle grout border on bottom/right
  rect(ctx, x, y + TILE_SIZE - 1, TILE_SIZE, 1, grout);
  rect(ctx, x + TILE_SIZE - 1, y, 1, TILE_SIZE, grout);
  // Subtle top-left bevel catchlight
  rect(ctx, x, y, TILE_SIZE - 1, 1, hi);
  rect(ctx, x, y, 1, TILE_SIZE - 1, hi);

  // Deterministic stone texture flecks & hairline crack
  const h = hash2d(tx * 13 + 7, ty * 17 + 3);
  if (h > 0.72) {
    rect(ctx, x + 6, y + 8, 2, 2, '#101325');
    rect(ctx, x + 22, y + 20, 2, 2, hi);
  } else if (h < 0.16) {
    rect(ctx, x + 10, y + 14, 6, 1, '#0e1120');
    rect(ctx, x + 15, y + 15, 4, 1, '#0e1120');
  }

  // Corridor woven runner rug
  const rug = isRunnerRugTile(tx, ty, mapId);
  if (rug === 'horiz') {
    rect(ctx, x, y + 5, TILE_SIZE, 22, '#3d1633');
    rect(ctx, x, y + 6, TILE_SIZE, 2, '#b98338');
    rect(ctx, x, y + 24, TILE_SIZE, 2, '#b98338');
    rect(ctx, x, y + 9, TILE_SIZE, 14, '#541e44');
    // Woven diamond motif
    rect(ctx, x + 14, y + 12, 4, 8, '#742859');
    rect(ctx, x + 12, y + 14, 8, 4, '#742859');
    rect(ctx, x + 15, y + 15, 2, 2, '#d9a441');
    // End fringes
    if (tx === 3) {
      for (let fy = 6; fy <= 24; fy += 3) rect(ctx, x, y + fy, 2, 2, '#d9a441');
    } else if (tx === 30) {
      for (let fy = 6; fy <= 24; fy += 3) rect(ctx, x + TILE_SIZE - 2, y + fy, 2, 2, '#d9a441');
    }
  } else if (rug === 'vert') {
    rect(ctx, x + 5, y, 22, TILE_SIZE, '#3d1633');
    rect(ctx, x + 6, y, 2, TILE_SIZE, '#b98338');
    rect(ctx, x + 24, y, 2, TILE_SIZE, '#b98338');
    rect(ctx, x + 9, y, 14, TILE_SIZE, '#541e44');
    rect(ctx, x + 12, y + 14, 8, 4, '#742859');
    rect(ctx, x + 14, y + 12, 4, 8, '#742859');
    rect(ctx, x + 15, y + 15, 2, 2, '#d9a441');
  } else if (rug === 'corner') {
    rect(ctx, x, y + 5, TILE_SIZE, 22, '#3d1633');
    rect(ctx, x + 5, y, 22, TILE_SIZE, '#3d1633');
    rect(ctx, x + 8, y + 8, 16, 16, '#541e44');
    rect(ctx, x + 10, y + 10, 12, 12, '#b98338');
    rect(ctx, x + 12, y + 12, 8, 8, '#6e2554');
    rect(ctx, x + 15, y + 15, 2, 2, '#fde047');
  }
}

function drawRoomFloorTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  room: DormRoomState,
  isPlayerRoom: boolean,
  grid: DormTileType[][],
  skin?: DormSkinId,
  now = 0
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const h = hash2d(tx * 29 + 3, ty * 31 + 11);

  // Warm cozy dormitory wooden floorboards (4 horizontal planks per 32px tile)
  const plankColors = ['#715039', '#7d5a40', '#684832', '#77553c'];
  for (let p = 0; p < 4; p++) {
    const py = y + p * 8;
    const col = plankColors[(tx + ty + p) % plankColors.length];
    rect(ctx, x, py, TILE_SIZE, 7, col);
    rect(ctx, x, py, TILE_SIZE, 1, shadeHex(col, 0.12));
    rect(ctx, x, py + 7, TILE_SIZE, 1, '#472f20');
    // Staggered vertical plank butt seam
    const seamX = x + (((tx * 11 + ty * 7 + p * 9) % 24) + 4);
    rect(ctx, seamX, py, 1, 7, '#4e3423');
  }

  // Subtle woodgrain fleck
  if (h > 0.55) {
    rect(ctx, x + 6, y + 3, 5, 1, '#5d3f2b');
    rect(ctx, x + 18, y + 19, 6, 1, '#8c664a');
  }

  // Room baseboards where adjacent to walls
  const upWall = ty > 0 && grid[ty - 1][tx] === 'wall';
  const downWall = ty < MAP_ROWS - 1 && grid[ty + 1][tx] === 'wall';
  const leftWall = tx > 0 && grid[ty][tx - 1] === 'wall';
  const rightWall = tx < MAP_COLS - 1 && grid[ty][tx + 1] === 'wall';

  if (upWall) {
    rect(ctx, x, y, TILE_SIZE, 3, '#3b2417');
    rect(ctx, x, y + 3, TILE_SIZE, 2, 'rgba(12, 8, 6, 0.25)');
  }
  if (downWall) rect(ctx, x, y + TILE_SIZE - 2, TILE_SIZE, 2, '#3b2417');
  if (leftWall) rect(ctx, x, y, 2, TILE_SIZE, '#3b2417');
  if (rightWall) rect(ctx, x + TILE_SIZE - 2, y, 2, TILE_SIZE, '#3b2417');

  // Subtle cozy warm sheen (or equipped Dormitory Skin floor aura) for player's own room
  if (isPlayerRoom && !room.isBreached) {
    const skinPal = getSkinPalette(skin);
    if (skinPal) {
      ctx.fillStyle = skinPal.floorSheen;
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      if (skin === 'sakura') {
        // Gentle fallen sakura petals & blossom aura flecks
        if (h > 0.56) {
          const drift = Math.round(Math.sin(now * 0.002 + tx + ty) * 1.5);
          rect(ctx, x + 7 + drift, y + 6, 3, 2, skinPal.floorSpeckA);
          px(ctx, x + 9 + drift, y + 7, '#f472b6');
        }
        if (h < 0.34) {
          rect(ctx, x + 21, y + 22, 2, 2, skinPal.floorSpeckB);
          px(ctx, x + 23, y + 21, skinPal.floorSpeckA);
        }
      } else if (skin === 'cyber') {
        // Crisp neon cyan/magenta circuit trace corners
        rect(ctx, x + 2, y + 2, 4, 1, 'rgba(34, 211, 238, 0.42)');
        rect(ctx, x + 2, y + 2, 1, 4, 'rgba(34, 211, 238, 0.42)');
        if ((tx + ty) % 2 === 0) {
          rect(ctx, x + TILE_SIZE - 6, y + TILE_SIZE - 3, 4, 1, 'rgba(232, 121, 249, 0.42)');
          px(ctx, x + TILE_SIZE - 3, y + TILE_SIZE - 4, skinPal.floorSpeckB);
        }
      } else if (skin === 'magma') {
        // Warm obsidian-gold ember flecks along floor seams
        if (h > 0.5) {
          const glowOn = Math.floor(now / 360 + tx * 3 + ty) % 2 === 0;
          rect(ctx, x + 9, y + 15, 5, 1, glowOn ? skinPal.floorSpeckB : skinPal.floorSpeckA);
          px(ctx, x + 11, y + 14, '#ef4444');
        }
      }
    } else {
      ctx.fillStyle = 'rgba(254, 215, 102, 0.06)';
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    }
  }

  // Breached room: dimmed, cracked floorboards & spooky corner cobwebs
  if (room.isBreached) {
    ctx.fillStyle = 'rgba(13, 9, 26, 0.56)';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    if (h > 0.42) {
      rect(ctx, x + 8, y + 10, 6, 1, '#0b0816');
      rect(ctx, x + 13, y + 11, 5, 1, '#0b0816');
      rect(ctx, x + 17, y + 12, 4, 2, '#0b0816');
    }
    if (upWall && leftWall) {
      drawCobwebCorner(ctx, x + 2, y + 3, 1, 1);
    } else if (upWall && rightWall) {
      drawCobwebCorner(ctx, x + TILE_SIZE - 2, y + 3, -1, 1);
    } else if (downWall && leftWall) {
      drawCobwebCorner(ctx, x + 2, y + TILE_SIZE - 2, 1, -1);
    } else if (downWall && rightWall) {
      drawCobwebCorner(ctx, x + TILE_SIZE - 2, y + TILE_SIZE - 2, -1, -1);
    }
  }
}

function drawCobwebCorner(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  dx: number,
  dy: number
) {
  ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
  for (let i = 0; i < 12; i += 2) {
    ctx.fillRect(Math.round(ox + dx * i), Math.round(oy + dy * i), 1, 1);
    ctx.fillRect(Math.round(ox + dx * i), Math.round(oy + dy * Math.floor(i * 0.45)), 1, 1);
    ctx.fillRect(Math.round(ox + dx * Math.floor(i * 0.45)), Math.round(oy + dy * i), 1, 1);
  }
  ctx.fillRect(Math.round(ox + dx * 5), Math.round(oy + dy * 1), 1, 1);
  ctx.fillRect(Math.round(ox + dx * 1), Math.round(oy + dy * 5), 1, 1);
  ctx.fillRect(Math.round(ox + dx * 9), Math.round(oy + dy * 3), 1, 1);
  ctx.fillRect(Math.round(ox + dx * 3), Math.round(oy + dy * 9), 1, 1);
}

function drawWallTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  grid: DormTileType[][]
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const upIsWall = ty > 0 && grid[ty - 1][tx] === 'wall';
  const downIsWall = ty < MAP_ROWS - 1 && grid[ty + 1][tx] === 'wall';
  const leftIsWall = tx > 0 && grid[ty][tx - 1] === 'wall';
  const rightIsWall = tx < MAP_COLS - 1 && grid[ty][tx + 1] === 'wall';

  // Top cap stone body
  const capH = downIsWall ? TILE_SIZE : 20;
  rect(ctx, x, y, TILE_SIZE, capH, '#2c2f48');

  // Staggered stone masonry blocks on top surface
  const brickSeed = hash2d(tx * 19 + 5, ty * 23 + 1);
  const brickColorA = brickSeed > 0.5 ? '#353957' : '#303450';
  const brickColorB = '#272a41';
  rect(ctx, x + 2, y + 2, 13, 7, brickColorA);
  rect(ctx, x + 17, y + 2, 13, 7, brickColorB);
  if (capH >= 18) {
    rect(ctx, x + 2, y + 11, 7, 7, brickColorB);
    rect(ctx, x + 11, y + 11, 13, 7, brickColorA);
    rect(ctx, x + 26, y + 11, 4, 7, brickColorB);
  }
  if (capH > 20) {
    rect(ctx, x + 2, y + 20, 14, 9, brickColorA);
    rect(ctx, x + 18, y + 20, 12, 9, brickColorB);
  }

  // Mortar lines
  rect(ctx, x, y + 9, TILE_SIZE, 2, '#1b1d30');
  if (capH >= 20) rect(ctx, x, y + 18, TILE_SIZE, 2, '#1b1d30');

  // Outer perimeter bevel highlights
  if (!upIsWall) {
    rect(ctx, x, y, TILE_SIZE, 2, '#5a608a');
    rect(ctx, x, y + 2, TILE_SIZE, 1, '#44496e');
  }
  if (!leftIsWall) rect(ctx, x, y, 2, capH, '#484d73');
  if (!rightIsWall) rect(ctx, x + TILE_SIZE - 2, y, 2, capH, '#191b2c');

  // 3D front brick face skirt when bottom exposes floor/hallway
  if (!downIsWall) {
    const faceY = y + 20;
    rect(ctx, x, faceY, TILE_SIZE, 12, '#1d1f33');
    rect(ctx, x, faceY, TILE_SIZE, 2, '#4c527a'); // crisp cornice lip
    // Two mini brick courses on front face
    rect(ctx, x + 2, faceY + 3, 12, 3, '#282c45');
    rect(ctx, x + 16, faceY + 3, 14, 3, '#24273e');
    rect(ctx, x + 7, faceY + 7, 13, 3, '#252940');
    rect(ctx, x + 22, faceY + 7, 8, 3, '#2a2e48');
    rect(ctx, x, y + TILE_SIZE - 2, TILE_SIZE, 2, '#101220');
  }
}

function drawWallSconces(
  ctx: CanvasRenderingContext2D,
  now: number,
  mapId: DormMapId = 'classic_dorm'
) {
  // Hand-placed corridor sconces along walls & courtyard pillars
  const sconces: ReadonlyArray<{ x: number; y: number }> =
    mapId === 'twin_manor'
      ? [
          { x: 6.5 * TILE_SIZE, y: 9.72 * TILE_SIZE },
          { x: 11.5 * TILE_SIZE, y: 9.72 * TILE_SIZE },
          { x: 22.5 * TILE_SIZE, y: 9.72 * TILE_SIZE },
          { x: 27.5 * TILE_SIZE, y: 9.72 * TILE_SIZE },
          { x: 16.5 * TILE_SIZE, y: 4.72 * TILE_SIZE },
          { x: 17.5 * TILE_SIZE, y: 4.72 * TILE_SIZE },
          { x: 16.5 * TILE_SIZE, y: 19.72 * TILE_SIZE },
          { x: 17.5 * TILE_SIZE, y: 19.72 * TILE_SIZE },
          { x: 6.5 * TILE_SIZE, y: 14.25 * TILE_SIZE },
          { x: 27.5 * TILE_SIZE, y: 14.25 * TILE_SIZE },
        ]
      : mapId === 'grand_campus'
        ? [
            { x: 6.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
            { x: 14.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
            { x: 19.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
            { x: 27.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
            { x: 11.5 * TILE_SIZE, y: 12.75 * TILE_SIZE },
            { x: 22.5 * TILE_SIZE, y: 12.75 * TILE_SIZE },
            { x: 6.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
            { x: 15.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
            { x: 18.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
            { x: 27.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
          ]
        : [
          { x: 6.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
          { x: 14.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
          { x: 19.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
          { x: 27.5 * TILE_SIZE, y: 6.72 * TILE_SIZE },
          { x: 7.5 * TILE_SIZE, y: 12.75 * TILE_SIZE },
          { x: 26.5 * TILE_SIZE, y: 12.75 * TILE_SIZE },
          { x: 6.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
          { x: 15.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
          { x: 18.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
          { x: 27.5 * TILE_SIZE, y: 17.25 * TILE_SIZE },
        ];

  for (let i = 0; i < sconces.length; i++) {
    const s = sconces[i];
    const flick = Math.sin(now * 0.011 + i * 2.1) * 0.5 + Math.sin(now * 0.023 + i) * 0.5;
    const haloR = Math.round(48 + flick * 5);
    const sx = Math.round(s.x);
    const sy = Math.round(s.y);

    // Subtle downward-casting warm corridor light cone (zero shadowBlur!)
    const coneTopY = sy - 2;
    const coneBotY = sy + 56 + Math.round(flick * 4);
    const coneGrad = ctx.createLinearGradient(sx, coneTopY, sx, coneBotY);
    coneGrad.addColorStop(0, 'rgba(253, 186, 116, 0.16)');
    coneGrad.addColorStop(0.55, 'rgba(251, 146, 60, 0.07)');
    coneGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(sx - 6, coneTopY);
    ctx.lineTo(sx + 6, coneTopY);
    ctx.lineTo(sx + 34, coneBotY);
    ctx.lineTo(sx - 34, coneBotY);
    ctx.closePath();
    ctx.fill();

    // Layered warm radial torch light pool (zero shadowBlur!)
    const poolGrad = ctx.createRadialGradient(sx, sy - 2, 3, sx, sy + 2, haloR);
    poolGrad.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
    poolGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.12)');
    poolGrad.addColorStop(0.7, 'rgba(234, 88, 12, 0.04)');
    poolGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(sx, sy + 2, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp inner pixel halo ring
    ctx.fillStyle = 'rgba(253, 186, 116, 0.11)';
    ctx.beginPath();
    ctx.arc(sx, sy - 2, Math.round(14 + flick * 1.5), 0, Math.PI * 2);
    ctx.fill();

    // Iron bracket + torch cup
    rect(ctx, sx - 2, sy, 4, 5, '#475569');
    rect(ctx, sx - 3, sy - 2, 6, 3, '#334155');
    // Animated flame pixels
    const flameH = flick > 0.15 ? 5 : 4;
    rect(ctx, sx - 2, sy - 2 - flameH, 4, flameH, '#f97316');
    rect(ctx, sx - 1, sy - 1 - flameH, 2, flameH - 1, '#fde047');
    px(ctx, sx, sy - flameH, '#ffffff');
  }
}

function drawRoomPlaques(
  ctx: CanvasRenderingContext2D,
  rooms: DormRoomState[],
  playerRoomId: string | null
) {
  for (const room of rooms) {
    // Mount plaque on wall tile right next to door (handles both horizontal & vertical doors)
    const isVert = room.doorSide === 'left' || room.doorSide === 'right';
    const plaqueTx = isVert ? room.doorTx : room.doorTx - 1;
    const plaqueTy = isVert ? room.doorTy - 1 : room.doorTy;
    const pxCenter = plaqueTx * TILE_SIZE + TILE_SIZE / 2;
    const pyCenter = plaqueTy * TILE_SIZE + 12;

    // Brass pixel plaque
    bevelRect(ctx, pxCenter - 11, pyCenter - 6, 22, 12, '#854d0e', '#1c1208');
    rect(ctx, pxCenter - 9, pyCenter - 4, 18, 8, '#451a03');
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(getRoomNumberCode(room), Math.round(pxCenter), Math.round(pyCenter + 0.5));

    // Tiny status LED beside plaque
    const ledColor = room.isBreached
      ? '#ef4444'
      : room.id === playerRoomId
        ? '#4ade80'
        : room.ownerId
          ? '#38bdf8'
          : '#64748b';
    rect(ctx, pxCenter + 12, pyCenter - 2, 3, 3, '#0f172a');
    rect(ctx, pxCenter + 13, pyCenter - 1, 2, 2, ledColor);
  }
}

// ---------------------------------------------------------------------------
// 4. Central Blood Fountain Courtyard (FOUNTAIN_BOUNDS)
// ---------------------------------------------------------------------------

function drawBloodFountain(
  ctx: CanvasRenderingContext2D,
  countdownSec: number,
  now: number
) {
  const x0 = FOUNTAIN_BOUNDS.minTx * TILE_SIZE;
  const y0 = FOUNTAIN_BOUNDS.minTy * TILE_SIZE;
  const w = (FOUNTAIN_BOUNDS.maxTx - FOUNTAIN_BOUNDS.minTx + 1) * TILE_SIZE; // 128
  const h = (FOUNTAIN_BOUNDS.maxTy - FOUNTAIN_BOUNDS.minTy + 1) * TILE_SIZE; // 128
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;

  // Dark obsidian courtyard tiles underneath
  for (let ty = FOUNTAIN_BOUNDS.minTy; ty <= FOUNTAIN_BOUNDS.maxTy; ty++) {
    for (let tx = FOUNTAIN_BOUNDS.minTx; tx <= FOUNTAIN_BOUNDS.maxTx; tx++) {
      const txPx = tx * TILE_SIZE;
      const tyPx = ty * TILE_SIZE;
      rect(ctx, txPx, tyPx, TILE_SIZE, TILE_SIZE, (tx + ty) % 2 === 0 ? '#1c1526' : '#161120');
      rect(ctx, txPx, tyPx + TILE_SIZE - 1, TILE_SIZE, 1, '#0d0914');
      rect(ctx, txPx + TILE_SIZE - 1, tyPx, 1, TILE_SIZE, '#0d0914');
    }
  }

  // Pulsing crimson radial light pool radiating across the courtyard (zero shadowBlur!)
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
  const fPool = ctx.createRadialGradient(cx, cy, 12, cx, cy, 92 + pulse * 10);
  fPool.addColorStop(0, `rgba(244, 63, 94, ${(0.22 + pulse * 0.08).toFixed(2)})`);
  fPool.addColorStop(0.55, `rgba(190, 18, 60, ${(0.09 + pulse * 0.04).toFixed(2)})`);
  fPool.addColorStop(1, 'rgba(190, 18, 60, 0)');
  ctx.fillStyle = fPool;
  ctx.beginPath();
  ctx.arc(cx, cy, 92 + pulse * 10, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing crimson rune circle surrounding the basin
  const ringAlpha = countdownSec > 0 ? 0.35 + pulse * 0.3 : 0.18 + pulse * 0.16;
  ctx.strokeStyle = `rgba(225, 29, 72, ${ringAlpha.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating rune ticks around the outer summoning ring
  const runeCount = 8;
  for (let i = 0; i < runeCount; i++) {
    const a = (i / runeCount) * Math.PI * 2 + now * 0.0005;
    const rx = Math.round(cx + Math.cos(a) * 58);
    const ry = Math.round(cy + Math.sin(a) * 58);
    rect(ctx, rx - 2, ry - 2, 4, 4, '#be123c');
    px(ctx, rx, ry, '#fda4af');
  }

  // Outer carved gothic stone basin (96x96 centered)
  const bx = x0 + 16;
  const by = y0 + 16;
  const bw = w - 32;
  const bh = h - 32;
  bevelRect(ctx, bx, by, bw, bh, '#3c344f', '#140f20');
  bevelRect(ctx, bx + 4, by + 4, bw - 8, bh - 8, '#2b243b', '#140f20');

  // Four carved corner gargoyle posts
  const corners = [
    [bx - 2, by - 2],
    [bx + bw - 10, by - 2],
    [bx - 2, by + bh - 10],
    [bx + bw - 10, by + bh - 10],
  ];
  for (const [gx, gy] of corners) {
    bevelRect(ctx, gx, gy, 12, 12, '#53496b', '#140f20');
    rect(ctx, gx + 4, gy + 4, 4, 4, '#be123c');
    px(ctx, gx + 5, gy + 5, '#fda4af');
  }

  // Glowing crimson ruby blood-water pool
  const wx = bx + 10;
  const wy = by + 10;
  const ww = bw - 20;
  const wh = bh - 20;
  rect(ctx, wx, wy, ww, wh, '#7f1d1d');
  rect(ctx, wx + 2, wy + 2, ww - 4, wh - 4, '#991b1b');
  rect(ctx, wx + 6, wy + 6, ww - 12, wh - 12, '#b91c1c');

  // Animated water ripple rings & ruby highlights
  const rip = (now * 0.015) % 24;
  ctx.strokeStyle = 'rgba(253, 164, 175, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 10 + rip, 0, Math.PI * 2);
  ctx.stroke();

  // Bubbling blood droplets in basin
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.05 + now * 0.0008;
    const dist = 16 + ((i * 7) % 14);
    const bubX = Math.round(cx + Math.cos(angle) * dist);
    const bubY = Math.round(cy + Math.sin(angle) * dist);
    const phase = (now * 0.004 + i * 0.7) % 1;
    const r = phase < 0.7 ? 2 : 3;
    rect(ctx, bubX - 1, bubY - 1, r, r, phase < 0.5 ? '#ef4444' : '#fda4af');
  }

  // Central obsidian Gothic spire pedestal
  bevelRect(ctx, cx - 12, cy - 12, 24, 24, '#362e49', '#120d1c');
  bevelRect(ctx, cx - 7, cy - 18, 14, 22, '#4a4063', '#120d1c');
  // Pouring crimson fountain jets (4 directions)
  const pourOffset = Math.floor(now / 120) % 4;
  rect(ctx, cx - 15, cy - 4, 6, 3, '#ef4444');
  rect(ctx, cx + 9, cy - 4, 6, 3, '#ef4444');
  rect(ctx, cx - 2, cy - 15, 4, 4, '#ef4444');
  rect(ctx, cx - 2, cy + 8, 4, 6, '#ef4444');
  rect(ctx, cx - 15, cy - 2 + pourOffset, 2, 3, '#fda4af');
  rect(ctx, cx + 13, cy - 2 + pourOffset, 2, 3, '#fda4af');
  // Glowing ruby crystal atop spire
  rect(ctx, cx - 3, cy - 24, 6, 7, '#e11d48');
  rect(ctx, cx - 2, cy - 25, 4, 2, '#fb7185');
  rect(ctx, cx - 1, cy - 23, 2, 3, '#ffe4e6');

  // Rising crimson mist droplets
  for (let i = 0; i < 5; i++) {
    const t = ((now * 0.0008) + i * 0.2) % 1;
    const mx = Math.round(cx + Math.sin(now * 0.002 + i * 1.9) * 26);
    const my = Math.round(cy + 14 - t * 44);
    ctx.fillStyle = `rgba(251, 113, 133, ${(1 - t) * 0.55})`;
    ctx.fillRect(mx, my, 2, 2);
  }
}

// ---------------------------------------------------------------------------
// 5. Interactive Player Tile Highlights & Selected Range Preview
// ---------------------------------------------------------------------------

function drawInteractiveHighlights(
  ctx: CanvasRenderingContext2D,
  state: LyingFlatRenderState,
  lookups: RoomLookup,
  now: number
) {
  // Hunter mode: subtle crimson path dots + targetable room door hover reticle
  if (state.isHunterMode) {
    if (state.hunter.path.length > 0) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      for (let i = 0; i < state.hunter.path.length; i++) {
        const pt = state.hunter.path[i];
        const c = tileToWorldCenter(pt.tx, pt.ty);
        const sz = i === state.hunter.path.length - 1 ? 6 : 3;
        ctx.fillRect(Math.round(c.x - sz / 2), Math.round(c.y - sz / 2), sz, sz);
      }
    }
    if (state.hoverTile) {
      const { tx, ty } = state.hoverTile;
      const hoverRoom =
        lookups.roomByDoor.get(`${tx},${ty}`) ?? lookups.roomByTile.get(`${tx},${ty}`);
      if (hoverRoom && hoverRoom.ownerId && !hoverRoom.isBreached) {
        const dx = hoverRoom.doorTx * TILE_SIZE;
        const dy = hoverRoom.doorTy * TILE_SIZE;
        const col = Math.sin(now * 0.014) > 0 ? '#fb7185' : '#fda4af';
        ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
        ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
        const L = 7;
        rect(ctx, dx, dy, L, 2, col);
        rect(ctx, dx, dy, 2, L, col);
        rect(ctx, dx + TILE_SIZE - L, dy, L, 2, col);
        rect(ctx, dx + TILE_SIZE - 2, dy, 2, L, col);
        rect(ctx, dx, dy + TILE_SIZE - 2, L, 2, col);
        rect(ctx, dx, dy + TILE_SIZE - L, 2, L, col);
        rect(ctx, dx + TILE_SIZE - L, dy + TILE_SIZE - 2, L, 2, col);
        rect(ctx, dx + TILE_SIZE - 2, dy + TILE_SIZE - L, 2, L, col);
      }
    }
    return;
  }

  const playerRoom = state.playerRoomId
    ? state.rooms.find((r) => r.id === state.playerRoomId)
    : undefined;

  // Subtle corner grid dots on empty buildable tiles in player's own room
  if (playerRoom && !playerRoom.isBreached) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
    for (const t of playerRoom.tiles) {
      if (lookups.buildingByTile.has(`${t.tx},${t.ty}`)) continue;
      const x = t.tx * TILE_SIZE;
      const y = t.ty * TILE_SIZE;
      ctx.fillRect(x + 3, y + 3, 2, 1);
      ctx.fillRect(x + 3, y + 3, 1, 2);
      ctx.fillRect(x + TILE_SIZE - 5, y + 3, 2, 1);
      ctx.fillRect(x + TILE_SIZE - 4, y + 3, 1, 2);
      ctx.fillRect(x + 3, y + TILE_SIZE - 4, 2, 1);
      ctx.fillRect(x + 3, y + TILE_SIZE - 5, 1, 2);
      ctx.fillRect(x + TILE_SIZE - 5, y + TILE_SIZE - 4, 2, 1);
      ctx.fillRect(x + TILE_SIZE - 4, y + TILE_SIZE - 5, 1, 2);
    }
  }

  // Hover highlight
  if (state.hoverTile && playerRoom && !playerRoom.isBreached) {
    const { tx, ty } = state.hoverTile;
    const inPlayerRoom =
      lookups.roomByTile.get(`${tx},${ty}`)?.id === playerRoom.id ||
      lookups.roomByDoor.get(`${tx},${ty}`)?.id === playerRoom.id;

    if (inPlayerRoom) {
      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;
      const isEmptyFloor =
        state.grid[ty]?.[tx] === 'floor' && !lookups.buildingByTile.has(`${tx},${ty}`);
      ctx.fillStyle = isEmptyFloor ? 'rgba(253, 224, 71, 0.16)' : 'rgba(96, 165, 250, 0.18)';
      ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      drawDottedPixelFrame(ctx, x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2, '#fde047');

      if (isEmptyFloor) {
        const pulse = Math.round(Math.sin(now * 0.008) * 1);
        rect(ctx, x + 14, y + 11 + pulse, 4, 10, 'rgba(254, 240, 138, 0.85)');
        rect(ctx, x + 11, y + 14 + pulse, 10, 4, 'rgba(254, 240, 138, 0.85)');
      }
    }
  }

  // Selected tile bracket & range ring
  if (state.selectedTile) {
    const { tx, ty } = state.selectedTile;
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    const pulse = 0.72 + 0.28 * Math.sin(now * 0.01);
    const col = pulse > 0.86 ? '#ffffff' : '#fde047';

    // Range preview circle if a ranged building sits here
    const b = lookups.buildingByTile.get(`${tx},${ty}`);
    if (b) {
      let rangeTiles = 0;
      if (b.kind === 'turret') {
        rangeTiles = getTurretSpec(b.level).rangeTiles;
      } else if (b.kind !== 'console') {
        rangeTiles = SPECIAL_BUILDINGS[b.kind].rangeTiles ?? 0;
      }
      if (rangeTiles > 0) {
        const c = tileToWorldCenter(tx, ty);
        const radius = rangeTiles * TILE_SIZE;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.06)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    // Bold pixel corner brackets
    const L = 8;
    rect(ctx, x, y, L, 2, col);
    rect(ctx, x, y, 2, L, col);
    rect(ctx, x + TILE_SIZE - L, y, L, 2, col);
    rect(ctx, x + TILE_SIZE - 2, y, 2, L, col);
    rect(ctx, x, y + TILE_SIZE - 2, L, 2, col);
    rect(ctx, x, y + TILE_SIZE - L, 2, L, col);
    rect(ctx, x + TILE_SIZE - L, y + TILE_SIZE - 2, L, 2, col);
    rect(ctx, x + TILE_SIZE - 2, y + TILE_SIZE - L, 2, L, col);

    // Build "+" prompt if empty tile in player's room
    if (
      playerRoom &&
      lookups.roomByTile.get(`${tx},${ty}`)?.id === playerRoom.id &&
      state.grid[ty]?.[tx] === 'floor' &&
      !b
    ) {
      rect(ctx, x + 14, y + 10, 4, 12, '#fef08a');
      rect(ctx, x + 10, y + 14, 12, 4, '#fef08a');
    }
  }
}

function drawDottedPixelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  for (let i = 0; i < w; i += 4) {
    ctx.fillRect(Math.round(x + i), Math.round(y), 2, 1);
    ctx.fillRect(Math.round(x + i), Math.round(y + h - 1), 2, 1);
  }
  for (let j = 0; j < h; j += 4) {
    ctx.fillRect(Math.round(x), Math.round(y + j), 1, 2);
    ctx.fillRect(Math.round(x + w - 1), Math.round(y + j), 1, 2);
  }
}

// ---------------------------------------------------------------------------
// 6. 12 Escalating Doors + Live HP Bar + Energy Shield + Thorns Spikes
// ---------------------------------------------------------------------------

function drawRoomDoor(
  ctx: CanvasRenderingContext2D,
  room: DormRoomState,
  isPlayerRoom: boolean,
  now: number,
  skin?: DormSkinId
) {
  const x = room.doorTx * TILE_SIZE;
  const y = room.doorTy * TILE_SIZE;
  const spec = getDoorSpec(room.doorLevel);
  const skinPal = isPlayerRoom ? getSkinPalette(skin) : null;
  const [base, trim, glow] = skinPal
    ? ([
        room.doorLevel >= 7 ? spec.palette[0] : skinPal.doorBase,
        skinPal.doorTrim,
        skinPal.doorGlow,
      ] as const)
    : spec.palette;
  const isHoriz = room.doorSide === 'top' || room.doorSide === 'bottom';
  const hasThorns = room.buildings.some((b) => b.kind === 'thorns');
  const hpRatio = room.doorMaxHp > 0 ? Math.max(0, Math.min(1, room.doorHp / room.doorMaxHp)) : 0;

  // Threshold floor beneath door
  rect(ctx, x, y, TILE_SIZE, TILE_SIZE, '#241e2e');
  rect(ctx, x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4, '#32293e');

  // Door jambs
  const jambCol = skinPal ? skinPal.doorJamb : '#3e3954';
  if (isHoriz) {
    bevelRect(ctx, x, y + 6, 4, 20, jambCol, '#13101e');
    bevelRect(ctx, x + TILE_SIZE - 4, y + 6, 4, 20, jambCol, '#13101e');
  } else {
    bevelRect(ctx, x + 6, y, 20, 4, jambCol, '#13101e');
    bevelRect(ctx, x + 6, y + TILE_SIZE - 4, 20, 4, jambCol, '#13101e');
  }

  // Swung-open door when doorClosed === false
  if (!room.doorClosed) {
    if (isHoriz) {
      const swingY = room.doorSide === 'bottom' ? y - 10 : y + 18;
      bevelRect(ctx, x + 3, swingY, 8, 22, base, '#140e0a');
      rect(ctx, x + 5, swingY + 2, 4, 18, trim);
      rect(ctx, x + 6, swingY + 9, 2, 4, glow);
    } else {
      const swingX = room.doorSide === 'right' ? x - 10 : x + 18;
      bevelRect(ctx, swingX, y + 3, 22, 8, base, '#140e0a');
      rect(ctx, swingX + 2, y + 5, 18, 4, trim);
      rect(ctx, swingX + 9, y + 6, 4, 2, glow);
    }
    return;
  }

  // Closed heavy door slab
  const slabX = isHoriz ? x + 3 : x + 9;
  const slabY = isHoriz ? y + 9 : y + 3;
  const slabW = isHoriz ? TILE_SIZE - 6 : 14;
  const slabH = isHoriz ? 14 : TILE_SIZE - 6;

  bevelRect(ctx, slabX, slabY, slabW, slabH, base, '#0e0b14');

  // Tier-specific door visual detailing
  if (room.doorLevel <= 2) {
    // Wooden planks + dark iron straps
    if (isHoriz) {
      for (let pxOff = 4; pxOff < slabW - 3; pxOff += 5) {
        rect(ctx, slabX + pxOff, slabY + 2, 1, slabH - 4, shadeHex(base, -0.35));
      }
      rect(ctx, slabX + 2, slabY + 4, slabW - 4, 2, trim);
      if (room.doorLevel === 2) {
        rect(ctx, slabX + 2, slabY + slabH - 6, slabW - 4, 2, '#475569');
        px(ctx, slabX + 4, slabY + 4, '#cbd5e1');
        px(ctx, slabX + slabW - 5, slabY + 4, '#cbd5e1');
      }
      rect(ctx, slabX + slabW - 6, slabY + 6, 3, 3, glow);
    } else {
      for (let pyOff = 4; pyOff < slabH - 3; pyOff += 5) {
        rect(ctx, slabX + 2, slabY + pyOff, slabW - 4, 1, shadeHex(base, -0.35));
      }
      rect(ctx, slabX + 4, slabY + 2, 2, slabH - 4, trim);
      rect(ctx, slabX + 6, slabY + slabH - 6, 3, 3, glow);
    }
  } else if (room.doorLevel <= 4) {
    // Bolted iron plates + steel rivets
    rect(ctx, slabX + 2, slabY + 2, slabW - 4, slabH - 4, trim);
    rect(ctx, slabX + 4, slabY + 4, slabW - 8, slabH - 8, base);
    // Corner rivets
    px(ctx, slabX + 3, slabY + 3, glow);
    px(ctx, slabX + slabW - 4, slabY + 3, glow);
    px(ctx, slabX + 3, slabY + slabH - 4, glow);
    px(ctx, slabX + slabW - 4, slabY + slabH - 4, glow);
    if (room.doorLevel === 4) {
      if (isHoriz) rect(ctx, slabX + 4, slabY + 6, slabW - 8, 2, glow);
      else rect(ctx, slabX + 6, slabY + 4, 2, slabH - 8, glow);
    }
  } else if (room.doorLevel <= 6) {
    // Gleaming steel/titanium ribbed bulkhead
    rect(ctx, slabX + 2, slabY + 2, slabW - 4, slabH - 4, trim);
    if (isHoriz) {
      for (let rx = 4; rx < slabW - 4; rx += 4) {
        rect(ctx, slabX + rx, slabY + 3, 2, slabH - 6, base);
      }
      rect(ctx, slabX + 3, slabY + 6, slabW - 6, 2, glow);
    } else {
      for (let ry = 4; ry < slabH - 4; ry += 4) {
        rect(ctx, slabX + 3, slabY + ry, slabW - 6, 2, base);
      }
      rect(ctx, slabX + 6, slabY + 3, 2, slabH - 6, glow);
    }
  } else {
    // Lv.7..12 Vibranium / Rune / Crystal / Holy / Zenith energy barrier door
    const shimmer = 0.5 + 0.5 * Math.sin(now * 0.008 + room.doorTx);
    rect(ctx, slabX + 2, slabY + 2, slabW - 4, slabH - 4, trim);
    rect(ctx, slabX + 4, slabY + 4, slabW - 8, slabH - 8, base);
    const coreColor =
      room.doorLevel >= 12 && shimmer > 0.65
        ? '#ffffff'
        : shimmer > 0.5
          ? glow
          : trim;
    if (isHoriz) {
      rect(ctx, slabX + 5, slabY + 5, slabW - 10, 4, coreColor);
      rect(ctx, slabX + Math.floor(slabW / 2) - 2, slabY + 3, 4, slabH - 6, '#ffffff');
    } else {
      rect(ctx, slabX + 5, slabY + 5, 4, slabH - 10, coreColor);
      rect(ctx, slabX + 3, slabY + Math.floor(slabH / 2) - 2, slabW - 6, 4, '#ffffff');
    }
    // Pulsing outer crystal halo
    ctx.fillStyle = `${glow}33`;
    ctx.fillRect(slabX - 1, slabY - 1, slabW + 2, slabH + 2);
  }

  // Equipped Dormitory Skin signature door motifs (zero shadowBlur!)
  if (skinPal) {
    const midX = Math.round(slabX + slabW / 2);
    const midY = Math.round(slabY + slabH / 2);
    if (skin === 'sakura') {
      // Soft cherry-blossom aura + ivory-gold omamori crest
      ctx.fillStyle = 'rgba(249, 168, 212, 0.24)';
      ctx.fillRect(slabX - 1, slabY - 1, slabW + 2, slabH + 2);
      rect(ctx, slabX + 1, slabY + 1, slabW - 2, 1, '#fef08a');
      rect(ctx, slabX + 1, slabY + slabH - 2, slabW - 2, 1, '#f9a8d4');
      // 5-pixel cherry blossom emblem
      rect(ctx, midX - 2, midY - 1, 5, 3, '#fbcfe8');
      rect(ctx, midX - 1, midY - 2, 3, 5, '#fbcfe8');
      px(ctx, midX, midY, '#fde047');
    } else if (skin === 'cyber') {
      // Holographic cyan border & animated magenta scanline pulse
      ctx.fillStyle = 'rgba(34, 211, 238, 0.20)';
      ctx.fillRect(slabX - 1, slabY - 1, slabW + 2, slabH + 2);
      rect(ctx, slabX + 1, slabY + 1, slabW - 2, 1, '#22d3ee');
      rect(ctx, slabX + 1, slabY + slabH - 2, slabW - 2, 1, '#e879f9');
      const scan = Math.floor(now / 120) % Math.max(4, (isHoriz ? slabW : slabH) - 6);
      if (isHoriz) {
        rect(ctx, slabX + 3 + scan, slabY + 2, 2, slabH - 4, '#67e8f9');
      } else {
        rect(ctx, slabX + 2, slabY + 3 + scan, slabW - 4, 2, '#67e8f9');
      }
      px(ctx, slabX + 2, slabY + 2, '#e879f9');
      px(ctx, slabX + slabW - 3, slabY + slabH - 3, '#e879f9');
    } else if (skin === 'magma') {
      // Obsidian-gold reinforcement corners & pulsing molten crimson lava core
      const ember = Math.sin(now * 0.01) > 0;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
      ctx.fillRect(slabX - 1, slabY - 1, slabW + 2, slabH + 2);
      rect(ctx, slabX + 1, slabY + 1, 3, 2, '#f59e0b');
      rect(ctx, slabX + slabW - 4, slabY + 1, 3, 2, '#f59e0b');
      rect(ctx, slabX + 1, slabY + slabH - 3, 3, 2, '#f59e0b');
      rect(ctx, slabX + slabW - 4, slabY + slabH - 3, 3, 2, '#f59e0b');
      if (isHoriz) {
        rect(ctx, slabX + 5, midY - 1, slabW - 10, 2, ember ? '#fde047' : '#ef4444');
      } else {
        rect(ctx, midX - 1, slabY + 5, 2, slabH - 10, ember ? '#fde047' : '#ef4444');
      }
      rect(ctx, midX - 1, midY - 1, 3, 3, '#fb923c');
      px(ctx, midX, midY, '#fef08a');
    }
  }

  // Damage cracks on low HP
  if (hpRatio < 0.72) {
    rect(ctx, slabX + 6, slabY + 3, 2, 4, '#090910');
    rect(ctx, slabX + 8, slabY + 6, 3, 2, '#090910');
    if (hpRatio < 0.42) {
      rect(ctx, slabX + slabW - 9, slabY + 4, 2, 5, '#090910');
      rect(ctx, slabX + slabW - 11, slabY + 8, 4, 2, '#090910');
      if (Math.floor(now / 150) % 2 === 0) {
        px(ctx, slabX + 8, slabY + 6, '#fb923c');
      }
    }
  }

  // Metallic thorns spikes protruding on corridor-facing side
  if (hasThorns) {
    const spikeCol = '#cbd5e1';
    const tipCol = '#bef264';
    if (room.doorSide === 'bottom') {
      for (let sx = slabX + 3; sx <= slabX + slabW - 5; sx += 5) {
        rect(ctx, sx, slabY + slabH, 3, 3, spikeCol);
        px(ctx, sx + 1, slabY + slabH + 3, tipCol);
      }
    } else if (room.doorSide === 'top') {
      for (let sx = slabX + 3; sx <= slabX + slabW - 5; sx += 5) {
        rect(ctx, sx, slabY - 3, 3, 3, spikeCol);
        px(ctx, sx + 1, slabY - 4, tipCol);
      }
    } else if (room.doorSide === 'left') {
      for (let sy = slabY + 3; sy <= slabY + slabH - 5; sy += 5) {
        rect(ctx, slabX - 3, sy, 3, 3, spikeCol);
        px(ctx, slabX - 4, sy + 1, tipCol);
      }
    } else {
      for (let sy = slabY + 3; sy <= slabY + slabH - 5; sy += 5) {
        rect(ctx, slabX + slabW, sy, 3, 3, spikeCol);
        px(ctx, slabX + slabW + 3, sy + 1, tipCol);
      }
    }
  }

  // Repair boost green sparkles
  if (room.repairBoostMs > 0) {
    const sparkY = slabY + 2 - ((Math.floor(now / 90) % 8));
    rect(ctx, slabX + 6, sparkY, 3, 1, '#4ade80');
    rect(ctx, slabX + 7, sparkY - 1, 1, 3, '#4ade80');
    rect(ctx, slabX + slabW - 9, sparkY + 3, 3, 1, '#a7f3d0');
    rect(ctx, slabX + slabW - 8, sparkY + 2, 1, 3, '#a7f3d0');
  }

  // Pulsing cyan hexagonal Energy Shield dome
  if (room.shieldActiveMs > 0) {
    const cx = x + TILE_SIZE / 2;
    const cy = y + TILE_SIZE / 2;
    const pulse = 0.55 + 0.35 * Math.sin(now * 0.016);
    ctx.save();
    ctx.fillStyle = `rgba(34, 211, 238, ${(0.22 + pulse * 0.14).toFixed(2)})`;
    ctx.strokeStyle = `rgba(165, 243, 252, ${(0.75 + pulse * 0.25).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const r = 19;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + now * 0.0015;
      const hx = cx + Math.cos(a) * r;
      const hy = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Live Mini HP Bar right over every closed door
  const barW = 30;
  const barH = 5;
  const barX = x + 1;
  const barY = y - 1;
  const hpColor = hpRatio > 0.55 ? '#22c55e' : hpRatio > 0.28 ? '#f59e0b' : '#f43f5e';
  rect(ctx, barX, barY, barW, barH, '#090b14');
  rect(ctx, barX + 1, barY + 1, barW - 2, barH - 2, '#1e293b');
  const fillW = Math.max(hpRatio > 0 ? 1 : 0, Math.round((barW - 2) * hpRatio));
  rect(ctx, barX + 1, barY + 1, fillW, barH - 2, hpColor);
  rect(ctx, barX + 1, barY + 1, fillW, 1, shadeHex(hpColor, 0.35));

  // Numeric HP when damaged or owned by player, plus door Lv tag
  const showNumeric = isPlayerRoom || room.doorHp < room.doorMaxHp;
  if (showNumeric) {
    drawOutlinedText(
      ctx,
      `Lv.${room.doorLevel} ${formatCompactNum(room.doorHp)}`,
      x + TILE_SIZE / 2,
      barY - 5,
      hpRatio < 0.3 ? '#fda4af' : isPlayerRoom ? '#fef08a' : '#e2e8f0',
      'bold 7px monospace'
    );
  } else if (room.doorLevel > 1) {
    drawOutlinedText(
      ctx,
      `Lv.${room.doorLevel}`,
      x + TILE_SIZE / 2,
      barY - 5,
      '#cbd5e1',
      'bold 7px monospace'
    );
  }
}

// ---------------------------------------------------------------------------
// 7. 12 Escalating Cozy Beds + Furry Occupants (Sleeping / Walking / Minion)
// ---------------------------------------------------------------------------

function drawRoomBed(
  ctx: CanvasRenderingContext2D,
  room: DormRoomState,
  sleeper: DormOccupant | undefined,
  isPlayerRoom: boolean,
  now: number,
  skin?: DormSkinId,
  playerNb3SpriteId?: string
) {
  const x = room.bedTx * TILE_SIZE;
  const y = room.bedTy * TILE_SIZE;
  const spec = getBedSpec(room.bedLevel);
  const skinPal = isPlayerRoom ? getSkinPalette(skin) : null;
  const frame = spec.frameColor;
  const blanket = spec.blanketColor;
  const frameHi = shadeHex(frame, 0.25);
  const blanketHi = shadeHex(blanket, 0.25);
  const blanketSh = shadeHex(blanket, -0.22);

  // Cozy floor mat under bed (with skin aura trim if equipped!)
  rect(ctx, x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2, 'rgba(35, 22, 18, 0.32)');
  if (skinPal) {
    ctx.fillStyle = skinPal.turretRing;
    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
  }

  // Lv.6+ soft under-bed hover/royal glow
  if (room.bedLevel >= 6) {
    const pulse = 0.2 + 0.14 * Math.sin(now * 0.006);
    ctx.fillStyle = `${blanket}${Math.round(pulse * 255).toString(16).padStart(2, '0')}`;
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
  }

  // Bed Frame (26x28 centered in 32x32)
  const bx = x + 3;
  const by = y + 2;
  const bw = 26;
  const bh = 28;
  bevelRect(ctx, bx, by, bw, bh, frame, '#18100c');

  // Escalating Headboard at top
  if (room.bedLevel >= 10) {
    // Sci-fi quantum pod / celestial crown headboard
    bevelRect(ctx, bx - 1, by - 2, bw + 2, 8, frame, '#0f172a');
    rect(ctx, bx + 4, by, bw - 8, 3, blanket);
    rect(ctx, bx + 10, by - 3, 6, 3, '#fde047');
    px(ctx, bx + 12, by - 2, '#ffffff');
  } else if (room.bedLevel >= 7) {
    // Royal crown / star headboard
    bevelRect(ctx, bx, by - 1, bw, 7, frame, '#18100c');
    rect(ctx, bx + 9, by - 3, 8, 3, '#fde047');
    rect(ctx, bx + 12, by - 4, 2, 2, '#ffffff');
  } else if (room.bedLevel >= 3) {
    // Tufted plush headboard with posts
    bevelRect(ctx, bx, by, bw, 6, frameHi, '#18100c');
    rect(ctx, bx + 1, by - 1, 3, 4, frame);
    rect(ctx, bx + bw - 4, by - 1, 3, 4, frame);
  } else {
    rect(ctx, bx + 1, by + 1, bw - 2, 4, frameHi);
  }

  // Mattress & Fluffy Pixel Pillow
  rect(ctx, bx + 2, by + 6, bw - 4, bh - 8, '#f8fafc');
  bevelRect(ctx, bx + 4, by + 6, bw - 8, 7, '#fff7ed', '#94a3b8');
  rect(ctx, bx + 6, by + 7, bw - 12, 2, '#ffffff');

  // Sleeping furry head resting on pillow (drawn before blanket fold!)
  const isSleepingHere = Boolean(sleeper && sleeper.inBed && sleeper.alive && !sleeper.isMinion);
  const breathe = isSleepingHere ? (Math.sin(now * 0.004 + room.bedTx) > 0.25 ? 1 : 0) : 0;

  if (isSleepingHere && sleeper) {
    drawSleepingFurryHead(
      ctx,
      x + 16,
      y + 12 + breathe,
      sleeper,
      now,
      sleeper.isPlayer ? playerNb3SpriteId : undefined
    );
  }

  // Blanket covering lower 2/3 of bed (moves subtly with breathing!)
  const blY = by + 13 - (isSleepingHere ? breathe : 0);
  const blH = by + bh - 2 - blY;
  rect(ctx, bx + 2, blY, bw - 4, blH, blanket);
  // Folded cuff at top of blanket
  rect(ctx, bx + 2, blY, bw - 4, 3, blanketHi);
  rect(ctx, bx + 2, blY + 3, bw - 4, 1, blanketSh);
  // Quilt pattern details based on bed tier
  if (room.bedLevel >= 9) {
    const glowStripe = Math.floor(now / 180) % 2 === 0 ? '#ffffff' : blanketHi;
    rect(ctx, bx + 5, blY + 6, bw - 10, 2, glowStripe);
    rect(ctx, bx + 9, blY + 9, bw - 18, 2, '#fde047');
  } else if (room.bedLevel >= 5) {
    rect(ctx, bx + 5, blY + 6, 4, 4, blanketHi);
    rect(ctx, bx + bw - 9, blY + 6, 4, 4, blanketHi);
    rect(ctx, bx + 11, blY + 7, 4, 3, blanketSh);
  } else {
    rect(ctx, bx + 4, blY + 7, bw - 8, 2, blanketSh);
  }

  // Equipped Dormitory Skin bed trim & crest ornaments (zero shadowBlur!)
  if (skinPal) {
    // Crisp side trim rails & headboard emblem
    rect(ctx, bx, by + 1, 2, bh - 2, skinPal.bedTrim);
    rect(ctx, bx + bw - 2, by + 1, 2, bh - 2, skinPal.bedTrim);
    rect(ctx, bx + 2, by + bh - 2, bw - 4, 2, skinPal.bedTrim);
    // Corner highlight pips
    rect(ctx, bx, by, 3, 2, skinPal.bedCrown);
    rect(ctx, bx + bw - 3, by, 3, 2, skinPal.bedCrown);
    // Center headboard charm
    rect(ctx, bx + Math.floor(bw / 2) - 3, by - 1, 6, 2, skinPal.bedCrown);
    rect(ctx, bx + Math.floor(bw / 2) - 1, by - 2, 2, 2, skinPal.bedAccent);
  }

  // Animated floating Zzz pixels when sleeping
  if (isSleepingHere && sleeper) {
    const zPhase = (now * 0.0011 + room.bedTx * 0.3) % 1;
    const z1Y = y + 4 - zPhase * 14;
    const z1X = x + 23 + Math.sin(zPhase * 5) * 3;
    ctx.globalAlpha = Math.max(0.15, 1 - zPhase);
    drawOutlinedText(ctx, 'Z', z1X, z1Y, '#fef08a', 'bold 8px monospace');
    const z2Phase = (zPhase + 0.5) % 1;
    ctx.globalAlpha = Math.max(0.15, 1 - z2Phase);
    drawOutlinedText(
      ctx,
      'z',
      x + 26 + Math.sin(z2Phase * 5) * 2,
      y + 6 - z2Phase * 12,
      '#bae6fd',
      'bold 7px monospace'
    );
    ctx.globalAlpha = 1;
  }

  // Bed Level Badge
  if (room.bedLevel > 1 || isPlayerRoom) {
    drawMiniBadge(
      ctx,
      x + TILE_SIZE - 8,
      y + TILE_SIZE - 4,
      `Lv${room.bedLevel}`,
      skinPal
        ? skinPal.bedBadgeBg
        : isPlayerRoom
          ? 'rgba(30, 58, 138, 0.92)'
          : 'rgba(15, 23, 42, 0.85)',
      skinPal ? skinPal.bedBadgeText : isPlayerRoom ? '#fef08a' : '#e2e8f0',
      skinPal ? skinPal.bedBadgeBorder : isPlayerRoom ? '#facc15' : '#475569'
    );
  }
}

function drawFurryEars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  species: FurrySpecies,
  fur: string,
  furHi: string,
  furSh: string
) {
  if (species === 'bunny') {
    rect(ctx, cx - 5, topY - 7, 3, 8, fur);
    rect(ctx, cx - 4, topY - 6, 1, 5, '#fbcfe8');
    rect(ctx, cx + 2, topY - 7, 3, 8, fur);
    rect(ctx, cx + 3, topY - 6, 1, 5, '#fbcfe8');
  } else if (species === 'fox') {
    rect(ctx, cx - 7, topY - 4, 4, 5, fur);
    rect(ctx, cx - 7, topY - 5, 2, 2, '#1e1b2e');
    rect(ctx, cx - 5, topY - 2, 2, 3, '#fff7ed');
    rect(ctx, cx + 3, topY - 4, 4, 5, fur);
    rect(ctx, cx + 5, topY - 5, 2, 2, '#1e1b2e');
    rect(ctx, cx + 3, topY - 2, 2, 3, '#fff7ed');
  } else if (species === 'corgi') {
    rect(ctx, cx - 7, topY - 5, 4, 6, fur);
    rect(ctx, cx - 6, topY - 4, 2, 4, '#fda4af');
    rect(ctx, cx + 3, topY - 5, 4, 6, fur);
    rect(ctx, cx + 4, topY - 4, 2, 4, '#fda4af');
  } else if (species === 'wolf') {
    rect(ctx, cx - 7, topY - 5, 4, 6, fur);
    rect(ctx, cx - 6, topY - 5, 2, 2, furSh);
    rect(ctx, cx - 5, topY - 2, 2, 3, '#e2e8f0');
    rect(ctx, cx + 3, topY - 5, 4, 6, fur);
    rect(ctx, cx + 4, topY - 5, 2, 2, furSh);
    rect(ctx, cx + 3, topY - 2, 2, 3, '#e2e8f0');
  } else if (species === 'shiba') {
    rect(ctx, cx - 6, topY - 4, 4, 5, fur);
    rect(ctx, cx - 5, topY - 2, 2, 2, '#fef3c7');
    rect(ctx, cx + 2, topY - 4, 4, 5, fur);
    rect(ctx, cx + 3, topY - 2, 2, 2, '#fef3c7');
  } else {
    // cat
    rect(ctx, cx - 6, topY - 4, 4, 5, fur);
    rect(ctx, cx - 5, topY - 4, 2, 1, furHi);
    rect(ctx, cx - 5, topY - 2, 2, 2, '#fda4af');
    rect(ctx, cx + 2, topY - 4, 4, 5, fur);
    rect(ctx, cx + 3, topY - 4, 2, 1, furHi);
    rect(ctx, cx + 3, topY - 2, 2, 2, '#fda4af');
  }
}

function drawSleepingFurryHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  occ: DormOccupant,
  now = 0,
  overrideNb3Id?: string
) {
  // Prefer authentic NB3 HD-256 closed-eye sleeping upper body/head tucked neatly onto the pillow under the quilt!
  const nb3Map: Record<string, string> = {
    fox: 'player_fox',
    cat: 'player_cat',
    bunny: 'player_bunny',
    wolf: 'player_wolf',
    bear: 'player_bear',
    panda: 'player_panda',
    dragon: 'player_dragon',
    deer: 'player_deer',
    snowleopard: 'player_snowleopard',
    dragonwolf: 'player_dragonwolf',
    panther: 'player_panther',
    ramian: 'town_ramian_bluepanda',
    rf_cui: 'player_rf_cui',
    lingxun: 'player_lingxun',
    cuicuisha: 'player_cuicuisha',
    xiaoyu: 'player_xiaoyu',
    dongdong: 'player_dongdong',
    mingsu: 'player_mingsu',
    shiba: 'player_shiba',
    corgi: 'player_corgi',
    tiger: 'player_tiger',
    owl: 'player_owl',
    raccoon: 'player_raccoon',
    otter: 'player_otter',
  };
  const fallbackId = nb3Map[occ.species] || 'player_fox';
  const nb3Id = overrideNb3Id || fallbackId;
  if (
    drawNb3SleepingHead(ctx, nb3Id, cx, cy + 3, {
      facing: 'right',
      timeMs: now,
      scale: 0.62,
      tiltRad: 0.06,
    }) ||
    (nb3Id !== fallbackId &&
      drawNb3SleepingHead(ctx, fallbackId, cx, cy + 3, {
        facing: 'right',
        timeMs: now,
        scale: 0.62,
        tiltRad: 0.06,
      }))
  ) {
    return;
  }

  const fur = occ.furColor;
  const furHi = shadeHex(fur, 0.25);
  const furSh = shadeHex(fur, -0.25);

  drawFurryEars(ctx, cx, cy - 5, occ.species, fur, furHi, furSh);

  // Cute rounded head with 1px dark outline
  rect(ctx, cx - 7, cy - 5, 14, 10, '#1c120d');
  rect(ctx, cx - 6, cy - 6, 12, 12, '#1c120d');
  rect(ctx, cx - 6, cy - 5, 12, 10, fur);
  rect(ctx, cx - 5, cy - 5, 10, 2, furHi);
  // Cream muzzle
  rect(ctx, cx - 4, cy + 1, 8, 4, '#fff7ed');
  rect(ctx, cx - 1, cy + 1, 2, 1, '#2d1a12');
  // Closed happy sleeping eyes
  rect(ctx, cx - 4, cy - 1, 3, 1, '#1e1b2e');
  rect(ctx, cx + 1, cy - 1, 3, 1, '#1e1b2e');
  // Rosy blush
  rect(ctx, cx - 5, cy + 1, 2, 1, '#fda4af');
  rect(ctx, cx + 3, cy + 1, 2, 1, '#fda4af');
}

function drawWalkingOccupant(
  ctx: CanvasRenderingContext2D,
  occ: DormOccupant,
  now: number
) {
  const cx = Math.round(occ.x);
  const cy = Math.round(occ.y);
  const walkStep = Math.floor(occ.animPhase * 4) % 4;
  const bob = walkStep % 2 === 1 ? -1 : 0;
  const legL = walkStep === 1 ? -2 : walkStep === 3 ? 1 : 0;
  const legR = walkStep === 3 ? -2 : walkStep === 1 ? 1 : 0;

  const isMinion = occ.isMinion;
  const fur = isMinion ? '#5b21b6' : occ.furColor;
  const furHi = isMinion ? '#a855f7' : shadeHex(fur, 0.24);
  const furSh = isMinion ? '#2e1065' : shadeHex(fur, -0.26);
  const shirt = isMinion ? '#3b0764' : occ.shirtColor;
  const shirtHi = shadeHex(shirt, 0.24);
  const outline = isMinion ? '#1e0536' : '#1b110d';

  // Ground shadow or spooky minion aura
  if (isMinion) {
    const pulse = 1 + 0.15 * Math.sin(now * 0.01);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, Math.round(13 * pulse), Math.round(6 * pulse), 0, 0, Math.PI * 2);
    ctx.fill();
    // Floating purple wisps
    const wy = cy - 14 - ((now * 0.02 + cx) % 10);
    rect(ctx, cx - 9, wy, 2, 2, '#c084fc');
    rect(ctx, cx + 7, wy + 4, 2, 2, '#e879f9');
  } else {
    ctx.fillStyle = 'rgba(10, 8, 18, 0.38)';
    ctx.fillRect(cx - 8, cy + 3, 16, 4);
    ctx.fillRect(cx - 6, cy + 2, 12, 6);
  }

  // Fluffy tail behind character
  const tailDir = -occ.facing;
  const wag = Math.sin(now * 0.012 + occ.animPhase) > 0 ? 0 : -1;
  const tx = cx + tailDir * 7;
  if (occ.species === 'fox' || occ.species === 'wolf' || occ.species === 'shiba') {
    rect(ctx, tx - 3, cy - 4 + bob + wag, 7, 5, outline);
    rect(ctx, tx - 2, cy - 3 + bob + wag, 5, 3, fur);
    rect(ctx, tx + (tailDir > 0 ? 1 : -2), cy - 3 + bob + wag, 2, 3, isMinion ? '#f43f5e' : '#fff7ed');
  } else if (occ.species === 'bunny') {
    rect(ctx, tx - 2, cy - 2 + bob, 4, 4, isMinion ? '#a855f7' : '#ffffff');
  } else {
    rect(ctx, tx - 2, cy - 5 + bob + wag, 4, 5, fur);
    rect(ctx, tx - 1, cy - 7 + bob + wag, 2, 3, furHi);
  }

  // Walking legs
  rect(ctx, cx - 5, cy + legL, 4, 5, outline);
  rect(ctx, cx - 4, cy + 1 + legL, 2, 3, furSh);
  rect(ctx, cx + 1, cy + legR, 4, 5, outline);
  rect(ctx, cx + 2, cy + 1 + legR, 2, 3, furSh);

  // Cute shirt torso
  bevelRect(ctx, cx - 6, cy - 8 + bob, 12, 9, shirt, outline);
  rect(ctx, cx - 4, cy - 7 + bob, 8, 2, shirtHi);
  // Little paws on sides
  rect(ctx, cx - 8, cy - 6 + bob, 2, 4, fur);
  rect(ctx, cx + 6, cy - 6 + bob, 2, 4, fur);

  // Head
  const headCy = cy - 14 + bob;
  drawFurryEars(ctx, cx, headCy - 5, occ.species, fur, furHi, furSh);
  rect(ctx, cx - 7, headCy - 5, 14, 11, outline);
  rect(ctx, cx - 6, headCy - 6, 12, 13, outline);
  rect(ctx, cx - 6, headCy - 5, 12, 10, fur);
  rect(ctx, cx - 5, headCy - 5, 10, 2, furHi);

  // Muzzle
  rect(ctx, cx - 4, headCy + 1, 8, 4, isMinion ? '#3b0764' : '#fff7ed');
  rect(ctx, cx - 1 + occ.facing, headCy + 1, 2, 1, isMinion ? '#fda4af' : '#2d1a12');

  // Expressive eyes
  const eyeShift = occ.facing;
  if (isMinion) {
    // Glowing crimson shadow-minion eyes
    rect(ctx, cx - 4 + eyeShift, headCy - 2, 3, 2, '#ff1744');
    rect(ctx, cx + 1 + eyeShift, headCy - 2, 3, 2, '#ff1744');
    px(ctx, cx - 3 + eyeShift, headCy - 2, '#ffffff');
    px(ctx, cx + 2 + eyeShift, headCy - 2, '#ffffff');
  } else {
    rect(ctx, cx - 4 + eyeShift, headCy - 2, 2, 3, '#181425');
    px(ctx, cx - 4 + eyeShift, headCy - 2, '#ffffff');
    rect(ctx, cx + 2 + eyeShift, headCy - 2, 2, 3, '#181425');
    px(ctx, cx + 2 + eyeShift, headCy - 2, '#ffffff');
    // Rosy cheeks
    rect(ctx, cx - 5, headCy + 1, 2, 1, '#fda4af');
    rect(ctx, cx + 3, headCy + 1, 2, 1, '#fda4af');
  }

  // Name / indicator above head
  if (occ.isPlayer) {
    const arrowBob = Math.round(Math.sin(now * 0.01) * 2);
    const ay = headCy - 14 + arrowBob;
    rect(ctx, cx - 4, ay - 2, 8, 2, '#fde047');
    rect(ctx, cx - 3, ay, 6, 2, '#f59e0b');
    rect(ctx, cx - 1, ay + 2, 2, 2, '#f59e0b');
    drawOutlinedText(ctx, '你', cx, ay - 7, '#fef08a', 'bold 8px sans-serif');
  } else if (isMinion) {
    drawOutlinedText(ctx, '伥鬼', cx, headCy - 13, '#f43f5e', 'bold 8px sans-serif');
  } else {
    drawOutlinedText(ctx, occ.name, cx, headCy - 13, '#e2e8f0', 'bold 7px sans-serif');
  }
}

// ---------------------------------------------------------------------------
// 8. All 11 Building Types with High-Detail Pixel Art
// ---------------------------------------------------------------------------

function drawDormBuilding(
  ctx: CanvasRenderingContext2D,
  b: DormBuilding,
  room: DormRoomState,
  now: number,
  turretStunMs = 0,
  isPlayerRoom = false,
  skin?: DormSkinId
) {
  const x = b.tx * TILE_SIZE;
  const y = b.ty * TILE_SIZE;
  const cx = x + TILE_SIZE / 2;
  const cy = y + TILE_SIZE / 2;

  // Subtle tile mounting pad so buildings pop cleanly off wooden floor
  rect(ctx, x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6, 'rgba(15, 18, 34, 0.45)');
  rect(ctx, x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8, 'rgba(42, 48, 74, 0.4)');

  switch (b.kind) {
    case 'turret': {
      const sp = getSkinPalette(isPlayerRoom ? skin : undefined);
      drawHiResFurryTurret(ctx, b, cx, cy, now, sp?.turretTrim, sp?.turretGem);
      break;
    }
    case 'console':
      if (!drawHiResFurrySpecialtyTower(ctx, b, cx, cy, now)) {
        drawConsoleBuilding(ctx, b, x, y, now);
      }
      break;
    case 'repair':
    case 'atm':
    case 'thorns':
    case 'fridge':
    case 'mine':
    case 'shield':
      drawHiResFurrySupportBuilding(ctx, b, room, cx, cy, now);
      break;
    case 'iceTower':
    case 'lightningTower':
    case 'spellAltar':
    case 'honeyMortar':
    case 'flameDragon':
    case 'sakuraBlade':
    case 'koiBell':
      drawHiResFurrySpecialtyTower(ctx, b, cx, cy, now);
      break;
  }

  // Shock-stunned purple static overlay when Dream Hunter's E skill stuns turrets!
  if (
    turretStunMs > 0 &&
    (b.kind === 'turret' ||
      b.kind === 'iceTower' ||
      b.kind === 'lightningTower' ||
      b.kind === 'spellAltar' ||
      b.kind === 'honeyMortar' ||
      b.kind === 'flameDragon' ||
      b.kind === 'sakuraBlade' ||
      b.kind === 'koiBell')
  ) {
    const jitter = Math.floor(now / 70 + b.tx * 3) % 2;
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 12 + jitter, 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, cx - 8 + jitter * 2, cy - 10, 4, 2, '#e879f9');
    rect(ctx, cx + 4 - jitter * 2, cy - 6, 4, 2, '#f5d0fe');
    rect(ctx, cx - 2, cy - 14 + jitter, 3, 4, '#c084fc');
    px(ctx, cx - 1, cy - 13 + jitter, '#ffffff');
  }

  // Crisp mini Lv.X badge in bottom-right of building tile
  drawMiniBadge(
    ctx,
    x + TILE_SIZE - 7,
    y + TILE_SIZE - 4,
    `Lv${b.level}`,
    'rgba(10, 12, 24, 0.88)',
    b.level >= 7 ? '#fef08a' : '#e2e8f0',
    b.level >= 7 ? '#eab308' : '#475569'
  );
}

function drawConsoleBuilding(
  ctx: CanvasRenderingContext2D,
  b: DormBuilding,
  x: number,
  y: number,
  now: number
) {
  const spec = getConsoleSpec(b.level);
  const flick = Math.floor(now / 180 + b.tx + b.ty) % 4;
  const screenCols = ['#38bdf8', '#4ade80', '#f472b6', '#facc15'];

  // Cabinet/Desk frame
  bevelRect(ctx, x + 5, y + 6, 22, 20, spec.color, '#0e101c');
  // Animated CRT / Quantum Screen
  rect(ctx, x + 8, y + 8, 16, 10, '#0f172a');
  rect(ctx, x + 9, y + 9, 14, 8, shadeHex(spec.color, -0.35));
  // Flickering animated pixel game/reactor bars
  rect(ctx, x + 10, y + 10, 4, 3, screenCols[flick]);
  rect(ctx, x + 16, y + 11, 5, 2, screenCols[(flick + 1) % 4]);
  rect(ctx, x + 10, y + 14, 11, 2, spec.glowColor);
  // Controls / Buttons
  rect(ctx, x + 8, y + 20, 4, 3, '#1e293b');
  px(ctx, x + 9, y + 21, '#f8fafc');
  rect(ctx, x + 17, y + 20, 2, 2, '#ef4444');
  rect(ctx, x + 20, y + 20, 2, 2, '#fde047');

  // Floating tiny power pulse spark
  const pBob = Math.round(Math.sin(now * 0.01 + b.tx) * 2);
  const pxX = x + 24;
  const pxY = y + 5 + pBob;
  rect(ctx, pxX, pxY, 3, 2, '#fef08a');
  rect(ctx, pxX - 1, pxY + 2, 3, 2, '#facc15');
  rect(ctx, pxX, pxY + 4, 2, 2, '#f59e0b');
}

// ---------------------------------------------------------------------------
// 9. Menacing Pixel Boss: 暗影猎梦者 (Dream Hunter)
// ---------------------------------------------------------------------------

function drawDreamHunter(
  ctx: CanvasRenderingContext2D,
  hunter: DreamHunterState,
  countdownSec: number,
  now: number,
  isHunterMode = false
) {
  const cx = Math.round(hunter.x);
  const cy = Math.round(hunter.y);
  const isMaterializing = countdownSec > 0;
  const hover = Math.round(Math.sin(now * 0.0065) * 2);
  const enraged = hunter.enragedMs > 0;
  const slowed = hunter.slowMs > 0;
  const hurtFlash = hunter.hurtFlashMs > 0;

  ctx.save();
  if (isMaterializing) {
    ctx.globalAlpha = Math.max(0.22, 0.65 - countdownSec * 0.02);
  }

  // Dynamic 2D ambient radial light pool around the Dream Hunter (zero shadowBlur!)
  const hunterPoolR = enraged ? 64 : 46;
  const hunterPool = ctx.createRadialGradient(cx, cy, 4, cx, cy, hunterPoolR);
  if (enraged) {
    hunterPool.addColorStop(0, 'rgba(251, 146, 60, 0.30)');
    hunterPool.addColorStop(0.5, 'rgba(225, 29, 72, 0.14)');
    hunterPool.addColorStop(1, 'rgba(225, 29, 72, 0)');
  } else {
    hunterPool.addColorStop(0, 'rgba(190, 18, 60, 0.22)');
    hunterPool.addColorStop(0.55, 'rgba(88, 28, 135, 0.11)');
    hunterPool.addColorStop(1, 'rgba(88, 28, 135, 0)');
  }
  ctx.fillStyle = hunterPool;
  ctx.beginPath();
  ctx.arc(cx, cy, hunterPoolR, 0, Math.PI * 2);
  ctx.fill();

  // Player-controlled Hunter Mode selector ring beneath feet
  if (isHunterMode && !isMaterializing) {
    const selPulse = 0.65 + 0.35 * Math.sin(now * 0.01);
    ctx.strokeStyle = enraged
      ? `rgba(253, 224, 71, ${selPulse.toFixed(2)})`
      : `rgba(251, 113, 133, ${selPulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 24, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shockwave skill expanding purple ring
  if (hunter.shockAnimMs > 0) {
    const progress = Math.max(0, Math.min(1, 1 - hunter.shockAnimMs / 700));
    const r = 18 + progress * 112;
    ctx.strokeStyle = `rgba(192, 132, 252, ${(1 - progress) * 0.9})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - progress) * 0.7})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - progress) * 0.5})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pulsing dark aura beneath Dream Hunter
  const auraPulse = 1 + 0.14 * Math.sin(now * 0.01);
  ctx.fillStyle = enraged
    ? 'rgba(225, 29, 72, 0.38)'
    : slowed
      ? 'rgba(34, 211, 238, 0.28)'
      : 'rgba(88, 28, 135, 0.36)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, Math.round(22 * auraPulse), Math.round(10 * auraPulse), 0, 0, Math.PI * 2);
  ctx.fill();

  // Fiery rage trail rings & rising flames when enragedMs > 0
  if (enraged) {
    for (let ringIdx = 0; ringIdx < 3; ringIdx++) {
      const rp = ((now * 0.0026) + ringIdx * 0.333) % 1;
      const ringR = 16 + rp * 34;
      const ringAlpha = (1 - rp) * 0.75;
      ctx.strokeStyle =
        ringIdx % 2 === 0
          ? `rgba(251, 146, 60, ${ringAlpha.toFixed(2)})`
          : `rgba(244, 63, 94, ${ringAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.5 - rp * 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (rp < 0.45) {
        ctx.strokeStyle = `rgba(254, 240, 138, ${((0.45 - rp) * 1.3).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 6, ringR * 0.78, ringR * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    for (let i = 0; i < 6; i++) {
      const t = ((now * 0.003) + i * 0.17) % 1;
      const fx = Math.round(cx - 14 + i * 5 + Math.sin(now * 0.02 + i) * 3);
      const fy = Math.round(cy + 8 - t * 34);
      rect(ctx, fx, fy, 4, 5, t < 0.4 ? '#ef4444' : '#fb923c');
      rect(ctx, fx + 1, fy + 1, 2, 2, '#fef08a');
    }
  }

  // Palette shifts cleanly for hurt flash / frost slow / normal nightmare reaper
  const cloakOuter = hurtFlash ? '#fecdd3' : slowed ? '#164e63' : '#181129';
  const cloakMain = hurtFlash ? '#ffffff' : slowed ? '#0e7490' : '#2b1b47';
  const cloakTrim = hurtFlash ? '#fda4af' : enraged ? '#fb923c' : '#be123c';
  const furCol = hurtFlash ? '#ffffff' : slowed ? '#67e8f9' : '#31234d';
  const hornCol = hurtFlash ? '#ffffff' : enraged ? '#fde047' : '#fda4af';

  // Tattered fluttering shadow cloak (~38x42 silhouette)
  const flutter = Math.floor(now / 120) % 2;
  rect(ctx, cx - 16, cy - 10 + hover, 32, 24, '#090612');
  rect(ctx, cx - 15, cy - 9 + hover, 30, 22, cloakOuter);
  rect(ctx, cx - 12, cy - 8 + hover, 24, 19, cloakMain);
  // Tattered hem spikes
  rect(ctx, cx - 15, cy + 12 + hover + flutter, 5, 5, cloakOuter);
  rect(ctx, cx - 7, cy + 13 + hover - flutter, 6, 5, cloakMain);
  rect(ctx, cx + 1, cy + 13 + hover + flutter, 6, 5, cloakMain);
  rect(ctx, cx + 10, cy + 12 + hover - flutter, 5, 5, cloakOuter);

  // Crimson-ribbed mantle & shoulder pauldrons
  bevelRect(ctx, cx - 18, cy - 12 + hover, 9, 9, cloakTrim, '#090612');
  bevelRect(ctx, cx + 9, cy - 12 + hover, 9, 9, cloakTrim, '#090612');
  rect(ctx, cx - 6, cy - 6 + hover, 12, 12, '#120b20');
  rect(ctx, cx - 5, cy - 4 + hover, 10, 2, cloakTrim);
  rect(ctx, cx - 4, cy + hover, 8, 2, cloakTrim);
  rect(ctx, cx - 3, cy + 4 + hover, 6, 2, cloakTrim);

  // Menacing horned furry nightmare head
  const headY = cy - 22 + hover;
  // Towering curved horns
  rect(ctx, cx - 14, headY - 8, 4, 8, '#090612');
  rect(ctx, cx - 13, headY - 7, 3, 6, hornCol);
  rect(ctx, cx - 16, headY - 10, 4, 4, hornCol);
  rect(ctx, cx + 10, headY - 8, 4, 8, '#090612');
  rect(ctx, cx + 10, headY - 7, 3, 6, hornCol);
  rect(ctx, cx + 12, headY - 10, 4, 4, hornCol);

  // Sharp wolf-nightmare ears
  rect(ctx, cx - 9, headY - 5, 4, 6, furCol);
  rect(ctx, cx + 5, headY - 5, 4, 6, furCol);

  // Hooded head & dark furry snout
  rect(ctx, cx - 10, headY - 2, 20, 15, '#090612');
  rect(ctx, cx - 9, headY - 1, 18, 13, cloakMain);
  rect(ctx, cx - 7, headY + 1, 14, 10, furCol);
  rect(ctx, cx - 5, headY + 7, 10, 4, '#181129');
  // Tiny ivory fangs
  px(ctx, cx - 3, headY + 9, '#f8fafc');
  px(ctx, cx + 2, headY + 9, '#f8fafc');

  // Piercing glowing crimson eyes
  const eyeShift = hunter.facing * 2;
  const eyeCol = enraged ? '#fef08a' : '#ff1744';
  rect(ctx, cx - 6 + eyeShift, headY + 3, 4, 3, eyeCol);
  rect(ctx, cx + 2 + eyeShift, headY + 3, 4, 3, eyeCol);
  px(ctx, cx - 4 + eyeShift, headY + 4, '#ffffff');
  px(ctx, cx + 4 + eyeShift, headY + 4, '#ffffff');

  // Clawed nightmare hands
  const clawOff = hunter.swipeAnimMs > 0 ? hunter.facing * 6 : 0;
  const handX = cx + hunter.facing * 13 + clawOff;
  rect(ctx, handX - 3, cy - 2 + hover, 6, 6, '#140c22');
  rect(ctx, handX + hunter.facing * 3, cy - 3 + hover, 4, 2, '#f43f5e');
  rect(ctx, handX + hunter.facing * 4, cy + hover, 4, 2, '#fda4af');
  rect(ctx, handX + hunter.facing * 3, cy + 3 + hover, 4, 2, '#f43f5e');

  // Dramatic crimson claw-swipe arc when attacking!
  if (hunter.swipeAnimMs > 0) {
    const p = Math.max(0, Math.min(1, hunter.swipeAnimMs / 260));
    const slashX = cx + hunter.facing * 20;
    const slashY = cy - 4;
    ctx.strokeStyle = `rgba(244, 63, 94, ${p.toFixed(2)})`;
    ctx.lineWidth = 3;
    const startA = hunter.facing > 0 ? -1.1 : Math.PI - 1.1;
    const endA = startA + 2.2;
    ctx.beginPath();
    ctx.arc(slashX, slashY, 16, startA, endA);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 228, 230, ${(p * 0.9).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(slashX, slashY, 12, startA + 0.15, endA - 0.15);
    ctx.stroke();
  }

  // Frost crystals around hunter when slowed
  if (slowed) {
    for (let i = 0; i < 4; i++) {
      const a = now * 0.005 + (i * Math.PI) / 2;
      const sx = Math.round(cx + Math.cos(a) * 18);
      const sy = Math.round(cy - 6 + Math.sin(a) * 12);
      rect(ctx, sx - 1, sy - 1, 3, 3, '#67e8f9');
      px(ctx, sx, sy, '#ffffff');
    }
  }

  // Boss Overhead Level Plate + Crimson HP Bar (only once active)
  if (!isMaterializing) {
    const barW = 48;
    const barH = 6;
    const barX = cx - barW / 2;
    const barY = headY - 19;
    const hpRatio = hunter.maxHp > 0 ? Math.max(0, Math.min(1, hunter.hp / hunter.maxHp)) : 0;

    rect(ctx, barX, barY, barW, barH, '#090912');
    rect(ctx, barX + 1, barY + 1, barW - 2, barH - 2, '#271222');
    const fillW = Math.max(hpRatio > 0 ? 1 : 0, Math.round((barW - 2) * hpRatio));
    rect(ctx, barX + 1, barY + 1, fillW, barH - 2, enraged ? '#fb923c' : '#e11d48');
    rect(ctx, barX + 1, barY + 1, fillW, 1, '#fda4af');

    const statusTag = enraged ? ' 🔥' : slowed ? ' ❄️' : '';
    const title = isHunterMode
      ? `👹 Lv.${hunter.level} 你${statusTag}`
      : `Lv.${hunter.level} 猎梦者${statusTag}`;
    drawOutlinedText(
      ctx,
      title,
      cx,
      barY - 7,
      enraged ? '#fde047' : isHunterMode ? '#fef08a' : '#fda4af',
      'bold 8px sans-serif'
    );
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 10. Projectiles, Particles, Popups & Dawn Atmosphere
// ---------------------------------------------------------------------------

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  projectiles: LyingFlatProjectile[],
  now: number
) {
  for (const p of projectiles) {
    if (drawHiResFurryProjectile(ctx, p, now)) {
      continue;
    }
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const angle = Math.atan2(p.vy, p.vx);

    if (p.style === 'lightning') {
      // Crackling electric bolt segment
      const backX = x - Math.cos(angle) * 18;
      const backY = y - Math.sin(angle) * 18;
      const midX = (x + backX) / 2 + Math.sin(now * 0.05 + x) * 4;
      const midY = (y + backY) / 2 + Math.cos(now * 0.05 + y) * 4;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(backX, backY);
      ctx.lineTo(midX, midY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(backX, backY);
      ctx.lineTo(midX, midY);
      ctx.lineTo(x, y);
      ctx.stroke();
      continue;
    }

    ctx.save();
    ctx.translate(x, y);

    if (p.style === 'broom') {
      ctx.rotate(now * 0.025);
      rect(ctx, -5, -1, 7, 2, '#92400e');
      rect(ctx, 1, -3, 4, 6, '#facc15');
    } else if (p.style === 'pebble') {
      rect(ctx, -3, -3, 6, 6, '#44403c');
      rect(ctx, -2, -2, 4, 4, '#a8a29e');
      px(ctx, -1, -1, '#f5f5f4');
    } else if (p.style === 'harpoon') {
      ctx.rotate(angle);
      rect(ctx, -7, -1, 12, 2, '#cbd5e1');
      rect(ctx, 3, -3, 4, 6, '#38bdf8');
      rect(ctx, 6, -1, 3, 2, '#ffffff');
    } else if (p.style === 'bubble') {
      ctx.fillStyle = 'rgba(100, 223, 223, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, p.radius), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 1;
      ctx.stroke();
      rect(ctx, -2, -2, 2, 2, '#ffffff');
    } else if (p.style === 'laser' || p.style === 'hydro' || p.style === 'ion') {
      ctx.rotate(angle);
      rect(ctx, -8, -3, 16, 6, `${p.color}66`);
      rect(ctx, -6, -2, 13, 4, p.color);
      rect(ctx, -4, -1, 9, 2, '#ffffff');
    } else if (p.style === 'starPulse' || p.style === 'prism') {
      ctx.rotate(now * 0.015);
      rect(ctx, -5, -2, 10, 4, p.color);
      rect(ctx, -2, -5, 4, 10, p.glowColor);
      rect(ctx, -2, -2, 4, 4, '#ffffff');
    } else if (p.style === 'zenith') {
      ctx.rotate(angle);
      rect(ctx, -10, -4, 18, 8, 'rgba(253, 224, 71, 0.4)');
      rect(ctx, -7, -3, 14, 6, '#facc15');
      rect(ctx, -4, -2, 10, 4, '#ffffff');
    } else if (p.style === 'frost') {
      ctx.rotate(angle);
      rect(ctx, -6, -2, 12, 4, '#22d3ee');
      rect(ctx, -2, -5, 4, 10, '#67e8f9');
      rect(ctx, -2, -1, 6, 2, '#ffffff');
    } else if (p.style === 'talisman') {
      ctx.rotate(now * 0.02);
      bevelRect(ctx, -4, -6, 8, 12, '#facc15', '#78350f');
      rect(ctx, -1, -3, 2, 6, '#e11d48');
    } else {
      rect(ctx, -3, -3, 6, 6, p.color);
      rect(ctx, -1, -1, 2, 2, p.glowColor);
    }

    ctx.restore();
  }
}

function safeShadeParticleHex(color: string, factor: number): string {
  if (color.startsWith('#') && (color.length === 4 || color.length === 7)) {
    return shadeHex(color, factor);
  }
  return color;
}

function hashParticleId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: LyingFlatParticle[]) {
  for (const pt of particles) {
    const ratio = pt.maxLifeMs > 0 ? Math.max(0, Math.min(1, pt.lifeMs / pt.maxLifeMs)) : 0;
    const alpha = ratio * pt.alpha;
    if (alpha <= 0.02) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    const x = Math.round(pt.x);
    const y = Math.round(pt.y);

    if (pt.shape === 'ring') {
      const r = Math.max(3, pt.size * (2.6 - ratio * 1.6));
      // Faint translucent impact flash
      if (ratio > 0.42) {
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha * 0.16;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
      }
      // Crisp outer shockwave ring
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.3, 2.8 * ratio);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      // Razor concentric inner highlight echo ring
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.5, r * 0.74), 0, Math.PI * 2);
      ctx.stroke();
      // 4 cardinal diamond sparkle ticks along the outer ring
      const tr = Math.round(r);
      const tickOffsets: ReadonlyArray<[number, number]> = [
        [-tr, 0],
        [tr, 0],
        [0, -tr],
        [0, tr],
      ];
      ctx.globalAlpha = alpha * 0.95;
      for (const [ox, oy] of tickOffsets) {
        const tx = x + ox;
        const ty = y + oy;
        ctx.fillStyle = pt.color;
        ctx.fillRect(tx - 1, ty - 2, 2, 4);
        ctx.fillRect(tx - 2, ty - 1, 4, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(tx - 1, ty - 1, 2, 2);
      }
    } else if (pt.shape === 'spark') {
      const spd = Math.hypot(pt.vx, pt.vy);
      if (spd > 18) {
        // Velocity-aligned tapered razor diamond streak (slashSpark style)
        const ang = Math.atan2(pt.vy, pt.vx);
        const len = Math.max(4.5, Math.min(18, pt.size * 1.7 + spd * 0.04)) * (0.45 + 0.55 * ratio);
        const w = Math.max(1.2, pt.size * 0.42 * (0.35 + 0.65 * ratio));
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(len * 0.55, 0);
        ctx.lineTo(0, -w);
        ctx.lineTo(-len, 0);
        ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        // Hot white inner core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(len * 0.35, 0);
        ctx.lineTo(0, -w * 0.45);
        ctx.lineTo(-len * 0.55, 0);
        ctx.lineTo(0, w * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        // Crisp 4-point koi-density cross-glint star for slow/ambient sparks
        const r = Math.max(2.2, pt.size * (0.55 + 0.45 * ratio));
        ctx.translate(x, y);
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha * 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(r * 0.28, -r * 0.28);
        ctx.lineTo(r * 1.25, 0);
        ctx.lineTo(r * 0.28, r * 0.28);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.28, r * 0.28);
        ctx.lineTo(-r * 1.25, 0);
        ctx.lineTo(-r * 0.28, -r * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-r * 0.5, -0.5, r, 1);
        ctx.fillRect(-0.5, -r * 0.5, 1, r);
      }
    } else if (pt.shape === 'circle') {
      // Sculpted glossy droplet / iridescent bubble (shaded rim + core + 1px upper-left specular)
      const r = Math.max(1.7, pt.size * 0.55 * (0.58 + 0.42 * ratio));
      const rimCol = safeShadeParticleHex(pt.color, -0.38);
      const hiCol = safeShadeParticleHex(pt.color, 0.34);
      ctx.translate(x, y);
      ctx.fillStyle = rimCol;
      ctx.beginPath();
      ctx.arc(0, 0, r + 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, r * 0.86), 0, Math.PI * 2);
      ctx.fill();
      // Subtle top-left inner sheen
      if (r >= 2.2) {
        ctx.fillStyle = hiCol;
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 0.18, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp 1px upper-left white specular highlight
      const specOff = Math.max(1, Math.round(r * 0.42));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-specOff, -specOff, r >= 3.2 ? 1.5 : 1, r >= 3.2 ? 1.5 : 1);
      // Tiny bottom-right rim catchlight on larger droplets/bubbles
      if (r >= 3) {
        ctx.fillStyle = safeShadeParticleHex(pt.color, 0.55);
        ctx.fillRect(Math.round(r * 0.25), Math.round(r * 0.25), 1, 1);
      }
    } else {
      // 'square' / default: rotating faceted crystal shard / fluttering cherry petal
      const seed = hashParticleId(pt.id);
      const spinDir = seed % 2 === 0 ? 1 : -1;
      const rot = (seed % 628) * 0.01 + (1 - ratio) * 5.2 * spinDir;
      const flipY = 0.52 + 0.48 * Math.abs(Math.cos(rot * 0.75 + (seed & 31)));
      const r = Math.max(2, pt.size * 0.62 * (0.55 + 0.45 * ratio));
      const darkFacet = safeShadeParticleHex(pt.color, -0.34);
      const ridgeCol = safeShadeParticleHex(pt.color, 0.65);

      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(1, flipY);
      // Shaded faceted diamond/petal silhouette
      ctx.fillStyle = darkFacet;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(r * 0.74, 0);
      ctx.lineTo(0, r * 1.05);
      ctx.lineTo(-r * 0.74, 0);
      ctx.closePath();
      ctx.fill();
      // Lit left/top facet
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.02);
      ctx.lineTo(-r * 0.54, 0);
      ctx.lineTo(0, r * 0.82);
      ctx.lineTo(r * 0.16, 0);
      ctx.closePath();
      ctx.fill();
      // Razor 1px specular ridge
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -Math.round(r * 0.62), 1, Math.max(1.5, r * 0.68));
      ctx.fillStyle = ridgeCol;
      ctx.fillRect(0, -Math.round(r * 0.45), 1, Math.max(1, r * 0.42));
    }

    ctx.restore();
  }
}

function drawPopups(ctx: CanvasRenderingContext2D, popups: LyingFlatPopup[]) {
  for (const pop of popups) {
    const ratio = pop.maxLifeMs > 0 ? Math.max(0, Math.min(1, pop.lifeMs / pop.maxLifeMs)) : 0;
    if (ratio <= 0.02) continue;
    const alpha = ratio < 0.25 ? ratio / 0.25 : 1;
    const fontSize = Math.max(8, Math.round(10 * pop.scale));
    ctx.save();
    ctx.globalAlpha = alpha;
    drawOutlinedText(
      ctx,
      pop.text,
      pop.x,
      pop.y,
      pop.color,
      `bold ${fontSize}px monospace`
    );
    ctx.restore();
  }
}

function drawAtmosphereVignette(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  dawnProgress: number
) {
  const dawn = Math.max(0, Math.min(1, dawnProgress));
  const nightDarkness = 0.42 * (1 - dawn * 0.65);

  // Radial haunted vignette around screen edges
  const grad = ctx.createRadialGradient(
    viewW / 2,
    viewH / 2,
    Math.min(viewW, viewH) * 0.34,
    viewW / 2,
    viewH / 2,
    Math.max(viewW, viewH) * 0.72
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, `rgba(8, 6, 22, ${nightDarkness.toFixed(2)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);

  // Subtle golden-rose dawn sky glow creeping in as dawnProgress -> 1
  if (dawn > 0.35) {
    const dawnAlpha = ((dawn - 0.35) / 0.65) * 0.22;
    const sky = ctx.createLinearGradient(0, 0, 0, viewH * 0.45);
    sky.addColorStop(0, `rgba(251, 191, 36, ${dawnAlpha.toFixed(2)})`);
    sky.addColorStop(0.55, `rgba(244, 114, 182, ${(dawnAlpha * 0.45).toFixed(2)})`);
    sky.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH * 0.45);
  }
}

// ---------------------------------------------------------------------------
// 11. Master World Renderer
// ---------------------------------------------------------------------------

export function drawLyingFlatWorld(
  ctx: CanvasRenderingContext2D,
  state: LyingFlatRenderState,
  viewW: number,
  viewH: number,
  now: number
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Deep haunted midnight background
  const dawn = Math.max(0, Math.min(1, state.dawnProgress));
  ctx.fillStyle = dawn > 0.75 ? '#16142a' : '#0a0b16';
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Camera transform
  const zoom = Math.max(0.25, state.zoom);
  ctx.save();
  ctx.translate(
    Math.round(viewW / 2 + state.shakeX),
    Math.round(viewH / 2 + state.shakeY)
  );
  ctx.scale(zoom, zoom);
  ctx.translate(-Math.round(state.camX), -Math.round(state.camY));

  // Soft outer frame shadow around the dormitory footprint
  rect(ctx, -6, -6, WORLD_WIDTH + 12, WORLD_HEIGHT + 12, '#05060d');

  const lookups = buildLookups(state.rooms, state.occupants);

  const activeMapId: DormMapId = state.mapId ?? 'classic_dorm';

  // 3. Tilemap Base Layer (Hallways, Room Wooden Floors, Stone Masonry Walls)
  for (let ty = 0; ty < MAP_ROWS; ty++) {
    const row = state.grid[ty];
    if (!row) continue;
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const tile = row[tx];
      if (tile === 'hallway') {
        drawHallwayTile(ctx, tx, ty, activeMapId);
      } else if (tile === 'floor' || tile === 'bed') {
        const room = lookups.roomByTile.get(`${tx},${ty}`);
        if (room) {
          drawRoomFloorTile(
            ctx,
            tx,
            ty,
            room,
            room.id === state.playerRoomId,
            state.grid,
            state.playerSkin,
            now
          );
        } else {
          drawHallwayTile(ctx, tx, ty, activeMapId);
        }
      } else if (tile === 'wall') {
        drawWallTile(ctx, tx, ty, state.grid);
      }
    }
  }

  // 4. Central Blood Fountain Courtyard
  drawBloodFountain(ctx, state.countdownSec, now);

  // 5. Wall Sconces, Haunted Hallway Props (2x Lockers/EXIT/Claws/Plants) & Room Number Plaques
  drawWallSconces(ctx, now, activeMapId);
  drawHauntedHallwayProps(ctx, activeMapId, now);
  drawRoomPlaques(ctx, state.rooms, state.playerRoomId);

  // 5.5 Sticky Amber Honeycomb Slow-Puddles from 🐻 熊熊蜂蜜炮!
  if (state.honeyPuddles && state.honeyPuddles.length > 0) {
    drawHoneyPuddles(ctx, state.honeyPuddles, now);
  }

  // 6. Player Room Interactive Tile Highlights & Selected Range Circle
  drawInteractiveHighlights(ctx, state, lookups, now);

  // 7. Room Beds (with sleeping furry occupants), Doors (12 tiers + HP + Shield), & Buildings
  for (const room of state.rooms) {
    const isPlayerRoom = room.id === state.playerRoomId;
    const sleeper = lookups.occupantByRoom.get(room.id);
    drawRoomBed(ctx, room, sleeper, isPlayerRoom, now, state.playerSkin, state.playerNb3SpriteId);
    drawRoomDoor(ctx, room, isPlayerRoom, now, state.playerSkin);

    for (const b of room.buildings) {
      drawDormBuilding(ctx, b, room, now, state.turretStunMs ?? 0, isPlayerRoom, state.playerSkin);
    }
  }

  // 8. Walking Furry Occupants & Shadow Minions (Y-sorted for clean overlap)
  const walkers = state.occupants
    .filter((o) => o.alive && (!o.inBed || o.isMinion))
    .sort((a, b) => a.y - b.y);
  for (const occ of walkers) {
    drawWalkingOccupant(ctx, occ, now);
    if (!occ.isMinion) {
      const flAng = occ.isPlayer
        ? (state.flashlightAngle ?? 0)
        : (occ.facing >= 0 ? 0 : Math.PI);
      drawHeldFlashlight(ctx, occ.x, occ.y, flAng, occ.isPlayer, now);
    }
  }

  // 9. Dream Hunter Boss (暗影猎梦者)
  drawDreamHunter(ctx, state.hunter, state.countdownSec, now, Boolean(state.isHunterMode));

  // 10. Projectiles, Particles & Floating Popups
  drawProjectiles(ctx, state.projectiles, now);
  drawParticles(ctx, state.particles);
  drawPopups(ctx, state.popups);

  ctx.restore(); // End world camera space

  // 10.5 Pitch-Dark Haunted Dormitory Lighting & Live Directional Flashlight Cones!
  const playerOcc = state.occupants.find((o) => o.isPlayer);
  drawDormDarknessAndFlashlights(ctx, {
    viewW,
    viewH,
    camX: state.camX,
    camY: state.camY,
    zoom,
    shakeX: state.shakeX,
    shakeY: state.shakeY,
    rooms: state.rooms,
    occupants: state.occupants,
    hunter: state.hunter,
    projectiles: state.projectiles,
    playerRoomId: state.playerRoomId,
    playerInBed: Boolean(playerOcc?.inBed),
    flashlightAngle: state.flashlightAngle ?? 0,
    spectateKind: state.spectateKind ?? 'self',
    spectateOccupantId: state.spectateOccupantId ?? null,
    countdownSec: state.countdownSec,
    dawnProgress: state.dawnProgress,
    isHunterMode: state.isHunterMode,
    now,
  });

  // 11. Screen-space Midnight / Approaching Dawn Atmosphere Vignette
  drawAtmosphereVignette(ctx, viewW, viewH, state.dawnProgress);

  ctx.restore();
}
