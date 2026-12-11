export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoneCollisionMap {
  bounds: RectBox;
  /** Impassable solid rectangles (water, buildings, heavy furniture, railway) */
  blocked: RectBox[];
  /** Walkable overrides that punch through blocked zones (e.g. wooden pier over pond water!) */
  walkableOverrides?: RectBox[];
}

export function pointInBox(px: number, py: number, box: RectBox): boolean {
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}

export function isPositionWalkable(x: number, y: number, map: ZoneCollisionMap): boolean {
  if (!pointInBox(x, y, map.bounds)) return false;

  // Walkable bridge / pier overrides take priority over water!
  if (map.walkableOverrides) {
    for (const ok of map.walkableOverrides) {
      if (pointInBox(x, y, ok)) return true;
    }
  }

  for (const b of map.blocked) {
    if (pointInBox(x, y, b)) return false;
  }
  return true;
}

/**
 * Smooth RPG sliding movement: tries moving along X and Y independently so characters
 * glide cleanly along shorelines, walls, and furniture instead of getting stuck.
 */
export function moveWithCollision(
  curX: number,
  curY: number,
  dx: number,
  dy: number,
  map: ZoneCollisionMap
): { x: number; y: number; moved: boolean } {
  let nx = curX;
  let ny = curY;

  if (dx !== 0 && isPositionWalkable(curX + dx, curY, map)) {
    nx = curX + dx;
  }
  if (dy !== 0 && isPositionWalkable(nx, curY + dy, map)) {
    ny = curY + dy;
  }

  return { x: nx, y: ny, moved: nx !== curX || ny !== curY };
}

// =========================================================================
// OUTDOOR 640x360 ZONE COLLISION MAPS
// =========================================================================
export const OUTDOOR_COLLISIONS: Record<
  'pond' | 'farm' | 'yard' | 'station' | 'hotspring' | 'market',
  ZoneCollisionMap
> = {
  pond: {
    bounds: { x: 10, y: 214, w: 620, h: 134 },
    blocked: [
      // Entire pond lake water & shoreline is IMPASSABLE!
      { x: 28, y: 188, w: 468, h: 126 },
      // Willow tree trunk on left
      { x: 24, y: 190, w: 36, h: 36 },
    ],
    walkableOverrides: [
      // Wooden fishing pier extends safely over the water!
      { x: 344, y: 248, w: 158, h: 24 },
    ],
  },
  farm: {
    bounds: { x: 10, y: 236, w: 620, h: 112 },
    blocked: [
      // Red barn
      { x: 44, y: 148, w: 134, h: 98 },
      // Windmill base
      { x: 478, y: 126, w: 64, h: 120 },
      // Raised tilled crop bed perimeter (keep player on outer dirt paths)
      { x: 196, y: 204, w: 252, h: 68 },
    ],
  },
  yard: {
    bounds: { x: 10, y: 236, w: 620, h: 112 },
    blocked: [
      // Main cabin footprint (leave front porch door step open!)
      { x: 212, y: 152, w: 216, h: 96 },
      // Left pine & right apple tree trunks
      { x: 74, y: 206, w: 28, h: 26 },
      { x: 530, y: 214, w: 28, h: 26 },
      // Red mailbox post
      { x: 386, y: 242, w: 26, h: 30 },
    ],
  },
  station: {
    bounds: { x: 10, y: 254, w: 620, h: 94 },
    blocked: [
      // Railway tracks (top half) are impassable!
      { x: 0, y: 180, w: 640, h: 74 },
      // Vending machine footprint
      { x: 390, y: 234, w: 54, h: 24 },
    ],
  },
  hotspring: {
    bounds: { x: 10, y: 236, w: 620, h: 112 },
    blocked: [
      // Steaming bamboo stone onsen pool (walk up to right hinoki deck or click to soak!)
      { x: 86, y: 182, w: 266, h: 112 },
      // Campfire flames center
      { x: 526, y: 248, w: 42, h: 36 },
    ],
    walkableOverrides: [
      // Right wooden hinoki step deck beside pool
      { x: 344, y: 242, w: 56, h: 56 },
    ],
  },
  market: {
    bounds: { x: 10, y: 240, w: 620, h: 108 },
    blocked: [
      // Market stalls along upper street edge
      { x: 36, y: 112, w: 560, h: 128 },
    ],
  },
};

// =========================================================================
// INDOOR 640x360 ROOM COLLISION MAPS
// =========================================================================
export const INDOOR_COLLISIONS: Record<'living' | 'loft' | 'sunroom', ZoneCollisionMap> = {
  living: {
    bounds: { x: 40, y: 210, w: 560, h: 132 },
    blocked: [
      // Bed footprint on far right
      { x: 544, y: 190, w: 92, h: 78 },
      // Vinyl turntable stand on bottom-left
      { x: 32, y: 264, w: 72, h: 58 },
      // Mystery treasure chest
      { x: 440, y: 280, w: 50, h: 34 },
    ],
  },
  loft: {
    bounds: { x: 44, y: 210, w: 552, h: 132 },
    blocked: [],
  },
  sunroom: {
    bounds: { x: 44, y: 210, w: 552, h: 132 },
    blocked: [
      // Conservatory tea table center
      { x: 254, y: 214, w: 124, h: 48 },
    ],
  },
};
