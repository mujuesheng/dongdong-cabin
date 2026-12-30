/**
 * Dormitory Map Generator, BFS Pathfinder & Furry Roommate Presets
 * for 《躺平发育：福瑞猛鬼宿舍》 (Lying Flat: Furry Haunted Dormitory).
 *
 * Grid: 34 x 24 tiles @ 32px each = 1088 x 768 world coordinates.
 * Supports multiple selectable blueprints:
 * - `classic_dorm`: 午夜经典宿舍楼 (8 symmetrical top/bottom rooms + central Blood Fountain)
 * - `twin_manor`: 阴森旧宿·回廊豪宅 (8 heteromorphic corner/wing rooms + Cross-Corridor + central Blood Fountain)
 */

import {
  DOOR_LEVELS,
  type DoorSide,
  type DormRoomState,
  type DormTileType,
  type FurrySpecies,
} from './lyingFlatTypes';

// ---------------------------------------------------------------------------
// 1. Map Dimensions & Coordinate Helpers
// ---------------------------------------------------------------------------

export const MAP_COLS = 34;
export const MAP_ROWS = 24;
export const TILE_SIZE = 32;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE; // 1088
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 768

export const FOUNTAIN_BOUNDS = {
  minTx: 15,
  maxTx: 18,
  minTy: 10,
  maxTy: 13,
} as const;

export type DormMapId = 'classic_dorm' | 'twin_manor' | 'grand_campus';

export interface DormMapMeta {
  readonly id: DormMapId;
  readonly emoji: string;
  readonly name: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly roomCount: number;
}

export const DORM_MAPS: readonly DormMapMeta[] = [
  {
    id: 'classic_dorm',
    emoji: '◆',
    name: '午夜经典宿舍楼',
    subtitle: '8间南北对称寝室 · 中央血泉庭院 · 新手友好',
    badge: '经典均衡',
    roomCount: 8,
  },
  {
    id: 'twin_manor',
    emoji: '◈',
    name: '阴森旧宿·回廊豪宅',
    subtitle: '8间东西+角落异形大房 · 十字幽闭回廊 · 进阶布防挑战',
    badge: '进阶十字回廊',
    roomCount: 8,
  },
  {
    id: 'grand_campus',
    emoji: '★',
    name: '午夜学院·十室大宿',
    subtitle: '10间超大异形套房（含东西双翼19格巨房）· 留空2间自由探房！',
    badge: '十室超大地图',
    roomCount: 10,
  },
] as const;

export function getDormMapMeta(mapId: DormMapId): DormMapMeta {
  return DORM_MAPS.find((m) => m.id === mapId) ?? DORM_MAPS[0];
}

export function tileToWorldCenter(tx: number, ty: number): { x: number; y: number } {
  const safeTx = Number.isFinite(tx) ? Math.max(-1_000_000, Math.min(1_000_000, tx)) : 0;
  const safeTy = Number.isFinite(ty) ? Math.max(-1_000_000, Math.min(1_000_000, ty)) : 0;
  return {
    x: (safeTx + 0.5) * TILE_SIZE,
    y: (safeTy + 0.5) * TILE_SIZE,
  };
}

export function worldToTile(x: number, y: number): { tx: number; ty: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  return {
    tx: Math.max(0, Math.min(MAP_COLS - 1, Math.floor(safeX / TILE_SIZE))),
    ty: Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(safeY / TILE_SIZE))),
  };
}

// ---------------------------------------------------------------------------
// 2. Room Blueprints (8 Cozy-Spooky Rooms, 12..18 buildable tiles each)
// ---------------------------------------------------------------------------

interface RoomBlueprint {
  readonly id: string;
  readonly name: string;
  readonly minTx: number;
  readonly maxTx: number;
  readonly minTy: number;
  readonly maxTy: number;
  readonly bedTx: number;
  readonly bedTy: number;
  readonly doorTx: number;
  readonly doorTy: number;
  readonly doorSide: DoorSide;
  /** Optional wall cutouts inside the bounding rect to form authentic L/notched rooms. */
  readonly cutouts: ReadonlyArray<{ readonly tx: number; readonly ty: number }>;
  /** Extra wall fill behind the room to keep exterior masonry flush with outer walls. */
  readonly wallPadRows?: ReadonlyArray<number>;
}

