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
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(map.bounds.x) ||
    !Number.isFinite(map.bounds.y) ||
    !Number.isFinite(map.bounds.w) ||
    !Number.isFinite(map.bounds.h) ||
    map.bounds.w < 0 ||
    map.bounds.h < 0
  ) {
    return null;
  }
  const safeMaxRadius = Number.isFinite(maxRadius)
    ? Math.max(0, Math.min(2000, maxRadius))
    : 120;
  const minX = map.bounds.w >= 2 ? map.bounds.x + 1 : map.bounds.x;
  const maxX = map.bounds.w >= 2 ? map.bounds.x + map.bounds.w - 1 : map.bounds.x + map.bounds.w;
  const minY = map.bounds.h >= 2 ? map.bounds.y + 1 : map.bounds.y;
  const maxY = map.bounds.h >= 2 ? map.bounds.y + map.bounds.h - 1 : map.bounds.y + map.bounds.h;
  const cx = Math.max(minX, Math.min(maxX, x));
  const cy = Math.max(minY, Math.min(maxY, y));
  if (isPositionWalkable(cx, cy, map)) {
    return { x: cx, y: cy };
  }
  for (let r = 4; r <= safeMaxRadius; r += 4) {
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
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2) ||
    !Number.isFinite(step) ||
    step <= 0
  ) {
    return false;
  }
  const safeStep = Math.max(1, step);
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (!Number.isFinite(dist)) return false;
  if (dist <= safeStep) return isPositionWalkable(x2, y2, map);
  const n = Math.ceil(dist / safeStep);
  if (n > 4096) return false;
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
  if (
    !Number.isFinite(startX) ||
    !Number.isFinite(startY) ||
    !Number.isFinite(goalX) ||
    !Number.isFinite(goalY) ||
    !Number.isFinite(map.bounds.x) ||
    !Number.isFinite(map.bounds.y) ||
    !Number.isFinite(map.bounds.w) ||
    !Number.isFinite(map.bounds.h) ||
    map.bounds.w <= 0 ||
    map.bounds.h <= 0
  ) {
    return [];
  }
  let safeCell = Number.isFinite(cellSize) && cellSize >= 2 ? cellSize : 8;

  const safeGoal = findNearestWalkable(goalX, goalY, map);
  if (!safeGoal) return [];

  const safeStart = isPositionWalkable(startX, startY, map)
    ? { x: startX, y: startY }
    : findNearestWalkable(startX, startY, map);
  if (!safeStart) return [safeGoal];

  // Fast O(1) direct path when obstacle-free!
  if (hasLineOfSight(safeStart.x, safeStart.y, safeGoal.x, safeGoal.y, map, 2)) {
    return [safeGoal];
  }

  const { bounds } = map;
  const MAX_GRID_CELLS = 16384;
  let cols = Math.max(2, Math.ceil(bounds.w / safeCell));
  let rows = Math.max(2, Math.ceil(bounds.h / safeCell));
  if (cols * rows > MAX_GRID_CELLS) {
    safeCell = Math.max(
      safeCell,
      Math.ceil(Math.sqrt(bounds.w / MAX_GRID_CELLS) * Math.sqrt(bounds.h)),
      Math.ceil(bounds.w / (MAX_GRID_CELLS / 2)),
      Math.ceil(bounds.h / (MAX_GRID_CELLS / 2))
    );
    if (!Number.isFinite(safeCell) || safeCell <= 0) return [safeGoal];
    cols = Math.max(2, Math.ceil(bounds.w / safeCell));
    rows = Math.max(2, Math.ceil(bounds.h / safeCell));
    while (cols * rows > MAX_GRID_CELLS) {
      const nextSafeCell = Math.max(
        safeCell + 1,
        Math.ceil(safeCell * Math.sqrt((cols * rows) / MAX_GRID_CELLS))
      );
      if (!Number.isFinite(nextSafeCell) || nextSafeCell <= safeCell) return [safeGoal];
      safeCell = nextSafeCell;
      cols = Math.max(2, Math.ceil(bounds.w / safeCell));
      rows = Math.max(2, Math.ceil(bounds.h / safeCell));
    }
  }
  const total = cols * rows;

  const toCol = (x: number) => Math.max(0, Math.min(cols - 1, Math.floor((x - bounds.x) / safeCell)));
  const toRow = (y: number) => Math.max(0, Math.min(rows - 1, Math.floor((y - bounds.y) / safeCell)));
  const maxCellOffsetX = bounds.w >= 2 ? bounds.w - 1 : bounds.w * 0.5;
  const maxCellOffsetY = bounds.h >= 2 ? bounds.h - 1 : bounds.h * 0.5;
  const cellCenterX = (c: number) => bounds.x + Math.min(maxCellOffsetX, c * safeCell + safeCell * 0.5);
  const cellCenterY = (r: number) => bounds.y + Math.min(maxCellOffsetY, r * safeCell + safeCell * 0.5);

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

    const fromX = cur === startIdx ? safeStart.x : cellCenterX(cc);
    const fromY = cur === startIdx ? safeStart.y : cellCenterY(cr);

    for (const [dc, dr, cost] of DIRS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (closed[nIdx] || !walkable[nIdx]) continue;
      // Prevent diagonal corner-cutting across obstacle corners
      // (exempt start/goal cells whose centers may lie inside an adjacent obstacle)
      if (dc !== 0 && dr !== 0 && cur !== startIdx && nIdx !== goalIdx) {
        if (!walkable[cr * cols + nc] || !walkable[nr * cols + cc]) continue;
      }
      // Verify the actual 2px-sampled segment is obstacle-free, using exact safeStart/safeGoal
      // endpoints when leaving startIdx or entering goalIdx so obstacle-border cells never deadlock!
      const toX = nIdx === goalIdx ? safeGoal.x : cellCenterX(nc);
      const toY = nIdx === goalIdx ? safeGoal.y : cellCenterY(nr);
      if (!hasLineOfSight(fromX, fromY, toX, toY, map, 2)) {
        continue;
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
  // (2px step + 1px clearance padding prevents cutting razor-tight across obstacle corners)
  const hasClearSegment = (x1: number, y1: number, x2: number, y2: number): boolean => {
    if (!hasLineOfSight(x1, y1, x2, y2, map, 2)) return false;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist <= 3) return true;
    const nx = -(y2 - y1) / dist;
    const ny = (x2 - x1) / dist;
    // Check tiny 1.5px perpendicular shoulder clearance along the interior of long pulled segments
    // so diagonal motion doesn't graze a blocked corner pixel and stall moveWithCollision!
    const n = Math.ceil(dist / 3);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      if (
        !isPositionWalkable(px + nx * 1.5, py + ny * 1.5, map) ||
        !isPositionWalkable(px - nx * 1.5, py - ny * 1.5, map)
      ) {
        return false;
      }
    }
    return true;
  };
  const smoothed: WalkPoint[] = [];
  let anchor: WalkPoint = safeStart;
  let i = 0;
  while (i < raw.length) {
    let farthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (hasClearSegment(anchor.x, anchor.y, raw[j].x, raw[j].y)) {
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
  if (!Number.isFinite(curX) || !Number.isFinite(curY)) {
    const bx = Number.isFinite(map.bounds?.x) ? map.bounds.x : 0;
    const by = Number.isFinite(map.bounds?.y) ? map.bounds.y : 0;
    const bw = Number.isFinite(map.bounds?.w) && map.bounds.w > 0 ? map.bounds.w : 0;
    const bh = Number.isFinite(map.bounds?.h) && map.bounds.h > 0 ? map.bounds.h : 0;
    const nearest = findNearestWalkable(
      bx + bw * 0.5,
      by + bh * 0.5,
      map,
      Math.max(bw, bh)
    );
    const fallback =
      nearest && Number.isFinite(nearest.x) && Number.isFinite(nearest.y)
        ? nearest
        : {
            x: bx + Math.min(1, bw * 0.5),
            y: by + Math.min(1, bh * 0.5),
          };
    return { x: fallback.x, y: fallback.y, moved: false };
  }
  dx = Number.isFinite(dx) ? dx : 0;
  dy = Number.isFinite(dy) ? dy : 0;

  // Anti-stuck recovery: if currently inside a blocked box, smoothly eject toward nearest walkable spot!
  if (!isPositionWalkable(curX, curY, map)) {
    const safe = findNearestWalkable(curX, curY, map, 120);
    if (safe) {
      return { x: safe.x, y: safe.y, moved: true };
    }
  }

  let nx = curX;
  let ny = curY;
  let xBlocked = false;
  let yBlocked = false;

  if (dx !== 0) {
    if (isPositionWalkable(curX + dx, curY, map)) {
      nx = curX + dx;
    } else if (isPositionWalkable(curX + dx * 0.5, curY, map)) {
      nx = curX + dx * 0.5;
    } else {
      xBlocked = true;
    }
  }
  if (dy !== 0) {
    if (isPositionWalkable(nx, curY + dy, map)) {
      ny = curY + dy;
    } else if (isPositionWalkable(nx, curY + dy * 0.5, map)) {
      ny = curY + dy * 0.5;
    } else {
      yBlocked = true;
    }
  }

  // Corner-assist glide (classic 2D RPG funneling): if one axis is blocked by a stair/bridge/prop corner
  // within a small 2..10px margin, smoothly nudge along the perpendicular axis toward the open opening
  // so characters never snag on stair/bridge corners!
  if (yBlocked && nx === curX) {
    const nudgeMag = Math.min(Math.abs(dy) * 0.85, 2.2);
    for (const off of [2, 4, 6, 8, 10]) {
      const leftOpen = isPositionWalkable(curX - off, curY + dy, map);
      const rightOpen = isPositionWalkable(curX + off, curY + dy, map);
      if (leftOpen !== rightOpen) {
        const dir = leftOpen ? -1 : 1;
        if (isPositionWalkable(curX + dir * nudgeMag, curY, map)) {
          nx = curX + dir * nudgeMag;
          if (isPositionWalkable(nx, curY + dy * 0.5, map)) {
            ny = curY + dy * 0.5;
          }
        }
        break;
      }
    }
  } else if (xBlocked && ny === curY) {
    const nudgeMag = Math.min(Math.abs(dx) * 0.85, 2.2);
    for (const off of [2, 4, 6, 8, 10]) {
      const upOpen = isPositionWalkable(curX + dx, curY - off, map);
      const downOpen = isPositionWalkable(curX + dx, curY + off, map);
      if (upOpen !== downOpen) {
        const dir = upOpen ? -1 : 1;
        if (isPositionWalkable(curX, curY + dir * nudgeMag, map)) {
          ny = curY + dir * nudgeMag;
          if (isPositionWalkable(curX + dx * 0.5, ny, map)) {
            nx = curX + dx * 0.5;
          }
        }
        break;
      }
    }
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
      { x: 14, y: 224, w: 32, h: 18 }, // Left hay bales
      { x: 44, y: 148, w: 134, h: 98 }, // Red barn
      { x: 174, y: 226, w: 22, h: 20 }, // Watering trough (seals 18px narrow gap between barn & crop bed)
      { x: 196, y: 204, w: 252, h: 68 }, // Raised tilled crop bed
      { x: 478, y: 126, w: 64, h: 120 }, // Windmill tower
      { x: 564, y: 236, w: 56, h: 18 }, // Farm bench
      { x: 493, y: 322, w: 10, h: 16 }, // Plan B archway left gatepost
      { x: 537, y: 322, w: 10, h: 16 }, // Plan B archway right gatepost (34px open center throat x=503..537)
    ],
  },
  yard: {
    bounds: { x: 10, y: 236, w: 620, h: 112 },
    blocked: [
      { x: 212, y: 152, w: 216, h: 96 }, // Cabin
      { x: 74, y: 206, w: 28, h: 26 }, // Left pine
      { x: 530, y: 214, w: 28, h: 26 }, // Right sakura/apple tree
      { x: 258, y: 248, w: 26, h: 25 }, // Left path bush (anchored to cabin)
      { x: 352, y: 248, w: 24, h: 25 }, // Right path bush (anchored to cabin)
      { x: 386, y: 242, w: 26, h: 30 }, // Red mailbox
      { x: 500, y: 250, w: 56, h: 18 }, // Yard park bench
    ],
  },
  station: {
    bounds: { x: 10, y: 254, w: 620, h: 94 },
    blocked: [
      // Railway tracks (top half) are impassable!
      { x: 0, y: 180, w: 640, h: 74 },
      // Vending machine + recycling bin margin
      { x: 390, y: 234, w: 68, h: 22 },
    ],
  },
  hotspring: {
    bounds: { x: 10, y: 204, w: 620, h: 144 },
    blocked: [
      // Left & right hillside/trees above the lower stone walkway (keeps the onsen pool interior 100% walkable!)
      { x: 0, y: 182, w: 98, h: 54 },
      { x: 344, y: 182, w: 296, h: 54 },
      { x: 96, y: 182, w: 250, h: 24 }, // Bamboo back fence behind pool
      { x: 416, y: 262, w: 56, h: 14 }, // Onsen rest bench (shifted +6px down for 26px top corridor)
    ],
    walkableOverrides: [
      // Steaming Sakura Onsen pool interior (walkable — triggers auto-undress / wading ripples!)
      { x: 104, y: 210, w: 234, h: 74 },
      // Right wooden hinoki step deck beside pool
      { x: 336, y: 238, w: 64, h: 56 },
    ],
  },
  market: {
    bounds: { x: 10, y: 240, w: 620, h: 108 },
    blocked: [
      { x: 36, y: 112, w: 560, h: 128 }, // Upper market stalls
      { x: 74, y: 236, w: 122, h: 9 }, // Ramen counter stools
      { x: 452, y: 236, w: 96, h: 8 }, // Arcade bar stools
      { x: 342, y: 280, w: 72, h: 30 }, // Wishing fountain basin
      { x: 582, y: 240, w: 14, h: 64 }, // 404 Zoo archway left gatepost
      { x: 624, y: 240, w: 16, h: 64 }, // 404 Zoo archway right gatepost (28px portal throat open)
      { x: 457, y: 322, w: 11, h: 16 }, // Plan B archway left gatepost
      { x: 504, y: 322, w: 11, h: 16 }, // Plan B archway right gatepost (36px open center throat x=468..504)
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
      { x: 196, y: 204, w: 30, h: 10 }, // Desk chair legs (y=204..214)
      { x: 516, y: 210, w: 30, h: 38 }, // Bedside nightstand (x=516..546, y=210..248)
      { x: 544, y: 190, w: 92, h: 78 }, // Bed (x=544..636, y=190..268)
      { x: 32, y: 256, w: 72, h: 66 }, // Vinyl turntable cabinet (x=32..104, y=256..322)
      { x: 440, y: 278, w: 50, h: 36 }, // Mystery treasure chest (x=440..490, y=278..314)
    ],
  },
  loft: {
    bounds: { x: 44, y: 210, w: 552, h: 132 },
    blocked: [
      { x: 124, y: 252, w: 58, h: 36 }, // Left lounge floor cushions & magazine
      { x: 456, y: 254, w: 56, h: 36 }, // Right stargazing floor cushions & atlas
    ],
  },
  sunroom: {
    bounds: { x: 44, y: 210, w: 552, h: 132 },
    blocked: [
      { x: 292, y: 210, w: 94, h: 50 }, // Central telescope tripod + brass orrery column
      { x: 504, y: 210, w: 100, h: 48 }, // Star-map tea desk + winged velvet armchair
      { x: 44, y: 302, w: 118, h: 40 }, // Bottom-left velvet bench + guestbook lectern
      { x: 484, y: 302, w: 112, h: 40 }, // Bottom-right floor cushions + brass eyepiece trunk
    ],
  },
};

