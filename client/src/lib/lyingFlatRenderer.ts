/**
 * Crisp 60 FPS Terraria / Dead Cells pixel-art renderer for
 * 《躺平发育：福瑞猛鬼宿舍》 (Lying Flat: Furry Haunted Dormitory).
 *
 * Strictly zero Gaussian blur — uses an offscreen static dormitory map cache,
 * 2px pixel geometry, 3D beveled stone/timber walls with contact AO,
 * deterministic tile textures, and stepped translucent pixel halos.
 */

import { drawNb3SleepingHead } from './nb3SpriteEngine';
import {
  FOUNTAIN_BOUNDS,
  MAP_COLS,
  MAP_ROWS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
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
  const safeSx = Number.isFinite(sx) ? sx : 0;
  const safeSy = Number.isFinite(sy) ? sy : 0;
  const safeViewW = Number.isFinite(viewW) ? viewW : 0;
  const safeViewH = Number.isFinite(viewH) ? viewH : 0;
  const safeCamX = Number.isFinite(camX) ? camX : 0;
  const safeCamY = Number.isFinite(camY) ? camY : 0;
  const safeZoom = Math.max(0.25, Number.isFinite(zoom) ? zoom : 1);
  const wx = (safeSx - safeViewW / 2) / safeZoom + safeCamX;
  const wy = (safeSy - safeViewH / 2) / safeZoom + safeCamY;
  return {
    x: Number.isFinite(wx) ? wx : safeCamX,
    y: Number.isFinite(wy) ? wy : safeCamY,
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
  const w = Math.max(22, label.length * 6 + 6);
  const h = 13;
  const rx = Math.round(x - w / 2);
  const ry = Math.round(y - h / 2);
  rect(ctx, rx, ry, w, h, borderColor);
  rect(ctx, rx + 1, ry + 1, w - 2, h - 2, bgColor);
  ctx.font = 'bold 10px monospace';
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

/**
 * Draws a crisp, flat-topped pixel ellipse using 5 non-overlapping horizontal scan bands.
 * Zero Gaussian blur, zero radial gradient allocation, zero alpha overdraw seams.
 */
function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
) {
  const rxi = Math.max(2, Math.round(rx));
  const ryi = Math.max(2, Math.round(ry));
  const x = Math.round(cx);
  const y = Math.round(cy);
  const wTop = Math.max(2, Math.round(rxi * 0.52));
  const wMid = Math.max(2, Math.round(rxi * 0.82));
  const hCap = Math.max(1, Math.floor(ryi * 0.22));
  const hSh = Math.max(1, Math.floor(ryi * 0.26));
  const y0 = y - ryi;
  const y1 = y0 + hCap;
  const y2 = y1 + hSh;
  const y3 = y + ryi - hCap - hSh;
  const y4 = y + ryi - hCap;
  const y5 = y + ryi;

  ctx.fillStyle = color;
  if (y1 > y0) ctx.fillRect(x - wTop, y0, wTop * 2, y1 - y0);
  if (y2 > y1) ctx.fillRect(x - wMid, y1, wMid * 2, y2 - y1);
  if (y3 > y2) ctx.fillRect(x - rxi, y2, rxi * 2, y3 - y2);
  if (y4 > y3) ctx.fillRect(x - wMid, y3, wMid * 2, y4 - y3);
  if (y5 > y4) ctx.fillRect(x - wTop, y4, wTop * 2, y5 - y4);
}

/**
 * Draws a 2–3 tier concentric stepped translucent pixel halo (zero blur, locked 60 FPS).
 */
function drawSteppedPixelHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tiers: ReadonlyArray<readonly [number, string]>
) {
  for (let i = 0; i < tiers.length; i++) {
    const [scale, color] = tiers[i];
    fillPixelEllipse(ctx, cx, cy, rx * scale, ry * scale, color);
  }
}

/**
 * Draws a crisp downward stepped pixel light cone using non-overlapping horizontal bands.
 */