const ROOM_BLUEPRINTS: readonly RoomBlueprint[] = [
  // ---- Top Wing (4 rooms, doors at ty = 6 opening south onto ty = 7) ----
  {
    id: 'room_101',
    name: '101 樱花寝室',
    minTx: 1,
    maxTx: 4,
    minTy: 2,
    maxTy: 5, // 4x4 = 16 -> 15 buildable
    bedTx: 1,
    bedTy: 2,
    doorTx: 3,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [],
    wallPadRows: [1],
  },
  {
    id: 'room_102',
    name: '102 观星寝室',
    minTx: 9,
    maxTx: 13,
    minTy: 3,
    maxTy: 5, // 5x3 = 15 -> 14 buildable
    bedTx: 9,
    bedTy: 3,
    doorTx: 11,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [],
    wallPadRows: [1, 2],
  },
  {
    id: 'room_103',
    name: '103 电竞寝室',
    minTx: 20,
    maxTx: 24,
    minTy: 2,
    maxTy: 5, // 5x4 - 3 = 17 -> 16 buildable
    bedTx: 20,
    bedTy: 2,
    doorTx: 22,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [
      { tx: 23, ty: 2 },
      { tx: 24, ty: 2 },
      { tx: 24, ty: 3 },
    ],
    wallPadRows: [1],
  },
  {
    id: 'room_104',
    name: '104 暖炉寝室',
    minTx: 29,
    maxTx: 32,
    minTy: 2,
    maxTy: 5, // 4x4 - 3 = 13 -> 12 buildable
    bedTx: 32,
    bedTy: 2,
    doorTx: 30,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [
      { tx: 29, ty: 2 },
      { tx: 30, ty: 2 },
      { tx: 29, ty: 3 },
    ],
    wallPadRows: [1],
  },

  // ---- Bottom Wing (4 rooms, doors at ty = 17 opening north onto ty = 16) ----
  {
    id: 'room_201',
    name: '201 角落大寝',
    minTx: 1,
    maxTx: 5,
    minTy: 18,
    maxTy: 21, // 5x4 - 1 = 19 -> 18 buildable (biggest room!)
    bedTx: 5,
    bedTy: 21,
    doorTx: 3,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [{ tx: 1, ty: 21 }],
    wallPadRows: [22],
  },
  {
    id: 'room_202',
    name: '202 甜心寝室',
    minTx: 10,
    maxTx: 13,
    minTy: 18,
    maxTy: 21, // 4x4 - 2 = 14 -> 13 buildable
    bedTx: 13,
    bedTy: 21,
    doorTx: 11,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [
      { tx: 10, ty: 21 },
      { tx: 11, ty: 21 },
    ],
    wallPadRows: [22],
  },
  {
    id: 'room_203',
    name: '203 书香寝室',
    minTx: 20,
    maxTx: 23,
    minTy: 18,
    maxTy: 21, // 4x4 = 16 -> 15 buildable
    bedTx: 23,
    bedTy: 21,
    doorTx: 21,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [],
    wallPadRows: [22],
  },
  {
    id: 'room_204',
    name: '204 秘密大寝',
    minTx: 28,
    maxTx: 32,
    minTy: 18,
    maxTy: 21, // 5x4 - 2 = 18 -> 17 buildable (second biggest!)
    bedTx: 28,
    bedTy: 21,
    doorTx: 30,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [
      { tx: 32, ty: 20 },
      { tx: 32, ty: 21 },
    ],
    wallPadRows: [22],
  },
];

/**
 * Map 2: `twin_manor` (◈ 阴森旧宿·回廊豪宅)
 * Dramatic Cross-Corridor (North/South Spine tx 13..20 + West/East Wings ty 10..13)
 * surrounding the Central Blood Fountain Courtyard (tx 15..18, ty 10..13).
 * 8 non-overlapping heteromorphic rooms (13..20 buildable tiles each) with all 4 door orientations!
 */