/**
 * Pet-specific Hot Spring collision map: omits the pool `walkableOverrides` and
 * blocks the thermal pool basin so companion pets remain dry on the hinoki deck
 * or surrounding stone paths instead of walking/sitting on the water.
 */
export const HOTSPRING_PET_COLLISION: ZoneCollisionMap = {
  bounds: { ...OUTDOOR_COLLISIONS.hotspring.bounds },
  blocked: [
    ...OUTDOOR_COLLISIONS.hotspring.blocked,
    { x: 100, y: 204, w: 242, h: 84 },
  ],
};

/**
 * Pet-specific Hot Spring collision map when `sakura_gazebo` has been built:
 * keeps the companion pet dry (blocking the thermal pool basin) AND prevents
 * walking through the solid raised Sakura Onsen Tea Gazebo deck.
 */
export const HOTSPRING_PET_WITH_GAZEBO_COLLISION: ZoneCollisionMap = {
  bounds: { ...HOTSPRING_PET_COLLISION.bounds },
  blocked: [
    ...HOTSPRING_PET_COLLISION.blocked,
    { x: 498, y: 236, w: 104, h: 38 },
  ],
};

export type OutdoorZoneId = keyof typeof OUTDOOR_COLLISIONS;

/**
 * Resolves the outdoor companion pet collision map for a zone, merging dynamic
 * built-landmark blockers (such as Hot Spring's `sakura_gazebo`) while keeping
 * the thermal pool basin impassable for pets.
 */
