import {
  computeWalkPath,
  findNearestWalkable,
  hasLineOfSight,
  isPositionWalkable,
  moveWithCollision,
  type ZoneCollisionMap,
  type WalkPoint,
} from './collision';

export type CompanionFacing = 'left' | 'right';
export type CompanionPetState = 'idle' | 'walking' | 'happy' | 'sleeping';

export interface CompanionPetActor {
  x: number;
  y: number;
  facing: CompanionFacing;
  state: CompanionPetState;
}

export interface CompanionLeaderState {
  x: number;
  y: number;
  facing: CompanionFacing;
  moving: boolean;
  /** Approximate leader walk speed in world px/sec (defaults to 84) */
  speed?: number;
}

export interface CompanionFollowMemory {
  following: boolean;
  side: -1 | 1;
  curSpeed: number;
  path: WalkPoint[];
  repathAtMs: number;
}

export interface CompanionFollowOptions {
  /** Horizontal trailing offset behind leader (default 26) */
  offsetX?: number;
  /** Vertical offset relative to leader (default 4) */
  offsetY?: number;
  yMin?: number;
  yMax?: number;
  /** Maximum catch-up speed in world px/sec (default 106) */
  maxSpeed?: number;
  /** Delta time in seconds (clamped internally to [0, 0.05]) */
  dtSec: number;
  /** Current monotonic or epoch timestamp in ms */
  nowMs: number;
  /** Resting state when settled near leader (default 'idle') */
  idleState?: 'idle' | 'happy';
  /** Enable throttled A* obstacle navigation (default true) */
  usePathfinding?: boolean;
  /** A* grid step (default 10) */
  gridStep?: number;
  /** Fallback walkable anchor if leader and goal are both unwalkable */
  fallback?: { x: number; y: number };
}

export function createCompanionFollowMemory(initialSide: -1 | 1 = -1): CompanionFollowMemory {
  return {
    following: false,
    side: initialSide,
    curSpeed: 0,
    path: [],
    repathAtMs: 0,
  };
}

/**
 * Shared Schmitt-trigger hysteresis + proportional speed-matching + throttled A*
 * follower controller for companion pets across all indoor & outdoor scenes.
 * Eliminates walk/idle chattering, facing jitter on leader idle turns, and
 * frame-rate-dependent stepping.
 */