const TWIN_MANOR_BLUEPRINTS: readonly RoomBlueprint[] = [
  // ---- North-West Wing (301 corner bottom-door, 302 inner right-door) ----
  {
    id: 'manor_301',
    name: '301 钟楼西阁',
    minTx: 1,
    maxTx: 5,
    minTy: 3,
    maxTy: 8, // 5x6 - 9 = 21 -> 20 buildable (Grand Corner Turret!)
    bedTx: 3,
    bedTy: 3,
    doorTx: 4,
    doorTy: 9,
    doorSide: 'bottom',
    cutouts: [
      { tx: 1, ty: 3 },
      { tx: 2, ty: 3 },
      { tx: 1, ty: 4 },
      { tx: 2, ty: 4 },
      { tx: 5, ty: 3 },
      { tx: 5, ty: 4 },
      { tx: 1, ty: 7 },
      { tx: 1, ty: 8 },
      { tx: 2, ty: 8 },
    ],
    wallPadRows: [1],
  },
  {
    id: 'manor_302',
    name: '302 北廊画室',
    minTx: 7,
    maxTx: 11,
    minTy: 4,
    maxTy: 8, // 5x5 - 7 = 18 -> 17 buildable
    bedTx: 9,
    bedTy: 4,
    doorTx: 12,
    doorTy: 6,
    doorSide: 'right',
    cutouts: [
      { tx: 7, ty: 4 },
      { tx: 8, ty: 4 },
      { tx: 7, ty: 5 },
      { tx: 11, ty: 4 },
      { tx: 7, ty: 8 },
      { tx: 8, ty: 8 },
      { tx: 11, ty: 8 },
    ],
    wallPadRows: [1, 2],
  },

  // ---- North-East Wing (303 inner left-door, 304 corner bottom-door) ----
  {
    id: 'manor_303',
    name: '303 东廊书房',
    minTx: 22,
    maxTx: 26,
    minTy: 4,
    maxTy: 8, // 5x5 - 8 = 17 -> 16 buildable
    bedTx: 24,
    bedTy: 4,
    doorTx: 21,
    doorTy: 6,
    doorSide: 'left',
    cutouts: [
      { tx: 22, ty: 4 },
      { tx: 25, ty: 4 },
      { tx: 26, ty: 4 },
      { tx: 26, ty: 5 },
      { tx: 25, ty: 8 },
      { tx: 26, ty: 8 },
      { tx: 22, ty: 8 },
      { tx: 26, ty: 7 },
    ],
    wallPadRows: [1, 2],
  },
  {
    id: 'manor_304',
    name: '304 幽影东阁',
    minTx: 28,
    maxTx: 32,
    minTy: 3,
    maxTy: 8, // 5x6 - 11 = 19 -> 18 buildable
    bedTx: 30,
    bedTy: 3,
    doorTx: 29,
    doorTy: 9,
    doorSide: 'bottom',
    cutouts: [
      { tx: 28, ty: 3 },
      { tx: 29, ty: 3 },
      { tx: 28, ty: 4 },
      { tx: 31, ty: 3 },
      { tx: 32, ty: 3 },
      { tx: 32, ty: 4 },
      { tx: 31, ty: 8 },
      { tx: 32, ty: 8 },
      { tx: 32, ty: 7 },
      { tx: 28, ty: 8 },
      { tx: 28, ty: 7 },
    ],
    wallPadRows: [1],
  },

  // ---- South-West Wing (401 corner top-door, 402 inner right-door) ----
  {
    id: 'manor_401',
    name: '401 地窖密室',
    minTx: 1,
    maxTx: 5,
    minTy: 15,
    maxTy: 20, // 5x6 - 11 = 19 -> 18 buildable
    bedTx: 3,
    bedTy: 20,
    doorTx: 4,
    doorTy: 14,
    doorSide: 'top',
    cutouts: [
      { tx: 1, ty: 15 },
      { tx: 2, ty: 15 },
      { tx: 1, ty: 16 },
      { tx: 5, ty: 15 },
      { tx: 1, ty: 18 },
      { tx: 1, ty: 19 },
      { tx: 1, ty: 20 },
      { tx: 2, ty: 20 },
      { tx: 4, ty: 20 },
      { tx: 5, ty: 19 },
      { tx: 5, ty: 20 },
    ],
    wallPadRows: [22],
  },
  {
    id: 'manor_402',
    name: '402 南廊花房',
    minTx: 7,
    maxTx: 11,
    minTy: 15,
    maxTy: 19, // 5x5 - 10 = 15 -> 14 buildable
    bedTx: 9,
    bedTy: 19,
    doorTx: 12,
    doorTy: 17,
    doorSide: 'right',
    cutouts: [
      { tx: 7, ty: 15 },
      { tx: 8, ty: 15 },
      { tx: 11, ty: 15 },
      { tx: 7, ty: 16 },
      { tx: 7, ty: 18 },
      { tx: 7, ty: 19 },
      { tx: 8, ty: 19 },
      { tx: 10, ty: 19 },
      { tx: 11, ty: 18 },
      { tx: 11, ty: 19 },
    ],
    wallPadRows: [21, 22],
  },

  // ---- South-East Wing (403 inner left-door, 404 grand corner top-door) ----
  {
    id: 'manor_403',
    name: '403 炼金温室',
    minTx: 22,
    maxTx: 26,
    minTy: 15,
    maxTy: 19, // 5x5 - 11 = 14 -> 13 buildable
    bedTx: 24,
    bedTy: 19,
    doorTx: 21,
    doorTy: 17,
    doorSide: 'left',
    cutouts: [
      { tx: 22, ty: 15 },
      { tx: 25, ty: 15 },
      { tx: 26, ty: 15 },
      { tx: 26, ty: 16 },
      { tx: 26, ty: 17 },
      { tx: 26, ty: 18 },
      { tx: 26, ty: 19 },
      { tx: 25, ty: 19 },
      { tx: 23, ty: 19 },
      { tx: 22, ty: 19 },
      { tx: 22, ty: 18 },
    ],
    wallPadRows: [21, 22],
  },
  {
    id: 'manor_404',
    name: '404 豪宅主卧',
    minTx: 28,
    maxTx: 32,
    minTy: 15,
    maxTy: 20, // 5x6 - 9 = 21 -> 20 buildable (Grand Master Suite!)
    bedTx: 30,
    bedTy: 20,
    doorTx: 29,
    doorTy: 14,
    doorSide: 'top',
    cutouts: [
      { tx: 28, ty: 15 },
      { tx: 31, ty: 15 },
      { tx: 32, ty: 15 },
      { tx: 32, ty: 16 },
      { tx: 28, ty: 19 },
      { tx: 28, ty: 20 },
      { tx: 31, ty: 20 },
      { tx: 32, ty: 19 },
      { tx: 32, ty: 20 },
    ],
    wallPadRows: [22],
  },
];