function drawSteppedLightCone(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  totalH: number,
  topHalfW: number,
  botHalfW: number,
  bands: ReadonlyArray<string>
) {
  const count = bands.length;
  if (count === 0 || totalH <= 0) return;
  const x = Math.round(cx);
  let curY = Math.round(topY);
  const endY = Math.round(topY + totalH);
  for (let i = 0; i < count; i++) {
    const nextY = i === count - 1 ? endY : Math.round(topY + (totalH * (i + 1)) / count);
    const h = nextY - curY;
    if (h <= 0) continue;
    const t = (i + 0.5) / count;
    const halfW = Math.max(2, Math.round(topHalfW + (botHalfW - topHalfW) * t));
    ctx.fillStyle = bands[i];
    ctx.fillRect(x - halfW, curY, halfW * 2, h);
    curY = nextY;
  }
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

// Persistent lookup caches to eliminate ~24k/s per-frame Map & template-string allocations
const internedTileKeys = new Map<number, string>();
function getTileKey(tx: number, ty: number): string {
  const packed = ((tx & 0x3ff) << 10) | (ty & 0x3ff);
  let k = internedTileKeys.get(packed);
  if (k === undefined) {
    k = `${tx},${ty}`;
    internedTileKeys.set(packed, k);
  }
  return k;
}

let cachedLookupRoomsRef: DormRoomState[] | null = null;
let cachedLookupRoomsLen = -1;
let cachedLookupFirstRoom: DormRoomState | null = null;
let cachedLookupMapId: DormMapId | null = null;
const cachedRoomByTile = new Map<string, DormRoomState>();
const cachedRoomByDoor = new Map<string, DormRoomState>();
const cachedBuildingByTile = new Map<string, DormBuilding>();
const cachedOccupantByRoom = new Map<string, DormOccupant>();
const cachedLookupResult: RoomLookup = {
  roomByTile: cachedRoomByTile,
  roomByDoor: cachedRoomByDoor,
  buildingByTile: cachedBuildingByTile,
  occupantByRoom: cachedOccupantByRoom,
};

function buildLookups(
  rooms: DormRoomState[],
  occupants: DormOccupant[],
  mapId: DormMapId
): RoomLookup {
  const firstRoom = rooms.length > 0 ? rooms[0] : null;
  if (
    cachedLookupRoomsRef !== rooms ||
    cachedLookupRoomsLen !== rooms.length ||
    cachedLookupFirstRoom !== firstRoom ||
    cachedLookupMapId !== mapId
  ) {
    cachedLookupRoomsRef = rooms;
    cachedLookupRoomsLen = rooms.length;
    cachedLookupFirstRoom = firstRoom;
    cachedLookupMapId = mapId;
    cachedRoomByTile.clear();
    cachedRoomByDoor.clear();
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      cachedRoomByTile.set(getTileKey(r.bedTx, r.bedTy), r);
      const tiles = r.tiles;
      for (let j = 0; j < tiles.length; j++) {
        const t = tiles[j];
        cachedRoomByTile.set(getTileKey(t.tx, t.ty), r);
      }
      cachedRoomByDoor.set(getTileKey(r.doorTx, r.doorTy), r);
    }
  }

  cachedBuildingByTile.clear();
  for (let i = 0; i < rooms.length; i++) {
    const buildings = rooms[i].buildings;
    for (let j = 0; j < buildings.length; j++) {
      const b = buildings[j];
      cachedBuildingByTile.set(getTileKey(b.tx, b.ty), b);
    }
  }

  cachedOccupantByRoom.clear();
  for (let i = 0; i < occupants.length; i++) {
    const occ = occupants[i];
    if (occ.roomId && occ.alive && !occ.isMinion) {
      cachedOccupantByRoom.set(occ.roomId, occ);
    }
  }

  return cachedLookupResult;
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

function getWallSconcePositions(
  mapId: DormMapId = 'classic_dorm'
): ReadonlyArray<{ x: number; y: number }> {
  if (mapId === 'twin_manor') {
    return [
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
    ];
  }
  if (mapId === 'grand_campus') {
    return [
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
    ];
  }
  return [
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
}

function drawHallwayTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  grid: DormTileType[][],
  mapId: DormMapId = 'classic_dorm'
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const isAlt = (tx + ty) % 2 === 0;
  const base = isAlt ? '#1b2038' : '#15192e';
  const hi = isAlt ? '#262d4c' : '#1f2540';
  const grainDark = isAlt ? '#14182b' : '#101426';
  const grainLight = isAlt ? '#232946' : '#1c213a';
  const grout = '#0c0f1d';

  rect(ctx, x, y, TILE_SIZE, TILE_SIZE, base);
  // Subtle recessed grout border on bottom/right + dark mortar corner knot
  rect(ctx, x, y + TILE_SIZE - 1, TILE_SIZE, 1, grout);
  rect(ctx, x + TILE_SIZE - 1, y, 1, TILE_SIZE, grout);
  px(ctx, x + TILE_SIZE - 1, y + TILE_SIZE - 1, '#070912');
  // Subtle top-left stone bevel catchlight
  rect(ctx, x, y, TILE_SIZE - 1, 1, hi);
  rect(ctx, x, y, 1, TILE_SIZE - 1, hi);

  // Subtle tiled stone checkerboard micro-grain & corner wear/cracks
  const h1 = hash2d(tx * 13 + 7, ty * 17 + 3);
  const h2 = hash2d(tx * 29 + 11, ty * 37 + 5);
  // Checkerboard mineral grain flecks
  if (h2 > 0.35) {
    const gx1 = 4 + Math.floor(h1 * 18);
    const gy1 = 4 + Math.floor(h2 * 16);
    rect(ctx, x + gx1, y + gy1, 2, 1, grainLight);
    rect(ctx, x + ((gx1 + 11) % 24) + 3, y + ((gy1 + 9) % 22) + 4, 2, 2, grainDark);
  }
  if (h1 > 0.70) {
    // Subtle chipped stone corner wear
    rect(ctx, x + 2, y + 2, 3, 2, grainDark);
    px(ctx, x + 5, y + 3, hi);
    rect(ctx, x + 22, y + 21, 3, 2, grainLight);
  } else if (h1 < 0.20) {
    // Stepped hairline floor crack
    rect(ctx, x + 8, y + 12, 6, 1, '#0d101f');
    rect(ctx, x + 13, y + 13, 5, 1, '#0d101f');
    rect(ctx, x + 17, y + 14, 3, 2, '#0d101f');
    px(ctx, x + 10, y + 11, grainLight);
  } else if (h2 < 0.18) {
    // Subtle worn bottom-right slab chip
    rect(ctx, x + TILE_SIZE - 5, y + TILE_SIZE - 4, 3, 2, '#0d101f');
    px(ctx, x + TILE_SIZE - 6, y + TILE_SIZE - 3, hi);
  }

  // Subtle dust/cobble pebbles along adjacent corridor wall edges
  const upWall = ty > 0 && grid[ty - 1]?.[tx] === 'wall';
  const downWall = ty < grid.length - 1 && grid[ty + 1]?.[tx] === 'wall';
  if (upWall && h2 > 0.62) {
    rect(ctx, x + 6, y + 6, 2, 1, '#2a3152');
    px(ctx, x + 23, y + 7, '#222845');
  } else if (downWall && h1 > 0.6) {
    rect(ctx, x + 12, y + TILE_SIZE - 4, 3, 1, '#242a47');
  }

  // Corridor woven runner rug
  const rug = isRunnerRugTile(tx, ty, mapId);
  if (rug === 'horiz') {
    // Soft woven rug ground shadow
    rect(ctx, x, y + 27, TILE_SIZE, 2, 'rgba(8, 6, 18, 0.28)');
    rect(ctx, x, y + 5, TILE_SIZE, 22, '#3d1633');
    rect(ctx, x, y + 6, TILE_SIZE, 2, '#c8903e');
    rect(ctx, x, y + 24, TILE_SIZE, 2, '#b98338');
    rect(ctx, x, y + 9, TILE_SIZE, 14, '#541e44');
    // Subtle rug weave stitch texture
    rect(ctx, x + 4, y + 10, 2, 1, '#662452');
    rect(ctx, x + 26, y + 21, 2, 1, '#441737');
    // Woven diamond motif
    rect(ctx, x + 14, y + 12, 4, 8, '#742859');
    rect(ctx, x + 12, y + 14, 8, 4, '#742859');
    rect(ctx, x + 15, y + 15, 2, 2, '#e2b14a');
    // End fringes
    if (tx === 3) {
      for (let fy = 6; fy <= 24; fy += 3) rect(ctx, x, y + fy, 2, 2, '#d9a441');
    } else if (tx === 30) {
      for (let fy = 6; fy <= 24; fy += 3) rect(ctx, x + TILE_SIZE - 2, y + fy, 2, 2, '#d9a441');
    }
  } else if (rug === 'vert') {
    rect(ctx, x + 27, y, 2, TILE_SIZE, 'rgba(8, 6, 18, 0.25)');
    rect(ctx, x + 5, y, 22, TILE_SIZE, '#3d1633');
    rect(ctx, x + 6, y, 2, TILE_SIZE, '#c8903e');
    rect(ctx, x + 24, y, 2, TILE_SIZE, '#b98338');
    rect(ctx, x + 9, y, 14, TILE_SIZE, '#541e44');
    rect(ctx, x + 12, y + 14, 8, 4, '#742859');
    rect(ctx, x + 14, y + 12, 4, 8, '#742859');
    rect(ctx, x + 15, y + 15, 2, 2, '#e2b14a');
  } else if (rug === 'corner') {
    rect(ctx, x, y + 27, TILE_SIZE, 2, 'rgba(8, 6, 18, 0.26)');
    rect(ctx, x, y + 5, TILE_SIZE, 22, '#3d1633');
    rect(ctx, x + 5, y, 22, TILE_SIZE, '#3d1633');
    rect(ctx, x + 8, y + 8, 16, 16, '#541e44');
    rect(ctx, x + 10, y + 10, 12, 12, '#c8903e');
    rect(ctx, x + 12, y + 12, 8, 8, '#6e2554');
    rect(ctx, x + 15, y + 15, 2, 2, '#fde047');
  }
}

function drawRoomFloorTileStatic(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  isPlayerRoom: boolean,
  grid: DormTileType[][],
  skin?: DormSkinId
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const h = hash2d(tx * 29 + 3, ty * 31 + 11);
  const h2 = hash2d(tx * 43 + 7, ty * 19 + 13);
  const gridRows = grid.length;
  const gridCols = grid[0]?.length ?? MAP_COLS;

  // Warm cozy dormitory wooden floorboards (4 horizontal planks per 32px tile)
  const plankColors = ['#75523a', '#815c41', '#6a4933', '#7b573e'];
  for (let p = 0; p < 4; p++) {
    const py = y + p * 8;
    const col = plankColors[(tx * 3 + ty + p) % plankColors.length];
    rect(ctx, x, py, TILE_SIZE, 7, col);
    // Warm top-edge plank catchlight
    rect(ctx, x, py, TILE_SIZE, 1, shadeHex(col, 0.14));
    // Crisp dark horizontal plank seam groove
    rect(ctx, x, py + 7, TILE_SIZE, 1, '#442c1d');
    // Staggered vertical plank butt seam + twin iron floorboard nails
    const seamX = x + (((tx * 11 + ty * 7 + p * 9) % 22) + 5);
    rect(ctx, seamX, py, 1, 7, '#4c3221');
    px(ctx, seamX + 1, py + 1, shadeHex(col, 0.1));
    px(ctx, seamX - 2, py + 2, '#3a2417');
    px(ctx, seamX - 2, py + 5, '#3a2417');
    px(ctx, seamX + 2, py + 2, '#3a2417');
    px(ctx, seamX + 2, py + 5, '#3a2417');
  }

  // Hand-pixelled woodgrain streaks & warm timber knot detail
  if (h > 0.52) {
    rect(ctx, x + 5, y + 3, 6, 1, '#5e3f2a');
    rect(ctx, x + 17, y + 19, 7, 1, '#8f684c');
  }
  if (h2 < 0.26) {
    rect(ctx, x + 12, y + 11, 3, 2, '#583926');
    px(ctx, x + 13, y + 11, '#452b1b');
  }

  // Room baseboards where adjacent to walls (moulded timber trim)
  const upWall = ty > 0 && grid[ty - 1]?.[tx] === 'wall';
  const downWall = ty < gridRows - 1 && grid[ty + 1]?.[tx] === 'wall';
  const leftWall = tx > 0 && grid[ty]?.[tx - 1] === 'wall';
  const rightWall = tx < gridCols - 1 && grid[ty]?.[tx + 1] === 'wall';

  if (upWall) {
    // Rich 4px moulded walnut baseboard along north walls
    rect(ctx, x, y, TILE_SIZE, 1, '#26160e');
    rect(ctx, x, y + 1, TILE_SIZE, 2, '#533522');
    rect(ctx, x, y + 1, TILE_SIZE, 1, '#6c4730');
    rect(ctx, x, y + 3, TILE_SIZE, 1, '#311e13');
  }
  if (downWall) {
    rect(ctx, x, y + TILE_SIZE - 2, TILE_SIZE, 2, '#382215');
    rect(ctx, x, y + TILE_SIZE - 3, TILE_SIZE, 1, '#523422');
  }
  if (leftWall) {
    rect(ctx, x, y, 2, TILE_SIZE, '#3b2417');
    rect(ctx, x + 2, y, 1, TILE_SIZE, '#543523');
  }
  if (rightWall) {
    rect(ctx, x + TILE_SIZE - 2, y, 2, TILE_SIZE, '#311d12');
  }

  // Inner corner baseboard joinery pegs
  if (upWall && leftWall) rect(ctx, x, y, 3, 4, '#2b190f');
  if (upWall && rightWall) rect(ctx, x + TILE_SIZE - 3, y, 3, 4, '#2b190f');

  // Static cozy warm sheen (or equipped Dormitory Skin floor tint) for player's own room
  if (isPlayerRoom) {
    const skinPal = getSkinPalette(skin);
    if (skinPal) {
      ctx.fillStyle = skinPal.floorSheen;
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      if (skin === 'cyber') {
        // Static crisp neon cyan/magenta circuit trace corners
        rect(ctx, x + 2, y + 2, 4, 1, 'rgba(34, 211, 238, 0.42)');
        rect(ctx, x + 2, y + 2, 1, 4, 'rgba(34, 211, 238, 0.42)');
        if ((tx + ty) % 2 === 0) {
          rect(ctx, x + TILE_SIZE - 6, y + TILE_SIZE - 3, 4, 1, 'rgba(232, 121, 249, 0.42)');
          px(ctx, x + TILE_SIZE - 3, y + TILE_SIZE - 4, skinPal.floorSpeckB);
        }
      }
    } else {
      ctx.fillStyle = 'rgba(254, 215, 102, 0.06)';
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    }
  }
}

interface BedsideRugPalette {
  outer: string;
  trim: string;
  inner: string;
  motif: string;
  accent: string;
  fringe: string;
}

const BEDSIDE_RUG_PALETTES: readonly BedsideRugPalette[] = [
  { outer: '#6b2737', trim: '#d4a359', inner: '#8a3448', motif: '#a9485e', accent: '#f6dfb2', fringe: '#e7d2aa' },
  { outer: '#2a4747', trim: '#c7a45c', inner: '#395e5c', motif: '#4e7a76', accent: '#f2e0b6', fringe: '#dfd0ae' },
  { outer: '#3a345c', trim: '#c99b52', inner: '#4d4578', motif: '#665c96', accent: '#f4dfaf', fringe: '#e4d3b0' },
  { outer: '#6e3d28', trim: '#d8aa5b', inner: '#8b4e34', motif: '#a86245', accent: '#faebd0', fringe: '#e7d5b5' },
  { outer: '#522c4c', trim: '#d49a6a', inner: '#6b3b63', motif: '#854c7b', accent: '#f8e2c4', fringe: '#e5cfb3' },
];

function drawRoomBedsideRug(
  ctx: CanvasRenderingContext2D,
  room: DormRoomState,
  roomIndex: number,
  isPlayerRoom: boolean,
  skin?: DormSkinId
) {
  const floorSet = new Set<string>();
  for (const t of room.tiles) {
    if (t.tx === room.doorTx && t.ty === room.doorTy) continue;
    floorSet.add(`${t.tx},${t.ty}`);
  }

  const bedX = room.bedTx * TILE_SIZE;
  const bedY = room.bedTy * TILE_SIZE;
  let rx = 0;
  let ry = 0;
  let rw = 0;
  let rh = 0;
  let horiz = true;

  if (floorSet.has(`${room.bedTx + 1},${room.bedTy}`)) {
    rx = bedX + 20;
    ry = bedY + 6;
    rw = 36;
    rh = 20;
    horiz = true;
  } else if (floorSet.has(`${room.bedTx},${room.bedTy + 1}`)) {
    rx = bedX + 5;
    ry = bedY + 20;
    rw = 22;
    rh = 36;
    horiz = false;
  } else if (floorSet.has(`${room.bedTx - 1},${room.bedTy}`)) {
    rx = (room.bedTx - 1) * TILE_SIZE + 8;
    ry = bedY + 6;
    rw = 36;
    rh = 20;
    horiz = true;
  } else if (floorSet.has(`${room.bedTx},${room.bedTy - 1}`)) {
    rx = bedX + 5;
    ry = (room.bedTy - 1) * TILE_SIZE + 10;
    rw = 22;
    rh = 34;
    horiz = false;
  } else {
    return;
  }

  let pal: BedsideRugPalette = BEDSIDE_RUG_PALETTES[roomIndex % BEDSIDE_RUG_PALETTES.length];
  if (isPlayerRoom && skin === 'sakura') {
    pal = { outer: '#831843', trim: '#f9a8d4', inner: '#9d174d', motif: '#be185d', accent: '#fef08a', fringe: '#fbcfe8' };
  } else if (isPlayerRoom && skin === 'cyber') {
    pal = { outer: '#0f172a', trim: '#22d3ee', inner: '#1e1b4b', motif: '#312e81', accent: '#e879f9', fringe: '#67e8f9' };
  } else if (isPlayerRoom && skin === 'magma') {
    pal = { outer: '#431407', trim: '#f59e0b', inner: '#7c2d12', motif: '#9a3412', accent: '#fde047', fringe: '#fb923c' };
  }

  // Subtle woven rug ground contact shadow
  rect(ctx, rx + 1, ry + 1, rw, rh, 'rgba(18, 10, 8, 0.30)');
  // Outer hem + gold/woven inner frame
  rect(ctx, rx, ry, rw, rh, pal.outer);
  rect(ctx, rx + 2, ry + 2, rw - 4, rh - 4, pal.trim);
  rect(ctx, rx + 3, ry + 3, rw - 6, rh - 6, pal.inner);

  // Geometric pixel diamond weave motif
  const mcx = Math.floor(rx + rw / 2);
  const mcy = Math.floor(ry + rh / 2);
  rect(ctx, mcx - 4, mcy - 2, 8, 4, pal.motif);
  rect(ctx, mcx - 2, mcy - 4, 4, 8, pal.motif);
  rect(ctx, mcx - 1, mcy - 1, 2, 2, pal.accent);

  if (horiz) {
    // Side woven stripes & cream tassel fringes on left/right edges
    rect(ctx, rx + 6, ry + 5, 2, rh - 10, pal.motif);
    rect(ctx, rx + rw - 8, ry + 5, 2, rh - 10, pal.motif);
    for (let fy = ry + 2; fy <= ry + rh - 4; fy += 3) {
      rect(ctx, rx - 2, fy, 2, 1, pal.fringe);
      rect(ctx, rx + rw, fy, 2, 1, pal.fringe);
    }
  } else {
    rect(ctx, rx + 5, ry + 6, rw - 10, 2, pal.motif);
    rect(ctx, rx + 5, ry + rh - 8, rw - 10, 2, pal.motif);
    for (let fx = rx + 2; fx <= rx + rw - 4; fx += 3) {
      rect(ctx, fx, ry - 2, 1, 2, pal.fringe);
      rect(ctx, fx, ry + rh, 1, 2, pal.fringe);
    }
  }
}

function drawCorridorMoonlightPools(
  ctx: CanvasRenderingContext2D,
  grid: DormTileType[][],
  rooms: DormRoomState[],
  mapId: DormMapId
): Set<string> {
  const windowWallTiles = new Set<string>();
  const blockedWalls = new Set<string>();

  // Avoid colliding with room plaques or wall sconces
  for (const room of rooms) {
    const isVert = room.doorSide === 'left' || room.doorSide === 'right';
    const ptx = isVert ? room.doorTx : room.doorTx - 1;
    const pty = isVert ? room.doorTy - 1 : room.doorTy;
    blockedWalls.add(`${ptx},${pty}`);
    blockedWalls.add(`${room.doorTx},${room.doorTy}`);
  }
  for (const s of getWallSconcePositions(mapId)) {
    const stx = Math.floor(s.x / TILE_SIZE);
    const sty = Math.floor(s.y / TILE_SIZE);
    blockedWalls.add(`${stx},${sty}`);
    blockedWalls.add(`${stx},${sty - 1}`);
  }

  const gridRows = grid.length;
  const gridCols = grid[0]?.length ?? MAP_COLS;

  for (let ty = 1; ty < gridRows - 1; ty++) {
    for (let tx = 2; tx < gridCols - 2; tx++) {
      if (grid[ty]?.[tx] !== 'hallway') continue;
      if (grid[ty - 1]?.[tx] !== 'wall') continue;
      // Only place spaced gothic clerestory moonlight shafts along calm corridor runs
      if ((tx * 5 + ty * 3) % 6 !== 1) continue;
      // Keep clear of central blood fountain courtyard
      if (
        tx >= FOUNTAIN_BOUNDS.minTx - 1 &&
        tx <= FOUNTAIN_BOUNDS.maxTx + 1 &&
        ty >= FOUNTAIN_BOUNDS.minTy - 1 &&
        ty <= FOUNTAIN_BOUNDS.maxTy + 1
      ) {
        continue;
      }
      // Keep clear of doors, plaques & sconces
      const wallKey = `${tx},${ty - 1}`;
      if (blockedWalls.has(wallKey)) continue;
      if (
        grid[ty - 1]?.[tx - 1] === 'door' ||
        grid[ty - 1]?.[tx + 1] === 'door' ||
        grid[ty]?.[tx - 1] === 'door' ||
        grid[ty]?.[tx + 1] === 'door'
      ) {
        continue;
      }

      windowWallTiles.add(wallKey);

      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;
      // Soft slanted cool-blue moonlight shaft landing on the corridor tiles
      ctx.fillStyle = 'rgba(147, 197, 253, 0.065)';
      ctx.fillRect(x + 4, y + 3, 24, 10);
      ctx.fillRect(x + 6, y + 13, 24, 10);
      ctx.fillRect(x + 8, y + 23, 24, 8);
      if (grid[ty + 1]?.[tx] === 'hallway') {
        ctx.fillStyle = 'rgba(147, 197, 253, 0.04)';
        ctx.fillRect(x + 10, y + 31, 22, 8);
      }

      // Crisp 2x2 leaded-glass moonlight window panes projected onto the slate floor
      ctx.fillStyle = 'rgba(191, 219, 254, 0.095)';
      // Upper-left & upper-right panes
      ctx.fillRect(x + 7, y + 6, 8, 7);
      ctx.fillRect(x + 17, y + 6, 8, 7);
      // Lower-left & lower-right panes (slightly slanted east for angled moonlight)
      ctx.fillRect(x + 9, y + 15, 8, 8);
      ctx.fillRect(x + 19, y + 15, 8, 8);

      // Faint pale moonlight dust glints
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      ctx.fillRect(x + 10, y + 9, 2, 1);
      ctx.fillRect(x + 21, y + 18, 2, 1);
    }
  }

  return windowWallTiles;
}

function drawWallTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  grid: DormTileType[][],
  hasClerestoryWindow = false
) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const gridRows = grid.length;
  const gridCols = grid[0]?.length ?? MAP_COLS;
  const upIsWall = ty > 0 && grid[ty - 1]?.[tx] === 'wall';
  const downIsWall = ty < gridRows - 1 && grid[ty + 1]?.[tx] === 'wall';
  const leftIsWall = tx > 0 && grid[ty]?.[tx - 1] === 'wall';
  const rightIsWall = tx < gridCols - 1 && grid[ty]?.[tx + 1] === 'wall';
  const southTile = ty < gridRows - 1 ? grid[ty + 1]?.[tx] : undefined;
  const southIsRoomFloor = southTile === 'floor' || southTile === 'bed';

  // Top cap stone body
  const capH = downIsWall ? TILE_SIZE : 20;
  rect(ctx, x, y, TILE_SIZE, capH, '#292d46');

  // Staggered stone masonry blocks on top surface with 1px inner catchlights
  const brickSeed = hash2d(tx * 19 + 5, ty * 23 + 1);
  const brickColorA = brickSeed > 0.5 ? '#363b5a' : '#313652';
  const brickColorB = '#272b43';
  const brickHi = '#474e78';

  rect(ctx, x + 2, y + 2, 13, 7, brickColorA);
  rect(ctx, x + 2, y + 2, 13, 1, brickHi);
  rect(ctx, x + 17, y + 2, 13, 7, brickColorB);
  rect(ctx, x + 17, y + 2, 13, 1, '#3b4163');

  if (capH >= 18) {
    rect(ctx, x + 2, y + 11, 7, 7, brickColorB);
    rect(ctx, x + 11, y + 11, 13, 7, brickColorA);
    rect(ctx, x + 11, y + 11, 13, 1, brickHi);
    rect(ctx, x + 26, y + 11, 4, 7, brickColorB);
  }
  if (capH > 20) {
    rect(ctx, x + 2, y + 20, 14, 9, brickColorA);
    rect(ctx, x + 2, y + 20, 14, 1, brickHi);
    rect(ctx, x + 18, y + 20, 12, 9, brickColorB);
    rect(ctx, x + 18, y + 20, 12, 1, '#3b4163');
  }

  // Deep recessed mortar lines
  rect(ctx, x, y + 9, TILE_SIZE, 2, '#181a2c');
  if (capH >= 20) rect(ctx, x, y + 18, TILE_SIZE, 2, '#181a2c');

  // Subtle deterministic stone weathering / moss fleck on cap
  if (brickSeed > 0.82) {
    rect(ctx, x + 6, y + 5, 3, 2, '#23323e');
    px(ctx, x + 8, y + 5, '#3b5163');
  } else if (brickSeed < 0.14) {
    rect(ctx, x + 20, y + 14, 4, 1, '#1a1d30');
  }

  // Crisp 3D stone/timber outer perimeter bevel coping
  if (!upIsWall) {
    rect(ctx, x, y, TILE_SIZE, 1, '#6f78ab');
    rect(ctx, x, y + 1, TILE_SIZE, 2, '#4d5480');
  }
  if (!leftIsWall) {
    rect(ctx, x, y, 2, capH, '#515885');
    rect(ctx, x + 2, y, 1, capH, '#393f63');
  }
  if (!rightIsWall) {
    rect(ctx, x + TILE_SIZE - 2, y, 2, capH, '#161829');
    rect(ctx, x + TILE_SIZE - 3, y, 1, capH, '#20243b');
  }
  // Carved corner stone quoin highlights
  if (!upIsWall && !leftIsWall) rect(ctx, x, y, 3, 3, '#808ac2');
  if (!upIsWall && !rightIsWall) rect(ctx, x + TILE_SIZE - 3, y, 3, 3, '#42486e');

  // 3D front brick face skirt when south side exposes floor/hallway
  if (!downIsWall) {
    const faceY = y + 20;
    rect(ctx, x, faceY, TILE_SIZE, 12, '#1c1e33');
    // Crisp 3D stone/timber cornice molding lip
    rect(ctx, x, faceY, TILE_SIZE, 1, '#6871a3');
    rect(ctx, x, faceY + 1, TILE_SIZE, 2, southIsRoomFloor ? '#543c2c' : '#3d4368');
    // Two staggered ashlar stone courses on front wall face
    rect(ctx, x + 2, faceY + 4, 12, 3, '#292d47');
    rect(ctx, x + 16, faceY + 4, 14, 3, '#242840');
    rect(ctx, x + 7, faceY + 8, 13, 2, '#262a42');
    rect(ctx, x + 22, faceY + 8, 8, 2, '#2c314d');
    // Warm interior timber wainscoting strip for dorm-facing walls
    if (southIsRoomFloor) {
      rect(ctx, x, y + TILE_SIZE - 3, TILE_SIZE, 1, '#4c3222');
    }
    // Deep plinth grounding edge
    rect(ctx, x, y + TILE_SIZE - 2, TILE_SIZE, 2, '#0e101e');

    // Recessed gothic moonlit clerestory window above corridor moonlight shafts
    if (hasClerestoryWindow) {
      rect(ctx, x + 8, faceY + 2, 16, 8, '#0c1020');
      rect(ctx, x + 9, faceY + 3, 14, 6, '#1e3a5f');
      // 2x2 glowing pale-blue leaded panes
      rect(ctx, x + 10, faceY + 4, 5, 2, '#93c5fd');
      rect(ctx, x + 17, faceY + 4, 5, 2, '#bfdbfe');
      rect(ctx, x + 10, faceY + 7, 5, 2, '#60a5fa');
      rect(ctx, x + 17, faceY + 7, 5, 2, '#93c5fd');
      // Stone window sill catchlight
      rect(ctx, x + 7, faceY + 10, 18, 1, '#64748b');
    }
  }
}