export function stepCompanionPetFollow(
  pet: CompanionPetActor,
  leader: CompanionLeaderState,
  colMap: ZoneCollisionMap,
  mem: CompanionFollowMemory,
  opts: CompanionFollowOptions
): void {
  if (!Number.isFinite(opts.dtSec) || opts.dtSec <= 0) return;
  if (!Number.isFinite(leader.x) || !Number.isFinite(leader.y)) {
    mem.curSpeed = 0;
    mem.following = false;
    mem.path.length = 0;
    pet.state = opts.idleState ?? 'idle';
    return;
  }
  if (!Number.isFinite(mem.curSpeed) || mem.curSpeed < 0) {
    mem.curSpeed = 0;
  }
  if (!Number.isFinite(mem.repathAtMs)) {
    mem.repathAtMs = 0;
  }
  const dt = Math.min(0.05, opts.dtSec);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : 0;
  if (mem.repathAtMs > nowMs + 1000) mem.repathAtMs = 0;

  const offsetX = Number.isFinite(opts.offsetX) ? opts.offsetX! : 26;
  const offsetY = Number.isFinite(opts.offsetY) ? opts.offsetY! : 4;
  const maxSpeed = Number.isFinite(opts.maxSpeed) && opts.maxSpeed! > 0 ? opts.maxSpeed! : 106;
  const leaderSpeed = Number.isFinite(leader.speed) && leader.speed! >= 0 ? leader.speed! : 84;
  const idleState = opts.idleState ?? 'idle';
  const usePathfinding = opts.usePathfinding ?? true;
  const gridStep =
    typeof opts.gridStep === 'number' && Number.isFinite(opts.gridStep) && opts.gridStep > 0
      ? opts.gridStep
      : 10;

  // 1. Keep pet out of unwalkable geometry if pushed by zone transitions or props
  if (!Number.isFinite(pet.x) || !Number.isFinite(pet.y) || !isPositionWalkable(pet.x, pet.y, colMap)) {
    const escaped =
      findNearestWalkable(pet.x, pet.y, colMap, 120) ??
      findNearestWalkable(leader.x, leader.y, colMap, 120) ??
      opts.fallback;
    if (escaped && Number.isFinite(escaped.x) && Number.isFinite(escaped.y)) {
      pet.x = escaped.x;
      pet.y = escaped.y;
    } else if (!Number.isFinite(pet.x) || !Number.isFinite(pet.y)) {
      mem.curSpeed = 0;
      mem.following = false;
      pet.state = idleState;
      return;
    }
  }

  // 2. Lock trailing side while leader is standing still so turning in place
  // never causes the pet's target anchor to jump 50+ px across the player.
  if (leader.moving) {
    mem.side = leader.facing === 'right' ? -1 : 1;
  }

  const rawGoalX = leader.x + mem.side * offsetX;
  let rawGoalY = leader.y + offsetY;
  if (typeof opts.yMin === 'number' && Number.isFinite(opts.yMin)) rawGoalY = Math.max(opts.yMin, rawGoalY);
  if (typeof opts.yMax === 'number' && Number.isFinite(opts.yMax)) rawGoalY = Math.min(opts.yMax, rawGoalY);

  const goal = isPositionWalkable(rawGoalX, rawGoalY, colMap)
    ? { x: rawGoalX, y: rawGoalY }
    : findNearestWalkable(rawGoalX, rawGoalY, colMap, 72) ??
      findNearestWalkable(leader.x, leader.y, colMap, 96) ??
      opts.fallback ?? { x: pet.x, y: pet.y };

  const goalDx = goal.x - pet.x;
  const goalDy = goal.y - pet.y;
  const goalDist = Math.hypot(goalDx, goalDy);
  const leaderDist = Math.hypot(leader.x - pet.x, leader.y - pet.y);

  // 3. Schmitt-trigger hysteresis: generous start band, tight calm stop band
  const startThreshold = 14;
  const stopThreshold = 5.5;
  const maxTetherDist = offsetX + 14;
  const settledTetherDist = offsetX + 8;

  if (!mem.following) {
    if (goalDist > startThreshold || leaderDist > maxTetherDist) {
      mem.following = true;
    }
  } else if (!leader.moving && goalDist <= stopThreshold && leaderDist <= settledTetherDist) {
    mem.following = false;
    mem.path.length = 0;
    mem.curSpeed = 0;
  }

  if (!mem.following) {
    mem.curSpeed = 0;
    pet.state = idleState;
    return;
  }

  // 4. Maintain throttled A* waypoint queue when pathfinding is enabled
  if (usePathfinding) {
    let hadInvalidWaypoint = false;
    if (mem.path.length > 0) {
      const cleanPath: WalkPoint[] = [];
      for (let i = 0; i < mem.path.length; i++) {
        const wp = mem.path[i];
        if (wp && Number.isFinite(wp.x) && Number.isFinite(wp.y)) {
          cleanPath.push(wp);
        } else {
          hadInvalidWaypoint = true;
        }
      }
      if (hadInvalidWaypoint) {
        mem.path = cleanPath;
      }
    }

    if (mem.path.length > 0) {
      const tail = mem.path[mem.path.length - 1]!;
      const tailInvalid = !Number.isFinite(tail.x) || !Number.isFinite(tail.y);
      if (
        tailInvalid ||
        hadInvalidWaypoint ||
        (Math.hypot(tail.x - goal.x, tail.y - goal.y) > 26 && nowMs >= mem.repathAtMs)
      ) {
        mem.path = hasLineOfSight(pet.x, pet.y, goal.x, goal.y, colMap, 4)
          ? []
          : computeWalkPath(pet.x, pet.y, goal.x, goal.y, colMap, gridStep);
        mem.repathAtMs = nowMs + 260;
      }
    } else if (
      goalDist > 12 &&
      (hadInvalidWaypoint || nowMs >= mem.repathAtMs) &&
      !hasLineOfSight(pet.x, pet.y, goal.x, goal.y, colMap, 4)
    ) {
      mem.path = computeWalkPath(pet.x, pet.y, goal.x, goal.y, colMap, gridStep);
      mem.repathAtMs = nowMs + 260;
    }

    while (mem.path.length > 0) {
      const head = mem.path[0];
      if (!head || !Number.isFinite(head.x) || !Number.isFinite(head.y)) {
        mem.path.shift();
        continue;
      }
      if (Math.hypot(head.x - pet.x, head.y - pet.y) < 5) {
        mem.path.shift();
      } else {
        break;
      }
    }
  } else {
    mem.path.length = 0;
  }

  const activeTarget = mem.path.length > 0 ? mem.path[0]! : goal;
  const dx = activeTarget.x - pet.x;
  const dy = activeTarget.y - pet.y;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist <= 0.5) {
    if (!leader.moving && goalDist <= stopThreshold) {
      mem.following = false;
      mem.curSpeed = 0;
      pet.state = idleState;
    }
    return;
  }

  // 5. Proportional speed matching prevents overshoot & brake-chattering
  const targetSpeed = leader.moving
    ? Math.max(leaderSpeed * 0.55, Math.min(maxSpeed, leaderSpeed + (goalDist - 8) * 1.45))
    : Math.max(24, Math.min(maxSpeed, goalDist * 3.2));

  const accelAlpha = Math.min(1, dt * 10);
  mem.curSpeed = mem.curSpeed <= 0 ? targetSpeed : mem.curSpeed + (targetSpeed - mem.curSpeed) * accelAlpha;

  const stepLen = Math.min(dist, mem.curSpeed * dt);
  const prevX = pet.x;
  let moved = moveWithCollision(pet.x, pet.y, (dx / dist) * stepLen, (dy / dist) * stepLen, colMap);

  // Throttled A* recovery if blocked directly or stalling with Zeno micro-steps
  if (
    (!moved.moved || Math.hypot(moved.x - pet.x, moved.y - pet.y) < stepLen * 0.2) &&
    usePathfinding &&
    goalDist > 12 &&
    nowMs >= mem.repathAtMs
  ) {
    mem.path = computeWalkPath(pet.x, pet.y, goal.x, goal.y, colMap, gridStep).filter(
      (wp) => wp && Number.isFinite(wp.x) && Number.isFinite(wp.y)
    );
    mem.repathAtMs = nowMs + 260;
    if (mem.path.length > 0) {
      const wdx = mem.path[0]!.x - pet.x;
      const wdy = mem.path[0]!.y - pet.y;
      const wdist = Math.hypot(wdx, wdy) || 1;
      moved = moveWithCollision(
        pet.x,
        pet.y,
        (wdx / wdist) * Math.min(wdist, stepLen),
        (wdy / wdist) * Math.min(wdist, stepLen),
        colMap
      );
    }
  }

  pet.x = moved.x;
  pet.y = moved.y;

  // 6. Facing deadzone: avoid sub-pixel left/right flip-flopping
  const movedDx = pet.x - prevX;
  if (Math.abs(dx) > 4.2 && Math.abs(movedDx) > 0.12) {
    pet.facing = movedDx < 0 ? 'left' : 'right';
  } else if (leader.moving && goalDist <= 18) {
    pet.facing = leader.facing;
  }

  if (moved.moved) {
    pet.state = 'walking';
  } else if (!leader.moving && goalDist <= 14) {
    mem.following = false;
    mem.curSpeed = 0;
    pet.state = idleState;
  } else {
    pet.state = idleState;
  }
}