/**
 * Map 3: `grand_campus` (★ 午夜学院·十室大宿)
 * 10 rooms total (4 North Wing + 4 South Wing + 2 HUGE 19-tile West/East Side-Wing Suites),
 * leaving 2 strategic spare rooms so flashlight room-hunting in the dark truly rewards scouting!
 */
const GRAND_CAMPUS_BLUEPRINTS: readonly RoomBlueprint[] = [
  // ---- North Wing (4 rooms, doors at ty = 6 opening south onto wide ty = 7..8 hall) ----
  {
    id: 'campus_101',
    name: '101 社团大寝',
    minTx: 1,
    maxTx: 4,
    minTy: 1,
    maxTy: 5, // 20 - 1 = 19 buildable
    bedTx: 1,
    bedTy: 1,
    doorTx: 3,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [],
  },
  {
    id: 'campus_102',
    name: '102 天文阁',
    minTx: 9,
    maxTx: 13,
    minTy: 1,
    maxTy: 5,
    bedTx: 9,
    bedTy: 1,
    doorTx: 11,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [
      { tx: 13, ty: 1 },
      { tx: 13, ty: 2 },
    ],
  },
  {
    id: 'campus_103',
    name: '103 机房套间',
    minTx: 20,
    maxTx: 24,
    minTy: 1,
    maxTy: 5,
    bedTx: 24,
    bedTy: 1,
    doorTx: 22,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [
      { tx: 20, ty: 1 },
      { tx: 20, ty: 2 },
    ],
  },
  {
    id: 'campus_104',
    name: '104 暖炉阁',
    minTx: 29,
    maxTx: 32,
    minTy: 1,
    maxTy: 5,
    bedTx: 32,
    bedTy: 1,
    doorTx: 30,
    doorTy: 6,
    doorSide: 'bottom',
    cutouts: [],
  },
  // ---- West & East Grand Side-Wing Suites (19 buildable tiles each!) ----
  {
    id: 'campus_301',
    name: '301 西翼巨寝',
    minTx: 1,
    maxTx: 5,
    minTy: 10,
    maxTy: 13,
    bedTx: 1,
    bedTy: 11,
    doorTx: 6,
    doorTy: 11,
    doorSide: 'right',
    cutouts: [],
  },
  {
    id: 'campus_302',
    name: '302 东翼巨寝',
    minTx: 28,
    maxTx: 32,
    minTy: 10,
    maxTy: 13,
    bedTx: 32,
    bedTy: 12,
    doorTx: 27,
    doorTy: 12,
    doorSide: 'left',
    cutouts: [],
  },
  // ---- South Wing (4 rooms, doors at ty = 17 opening north onto wide ty = 15..16 hall) ----
  {
    id: 'campus_201',
    name: '201 角落大寝',
    minTx: 1,
    maxTx: 5,
    minTy: 18,
    maxTy: 22,
    bedTx: 1,
    bedTy: 22,
    doorTx: 3,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [
      { tx: 5, ty: 21 },
      { tx: 5, ty: 22 },
    ],
  },
  {
    id: 'campus_202',
    name: '202 甜心寝室',
    minTx: 10,
    maxTx: 13,
    minTy: 18,
    maxTy: 22,
    bedTx: 13,
    bedTy: 22,
    doorTx: 11,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [{ tx: 10, ty: 22 }],
  },
  {
    id: 'campus_203',
    name: '203 书香寝室',
    minTx: 20,
    maxTx: 23,
    minTy: 18,
    maxTy: 22,
    bedTx: 23,
    bedTy: 22,
    doorTx: 21,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [],
  },
  {
    id: 'campus_204',
    name: '204 秘密套房',
    minTx: 28,
    maxTx: 32,
    minTy: 18,
    maxTy: 22,
    bedTx: 32,
    bedTy: 22,
    doorTx: 30,
    doorTy: 17,
    doorSide: 'top',
    cutouts: [
      { tx: 28, ty: 21 },
      { tx: 28, ty: 22 },
    ],
  },
];