/**
 * Casts crisp 3D wall-to-floor Contact Ambient Occlusion drop shadows onto the static cache:
 * - South-facing 5px horizontal drop shadow (`rgba(8, 6, 18, 0.34)`) + tight crease + soft penumbra
 * - Subtle east-facing vertical wall shadow & south-wall base grounding lip
 */
function drawWallContactShadows(ctx: CanvasRenderingContext2D, grid: DormTileType[][]) {
  const gridRows = grid.length;
  const gridCols = grid[0]?.length ?? MAP_COLS;

  for (let ty = 0; ty < gridRows; ty++) {
    const row = grid[ty];
    if (!row) continue;
    for (let tx = 0; tx < gridCols; tx++) {
      if (row[tx] !== 'wall') continue;
      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;

      // 1. South-facing horizontal wall Contact AO drop shadow onto floor/hallway below
      const southTile = ty + 1 < gridRows ? grid[ty + 1]?.[tx] : undefined;
      if (southTile && southTile !== 'wall') {
        const sy = y + TILE_SIZE;
        ctx.fillStyle = 'rgba(8, 6, 18, 0.34)';
        ctx.fillRect(x, sy, TILE_SIZE, 5);
        // Tight contact crease directly under plinth
        ctx.fillStyle = 'rgba(5, 4, 14, 0.24)';
        ctx.fillRect(x, sy, TILE_SIZE, 2);
        // Soft stepped penumbra
        ctx.fillStyle = 'rgba(8, 6, 18, 0.13)';
        ctx.fillRect(x, sy + 5, TILE_SIZE, 2);
      }

      // 2. East-facing vertical wall Contact AO drop shadow (upper-left moonlight key light)
      const eastTile = tx + 1 < gridCols ? row[tx + 1] : undefined;
      if (eastTile && eastTile !== 'wall') {
        const ex = x + TILE_SIZE;
        ctx.fillStyle = 'rgba(8, 6, 18, 0.22)';
        ctx.fillRect(ex, y, 3, TILE_SIZE);
        ctx.fillStyle = 'rgba(8, 6, 18, 0.10)';
        ctx.fillRect(ex + 3, y, 2, TILE_SIZE);
      }

      // 3. Subtle grounding shadow lip along floor immediately north of a wall
      const northTile = ty > 0 ? grid[ty - 1]?.[tx] : undefined;
      if (northTile && northTile !== 'wall') {
        ctx.fillStyle = 'rgba(8, 6, 18, 0.16)';
        ctx.fillRect(x, y - 2, TILE_SIZE, 2);
      }
    }
  }
}