export function getOutdoorPetCollision(
  zone: OutdoorZoneId,
  builtProjects: readonly string[] = []
): ZoneCollisionMap {
  if (zone === 'hotspring') {
    return builtProjects.includes('sakura_gazebo')
      ? HOTSPRING_PET_WITH_GAZEBO_COLLISION
      : HOTSPRING_PET_COLLISION;
  }
  if (zone === 'yard') {
    const hasFountain = builtProjects.includes('golden_fountain');
    const hasMonument = builtProjects.includes('furry_golden_monument');
    if (hasFountain || hasMonument) {
      const extra: RectBox[] = [];
      if (hasFountain) extra.push({ x: 96, y: 260, w: 52, h: 20 });
      if (hasMonument) extra.push({ x: 548, y: 262, w: 28, h: 18 });
      return {
        bounds: { ...OUTDOOR_COLLISIONS.yard.bounds },
        blocked: [...OUTDOOR_COLLISIONS.yard.blocked, ...extra],
      };
    }
  }
  return Object.prototype.hasOwnProperty.call(OUTDOOR_COLLISIONS, zone)
    ? OUTDOOR_COLLISIONS[zone]
    : OUTDOOR_COLLISIONS.yard;
}

/**
 * Returns true when a character's foot position `(x, y)` in 640×360 logical world space
 * is inside the steaming Sakura Onsen thermal pool water interior (auto-undress / wading zone).
 */
export function isInsideOnsenPool(x: number, y: number): boolean {
  const nx = (x - 220) / 118;
  const ny = (y - 246) / 38;
  return nx * nx + ny * ny <= 1;
}