// ---------------------------------------------------------------------------
// 3. Door Adjacency Helpers
// ---------------------------------------------------------------------------

export function getDoorOutsideTile(room: DormRoomState): { tx: number; ty: number } {
  switch (room.doorSide) {
    case 'top':
      return { tx: room.doorTx, ty: room.doorTy - 1 };
    case 'bottom':
      return { tx: room.doorTx, ty: room.doorTy + 1 };
    case 'left':
      return { tx: room.doorTx - 1, ty: room.doorTy };
    case 'right':
      return { tx: room.doorTx + 1, ty: room.doorTy };
  }
}

export function getDoorInsideTile(room: DormRoomState): { tx: number; ty: number } {
  switch (room.doorSide) {
    case 'top':
      return { tx: room.doorTx, ty: room.doorTy + 1 };
    case 'bottom':
      return { tx: room.doorTx, ty: room.doorTy - 1 };
    case 'left':
      return { tx: room.doorTx + 1, ty: room.doorTy };
    case 'right':
      return { tx: room.doorTx - 1, ty: room.doorTy };
  }
}

// ---------------------------------------------------------------------------
// 4. Initial Dormitory Map Factory
// ---------------------------------------------------------------------------

export interface InitialDormMapResult {
  mapId: DormMapId;
  grid: DormTileType[][];
  rooms: DormRoomState[];
  fountainCenter: { tx: number; ty: number };
  playerSpawn: { x: number; y: number };
  aiSpawns: Array<{ x: number; y: number }>;
}

