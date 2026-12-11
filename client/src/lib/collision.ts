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

export interface WalkPoint {
  x: number;
  y: number;
}

/**
 * Finds the nearest walkable point inside map.bounds around (x, y) by scanning
 * concentric rings. Guarantees click-to-walk works smoothly even if the player
 * clicks slightly inside a fence, pond shoreline, or furniture footprint.
 */
export function findNearestWalkable(
  x: number,
  y: number,
  map: ZoneCollisionMap,
  maxRadius = 120
): WalkPoint | null {
  const cx = Math.max(map.bounds.x + 1, Math.min(map.bounds.x + map.bounds.w - 1, x));
  const cy = Math.max(map.bounds.y + 1, Math.min(map.bounds.y + map.bounds.h - 1, y));
  if (isPositionWalkable(cx, cy, map)) {
    return { x: cx, y: cy };
  }
  for (let r = 4; r <= maxRadius; r += 4) {
    const steps = Math.max(12, Math.min(36, Math.round((Math.PI * 2 * r) / 8)));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const tx = cx + Math.cos(ang) * r;
      const ty = cy + Math.sin(ang) * r;
      if (isPositionWalkable(tx, ty, map)) {
        return { x: tx, y: ty };
      }
    }
  }
  return null;
}

/**
 * Checks whether a straight segment from (x1, y1) to (x2, y2) is completely
 * clear of solid obstacles, sampled every `step` pixels.
 */
export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  map: ZoneCollisionMap,
  step = 4
): boolean {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist <= step) return isPositionWalkable(x2, y2, map);
  const n = Math.ceil(dist / step);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!isPositionWalkable(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, map)) {
      return false;
    }
  }
  return true;
}

/**
 * Fast 8-directional Grid A* pathfinder with anti-corner-cutting and greedy
 * line-of-sight string-pulling smoothing. Walks organically around ponds,
 * crop beds, cabins, trees, mailboxes, chests, beds, and piers without ever
 * getting stuck!
 */