function drawFountainCourtyardStaticTiles(ctx: CanvasRenderingContext2D) {
  for (let ty = FOUNTAIN_BOUNDS.minTy; ty <= FOUNTAIN_BOUNDS.maxTy; ty++) {
    for (let tx = FOUNTAIN_BOUNDS.minTx; tx <= FOUNTAIN_BOUNDS.maxTx; tx++) {
      const txPx = tx * TILE_SIZE;
      const tyPx = ty * TILE_SIZE;
      const isAlt = (tx + ty) % 2 === 0;
      rect(ctx, txPx, tyPx, TILE_SIZE, TILE_SIZE, isAlt ? '#1d1529' : '#161021');
      rect(ctx, txPx, tyPx, TILE_SIZE - 1, 1, isAlt ? '#2a1f3b' : '#211830');
      rect(ctx, txPx, tyPx, 1, TILE_SIZE - 1, isAlt ? '#2a1f3b' : '#211830');
      rect(ctx, txPx, tyPx + TILE_SIZE - 1, TILE_SIZE, 1, '#0c0814');
      rect(ctx, txPx + TILE_SIZE - 1, tyPx, 1, TILE_SIZE, '#0c0814');
      // Subtle obsidian border filigree on outer ring of courtyard
      if (
        tx === FOUNTAIN_BOUNDS.minTx ||
        tx === FOUNTAIN_BOUNDS.maxTx ||
        ty === FOUNTAIN_BOUNDS.minTy ||
        ty === FOUNTAIN_BOUNDS.maxTy
      ) {
        rect(ctx, txPx + 4, tyPx + 4, 2, 2, '#332248');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3.5 Offscreen Static Dormitory Map Layer Cache (1 drawImage blit per frame!)
// ---------------------------------------------------------------------------

interface StaticDormMapCache {
  key: string;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

let staticDormMapCache: StaticDormMapCache | null = null;

function computeStaticMapFingerprint(
  grid: DormTileType[][],
  rooms: DormRoomState[]
): number {
  let h = 2166136261;
  const rows = grid.length;
  h ^= rows;
  h = Math.imul(h, 16777619);
  for (let ty = 0; ty < rows; ty++) {
    const row = grid[ty];
    if (!row) continue;
    const cols = row.length;
    for (let tx = 0; tx < cols; tx++) {
      const tile = row[tx];
      h ^= tile ? tile.charCodeAt(0) : 0;
      h = Math.imul(h, 16777619);
    }
  }
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    h ^= (r.bedTx << 8) ^ r.bedTy ^ (r.doorTx << 16) ^ (r.doorTy << 24) ^ r.tiles.length;
    h = Math.imul(h, 16777619);
    for (let j = 0; j < r.id.length; j++) {
      h ^= r.id.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

function renderStaticDormitoryArchitecture(
  ctx: CanvasRenderingContext2D,
  grid: DormTileType[][],
  rooms: DormRoomState[],
  roomByTile: Map<string, DormRoomState>,
  mapId: DormMapId,
  playerRoomId: string | null,
  playerSkin: DormSkinId | undefined,
  worldW: number,
  worldH: number
) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, worldW, worldH);
  rect(ctx, 0, 0, worldW, worldH, '#0a0b16');

  const gridRows = grid.length;
  const gridCols = grid[0]?.length ?? MAP_COLS;

  // Pass 1: Hallway stone tiles & cozy dormitory room wooden floorboards
  for (let ty = 0; ty < gridRows; ty++) {
    const row = grid[ty];
    if (!row) continue;
    for (let tx = 0; tx < gridCols; tx++) {
      const tile = row[tx];
      if (tile === 'hallway') {
        drawHallwayTile(ctx, tx, ty, grid, mapId);
      } else if (tile === 'floor' || tile === 'bed') {
        const room = roomByTile.get(`${tx},${ty}`);
        if (room) {
          drawRoomFloorTileStatic(
            ctx,
            tx,
            ty,
            room.id === playerRoomId,
            grid,
            playerSkin
          );
        } else {
          drawHallwayTile(ctx, tx, ty, grid, mapId);
        }
      } else if (tile === 'door') {
        // Under-threshold slate backing so door jambs blend cleanly
        rect(ctx, tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE, '#1b1829');
      }
    }
  }

  // Pass 2: Cozy woven pixel bedside rugs inside every dormitory room
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    drawRoomBedsideRug(ctx, room, i, room.id === playerRoomId, playerSkin);
  }

  // Pass 3: Obsidian courtyard floor tiles under the central Blood Fountain
  drawFountainCourtyardStaticTiles(ctx);

  // Pass 4: Cool-blue moonlight window projections onto haunted corridor floors
  const windowWallTiles = drawCorridorMoonlightPools(ctx, grid, rooms, mapId);

  // Pass 5: 3D beveled stone/timber walls & moonlit clerestory windows
  for (let ty = 0; ty < gridRows; ty++) {
    const row = grid[ty];
    if (!row) continue;
    for (let tx = 0; tx < gridCols; tx++) {
      if (row[tx] === 'wall') {
        drawWallTile(ctx, tx, ty, grid, windowWallTiles.has(`${tx},${ty}`));
      }
    }
  }

  // Pass 6: South-facing & east-facing wall-to-floor Contact Ambient Occlusion drop shadows
  drawWallContactShadows(ctx, grid);
}

function getOrBuildStaticDormMapCache(
  grid: DormTileType[][],
  rooms: DormRoomState[],
  roomByTile: Map<string, DormRoomState>,
  mapId: DormMapId,
  playerRoomId: string | null,
  playerSkin: DormSkinId | undefined
): StaticDormMapCache | null {
  if (typeof document === 'undefined') return null;

  const gridRows = grid.length || MAP_ROWS;
  const gridCols = grid[0]?.length || MAP_COLS;
  const worldW = gridCols * TILE_SIZE;
  const worldH = gridRows * TILE_SIZE;
  const fingerprint = computeStaticMapFingerprint(grid, rooms);
  const skinKey = playerSkin ?? 'default';
  const key = `${mapId}:${skinKey}:${gridCols}x${gridRows}:${playerRoomId ?? 'none'}:${fingerprint.toString(36)}`;

  if (
    staticDormMapCache &&
    staticDormMapCache.key === key &&
    staticDormMapCache.width === worldW &&
    staticDormMapCache.height === worldH
  ) {
    return staticDormMapCache;
  }

  let canvas = staticDormMapCache?.canvas;
  let cacheCtx = staticDormMapCache?.ctx;
  if (!canvas || !cacheCtx) {
    canvas = document.createElement('canvas');
    const createdCtx = canvas.getContext('2d');
    if (!createdCtx) {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
    cacheCtx = createdCtx;
  }

  if (canvas.width !== worldW || canvas.height !== worldH) {
    canvas.width = worldW;
    canvas.height = worldH;
  }

  renderStaticDormitoryArchitecture(
    cacheCtx,
    grid,
    rooms,
    roomByTile,
    mapId,
    playerRoomId,
    playerSkin,
    worldW,
    worldH
  );

  staticDormMapCache = {
    key,
    width: worldW,
    height: worldH,
    canvas,
    ctx: cacheCtx,
  };
  return staticDormMapCache;
}

export function clearStaticDormMapCache(): void {
  if (staticDormMapCache) {
    staticDormMapCache.canvas.width = 0;
    staticDormMapCache.canvas.height = 0;
    staticDormMapCache = null;
  }
  cachedLookupRoomsRef = null;
  cachedLookupRoomsLen = -1;
  cachedLookupFirstRoom = null;
  cachedLookupMapId = null;
  cachedRoomByTile.clear();
  cachedRoomByDoor.clear();
  cachedBuildingByTile.clear();
  cachedOccupantByRoom.clear();
}

/**
 * Lightweight per-frame dynamic floor overlay (only runs on breached rooms & animated player skin flecks)
 * so the 816-tile static map cache stays 100% in sync without ever rebuilding per frame.
 */
function drawDynamicRoomFloorOverlays(
  ctx: CanvasRenderingContext2D,
  state: LyingFlatRenderState,
  now: number
) {
  const grid = state.grid;
  const gridRows = grid.length || MAP_ROWS;
  const gridCols = grid[0]?.length || MAP_COLS;
  const skinPal = getSkinPalette(state.playerSkin);

  for (const room of state.rooms) {
    const isPlayerRoom = room.id === state.playerRoomId;

    if (room.isBreached) {
      // Dimmed cracked floorboards & spooky corner cobwebs for breached rooms only
      const drawBreachedTile = (tx: number, ty: number) => {
        const x = tx * TILE_SIZE;
        const y = ty * TILE_SIZE;
        const h = hash2d(tx * 29 + 3, ty * 31 + 11);
        ctx.fillStyle = 'rgba(13, 9, 26, 0.56)';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        if (h > 0.42) {
          rect(ctx, x + 8, y + 10, 6, 1, '#0b0816');
          rect(ctx, x + 13, y + 11, 5, 1, '#0b0816');
          rect(ctx, x + 17, y + 12, 4, 2, '#0b0816');
        }
        const upWall = ty > 0 && grid[ty - 1]?.[tx] === 'wall';
        const downWall = ty < gridRows - 1 && grid[ty + 1]?.[tx] === 'wall';
        const leftWall = tx > 0 && grid[ty]?.[tx - 1] === 'wall';
        const rightWall = tx < gridCols - 1 && grid[ty]?.[tx + 1] === 'wall';
        if (upWall && leftWall) {
          drawCobwebCorner(ctx, x + 2, y + 3, 1, 1);
        } else if (upWall && rightWall) {
          drawCobwebCorner(ctx, x + TILE_SIZE - 2, y + 3, -1, 1);
        } else if (downWall && leftWall) {
          drawCobwebCorner(ctx, x + 2, y + TILE_SIZE - 2, 1, -1);
        } else if (downWall && rightWall) {
          drawCobwebCorner(ctx, x + TILE_SIZE - 2, y + TILE_SIZE - 2, -1, -1);
        }
      };

      drawBreachedTile(room.bedTx, room.bedTy);
      for (const t of room.tiles) {
        drawBreachedTile(t.tx, t.ty);
      }
      continue;
    }

    // Animated sakura petals / magma ember flecks ONLY on player's intact room
    if (isPlayerRoom && skinPal && (state.playerSkin === 'sakura' || state.playerSkin === 'magma')) {
      for (const t of room.tiles) {
        const tx = t.tx;
        const ty = t.ty;
        const x = tx * TILE_SIZE;
        const y = ty * TILE_SIZE;
        const h = hash2d(tx * 29 + 3, ty * 31 + 11);
        if (state.playerSkin === 'sakura') {
          if (h > 0.56) {
            const drift = Math.round(Math.sin(now * 0.002 + tx + ty) * 1.5);
            rect(ctx, x + 7 + drift, y + 6, 3, 2, skinPal.floorSpeckA);
            px(ctx, x + 9 + drift, y + 7, '#f472b6');
          }
          if (h < 0.34) {
            rect(ctx, x + 21, y + 22, 2, 2, skinPal.floorSpeckB);
            px(ctx, x + 23, y + 21, skinPal.floorSpeckA);
          }
        } else if (state.playerSkin === 'magma') {
          if (h > 0.5) {
            const glowOn = Math.floor(now / 360 + tx * 3 + ty) % 2 === 0;
            rect(ctx, x + 9, y + 15, 5, 1, glowOn ? skinPal.floorSpeckB : skinPal.floorSpeckA);
            px(ctx, x + 11, y + 14, '#ef4444');
          }
        }
      }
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

function drawWallSconces(
  ctx: CanvasRenderingContext2D,
  now: number,
  mapId: DormMapId = 'classic_dorm'
) {
  const sconces = getWallSconcePositions(mapId);

  for (let i = 0; i < sconces.length; i++) {
    const s = sconces[i];
    const flick = Math.sin(now * 0.011 + i * 2.1) * 0.5 + Math.sin(now * 0.023 + i) * 0.5;
    const haloR = Math.round(44 + flick * 4);
    const sx = Math.round(s.x);
    const sy = Math.round(s.y);

    // Downward-casting warm stepped pixel light cone (zero blur, zero gradient allocation)
    drawSteppedLightCone(ctx, sx, sy - 2, 54 + Math.round(flick * 4), 6, 30, [
      'rgba(253, 186, 116, 0.13)',
      'rgba(251, 146, 60, 0.08)',
      'rgba(234, 88, 12, 0.04)',
    ]);

    // 3-tier concentric stepped translucent pixel torch halo
    drawSteppedPixelHalo(ctx, sx, sy + 1, haloR, Math.round(haloR * 0.86), [
      [1.0, 'rgba(234, 88, 12, 0.06)'],
      [0.64, 'rgba(251, 146, 60, 0.11)'],
      [0.34, 'rgba(254, 240, 138, 0.18)'],
    ]);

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
    bevelRect(ctx, pxCenter - 13, pyCenter - 7, 26, 14, '#854d0e', '#1c1208');
    rect(ctx, pxCenter - 11, pyCenter - 5, 22, 10, '#451a03');
    ctx.font = 'bold 10px monospace';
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
    rect(ctx, pxCenter + 14, pyCenter - 2, 3, 3, '#0f172a');
    rect(ctx, pxCenter + 15, pyCenter - 1, 2, 2, ledColor);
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

  // 3-tier pulsing stepped pixel crimson halo radiating across the obsidian courtyard
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
  const haloR = Math.round(86 + pulse * 10);
  drawSteppedPixelHalo(ctx, cx, cy, haloR, haloR, [
    [1.0, `rgba(190, 18, 60, ${(0.07 + pulse * 0.03).toFixed(2)})`],
    [0.68, `rgba(225, 29, 72, ${(0.11 + pulse * 0.04).toFixed(2)})`],
    [0.38, `rgba(244, 63, 94, ${(0.17 + pulse * 0.06).toFixed(2)})`],
  ]);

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
        const cx = pt.tx * TILE_SIZE + TILE_SIZE / 2;
        const cy = pt.ty * TILE_SIZE + TILE_SIZE / 2;
        const sz = i === state.hunter.path.length - 1 ? 6 : 3;
        ctx.fillRect(Math.round(cx - sz / 2), Math.round(cy - sz / 2), sz, sz);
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

  // Selected tile ground wash, stepped pixel range coverage fill & empty-tile build prompt
  if (state.selectedTile) {
    const { tx, ty } = state.selectedTile;
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;

    // Stepped integer-pixel range coverage tint beneath buildings & doors (zero arc, zero alloc)
    const b = lookups.buildingByTile.get(`${tx},${ty}`);
    if (b) {
      let rangeTiles = 0;
      if (b.kind === 'turret') {
        rangeTiles = getTurretSpec(b.level).rangeTiles;
      } else if (b.kind !== 'console' && b.kind !== 'fridge') {
        rangeTiles = SPECIAL_BUILDINGS[b.kind].rangeTiles ?? 0;
      }
      if (rangeTiles > 0) {
        const cx = x + TILE_SIZE / 2;
        const cy = y + TILE_SIZE / 2;
        const radius = Math.round(rangeTiles * TILE_SIZE);
        fillSteppedPixelDisc(ctx, cx, cy, radius, 'rgba(250, 204, 21, 0.075)', 4);
      }
    }

    ctx.fillStyle = 'rgba(250, 204, 21, 0.13)';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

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

/**
 * Pure integer-pixel horizontal scanline disc for turret coverage area.
 * Zero ctx.arc, zero Gaussian blur, zero per-frame allocations.
 */
function fillSteppedPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  bandStep = 4
) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const r = Math.max(4, Math.round(radius));
  const rSq = r * r;
  ctx.fillStyle = color;
  for (let dy = -r; dy < r; dy += bandStep) {
    const midY = dy + bandStep * 0.5;
    const rem = rSq - midY * midY;
    if (rem <= 0) continue;
    const halfW = Math.round(Math.sqrt(rem) * 0.5) * 2;
    if (halfW <= 0) continue;
    const h = dy + bandStep > r ? r - dy : bandStep;
    ctx.fillRect(icx - halfW, icy + dy, halfW * 2, h);
  }
}

/**
 * Crisp 2px-stepped integer-pixel dashed turret attack range ring using a pure integer
 * Midpoint / Bresenham circle with seamless CCW marching dashes and 4 cardinal ticks.
 * Zero ctx.arc, zero ctx.setLineDash, zero Gaussian blur, zero per-frame allocations.
 */
function drawSteppedDashedPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  dashColor: string,
  shadowColor: string,
  now: number
) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const step = 2;
  const rGrid = Math.max(4, Math.round(radius / step));
  const octLen = Math.max(1, Math.round(rGrid * Math.SQRT1_2));
  const period = 6;
  const dashOn = 3;
  const phase = Math.floor(now / 150) % period;

  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? shadowColor : dashColor;
    const off = pass === 0 ? 1 : 0;

    let x = rGrid;
    let y = 0;
    let err = 1 - x;
    let idx = 0;

    while (y <= x) {
      const pxX = x * step;
      const pxY = y * step;

      // Octant 0 (0..45) & Octant 4 (180..225)
      if (((idx + phase) % period + period) % period < dashOn) {
        ctx.fillRect(icx + pxX - 1 + off, icy + pxY - 1 + off, step, step);
        ctx.fillRect(icx - pxX - 1 + off, icy - pxY - 1 + off, step, step);
      }
      // Octant 2 (90..135) & Octant 6 (270..315)
      if (((octLen * 2 + idx + phase) % period + period) % period < dashOn) {
        ctx.fillRect(icx - pxY - 1 + off, icy + pxX - 1 + off, step, step);
        ctx.fillRect(icx + pxY - 1 + off, icy - pxX - 1 + off, step, step);
      }
      // Mirrored octants (1, 5, 3, 7) with reversed index for seamless CCW march
      if (y > 0 && y < x) {
        if (((octLen * 2 - idx + phase) % period + period) % period < dashOn) {
          ctx.fillRect(icx + pxY - 1 + off, icy + pxX - 1 + off, step, step);
          ctx.fillRect(icx - pxY - 1 + off, icy - pxX - 1 + off, step, step);
        }
        if (((octLen * 4 - idx + phase) % period + period) % period < dashOn) {
          ctx.fillRect(icx - pxX - 1 + off, icy + pxY - 1 + off, step, step);
          ctx.fillRect(icx + pxX - 1 + off, icy - pxY - 1 + off, step, step);
        }
      }

      y++;
      idx++;
      if (err < 0) {
        err += 2 * y + 1;
      } else {
        x--;
        err += 2 * (y - x) + 1;
      }
    }
  }

  // 4 crisp integer-pixel cardinal range crosshair ticks (N / S / E / W)
  const rPx = rGrid * step;
  ctx.fillStyle = shadowColor;
  ctx.fillRect(icx - 2, icy - rPx - 2, 5, 5);
  ctx.fillRect(icx - 2, icy + rPx - 2, 5, 5);
  ctx.fillRect(icx - rPx - 2, icy - 2, 5, 5);
  ctx.fillRect(icx + rPx - 2, icy - 2, 5, 5);

  ctx.fillStyle = dashColor;
  ctx.fillRect(icx - 2, icy - rPx - 1, 4, 2);
  ctx.fillRect(icx - 2, icy + rPx - 1, 4, 2);
  ctx.fillRect(icx - rPx - 1, icy - 2, 2, 4);
  ctx.fillRect(icx + rPx - 1, icy - 2, 2, 4);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(icx - 1, icy - rPx - 2, 2, 4);
  ctx.fillRect(icx - 1, icy + rPx - 2, 2, 4);
  ctx.fillRect(icx - rPx - 2, icy - 1, 4, 2);
  ctx.fillRect(icx + rPx - 2, icy - 1, 4, 2);
}

/**
 * Draws the tactical selected-tile highlight border and stepped integer-pixel dashed
 * turret range ring above darkness/doors/buildings so corridor & door firing coverage
 * is immediately legible. Zero Gaussian blur, zero per-frame allocations.
 */
function drawSelectedTileTacticalOverlay(
  ctx: CanvasRenderingContext2D,
  state: LyingFlatRenderState,
  lookups: RoomLookup,
  now: number
) {
  if (state.isHunterMode || !state.selectedTile) return;

  const { tx, ty } = state.selectedTile;
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const b = lookups.buildingByTile.get(`${tx},${ty}`);

  if (b) {
    let rangeTiles = 0;
    let ringColor = '#fde047';
    if (b.kind === 'turret') {
      rangeTiles = getTurretSpec(b.level).rangeTiles;
    } else if (b.kind !== 'console' && b.kind !== 'fridge') {
      const spec = SPECIAL_BUILDINGS[b.kind];
      rangeTiles = spec.rangeTiles ?? 0;
      if (spec.glowColor) ringColor = spec.glowColor;
    }
    if (rangeTiles > 0) {
      const cx = x + TILE_SIZE / 2;
      const cy = y + TILE_SIZE / 2;
      const radius = Math.round(rangeTiles * TILE_SIZE);
      drawSteppedDashedPixelRing(
        ctx,
        cx,
        cy,
        radius,
        ringColor,
        'rgba(9, 11, 20, 0.82)',
        now
      );
    }
  }

  // Subtle crisp 1px pixel highlight border around the selected tile (dark outer rim + lit inner edge)
  const pulseHigh = Math.floor(now / 260) % 2 === 0;
  const borderCol = pulseHigh ? 'rgba(254, 240, 138, 0.72)' : 'rgba(253, 224, 71, 0.46)';
  const bracketCol = pulseHigh ? '#ffffff' : '#fde047';

  // 1px dark contrast outer hairline
  ctx.fillStyle = 'rgba(9, 11, 20, 0.72)';
  ctx.fillRect(x - 1, y - 1, TILE_SIZE + 2, 1);
  ctx.fillRect(x - 1, y + TILE_SIZE, TILE_SIZE + 2, 1);
  ctx.fillRect(x - 1, y, 1, TILE_SIZE);
  ctx.fillRect(x + TILE_SIZE, y, 1, TILE_SIZE);

  // Subtle 1px crisp pixel highlight perimeter
  ctx.fillStyle = borderCol;
  ctx.fillRect(x, y, TILE_SIZE, 1);
  ctx.fillRect(x, y + TILE_SIZE - 1, TILE_SIZE, 1);
  ctx.fillRect(x, y + 1, 1, TILE_SIZE - 2);
  ctx.fillRect(x + TILE_SIZE - 1, y + 1, 1, TILE_SIZE - 2);

  // Crisp 2px pixel corner brackets
  const L = 7;
  rect(ctx, x, y, L, 2, bracketCol);
  rect(ctx, x, y, 2, L, bracketCol);
  rect(ctx, x + TILE_SIZE - L, y, L, 2, bracketCol);
  rect(ctx, x + TILE_SIZE - 2, y, 2, L, bracketCol);
  rect(ctx, x, y + TILE_SIZE - 2, L, 2, bracketCol);
  rect(ctx, x, y + TILE_SIZE - L, 2, L, bracketCol);
  rect(ctx, x + TILE_SIZE - L, y + TILE_SIZE - 2, L, 2, bracketCol);
  rect(ctx, x + TILE_SIZE - 2, y + TILE_SIZE - L, 2, L, bracketCol);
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
    // Pulsing 2-tier outer crystal stepped pixel halo
    ctx.fillStyle = `${glow}24`;
    ctx.fillRect(slabX - 2, slabY - 2, slabW + 4, slabH + 4);
    ctx.fillStyle = `${glow}38`;
    ctx.fillRect(slabX - 1, slabY - 1, slabW + 2, slabH + 2);
  }

  // Equipped Dormitory Skin signature door motifs (zero Gaussian blur, stepped pixel trim)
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
    try {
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
    } finally {
      ctx.restore();
    }
  }

  // Live Mini HP Bar right over every closed door
  const barW = 30;
  const barH = 5;
  const barX = x + 1;
  const barY = y - 1;
  const isLowHp = hpRatio > 0 && hpRatio < 0.3;
  const warnPulse = isLowHp && Math.floor(now / 180) % 2 === 0;
  const hpColor = hpRatio > 0.55 ? '#22c55e' : hpRatio >= 0.3 ? '#f59e0b' : '#f43f5e';

  if (isLowHp) {
    // Crisp pulsing crimson outer frame around critical-HP bar (<30% HP)
    rect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, warnPulse ? '#fb7185' : '#881337');
  }
  rect(ctx, barX, barY, barW, barH, '#090b14');
  rect(ctx, barX + 1, barY + 1, barW - 2, barH - 2, isLowHp ? '#2a0f1c' : '#1e293b');
  const innerW = barW - 2;
  const innerH = barH - 2;
  const fillW = Math.max(hpRatio > 0 ? 1 : 0, Math.round(innerW * hpRatio));
  rect(ctx, barX + 1, barY + 1, fillW, innerH, hpColor);
  rect(ctx, barX + 1, barY + 1, fillW, 1, shadeHex(hpColor, 0.35));

  // Clear low-HP warning bar shimmer + crisp integer-pixel '!' beacon below 30% HP
  if (isLowHp) {
    const shimmerW = 4;
    const sweepSpan = innerW + shimmerW;
    const sweepOff = Math.floor(now / 45) % sweepSpan - shimmerW;
    const sStart = Math.max(0, sweepOff);
    const sEnd = Math.min(innerW, sweepOff + shimmerW);
    if (sEnd > sStart) {
      // Shimmer band across warning trough
      rect(ctx, barX + 1 + sStart, barY + 1, sEnd - sStart, innerH, 'rgba(251, 113, 133, 0.45)');
      // Bright white-rose specular highlight where shimmer crosses remaining HP fill
      const fEnd = Math.min(fillW, sEnd);
      if (fEnd > sStart) {
        rect(ctx, barX + 1 + sStart, barY + 1, fEnd - sStart, innerH, '#ffe4e6');
        rect(ctx, barX + 1 + sStart, barY + 1, fEnd - sStart, 1, '#ffffff');
      }
    }
    // Crisp 3x7 pixel '!' warning beacon on the left side of the bar
    const pipX = barX - 4;
    const pipY = barY - 1;
    rect(ctx, pipX, pipY, 3, 7, '#090b14');
    rect(ctx, pipX + 1, pipY + 1, 1, 3, warnPulse ? '#ffffff' : '#fb7185');
    px(ctx, pipX + 1, pipY + 5, warnPulse ? '#ffffff' : '#f43f5e');
  }

  // Numeric HP when damaged or owned by player, plus door Lv tag
  const showNumeric = isPlayerRoom || room.doorHp < room.doorMaxHp;
  if (showNumeric) {
    drawOutlinedText(
      ctx,
      `Lv.${room.doorLevel} ${formatCompactNum(room.doorHp)}`,
      x + TILE_SIZE / 2,
      barY - 6,
      isLowHp ? (warnPulse ? '#ffffff' : '#fda4af') : isPlayerRoom ? '#fef08a' : '#e2e8f0',
      'bold 10px monospace'
    );
  } else if (room.doorLevel > 1) {
    drawOutlinedText(
      ctx,
      `Lv.${room.doorLevel}`,
      x + TILE_SIZE / 2,
      barY - 6,
      '#cbd5e1',
      'bold 10px monospace'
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

  // Equipped Dormitory Skin bed trim & crest ornaments (crisp pixel geometry)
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
    drawOutlinedText(ctx, 'Z', z1X, z1Y, '#fef08a', 'bold 10px monospace');
    const z2Phase = (zPhase + 0.5) % 1;
    ctx.globalAlpha = Math.max(0.15, 1 - z2Phase);
    drawOutlinedText(
      ctx,
      'z',
      x + 26 + Math.sin(z2Phase * 5) * 2,
      y + 6 - z2Phase * 12,
      '#bae6fd',
      'bold 10px monospace'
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

  // Ground shadow or spooky minion stepped pixel aura
  if (isMinion) {
    const pulse = 1 + 0.14 * Math.sin(now * 0.01);
    drawSteppedPixelHalo(ctx, cx, cy + 5, Math.round(14 * pulse), Math.round(6 * pulse), [
      [1.0, 'rgba(139, 92, 246, 0.20)'],
      [0.65, 'rgba(168, 85, 247, 0.30)'],
    ]);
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
    drawOutlinedText(ctx, '你', cx, ay - 7, '#fef08a', 'bold 10px sans-serif');
  } else if (isMinion) {
    drawOutlinedText(ctx, '伥鬼', cx, headCy - 13, '#f43f5e', 'bold 10px sans-serif');
  } else {
    drawOutlinedText(ctx, occ.name, cx, headCy - 13, '#e2e8f0', 'bold 10px sans-serif');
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
  try {
  if (isMaterializing) {
    ctx.globalAlpha = Math.max(0.22, 0.65 - countdownSec * 0.02);
  }

  // 3-tier dynamic stepped translucent pixel halo around the Dream Hunter (zero blur!)
  const hunterPoolR = enraged ? 62 : 46;
  if (enraged) {
    drawSteppedPixelHalo(ctx, cx, cy, hunterPoolR, Math.round(hunterPoolR * 0.88), [
      [1.0, 'rgba(225, 29, 72, 0.10)'],
      [0.66, 'rgba(244, 63, 94, 0.16)'],
      [0.36, 'rgba(251, 146, 60, 0.24)'],
    ]);
  } else {
    drawSteppedPixelHalo(ctx, cx, cy, hunterPoolR, Math.round(hunterPoolR * 0.88), [
      [1.0, 'rgba(88, 28, 135, 0.09)'],
      [0.66, 'rgba(159, 18, 57, 0.14)'],
      [0.36, 'rgba(190, 18, 60, 0.20)'],
    ]);
  }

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

  // Pulsing stepped pixel dark aura beneath Dream Hunter
  const auraPulse = 1 + 0.14 * Math.sin(now * 0.01);
  fillPixelEllipse(
    ctx,
    cx,
    cy + 12,
    Math.round(22 * auraPulse),
    Math.round(10 * auraPulse),
    enraged
      ? 'rgba(225, 29, 72, 0.34)'
      : slowed
        ? 'rgba(34, 211, 238, 0.26)'
        : 'rgba(88, 28, 135, 0.34)'
  );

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

    const statusTag = enraged ? ' [!]' : slowed ? ' ✦' : '';
    const title = isHunterMode
      ? `◈ Lv.${hunter.level} 你${statusTag}`
      : `Lv.${hunter.level} 猎梦者${statusTag}`;
    drawOutlinedText(
      ctx,
      title,
      cx,
      barY - 7,
      enraged ? '#fde047' : isHunterMode ? '#fef08a' : '#fda4af',
      'bold 10px sans-serif'
    );
  }
  } finally {
    ctx.restore();
  }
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
    try {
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
    } finally {
      ctx.restore();
    }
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
    try {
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
    } finally {
      ctx.restore();
    }
  }
}

function drawPopups(ctx: CanvasRenderingContext2D, popups: LyingFlatPopup[]) {
  for (const pop of popups) {
    const ratio = pop.maxLifeMs > 0 ? Math.max(0, Math.min(1, pop.lifeMs / pop.maxLifeMs)) : 0;
    if (ratio <= 0.02) continue;
    const alpha = ratio < 0.25 ? ratio / 0.25 : 1;
    const fontSize = Math.max(8, Math.round(10 * pop.scale));
    ctx.save();
    try {
      ctx.globalAlpha = alpha;
      drawOutlinedText(
        ctx,
        pop.text,
        pop.x,
        pop.y,
        pop.color,
        `bold ${fontSize}px monospace`
      );
    } finally {
      ctx.restore();
    }
  }
}

const atmosphereGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();
const MAX_ATMOSPHERE_GRAD_ENTRIES = 12;

function getAtmosphereGradMap(ctx: CanvasRenderingContext2D): Map<string, CanvasGradient> {
  let map = atmosphereGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    atmosphereGradCache.set(ctx, map);
  }
  return map;
}

function setBoundedAtmosphereGrad(
  map: Map<string, CanvasGradient>,
  key: string,
  grad: CanvasGradient
): void {
  if (map.size >= MAX_ATMOSPHERE_GRAD_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, grad);
}

function drawAtmosphereVignette(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  dawnProgress: number
) {
  const safeDawnProgress = Number.isFinite(dawnProgress) ? dawnProgress : 0;
  const dawn = Math.max(0, Math.min(1, safeDawnProgress));
  const dawnBucket = Math.round(dawn * 50);
  const quantizedDawn = dawnBucket / 50;
  const nightDarkness = 0.42 * (1 - quantizedDawn * 0.65);

  const gradMap = getAtmosphereGradMap(ctx);

  // Radial haunted vignette around screen edges
  const vigKey = `vig:${viewW}:${viewH}:${dawnBucket}`;
  let grad = gradMap.get(vigKey);
  if (!grad) {
    grad = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.min(viewW, viewH) * 0.34,
      viewW / 2,
      viewH / 2,
      Math.max(viewW, viewH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(8, 6, 22, ${nightDarkness.toFixed(2)})`);
    setBoundedAtmosphereGrad(gradMap, vigKey, grad);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);

  // Subtle golden-rose dawn sky glow creeping in as dawnProgress -> 1
  if (dawn > 0.35) {
    const skyKey = `sky:${viewW}:${viewH}:${dawnBucket}`;
    let sky = gradMap.get(skyKey);
    if (!sky) {
      const dawnAlpha = Math.max(0, ((quantizedDawn - 0.35) / 0.65) * 0.22);
      sky = ctx.createLinearGradient(0, 0, 0, viewH * 0.45);
      sky.addColorStop(0, `rgba(251, 191, 36, ${dawnAlpha.toFixed(2)})`);
      sky.addColorStop(0.55, `rgba(244, 114, 182, ${(dawnAlpha * 0.45).toFixed(2)})`);
      sky.addColorStop(1, 'rgba(251, 191, 36, 0)');
      setBoundedAtmosphereGrad(gradMap, skyKey, sky);
    }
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
  if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW <= 0 || viewH <= 0) return;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Deep haunted midnight background
    const safeDawnProgress = Number.isFinite(state.dawnProgress) ? state.dawnProgress : 0;
    const dawn = Math.max(0, Math.min(1, safeDawnProgress));
    ctx.fillStyle = dawn > 0.75 ? '#16142a' : '#0a0b16';
    ctx.fillRect(0, 0, viewW, viewH);

    // 2. Camera transform
    const rawZoom = Number.isFinite(state.zoom) ? state.zoom : 1;
    const zoom = Math.max(0.25, rawZoom);
    const rawCamX = Number.isFinite(state.camX) ? state.camX : 0;
    const rawCamY = Number.isFinite(state.camY) ? state.camY : 0;
    const rawShakeX = Number.isFinite(state.shakeX) ? state.shakeX : 0;
    const rawShakeY = Number.isFinite(state.shakeY) ? state.shakeY : 0;
    const camX = Math.round(rawCamX);
    const camY = Math.round(rawCamY);
    const shakeX = Math.round(rawShakeX);
    const shakeY = Math.round(rawShakeY);

    const activeMapId: DormMapId = state.mapId ?? 'classic_dorm';
    const lookups = buildLookups(state.rooms, state.occupants, activeMapId);

    ctx.save();
    try {
      ctx.translate(
        Math.round(viewW / 2 + shakeX),
        Math.round(viewH / 2 + shakeY)
      );
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);

      // Soft outer frame shadow around the dormitory footprint
      rect(ctx, -6, -6, WORLD_WIDTH + 12, WORLD_HEIGHT + 12, '#05060d');

      // 3. Cached Static Dormitory Architecture Layer (1 single integer viewport drawImage blit!)
      const staticCache = getOrBuildStaticDormMapCache(
        state.grid,
        state.rooms,
        lookups.roomByTile,
        activeMapId,
        state.playerRoomId,
        state.playerSkin
      );
      if (staticCache) {
        const padX = Math.ceil(Math.abs(shakeX) / zoom) + 4;
        const padY = Math.ceil(Math.abs(shakeY) / zoom) + 4;
        const halfViewWorldW = viewW / (2 * zoom);
        const halfViewWorldH = viewH / (2 * zoom);
        const sliceX = Math.max(0, Math.floor(camX - halfViewWorldW - padX));
        const sliceY = Math.max(0, Math.floor(camY - halfViewWorldH - padY));
        const sliceMaxX = Math.min(staticCache.width, Math.ceil(camX + halfViewWorldW + padX));
        const sliceMaxY = Math.min(staticCache.height, Math.ceil(camY + halfViewWorldH + padY));
        const sliceW = sliceMaxX - sliceX;
        const sliceH = sliceMaxY - sliceY;
        if (sliceW > 0 && sliceH > 0) {
          ctx.drawImage(
            staticCache.canvas,
            sliceX,
            sliceY,
            sliceW,
            sliceH,
            sliceX,
            sliceY,
            sliceW,
            sliceH
          );
        }
      } else {
        renderStaticDormitoryArchitecture(
          ctx,
          state.grid,
          state.rooms,
          lookups.roomByTile,
          activeMapId,
          state.playerRoomId,
          state.playerSkin,
          WORLD_WIDTH,
          WORLD_HEIGHT
        );
      }

      // 3.5 Live Dynamic Floor Overlays (breached room cracks/cobwebs & animated sakura/magma flecks)
      drawDynamicRoomFloorOverlays(ctx, state, now);

      // 4. Central Blood Fountain Courtyard
      drawBloodFountain(ctx, state.countdownSec, now);

      // 5. Wall Sconces, Haunted Hallway Props (2x Lockers/EXIT/Claws/Plants) & Room Number Plaques
      drawWallSconces(ctx, now, activeMapId);
      drawHauntedHallwayProps(ctx, activeMapId, now);
      drawRoomPlaques(ctx, state.rooms, state.playerRoomId);

      // 5.5 Sticky Amber Honeycomb Slow-Puddles from 熊熊蜂蜜炮!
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
    } finally {
      ctx.restore(); // End world camera space
    }

    // 10.5 Pitch-Dark Haunted Dormitory Lighting & Live Directional Flashlight Cones!
    const playerOcc = state.occupants.find((o) => o.isPlayer);
    drawDormDarknessAndFlashlights(ctx, {
      viewW,
      viewH,
      camX: rawCamX,
      camY: rawCamY,
      zoom,
      shakeX: rawShakeX,
      shakeY: rawShakeY,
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
      dawnProgress: safeDawnProgress,
      isHunterMode: state.isHunterMode,
      now,
    });

    // 10.75 Tactical Selection Highlight & Stepped Integer-Pixel Turret Range Ring (above darkness/doors)
    if (!state.isHunterMode && state.selectedTile) {
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(viewW / 2 + shakeX), Math.round(viewH / 2 + shakeY));
        ctx.scale(zoom, zoom);
        ctx.translate(-camX, -camY);
        drawSelectedTileTacticalOverlay(ctx, state, lookups, now);
      } finally {
        ctx.restore();
      }
    }

    // 11. Screen-space Midnight / Approaching Dawn Atmosphere Vignette
    drawAtmosphereVignette(ctx, viewW, viewH, safeDawnProgress);
  } finally {
    ctx.restore();
  }
}