export function createDormitoryMap(mapId: DormMapId = 'classic_dorm'): InitialDormMapResult {
  const normalizedMapId: DormMapId =
    mapId === 'twin_manor' || mapId === 'grand_campus' || mapId === 'classic_dorm'
      ? mapId
      : 'classic_dorm';
  const isManor = normalizedMapId === 'twin_manor';
  const isCampus = normalizedMapId === 'grand_campus';
  const blueprints = isManor
    ? TWIN_MANOR_BLUEPRINTS
    : isCampus
      ? GRAND_CAMPUS_BLUEPRINTS
      : ROOM_BLUEPRINTS;

  // 1. Fill interior with hallways and border with solid walls.
  const grid: DormTileType[][] = Array.from({ length: MAP_ROWS }, (_, ty) =>
    Array.from({ length: MAP_COLS }, (_, tx): DormTileType => {
      if (tx === 0 || tx === MAP_COLS - 1 || ty === 0 || ty === MAP_ROWS - 1) {
        return 'wall';
      }
      return 'hallway';
    })
  );

  // 2. Carve Central Blood Fountain Courtyard (tx: 15..18, ty: 10..13).
  for (let ty = FOUNTAIN_BOUNDS.minTy; ty <= FOUNTAIN_BOUNDS.maxTy; ty++) {
    for (let tx = FOUNTAIN_BOUNDS.minTx; tx <= FOUNTAIN_BOUNDS.maxTx; tx++) {
      grid[ty][tx] = 'fountain';
    }
  }

  // 3. Add map-specific ornamental pillars (always leaving 3..6 tile wide halls).
  const courtyardPillars: ReadonlyArray<{ tx: number; ty: number }> = isManor
    ? [
        // Twin North/South cloister pillars framing the vertical manor gallery
        { tx: 16, ty: 4 },
        { tx: 17, ty: 4 },
        { tx: 16, ty: 19 },
        { tx: 17, ty: 19 },
      ]
    : isCampus
      ? [
          // Four sentinel pillars framing the grand campus central atrium
          { tx: 11, ty: 11 },
          { tx: 11, ty: 12 },
          { tx: 22, ty: 11 },
          { tx: 22, ty: 12 },
        ]
      : [
          { tx: 7, ty: 11 },
          { tx: 8, ty: 11 },
          { tx: 7, ty: 12 },
          { tx: 8, ty: 12 },
          { tx: 25, ty: 11 },
          { tx: 26, ty: 11 },
          { tx: 25, ty: 12 },
          { tx: 26, ty: 12 },
        ];
  for (const p of courtyardPillars) {
    grid[p.ty][p.tx] = 'wall';
  }

  // 4. Stamp all 8 dormitory rooms, their walls, beds, and doors.
  const lv1DoorHp = DOOR_LEVELS[0].maxHp;
  const rooms: DormRoomState[] = [];

  for (const bp of blueprints) {
    const cutoutKeys = new Set(bp.cutouts.map((c) => `${c.tx},${c.ty}`));

    // Enclosing 1-tile masonry perimeter around room bounding box
    const wallMinTx = Math.max(0, bp.minTx - 1);
    const wallMaxTx = Math.min(MAP_COLS - 1, bp.maxTx + 1);
    const wallMinTy = Math.max(0, bp.minTy - 1);
    const wallMaxTy = Math.min(MAP_ROWS - 1, bp.maxTy + 1);

    for (let ty = wallMinTy; ty <= wallMaxTy; ty++) {
      for (let tx = wallMinTx; tx <= wallMaxTx; tx++) {
        if (
          tx === wallMinTx ||
          tx === wallMaxTx ||
          ty === wallMinTy ||
          ty === wallMaxTy
        ) {
          grid[ty][tx] = 'wall';
        }
      }
    }

    // Pad rows behind shorter rooms so no 1-tile dead strips remain
    if (bp.wallPadRows) {
      for (const padTy of bp.wallPadRows) {
        for (let tx = wallMinTx; tx <= wallMaxTx; tx++) {
          grid[padTy][tx] = 'wall';
        }
      }
    }

    // Carve room floor, cutouts, and bed
    const tiles: Array<{ tx: number; ty: number }> = [];
    for (let ty = bp.minTy; ty <= bp.maxTy; ty++) {
      for (let tx = bp.minTx; tx <= bp.maxTx; tx++) {
        if (cutoutKeys.has(`${tx},${ty}`)) {
          grid[ty][tx] = 'wall';
        } else if (tx === bp.bedTx && ty === bp.bedTy) {
          grid[ty][tx] = 'bed';
        } else {
          grid[ty][tx] = 'floor';
          tiles.push({ tx, ty });
        }
      }
    }

    // Place room door
    grid[bp.doorTy][bp.doorTx] = 'door';

    rooms.push({
      id: bp.id,
      name: bp.name,
      bedTx: bp.bedTx,
      bedTy: bp.bedTy,
      doorTx: bp.doorTx,
      doorTy: bp.doorTy,
      doorSide: bp.doorSide,
      tiles,
      ownerId: null,
      doorClosed: false,
      bedLevel: 1,
      doorLevel: 1,
      doorHp: lv1DoorHp,
      doorMaxHp: lv1DoorHp,
      shieldActiveMs: 0,
      shieldCdMs: 0,
      repairBoostMs: 0,
      buildings: [],
      gold: 0,
      power: 0,
      goldAccum: 0,
      powerAccum: 0,
      isBreached: false,
    });
  }

  // 5. Compute spawns (strictly on open hallway tiles around the central courtyard).
  const fountainCenter = { tx: 16, ty: 11 };
  const playerSpawn = tileToWorldCenter(16, 15);
  const aiSpawnTiles: ReadonlyArray<{ tx: number; ty: number }> = isManor
    ? [
        { tx: 14, ty: 8 },
        { tx: 19, ty: 8 },
        { tx: 16, ty: 7 },
        { tx: 14, ty: 15 },
        { tx: 19, ty: 15 },
        { tx: 8, ty: 11 },
        { tx: 25, ty: 11 },
      ]
    : isCampus
      ? [
          { tx: 12, ty: 8 },
          { tx: 17, ty: 8 },
          { tx: 21, ty: 8 },
          { tx: 11, ty: 15 },
          { tx: 22, ty: 15 },
          { tx: 9, ty: 11 },
          { tx: 24, ty: 11 },
        ]
      : [
          { tx: 12, ty: 8 },
          { tx: 17, ty: 8 },
          { tx: 21, ty: 8 },
          { tx: 11, ty: 15 },
          { tx: 22, ty: 15 },
          { tx: 5, ty: 11 },
          { tx: 28, ty: 11 },
        ];
  const aiSpawns = aiSpawnTiles.map((t) => tileToWorldCenter(t.tx, t.ty));

  return {
    mapId: normalizedMapId,
    grid,
    rooms,
    fountainCenter,
    playerSpawn,
    aiSpawns,
  };
}