export function computeWalkPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  map: ZoneCollisionMap,
  cellSize = 8
): WalkPoint[] {
  const safeGoal = findNearestWalkable(goalX, goalY, map);
  if (!safeGoal) return [];

  const safeStart = isPositionWalkable(startX, startY, map)
    ? { x: startX, y: startY }
    : findNearestWalkable(startX, startY, map);
  if (!safeStart) return [safeGoal];

  // Fast O(1) direct path when obstacle-free!
  if (hasLineOfSight(safeStart.x, safeStart.y, safeGoal.x, safeGoal.y, map, 4)) {
    return [safeGoal];
  }

  const { bounds } = map;
  const cols = Math.max(2, Math.ceil(bounds.w / cellSize));
  const rows = Math.max(2, Math.ceil(bounds.h / cellSize));
  const total = cols * rows;

  const toCol = (x: number) => Math.max(0, Math.min(cols - 1, Math.floor((x - bounds.x) / cellSize)));
  const toRow = (y: number) => Math.max(0, Math.min(rows - 1, Math.floor((y - bounds.y) / cellSize)));
  const cellCenterX = (c: number) => bounds.x + Math.min(bounds.w - 1, c * cellSize + cellSize * 0.5);
  const cellCenterY = (r: number) => bounds.y + Math.min(bounds.h - 1, r * cellSize + cellSize * 0.5);

  // Precompute cell walkability bitmap (compact Uint8Array, < 2KB)
  const walkable = new Uint8Array(total);
  for (let r = 0; r < rows; r++) {
    const py = cellCenterY(r);
    for (let c = 0; c < cols; c++) {
      const px = cellCenterX(c);
      if (isPositionWalkable(px, py, map)) {
        walkable[r * cols + c] = 1;
      }
    }
  }

  let sCol = toCol(safeStart.x);
  let sRow = toRow(safeStart.y);
  let gCol = toCol(safeGoal.x);
  let gRow = toRow(safeGoal.y);
  walkable[sRow * cols + sCol] = 1;
  walkable[gRow * cols + gCol] = 1;

  const startIdx = sRow * cols + sCol;
  const goalIdx = gRow * cols + gCol;
  if (startIdx === goalIdx) return [safeGoal];

  // Binary min-heap A* search
  const gScore = new Float32Array(total);
  gScore.fill(1e9);
  gScore[startIdx] = 0;
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  const heapNode: number[] = [startIdx];
  const heapF: number[] = [Math.hypot(gCol - sCol, gRow - sRow)];

  const heapPush = (node: number, f: number) => {
    let i = heapNode.length;
    heapNode.push(node);
    heapF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapNode[i] = heapNode[p];
      heapF[i] = heapF[p];
      i = p;
    }
    heapNode[i] = node;
    heapF[i] = f;
  };

  const heapPop = (): number => {
    const top = heapNode[0];
    const lastNode = heapNode.pop()!;
    const lastF = heapF.pop()!;
    if (heapNode.length > 0) {
      let i = 0;
      const len = heapNode.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < len && heapF[l] < (best === i ? lastF : heapF[best])) best = l;
        if (r < len && heapF[r] < (best === i ? lastF : heapF[best])) best = r;
        if (best === i) break;
        heapNode[i] = heapNode[best];
        heapF[i] = heapF[best];
        i = best;
      }
      heapNode[i] = lastNode;
      heapF[i] = lastF;
    }
    return top;
  };

  const DIRS: readonly [number, number, number][] = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.4142],
    [1, -1, 1.4142],
    [-1, 1, 1.4142],
    [-1, -1, 1.4142],
  ];

  let found = false;
  let bestFallbackIdx = startIdx;
  let bestFallbackDist = Math.hypot(gCol - sCol, gRow - sRow);

  while (heapNode.length > 0) {
    const cur = heapPop();
    if (closed[cur]) continue;
    closed[cur] = 1;

    if (cur === goalIdx) {
      found = true;
      break;
    }

    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;
    const hCur = Math.hypot(gCol - cc, gRow - cr);
    if (hCur < bestFallbackDist) {
      bestFallbackDist = hCur;
      bestFallbackIdx = cur;
    }

    for (const [dc, dr, cost] of DIRS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (closed[nIdx] || !walkable[nIdx]) continue;
      // Prevent diagonal corner-cutting across obstacle corners
      if (dc !== 0 && dr !== 0) {
        if (!walkable[cr * cols + nc] || !walkable[nr * cols + cc]) continue;
      }
      const tentativeG = gScore[cur] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentativeG;
        const h = Math.hypot(gCol - nc, gRow - nr);
        heapPush(nIdx, tentativeG + h);
      }
    }
  }

  const endIdx = found ? goalIdx : bestFallbackIdx;
  if (endIdx === startIdx) {
    return found ? [safeGoal] : [];
  }

  // Reconstruct raw grid path
  const raw: WalkPoint[] = [];
  let trace = endIdx;
  while (trace !== -1 && trace !== startIdx) {
    const tr = Math.floor(trace / cols);
    const tc = trace - tr * cols;
    raw.push({ x: cellCenterX(tc), y: cellCenterY(tr) });
    trace = cameFrom[trace];
  }
  raw.reverse();
  if (found && raw.length > 0) {
    raw[raw.length - 1] = safeGoal;
  }

  // Greedy line-of-sight string-pulling smoothing for crisp natural movement
  const smoothed: WalkPoint[] = [];
  let anchor: WalkPoint = safeStart;
  let i = 0;
  while (i < raw.length) {
    let farthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (hasLineOfSight(anchor.x, anchor.y, raw[j].x, raw[j].y, map, 4)) {
        farthest = j;
        break;
      }
    }
    smoothed.push(raw[farthest]);
    anchor = raw[farthest];
    i = farthest + 1;
  }

  return smoothed;
}

/**
 * Smooth RPG sliding movement: tries moving along X and Y independently so characters
 * glide cleanly along shorelines, walls, and furniture instead of getting stuck.
 * Also includes automatic anti-stuck escape if the character somehow starts inside
 * a solid collider (e.g. after standing up from a bench or chair).
 */
export function moveWithCollision(
  curX: number,
  curY: number,
  dx: number,
  dy: number,
  map: ZoneCollisionMap
): { x: number; y: number; moved: boolean } {
  // Anti-stuck recovery: if currently inside a blocked box, smoothly eject toward nearest walkable spot!
  if (!isPositionWalkable(curX, curY, map)) {
    const safe = findNearestWalkable(curX, curY, map, 120);
    if (safe) {
      return { x: safe.x, y: safe.y, moved: true };
    }
  }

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
      // Observatory central telescope & rotating brass orrery pedestal
      { x: 292, y: 214, w: 88, h: 46 },
    ],
  },
};