/** Backwards-compatible alias for `createDormitoryMap`. */
export const createInitialDormMap = createDormitoryMap;

// ---------------------------------------------------------------------------
// 5. Fast BFS Tile Pathfinder
// ---------------------------------------------------------------------------

const CARDINAL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

type TileDoorAllowance =
  | { tx: number; ty: number }
  | ReadonlyArray<{ tx: number; ty: number }>;

function isTileWalkable(
  tile: DormTileType,
  tx: number,
  ty: number,
  allowDoorAt?: TileDoorAllowance
): boolean {
  if (tile === 'hallway' || tile === 'fountain' || tile === 'floor' || tile === 'bed') {
    return true;
  }
  if (tile === 'door' && allowDoorAt != null) {
    if (Array.isArray(allowDoorAt)) {
      for (let i = 0; i < allowDoorAt.length; i++) {
        const d = allowDoorAt[i];
        if (d != null && d.tx === tx && d.ty === ty) {
          return true;
        }
      }
      return false;
    }
    const singleDoor = allowDoorAt as { tx: number; ty: number };
    return singleDoor.tx === tx && singleDoor.ty === ty;
  }
  return false;
}

/**
 * Shortest-path BFS on the 34x24 dormitory grid.
 * Returns the sequence of tiles from the step after (startTx, startTy) to (goalTx, goalTy),
 * or an empty array if already at the goal or no valid route exists.
 */
export function findTilePath(
  grid: DormTileType[][],
  startTx: number,
  startTy: number,
  goalTx: number,
  goalTy: number,
  allowDoorAt?: TileDoorAllowance
): Array<{ tx: number; ty: number }> {
  if (
    !Array.isArray(grid) ||
    !Number.isInteger(startTx) ||
    !Number.isInteger(startTy) ||
    !Number.isInteger(goalTx) ||
    !Number.isInteger(goalTy)
  ) {
    return [];
  }
  const rows = grid.length;
  if (rows === 0 || !Array.isArray(grid[0])) return [];
  const cols = grid[0].length;
  if (cols === 0) return [];

  if (
    startTx < 0 ||
    startTx >= cols ||
    startTy < 0 ||
    startTy >= rows ||
    goalTx < 0 ||
    goalTx >= cols ||
    goalTy < 0 ||
    goalTy >= rows
  ) {
    return [];
  }

  if (startTx === goalTx && startTy === goalTy) {
    return [];
  }

  const goalRow = grid[goalTy];
  if (!Array.isArray(goalRow) || goalTx >= goalRow.length) {
    return [];
  }
  if (!isTileWalkable(goalRow[goalTx], goalTx, goalTy, allowDoorAt)) {
    return [];
  }

  const total = rows * cols;
  const startIdx = startTy * cols + startTx;
  const goalIdx = goalTy * cols + goalTx;

  const visited = new Uint8Array(total);
  const parent = new Int32Array(total);
  parent.fill(-1);

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  let found = false;

  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }

    const cx = cur % cols;
    const cy = (cur - cx) / cols;

    for (let d = 0; d < 4; d++) {
      const nx = cx + CARDINAL_DIRS[d][0];
      const ny = cy + CARDINAL_DIRS[d][1];
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;

      const nIdx = ny * cols + nx;
      if (visited[nIdx]) continue;

      const row = grid[ny];
      if (!Array.isArray(row) || nx >= row.length) continue;
      if (!isTileWalkable(row[nx], nx, ny, allowDoorAt)) continue;

      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!found) return [];

  const reversed: Array<{ tx: number; ty: number }> = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const tx = cur % cols;
    const ty = (cur - tx) / cols;
    reversed.push({ tx, ty });
    cur = parent[cur];
  }
  reversed.reverse();
  return reversed;
}

// ---------------------------------------------------------------------------
// 6. Cute Furry AI Roommate Presets (7 distinct roommates)
// ---------------------------------------------------------------------------

export interface AIRoommatePreset {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly species: FurrySpecies;
  readonly furColor: string;
  readonly shirtColor: string;
}

export const AI_ROOMMATE_PRESETS: readonly AIRoommatePreset[] = [
  {
    id: 'ai_fox_naitang',
    name: '奶糖狐',
    emoji: '◆',
    species: 'fox',
    furColor: '#F4A261',
    shirtColor: '#FF6B9D',
  },
  {
    id: 'ai_corgi_xiaopang',
    name: '柯基小胖',
    emoji: '◈',
    species: 'corgi',
    furColor: '#E9A95B',
    shirtColor: '#4EA8DE',
  },
  {
    id: 'ai_cat_tuanzi',
    name: '橘猫团子',
    emoji: '✦',
    species: 'cat',
    furColor: '#F7B267',
    shirtColor: '#2EC4B6',
  },
  {
    id: 'ai_bunny_chui',
    name: '垂耳兔兔',
    emoji: '★',
    species: 'bunny',
    furColor: '#F3EAE8',
    shirtColor: '#C77DFF',
  },
  {
    id: 'ai_wolf_aku',
    name: '霜狼阿酷',
    emoji: '◈',
    species: 'wolf',
    furColor: '#8D99AE',
    shirtColor: '#4361EE',
  },
  {
    id: 'ai_shiba_awang',
    name: '柴柴阿旺',
    emoji: '◆',
    species: 'shiba',
    furColor: '#E09F3E',
    shirtColor: '#52B788',
  },
  {
    id: 'ai_cat_buou',
    name: '奶牛布偶',
    emoji: '✦',
    species: 'cat',
    furColor: '#D8DCE3',
    shirtColor: '#FF9F1C',
  },
] as const;
