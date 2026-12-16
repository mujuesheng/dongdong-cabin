import { earshotAudio } from './earshotAudio';
import {
  resolveBossAIScript,
  type BiomeBossAIScript,
  type BossMoveSpec,
} from './dungeonBossCatalog24';
import type { ActiveEnemy, EnemyKind, EnemyProjectile } from './dungeonEnemies';
import type { RoguelikeRoomDef } from './roguelikeDungeon';

// ============================================================================
// 《东东的小屋》 Calamity-Grade Boss Combat Runtime, Hazards & Shield Engine
// ============================================================================
// Strictly pure integer pixel rendering (ZERO `ctx.shadowBlur`!).
// Every lethal arena hazard (DoG Laser Grid, Sweeping Gigabeam, Yharon Pillars,
// Void Teleport Rift) renders a crisp, fair telegraph before snapping active,
// and respects player dash i-frames for thrilling high-skill dodging.
// ============================================================================

export type BossArenaHazard =
  | {
      kind: 'laser_line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'sweep_beam';
      ox: number;
      oy: number;
      startAngle: number;
      endAngle: number;
      length: number;
      width: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      followBossId?: string;
      firedSfx?: boolean;
    }
  | {
      kind: 'pillar';
      x: number;
      floorY: number;
      width: number;
      height: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'rift_circle';
      x: number;
      y: number;
      radius: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'dash_rail';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
    };

export interface BossRuntimeState {
  phase: 1 | 2 | 3;
  combatBadge: string;
  cycleIdx: number;
  subStep: number;
  subTimerMs: number;
  phaseTransitionMs: number;
  activeMove: BossMoveSpec | null;
  moveStage: 'reposition' | 'windup' | 'active' | 'recover' | 'stagger';
  dashVx: number;
  dashVy: number;
  blinkTargetX: number;
  blinkTargetY: number;
  ringRotOffset: number;
  shieldHp: number;
  shieldMaxHp: number;
  shieldCores: number;
  shieldOrbitRad: number;
  staggerMs: number;
  shieldUsedInP2: boolean;
  shieldUsedInP3: boolean;
  desperationWaves: number;
  closeCampMs: number;
  antiCampCdMs: number;
  strafeDir: -1 | 1;
  castMoveTimerMs: number;
  /** Anti-Kite Remote Punish State (detects long-range kiting -> pre-blink warn -> blink -> post-blink warn -> 3-hit combo!) */
  farKiteMs: number;
  antiKiteCdMs: number;
  antiKiteStage: 0 | 1 | 2 | 3 | 4 | 5;
  antiKiteTimerMs: number;
  antiKiteTargetX: number;
  antiKiteTargetY: number;
  antiKiteDashVx: number;
  antiKiteDashVy: number;
}

export interface CalamityBossUpdateCtx {
  en: ActiveEnemy;
  room: RoguelikeRoomDef;
  px: number;
  py: number;
  dt: number;
  step: number;
  now: number;
  cutscenePlaying: boolean;
  hazards: BossArenaHazard[];
  activeNonBossCount: number;
  spawnProjectile: (p: EnemyProjectile) => void;
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void;
  spawnAfterimage: (x: number, y: number, color: string) => void;
  addCameraShake: (power: number, ms: number) => void;
  playDash: () => void;
  playSlash: () => void;
  playHit: () => void;
  summonEscort?: (kind: EnemyKind, x: number, y: number) => void;
}

function clampArenaX(room: RoguelikeRoomDef, x: number): number {
  const lo = 36;
  const hi = Math.max(lo + 160, room.width - 36);
  return Math.max(lo, Math.min(hi, x));
}

function clampArenaY(en: ActiveEnemy, room: RoguelikeRoomDef, y: number): number {
  const minY = Math.max(54, Math.min(en.homeFloorY - 120, 62));
  const maxY = Math.min(room.height - 32, en.homeFloorY);
  return Math.max(minY, Math.min(maxY, y));
}

export function ensureBossRuntime(en: ActiveEnemy): {
  rt: BossRuntimeState;
  script: BiomeBossAIScript;
} {
  const script = resolveBossAIScript(en.biomeBoss?.id, en.bossVariant);
  if (!en.bossRuntime) {
    en.bossRuntime = {
      phase: 1,
      combatBadge: script.combatBadge,
      cycleIdx: 0,
      subStep: 0,
      subTimerMs: 420,
      phaseTransitionMs: 0,
      activeMove: null,
      moveStage: 'reposition',
      dashVx: 0,
      dashVy: 0,
      blinkTargetX: en.x,
      blinkTargetY: en.y,
      ringRotOffset: 0,
      shieldHp: 0,
      shieldMaxHp: 0,
      shieldCores: 0,
      shieldOrbitRad: 0,
      staggerMs: 0,
      shieldUsedInP2: false,
      shieldUsedInP3: false,
      desperationWaves: 0,
      closeCampMs: 0,
      antiCampCdMs: 1200,
      strafeDir: 1,
      castMoveTimerMs: 0,
      farKiteMs: 0,
      antiKiteCdMs: 2200,
      antiKiteStage: 0,
      antiKiteTimerMs: 0,
      antiKiteTargetX: en.x,
      antiKiteTargetY: en.y,
      antiKiteDashVx: 0,
      antiKiteDashVy: 0,
    };
  }
  return { rt: en.bossRuntime, script };
}

/**
 * Applies incoming player damage against Boss Orbiting Shield Cores & Stagger Vulnerability.
 * Returns adjusted HP damage + whether the shield just shattered!
 */
export function resolveBossIncomingDamage(
  en: ActiveEnemy,
  dmg: number
): { hpDmg: number; shieldHit: boolean; shieldShattered: boolean; staggerBonus: boolean } {
  const rt = en.bossRuntime;
  if (!rt) {
    return { hpDmg: dmg, shieldHit: false, shieldShattered: false, staggerBonus: false };
  }
  if (rt.staggerMs > 0) {
    // 1.6x Calamity punish window!
    return {
      hpDmg: Math.round(dmg * 1.6 * 10) / 10,
      shieldHit: false,
      shieldShattered: false,
      staggerBonus: true,
    };
  }
  if (rt.shieldHp > 0) {
    rt.shieldHp = Math.max(0, rt.shieldHp - dmg);
    const ratio = rt.shieldMaxHp > 0 ? rt.shieldHp / rt.shieldMaxHp : 0;
    const baseCores = Math.max(1, rt.shieldCores);
    rt.shieldCores = rt.shieldHp <= 0 ? 0 : Math.max(1, Math.ceil(ratio * baseCores));
    if (rt.shieldHp <= 0) {
      rt.staggerMs = 1250;
      rt.moveStage = 'stagger';
      rt.subTimerMs = 1250;
      rt.activeMove = null;
      en.aiState = 'recover';
      earshotAudio.play('boss_shield_break', 1.0);
      return {
        hpDmg: Math.max(0.5, Math.round(dmg * 0.6 * 10) / 10),
        shieldHit: true,
        shieldShattered: true,
        staggerBonus: false,
      };
    }
    return {
      hpDmg: Math.max(0.4, Math.round(dmg * 0.45 * 10) / 10),
      shieldHit: true,
      shieldShattered: false,
      staggerBonus: false,
    };
  }
  return { hpDmg: dmg, shieldHit: false, shieldShattered: false, staggerBonus: false };
}

/**
 * Advances one tick of the Calamity 24-Boss Independent AI State Machine.
 */
export function updateCalamityBossAI(ctx: CalamityBossUpdateCtx): void {
  const {
    en,
    room,
    px,
    py,
    dt,
    step,
    cutscenePlaying,
    hazards,
    activeNonBossCount,
    spawnProjectile,
    spawnRing,
    spawnAfterimage,
    addCameraShake,
    playDash,
    playSlash,
    playHit,
    summonEscort,
  } = ctx;

  const { rt, script } = ensureBossRuntime(en);
  // Unlock full-room arena boundaries so Bosses NEVER get trapped in a narrow box!
  en.patrolMin = 36;
  en.patrolMax = Math.max(240, room.width - 36);

  const bossCol = en.biomeBoss?.projectileColor ?? en.biomeBoss?.accentColor ?? '#f43f5e';
  const accentCol = en.biomeBoss?.accentColor ?? '#facc15';
  const targetY = py - 15;
  const dx = px - en.x;
  const dy = targetY - (en.y - 26);

  // Rotate orbiting shield cores smoothly
  if (rt.shieldHp > 0) {
    rt.shieldOrbitRad = (rt.shieldOrbitRad + dt * 0.0044) % (Math.PI * 2);
  }
  if (rt.antiCampCdMs > 0) {
    rt.antiCampCdMs = Math.max(0, rt.antiCampCdMs - dt);
  }
  if (rt.antiKiteCdMs > 0) {
    rt.antiKiteCdMs = Math.max(0, rt.antiKiteCdMs - dt);
  }
  if (rt.castMoveTimerMs > 0) {
    rt.castMoveTimerMs = Math.max(0, rt.castMoveTimerMs - dt);
  }

  // Advance timers
  const tempo = script.tempoMult * (rt.phase === 3 ? 1.32 : rt.phase === 2 ? 1.18 : 1.04);
  const scaledDt = dt * tempo;

  // Check Phase Transitions (P1 -> P2 at 55%, P2 -> P3 Desperation at 25%)
  const hpRatio = en.hp / Math.max(1, en.maxHp);
  const desiredPhase: 1 | 2 | 3 = hpRatio <= 0.25 ? 3 : hpRatio <= 0.55 ? 2 : 1;
  if (desiredPhase > rt.phase && !cutscenePlaying) {
    rt.phase = desiredPhase;
    rt.cycleIdx = 0;
    rt.activeMove = null;
    rt.moveStage = 'reposition';
    rt.phaseTransitionMs = 520;
    rt.subTimerMs = 520;
    rt.closeCampMs = 0;
    rt.farKiteMs = 0;
    rt.antiKiteStage = 0;
    rt.antiKiteTimerMs = 0;
    en.aiState = 'telegraph';
    en.vx = 0;
    en.vy = 0;
    earshotAudio.play('boss_roar', 1.0);
    addCameraShake(desiredPhase === 3 ? 13 : 9.5, 420);
    spawnRing(en.x, en.y - 28, desiredPhase === 3 ? 128 : 92, desiredPhase === 3 ? '#f43f5e' : accentCol, 420);
    spawnRing(en.x, en.y - 28, 64, '#ffffff', 320);

    // Phase-transition full-screen radial push-back burst!
    const ringCount = desiredPhase === 3 ? 20 : 14;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      spawnProjectile({
        x: en.x,
        y: en.y - 28,
        vx: Math.cos(a) * 4.4,
        vy: Math.sin(a) * 4.4,
        life: 4400,
        color: i % 2 === 0 ? bossCol : accentCol,
        kind: 'orb',
        radius: 6,
      });
    }
    return;
  }

  // Phase transition roar glide
  if (rt.phaseTransitionMs > 0) {
    rt.phaseTransitionMs = Math.max(0, rt.phaseTransitionMs - dt);
    en.facing = dx < 0 ? -1 : 1;
    // Reposition swiftly away from player to create dramatic phase spacing!
    const escapeX = px < room.width * 0.5 ? room.width * 0.76 : room.width * 0.24;
    en.x = clampArenaX(room, en.x + (escapeX - en.x) * Math.min(1, dt * 0.011));
    const midY = clampArenaY(en, room, en.homeFloorY - Math.max(48, script.hoverHeight));
    en.y += (midY - en.y) * Math.min(1, dt * 0.01);
    return;
  }

  // Shield-Break Stagger Vulnerable Window (1.25s crisp 1.6x damage window!)
  if (rt.staggerMs > 0) {
    rt.staggerMs = Math.max(0, rt.staggerMs - dt);
    en.aiState = 'recover';
    en.vx *= Math.pow(0.84, step);
    en.x = clampArenaX(room, en.x + en.vx * step);
    if (en.y < en.homeFloorY) {
      en.y = Math.min(en.homeFloorY, en.y + 5.2 * step);
    }
    en.grounded = en.y >= en.homeFloorY;
    if (rt.staggerMs <= 0) {
      rt.moveStage = 'reposition';
      rt.subTimerMs = 120;
    }
    return;
  }

  if (cutscenePlaying) {
    en.facing = dx < 0 ? -1 : 1;
    en.aiState = 'patrol';
    return;
  }

  // ---- ACTIVE ANTI-KITE BLINK PUNISH 3-HIT COMBO (Overrides normal cycle until finished!) ----
  if (rt.antiKiteStage > 0) {
    updateAntiKitePunishCombo(ctx, rt, bossCol, accentCol);
    return;
  }

  // Anti-Camp Reflex (Close-Range) & Anti-Kite Reflex (Long-Range)!
  const playerDist = Math.hypot(dx, dy);
  const inCommittedDashOrSlam =
    rt.activeMove !== null &&
    rt.moveStage === 'active' &&
    (rt.activeMove.kind === 'chain_dash' || rt.activeMove.kind === 'slam_quake');
  if (playerDist < 108 && !inCommittedDashOrSlam) {
    rt.closeCampMs += dt;
    rt.farKiteMs = Math.max(0, rt.farKiteMs - dt * 1.4);
    const campThreshold = rt.phase === 3 ? 600 : rt.phase === 2 ? 720 : 850;
    if (rt.closeCampMs >= campThreshold && rt.antiCampCdMs <= 0) {
      rt.closeCampMs = 0;
      rt.antiCampCdMs = rt.phase === 3 ? 1300 : rt.phase === 2 ? 1650 : 2050;
      rt.strafeDir = rt.strafeDir === 1 ? -1 : 1;
      triggerAntiCampEscape(ctx, rt, script, bossCol, accentCol);
    }
  } else if (playerDist > 265 && !inCommittedDashOrSlam) {
    rt.closeCampMs = Math.max(0, rt.closeCampMs - dt * 0.75);
    rt.farKiteMs += dt;
    const kiteThreshold = rt.phase === 3 ? 1100 : rt.phase === 2 ? 1350 : 1650;
    if (rt.farKiteMs >= kiteThreshold && rt.antiKiteCdMs <= 0) {
      startAntiKitePunishCombo(ctx, rt, bossCol, accentCol);
      return;
    }
  } else {
    rt.closeCampMs = Math.max(0, rt.closeCampMs - dt * 0.75);
    rt.farKiteMs = Math.max(0, rt.farKiteMs - dt * 0.65);
  }

  const cycle =
    rt.phase === 3
      ? script.p3DesperationCycle
      : rt.phase === 2
        ? script.p2Cycle
        : script.p1Cycle;

  // Idle Reposition / Picking Next Scripted Move (ALWAYS hyper-mobile, NEVER standing still!)
  if (rt.moveStage === 'reposition' || rt.moveStage === 'recover' || !rt.activeMove) {
    rt.subTimerMs -= scaledDt;
    en.facing = dx < 0 ? -1 : 1;
    en.aiState = rt.moveStage === 'recover' ? 'recover' : 'patrol';

    applyHyperMobility(ctx, rt, script, bossCol, 1.0);

    if (rt.subTimerMs <= 0) {
      // In P3, allow one fresh shield recharge every 2 full desperation loops instead of free idle stagger!
      if (rt.phase === 3 && rt.cycleIdx >= cycle.length) {
        rt.cycleIdx = 0;
        rt.desperationWaves += 1;
        if (script.shieldCoreCount > 0 && !rt.shieldUsedInP3 && rt.shieldHp <= 0) {
          rt.shieldUsedInP3 = true;
          rt.shieldCores = script.shieldCoreCount;
          rt.shieldMaxHp = Math.max(60, Math.round(en.maxHp * 0.13));
          rt.shieldHp = rt.shieldMaxHp;
          earshotAudio.play('boss_laser_charge', 0.95);
          spawnRing(en.x, en.y - 28, 86, '#38bdf8', 360);
        }
      }
      const nextSpec = cycle[rt.cycleIdx % cycle.length]!;
      rt.cycleIdx = (rt.cycleIdx + 1) % (rt.phase === 3 ? cycle.length + 1 : cycle.length);
      // Skip duplicate orbit_shield if shield is already active
      if (nextSpec.kind === 'orbit_shield' && rt.shieldHp > 0) {
        rt.subTimerMs = 45;
        return;
      }
      rt.activeMove = nextSpec;
      rt.subStep = 0;
      rt.moveStage = 'windup';
      rt.subTimerMs = Math.max(130, (nextSpec.telegraphMs ?? 320) / Math.sqrt(tempo));
      en.aiState = 'telegraph';
      beginMoveWindup(ctx, rt, script, nextSpec, bossCol, accentCol);
    }
    return;
  }

  // Execute Active Scripted Move
  const mv = rt.activeMove;
  rt.subTimerMs -= dt;

  // ---- 1. CHAIN DASH (Full-Arena Red-Rail Multi-Dash!) ----
  if (mv.kind === 'chain_dash') {
    const totalDashes = Math.max(3, (mv.count ?? 3) + (rt.phase >= 2 ? 1 : 0));
    if (rt.moveStage === 'windup') {
      en.aiState = 'telegraph';
      en.vx *= Math.pow(0.84, step);
      en.x = clampArenaX(room, en.x + en.vx * step);
      if (rt.subTimerMs <= 0) {
        rt.moveStage = 'active';
        en.aiState = 'attack';
        en.vx = rt.dashVx;
        en.vy = rt.dashVy;
        rt.subTimerMs = 560;
        playSlash();
        earshotAudio.play('dash_whoosh', 0.98);
      }
    } else if (rt.moveStage === 'active') {
      en.aiState = 'attack';
      en.x += en.vx * step;
      en.y = clampArenaY(en, room, en.y + en.vy * step);
      spawnAfterimage(en.x, en.y, bossCol);
      // Dense trailing fire/void embers on EVERY dash!
      if (Math.random() < (rt.phase >= 2 ? 0.34 : 0.18)) {
        spawnProjectile({
          x: en.x,
          y: en.y - 24,
          vx: -en.vx * 0.1 + (Math.random() - 0.5) * 1.6,
          vy: (Math.random() - 0.5) * 1.8,
          life: 2400,
          color: accentCol,
          kind: 'orb',
          radius: 4.5,
        });
      }
      const hitWall = en.x <= 38 || en.x >= room.width - 38;
      if (hitWall || rt.subTimerMs <= 0) {
        en.x = clampArenaX(room, en.x);
        en.vx = 0;
        en.vy = 0;
        rt.subStep += 1;
        if (rt.subStep < totalDashes) {
          rt.moveStage = 'windup';
          rt.subTimerMs = Math.max(135, (mv.telegraphMs ?? 240) * 0.78);
          setupDashRail(ctx, rt, mv, bossCol);
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- 2. TELEPORT AMBUSH (Cross-Map Void Rift -> Blink Slash + 5/7-Way Fan!) ----
  if (mv.kind === 'teleport_ambush') {
    const totalBlinks = Math.max(3, (mv.count ?? 3) + (rt.phase >= 2 ? 1 : 0));
    if (rt.moveStage === 'windup') {
      en.aiState = 'telegraph';
      if (rt.subTimerMs <= 0) {
        spawnRing(en.x, en.y - 26, 46, bossCol, 220);
        en.x = rt.blinkTargetX;
        en.y = rt.blinkTargetY;
        en.facing = px < en.x ? -1 : 1;
        en.aiState = 'attack';
        rt.moveStage = 'active';
        rt.subTimerMs = 175;
        playSlash();
        earshotAudio.play('portal_warp', 0.92);
        addCameraShake(6.0, 160);
        spawnRing(en.x, en.y - 26, 62, accentCol, 260);
        const spd = (mv.speed ?? 6.2) * 1.1;
        const baseA = Math.atan2(targetY - (en.y - 26), px - en.x);
        const dirs =
          rt.phase === 3
            ? [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54]
            : rt.phase === 2
              ? [-0.36, -0.18, 0, 0.18, 0.36]
              : [-0.26, 0, 0.26];
        for (const off of dirs) {
          spawnProjectile({
            x: en.x,
            y: en.y - 26,
            vx: Math.cos(baseA + off) * spd,
            vy: Math.sin(baseA + off) * spd,
            life: 4200,
            color: off === 0 ? '#ffffff' : bossCol,
            kind: 'bolt',
            radius: 5.5,
          });
        }
      }
    } else if (rt.moveStage === 'active') {
      if (rt.subTimerMs <= 0) {
        rt.subStep += 1;
        if (rt.subStep < totalBlinks) {
          rt.moveStage = 'windup';
          rt.subTimerMs = Math.max(210, (mv.telegraphMs ?? 380) * 0.8);
          setupBlinkRift(ctx, rt, mv, bossCol);
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- 3. SLAM QUAKE (Full-Arena High-Arc Multi-Hop Slams + Screen-Wide Shockwaves!) ----
  if (mv.kind === 'slam_quake') {
    const totalHops = Math.max(3, (mv.count ?? 3));
    if (rt.moveStage === 'windup') {
      en.aiState = 'jump';
      en.grounded = false;
      en.vy = -11.4;
      en.vx = Math.max(-9.4, Math.min(9.4, dx / 28));
      rt.moveStage = 'active';
      rt.subTimerMs = 1350;
      playDash();
    } else if (rt.moveStage === 'active') {
      en.vy += 0.44 * step;
      en.x = clampArenaX(room, en.x + en.vx * step);
      en.y += en.vy * step;
      spawnAfterimage(en.x, en.y, bossCol);
      if (en.y >= en.homeFloorY) {
        en.y = en.homeFloorY;
        en.vy = 0;
        en.vx = 0;
        en.grounded = true;
        addCameraShake(9.5, 240);
        playHit();
        earshotAudio.play('quake_slam', 0.98);
        spawnRing(en.x, en.homeFloorY - 2, 82, bossCol, 320);
        const wSpd = (mv.speed ?? 6.0) * (rt.phase >= 2 ? 1.2 : 1.05);
        for (const dir of [-1, 1] as const) {
          // Screen-wide tall shockwave!
          spawnProjectile({
            x: en.x + dir * 18,
            y: en.homeFloorY - 12,
            vx: dir * wSpd,
            vy: 0,
            life: 4600,
            color: bossCol,
            kind: 'wave',
            radius: 12,
          });
          // Twin arcing debris/flame bombs covering mid & far range!
          const bombCount = rt.phase >= 2 ? 2 : 1;
          for (let b = 0; b < bombCount; b++) {
            spawnProjectile({
              x: en.x + dir * 10,
              y: en.homeFloorY - 28,
              vx: dir * (wSpd * (0.65 + b * 0.48)),
              vy: -5.8 - b * 1.4,
              life: 3200,
              color: accentCol,
              kind: 'bomb',
              gravity: 0.16,
              radius: 5.5,
              splitOnExpire: rt.phase === 3,
              splitCount: 4,
            });
          }
        }
        rt.subStep += 1;
        if (rt.subStep < totalHops) {
          rt.moveStage = 'windup';
          rt.subTimerMs = 80;
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- CONTINUOUS CAST-TIME MOBILITY FOR ALL RANGED / HAZARD MOVES ----
  // Boss NEVER stands still while firing laser grids, curtains, rings, meteors, or beams!
  applyHyperMobility(ctx, rt, script, bossCol, mv.kind === 'sweep_beam' ? 0.65 : 1.05);

  // ---- 4. LASER GRID (Full-Room DoG Multi-Wave Laser Webs + Cross-Map Blink!) ----
  if (mv.kind === 'laser_grid') {
    const waves = mv.count ?? 1;
    if (rt.subTimerMs <= 0) {
      rt.subStep += 1;
      if (rt.subStep < waves) {
        if (script.movementMode === 'blink_assassin') {
          quickRelocateAcrossArena(ctx, rt, bossCol);
        }
        rt.subTimerMs = Math.max(420, (mv.telegraphMs ?? 600) + 140);
        spawnLaserGridWave(ctx, rt, mv, bossCol, accentCol);
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 5. SWEEP BEAM (Full-Screen Diagonal Gigabeam!) ----
  if (mv.kind === 'sweep_beam') {
    const beams = mv.count ?? 1;
    if (rt.subTimerMs <= 0) {
      rt.subStep += 1;
      if (rt.subStep < beams) {
        quickRelocateAcrossArena(ctx, rt, bossCol);
        rt.subTimerMs = (mv.telegraphMs ?? 580) + 920;
        spawnSweepBeamWave(ctx, mv, bossCol, accentCol, rt.subStep);
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 6. RING BURST (Multi-Wave Screen-Wide Spiral Star Rings + Mid-Cast Reposition!) ----
  if (mv.kind === 'ring_burst') {
    const waves = mv.count ?? 2;
    if (rt.subTimerMs <= 0) {
      en.aiState = 'orbCast';
      fireRingBurstWave(ctx, rt, mv, bossCol, accentCol);
      rt.subStep += 1;
      if (rt.subStep < waves) {
        if (rt.subStep % 2 === 1 && script.movementMode === 'blink_assassin') {
          quickRelocateAcrossArena(ctx, rt, bossCol);
        }
        rt.subTimerMs = rt.phase === 3 ? 230 : 290;
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 7. CURTAIN WAVE (Full-Room SCal Bullet-Hell Curtains!) ----
  if (mv.kind === 'curtain_wave') {
    const waves = mv.count ?? 2;
    if (rt.subTimerMs <= 0) {
      en.aiState = 'orbCast';
      fireCurtainWave(ctx, rt, mv, bossCol, accentCol);
      rt.subStep += 1;
      if (rt.subStep < waves) {
        if (script.movementMode === 'blink_assassin' || rt.phase === 3) {
          quickRelocateAcrossArena(ctx, rt, bossCol);
        }
        rt.subTimerMs = rt.phase === 3 ? 360 : 450;
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 8. ALL OTHER TIMED CASTS ----
  if (rt.subTimerMs <= 0) {
    if (mv.kind === 'pillar_barrage') {
      spawnPillarBarrage(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'meteor_rain') {
      fireMeteorRain(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'boomerang_storm') {
      fireBoomerangStorm(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'orbit_shield') {
      const cores = Math.max(3, mv.count ?? script.shieldCoreCount ?? 3);
      rt.shieldCores = cores;
      rt.shieldMaxHp = Math.max(65, Math.round(en.maxHp * 0.14));
      rt.shieldHp = rt.shieldMaxHp;
      rt.shieldUsedInP2 = true;
      earshotAudio.play('boss_laser_charge', 0.95);
      spawnRing(en.x, en.y - 28, 80, '#38bdf8', 360);
    } else if (mv.kind === 'homing_swarm') {
      fireHomingSwarm(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'bouncing_chaos') {
      fireBouncingChaos(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'summon_escorts' && summonEscort) {
      const toSpawn = Math.min(mv.count ?? 2, Math.max(0, 3 - activeNonBossCount));
      for (let i = 0; i < toSpawn; i++) {
        const sx = clampArenaX(room, px + (i === 0 ? -190 : 190));
        summonEscort(script.escortKind, sx, en.homeFloorY);
        spawnRing(sx, en.homeFloorY - 18, 42, accentCol, 280);
      }
      earshotAudio.play('portal_warp', 0.85);
    }
    finishMove(rt, mv, tempo);
  }
}

function finishMove(rt: BossRuntimeState, mv: BossMoveSpec, tempo: number): void {
  rt.activeMove = null;
  rt.moveStage = 'recover';
  // Ultra-snappy Calamity recovery (no sluggish idle windows!)
  rt.subTimerMs = Math.max(85, Math.round(((mv.recoverMs ?? 260) * 0.45) / tempo));
}

/**
 * Continuous Hyper-Mobility Engine ("多动症" Boss Movement):
 * Keeps every boss archetype actively weaving, leaping, flanking, or pressuring
 * across the FULL arena during idle AND ranged/hazard casts!
 */
function applyHyperMobility(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  script: BiomeBossAIScript,
  bossCol: string,
  intensity: number
): void {
  const { en, room, px, py, dt, step, now, spawnAfterimage, playDash } = ctx;
  const dx = px - en.x;
  const phaseBoost = rt.phase === 3 ? 1.28 : rt.phase === 2 ? 1.15 : 1.0;
  const mult = intensity * phaseBoost;

  if (script.movementMode === 'hover_weaver' || script.movementMode === 'blink_assassin') {
    // High-speed wide figure-8 / flanking aerial swoop across the ENTIRE arena!
    const orbitFreq = script.movementMode === 'blink_assassin' ? 0.0042 : 0.0034;
    const targetSpanX = Math.min(room.width * 0.36, 260);
    const orbitX = px + Math.sin(now * orbitFreq * phaseBoost) * targetSpanX * rt.strafeDir;
    const desiredX = clampArenaX(room, orbitX);
    const hoverAmp = Math.min(82, Math.max(46, room.height * 0.16));
    const baseHover = Math.max(62, script.hoverHeight + 18);
    const desiredY = clampArenaY(
      en,
      room,
      en.homeFloorY - baseHover + Math.cos(now * orbitFreq * 1.45) * hoverAmp
    );
    const maxVx = (script.movementMode === 'blink_assassin' ? 6.8 : 5.8) * mult;
    const maxVy = 4.6 * mult;
    en.vx = Math.max(-maxVx, Math.min(maxVx, (desiredX - en.x) * 0.095));
    en.vy = Math.max(-maxVy, Math.min(maxVy, (desiredY - en.y) * 0.095));
    en.x = clampArenaX(room, en.x + en.vx * step);
    en.y = clampArenaY(en, room, en.y + en.vy * step);
    en.grounded = false;
    if (Math.hypot(en.vx, en.vy) > 4.6 && Math.random() < 0.28) {
      spawnAfterimage(en.x, en.y, bossCol);
    }
    return;
  }

  // Grounded Hunter & Juggernaut Tank: relentless sprinting + periodic vaulting hops across the map!
  const isJugg = script.movementMode === 'juggernaut_tank';
  if (!en.grounded || en.y < en.homeFloorY) {
    en.vy += 0.42 * step;
    en.x = clampArenaX(room, en.x + en.vx * step);
    en.y += en.vy * step;
    if (Math.abs(en.vx) > 4.5 && Math.random() < 0.3) {
      spawnAfterimage(en.x, en.y, bossCol);
    }
    if (en.y >= en.homeFloorY) {
      en.y = en.homeFloorY;
      en.vy = 0;
      en.grounded = true;
    }
    return;
  }

  const runSpd = (isJugg ? 3.5 : 4.8) * mult;
  // Actively flank/chase instead of stopping right next to the player
  if (Math.abs(dx) > 130) {
    en.vx = Math.sign(dx) * runSpd;
  } else if (Math.abs(dx) < 70) {
    en.vx = -Math.sign(dx || 1) * runSpd * 0.9;
  } else {
    en.vx = rt.strafeDir * runSpd * 0.85;
  }
  en.x = clampArenaX(room, en.x + en.vx * step);

  // Periodic hyper-active vault jump over or toward player so Boss is NEVER grounded-stationary!
  if (rt.castMoveTimerMs <= 0 && intensity >= 0.8) {
    rt.castMoveTimerMs = isJugg ? 1350 / phaseBoost : 980 / phaseBoost;
    rt.strafeDir = rt.strafeDir === 1 ? -1 : 1;
    en.grounded = false;
    en.vy = isJugg ? -9.2 : -10.2;
    const jumpDir = Math.abs(dx) < 110 ? -Math.sign(dx || 1) : Math.sign(dx || 1);
    en.vx = jumpDir * (isJugg ? 5.6 : 7.4) * phaseBoost;
    if (py < en.homeFloorY - 60) {
      en.vy -= 1.4;
    }
    playDash();
  }
}

/** Instant cross-arena flank blink used between multi-wave bullet/laser volleys */
function quickRelocateAcrossArena(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  bossCol: string
): void {
  const { en, room, px, spawnRing, spawnAfterimage } = ctx;
  spawnRing(en.x, en.y - 26, 42, bossCol, 200);
  spawnAfterimage(en.x, en.y, bossCol);
  const goRight = px < room.width * 0.5;
  const targetX = clampArenaX(
    room,
    goRight
      ? room.width * (0.68 + Math.random() * 0.22)
      : room.width * (0.1 + Math.random() * 0.22)
  );
  const targetY = clampArenaY(
    en,
    room,
    en.homeFloorY - (56 + Math.random() * Math.min(140, room.height * 0.34))
  );
  en.x = targetX;
  en.y = targetY;
  en.facing = px < en.x ? -1 : 1;
  rt.strafeDir = rt.strafeDir === 1 ? -1 : 1;
  spawnRing(en.x, en.y - 26, 48, '#ffffff', 220);
  earshotAudio.play('portal_warp', 0.72);
}

/** Anti-Camp Escape: immediately breaks melee face-tanking with a flashy cross-map retreat + deterrent ring! */
function triggerAntiCampEscape(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  script: BiomeBossAIScript,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, spawnProjectile, spawnRing, spawnAfterimage, playDash } = ctx;
  const escapeSide = px < room.width * 0.5 ? 1 : -1;
  spawnRing(en.x, en.y - 26, 56, accentCol, 240);

  // 8-way deterrent ring (fair speed so player dashes/jumps out instead of camping)
  const count = rt.phase === 3 ? 10 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rt.ringRotOffset;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * 4.2,
      vy: Math.sin(a) * 4.2,
      life: 3600,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 5.5,
    });
  }

  if (script.movementMode === 'blink_assassin' || script.movementMode === 'hover_weaver') {
    quickRelocateAcrossArena(ctx, rt, bossCol);
  } else {
    // High-speed vaulting backflip across the arena!
    en.grounded = false;
    en.vy = -10.8;
    en.vx = escapeSide * (rt.phase === 3 ? 9.2 : 7.8);
    spawnAfterimage(en.x, en.y, bossCol);
    playDash();
    earshotAudio.play('dash_whoosh', 0.9);
  }
}

/**
 * Initiates the Anti-Kite Blink Punish 3-Hit Combo with CLEAR PRE-BLINK TELEGRAPH!
 * Triggered whenever the player continuously kites from long range (>265px).
 */
function startAntiKitePunishCombo(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, py, hazards, spawnRing } = ctx;
  rt.farKiteMs = 0;
  rt.antiKiteCdMs = rt.phase === 3 ? 3200 : rt.phase === 2 ? 4100 : 5200;
  rt.activeMove = null;
  rt.antiKiteStage = 1; // Stage 1: Pre-Blink Telegraph (380ms)
  const preWarnMs = rt.phase === 3 ? 330 : 390;
  rt.antiKiteTimerMs = preWarnMs;
  en.aiState = 'telegraph';
  en.vx = 0;
  en.vy = 0;

  // Choose ambush flank right beside the player (prefer side with open room!)
  const preferSide = px > room.width * 0.5 ? -1 : 1;
  const side = Math.random() < 0.72 ? preferSide : -preferSide;
  const tx = clampArenaX(room, px + side * 68);
  const ty = clampArenaY(en, room, Math.min(en.homeFloorY, py));
  rt.antiKiteTargetX = tx;
  rt.antiKiteTargetY = ty;

  // PRE-BLINK VISUAL & AUDIO TELEGRAPH: Boss charge ring + Warp Dash Rail + Rift Circle beside player!
  spawnRing(en.x, en.y - 26, 66, '#fde047', preWarnMs);
  spawnRing(en.x, en.y - 26, 44, bossCol, preWarnMs);
  hazards.push({
    kind: 'dash_rail',
    x1: en.x,
    y1: en.y - 26,
    x2: tx,
    y2: ty - 24,
    color: accentCol,
    ageMs: 0,
    telegraphMs: preWarnMs,
    activeMs: 70,
  });
  hazards.push({
    kind: 'rift_circle',
    x: tx,
    y: ty - 24,
    radius: 36,
    color: '#fde047',
    ageMs: 0,
    telegraphMs: preWarnMs,
    activeMs: 140,
  });
  earshotAudio.play('boss_laser_charge', 1.0);
}

/**
 * Executes the 5-stage Anti-Kite Blink Punish Sequence:
 *  Stage 1: Pre-Blink Telegraph (380ms) -> Rift & warp line warn player
 *  Stage 2: Instant Blink + Post-Blink Telegraph (270ms) -> Fair reaction window right after landing
 *  Stage 3: Hit 1 — Close Cross-Crescent Fan + Red Piercing Dash Rail (220ms)
 *  Stage 4: Hit 2 — High-Speed Piercing Dash-Through trailing embers (360ms)
 *  Stage 5: Hit 3 — Full-Screen X-Cross Diagonal Laser + 12-Way Finisher Star Ring!
 */
function updateAntiKitePunishCombo(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  bossCol: string,
  accentCol: string
): void {
  const {
    en,
    room,
    px,
    py,
    dt,
    step,
    hazards,
    spawnProjectile,
    spawnRing,
    spawnAfterimage,
    addCameraShake,
    playSlash,
  } = ctx;

  rt.antiKiteTimerMs -= dt;
  const targetY = py - 15;

  if (rt.antiKiteStage === 1) {
    // Stage 1: Holding Pre-Blink Telegraph charge
    en.facing = px < en.x ? -1 : 1;
    en.aiState = 'telegraph';
    if (rt.antiKiteTimerMs <= 0) {
      // INSTANT BLINK RIGHT BESIDE PLAYER!
      spawnRing(en.x, en.y - 26, 52, bossCol, 200);
      spawnAfterimage(en.x, en.y, bossCol);
      en.x = rt.antiKiteTargetX;
      en.y = rt.antiKiteTargetY;
      en.facing = px < en.x ? -1 : 1;
      earshotAudio.play('portal_warp', 1.0);
      addCameraShake(6.5, 180);

      // Stage 2: POST-BLINK TELEGRAPH (270ms fair flash warning before Hit 1!)
      rt.antiKiteStage = 2;
      const postWarnMs = rt.phase === 3 ? 235 : 285;
      rt.antiKiteTimerMs = postWarnMs;
      en.aiState = 'telegraph';
      spawnRing(en.x, en.y - 26, 74, '#f43f5e', postWarnMs);
      spawnRing(en.x, en.y - 26, 48, '#ffffff', postWarnMs);
      earshotAudio.play('boss_laser_charge', 0.85);
    }
    return;
  }

  if (rt.antiKiteStage === 2) {
    // Stage 2: Post-Blink Telegraph — player sees Boss materialize & flash before Slash 1!
    en.facing = px < en.x ? -1 : 1;
    en.aiState = 'telegraph';
    if (rt.antiKiteTimerMs <= 0) {
      // HIT 1: Close-Range Crescent Blade Fan!
      en.aiState = 'attack';
      playSlash();
      addCameraShake(6.0, 160);
      spawnRing(en.x, en.y - 26, 62, accentCol, 220);
      const baseA = Math.atan2(targetY - (en.y - 26), px - en.x);
      const fanOffs =
        rt.phase >= 2
          ? [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54]
          : [-0.38, -0.19, 0, 0.19, 0.38];
      const bladeSpd = rt.phase === 3 ? 7.4 : 6.4;
      for (const off of fanOffs) {
        spawnProjectile({
          x: en.x,
          y: en.y - 26,
          vx: Math.cos(baseA + off) * bladeSpd,
          vy: Math.sin(baseA + off) * bladeSpd,
          life: 3800,
          color: off === 0 ? '#ffffff' : bossCol,
          kind: 'bolt',
          radius: 6,
        });
      }

      // Immediately telegraph HIT 2: Piercing Red Dash Rail right through player!
      rt.antiKiteStage = 3;
      const dashWarnMs = rt.phase === 3 ? 185 : 225;
      rt.antiKiteTimerMs = dashWarnMs;
      const dashAng = Math.atan2(Math.min(en.homeFloorY, Math.max(58, py)) - en.y, px - en.x);
      const dashSpd = rt.phase === 3 ? 15.6 : 13.8;
      rt.antiKiteDashVx = Math.cos(dashAng) * dashSpd;
      rt.antiKiteDashVy = Math.sin(dashAng) * dashSpd * 0.8;
      const railLen = Math.min(room.width * 0.72, 380);
      hazards.push({
        kind: 'dash_rail',
        x1: en.x,
        y1: en.y - 24,
        x2: clampArenaX(room, en.x + Math.cos(dashAng) * railLen),
        y2: clampArenaY(en, room, en.y - 24 + Math.sin(dashAng) * railLen * 0.8),
        color: '#f43f5e',
        ageMs: 0,
        telegraphMs: dashWarnMs,
        activeMs: 70,
      });
    }
    return;
  }

  if (rt.antiKiteStage === 3) {
    // Stage 3: Red Dash Rail Windup before Hit 2
    en.aiState = 'telegraph';
    en.facing = px < en.x ? -1 : 1;
    if (rt.antiKiteTimerMs <= 0) {
      rt.antiKiteStage = 4;
      rt.antiKiteTimerMs = 350;
      en.aiState = 'attack';
      en.vx = rt.antiKiteDashVx;
      en.vy = rt.antiKiteDashVy;
      playSlash();
      earshotAudio.play('dash_whoosh', 1.0);
    }
    return;
  }

  if (rt.antiKiteStage === 4) {
    // Stage 4: HIT 2 — Piercing Dash-Through trailing glowing orbs!
    en.aiState = 'attack';
    en.x += en.vx * step;
    en.y = clampArenaY(en, room, en.y + en.vy * step);
    spawnAfterimage(en.x, en.y, bossCol);
    if (Math.random() < 0.36) {
      spawnProjectile({
        x: en.x,
        y: en.y - 24,
        vx: -en.vx * 0.08 + (Math.random() - 0.5) * 1.4,
        vy: (Math.random() - 0.5) * 1.4,
        life: 2400,
        color: accentCol,
        kind: 'orb',
        radius: 5,
      });
    }
    const hitWall = en.x <= 38 || en.x >= room.width - 38;
    if (hitWall || rt.antiKiteTimerMs <= 0) {
      en.x = clampArenaX(room, en.x);
      en.vx = 0;
      en.vy = 0;
      en.facing = px < en.x ? -1 : 1;

      // HIT 3 FINISHER: Full-Screen X-Cross Diagonal Laser centered on player + 12-Way Finisher Star Ring!
      const diagLen = Math.hypot(room.width, room.height);
      const cx = px;
      const cy = py - 16;
      const xTel = rt.phase === 3 ? 430 : 500;
      for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
        hazards.push({
          kind: 'laser_line',
          x1: cx - Math.cos(ang) * diagLen * 0.65,
          y1: cy - Math.sin(ang) * diagLen * 0.65,
          x2: cx + Math.cos(ang) * diagLen * 0.65,
          y2: cy + Math.sin(ang) * diagLen * 0.65,
          width: 11,
          color: ang > 0 ? bossCol : accentCol,
          ageMs: 0,
          telegraphMs: xTel,
          activeMs: 320,
        });
      }
      earshotAudio.play('boss_laser_charge', 0.95);

      const ringN = rt.phase === 3 ? 14 : 10;
      for (let i = 0; i < ringN; i++) {
        const a = (i / ringN) * Math.PI * 2 + rt.ringRotOffset;
        spawnProjectile({
          x: en.x,
          y: en.y - 26,
          vx: Math.cos(a) * 5.2,
          vy: Math.sin(a) * 5.2,
          life: 4400,
          color: i % 2 === 0 ? bossCol : accentCol,
          kind: 'orb',
          radius: 5.5,
        });
      }
      spawnRing(en.x, en.y - 26, 68, bossCol, 280);
      addCameraShake(7.5, 220);

      rt.antiKiteStage = 5;
      rt.antiKiteTimerMs = 210;
    }
    return;
  }

  // Stage 5: Crisp exit back into normal Calamity cycle
  en.aiState = 'recover';
  if (rt.antiKiteTimerMs <= 0) {
    rt.antiKiteStage = 0;
    rt.moveStage = 'reposition';
    rt.subTimerMs = 110;
  }
}

function beginMoveWindup(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  _script: BiomeBossAIScript,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, spawnRing } = ctx;
  spawnRing(en.x, en.y - 28, 42, accentCol, 260);
  if (mv.kind === 'chain_dash') {
    setupDashRail(ctx, rt, mv, bossCol);
  } else if (mv.kind === 'teleport_ambush') {
    setupBlinkRift(ctx, rt, mv, bossCol);
  } else if (mv.kind === 'laser_grid') {
    rt.subTimerMs = (mv.telegraphMs ?? 660) + 200;
    spawnLaserGridWave(ctx, rt, mv, bossCol, accentCol);
  } else if (mv.kind === 'sweep_beam') {
    rt.subTimerMs = (mv.telegraphMs ?? 640) + 980;
    spawnSweepBeamWave(ctx, mv, bossCol, accentCol, 0);
  } else if (mv.kind === 'pillar_barrage') {
    // Spawn pillars immediately during windup so their built-in telegraph handles warning cleanly!
    rt.subTimerMs = (mv.telegraphMs ?? 600) + 260;
    spawnPillarBarrage(ctx, mv, bossCol, accentCol);
    // Mark subStep so post-windup doesn't double-spawn
    rt.activeMove = { ...mv, kind: 'ring_burst', count: 1, density: 8, speed: 4.2, recoverMs: mv.recoverMs };
  }
}

function setupDashRail(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string
): void {
  const { en, px, py, room, hazards } = ctx;
  const spd = (mv.speed ?? 11.2) * 1.2;
  const tx = px;
  const ty = Math.min(en.homeFloorY, Math.max(58, py));
  const ang = Math.atan2(ty - en.y, tx - en.x);
  en.facing = tx < en.x ? -1 : 1;
  rt.dashVx = Math.cos(ang) * spd;
  rt.dashVy = Math.sin(ang) * spd * 0.85;
  const distToPlayer = Math.hypot(tx - en.x, ty - en.y);
  const railLen = Math.min(room.width * 0.92, Math.max(420, distToPlayer + 180));
  hazards.push({
    kind: 'dash_rail',
    x1: en.x,
    y1: en.y - 24,
    x2: clampArenaX(room, en.x + Math.cos(ang) * railLen),
    y2: clampArenaY(en, room, en.y - 24 + Math.sin(ang) * railLen * 0.85),
    color: bossCol,
    ageMs: 0,
    telegraphMs: Math.max(145, rt.subTimerMs),
    activeMs: 65,
  });
}

function setupBlinkRift(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string
): void {
  const { en, px, py, room, hazards } = ctx;
  const side = Math.random() < 0.5 ? -1 : 1;
  const bx = clampArenaX(room, px + side * (86 + Math.random() * 58));
  const by = clampArenaY(en, room, Math.min(en.homeFloorY, py - (rt.phase >= 2 ? 32 : 8)));
  rt.blinkTargetX = bx;
  rt.blinkTargetY = by;
  hazards.push({
    kind: 'rift_circle',
    x: bx,
    y: by - 24,
    radius: 34,
    color: bossCol,
    ageMs: 0,
    telegraphMs: Math.max(220, mv.telegraphMs ?? 380),
    activeMs: 200,
  });
  earshotAudio.play('boss_laser_charge', 0.65);
}

function spawnLaserGridWave(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, py, hazards } = ctx;
  // FULL-ROOM wall-to-wall & ceiling-to-floor laser web!
  const loX = 28;
  const hiX = Math.max(240, room.width - 28);
  const topY = 24;
  const botY = Math.max(220, room.height - 28);
  const spanX = hiX - loX;
  const spanY = botY - topY;
  const count = Math.max(5, (mv.density ?? 4) + 2);
  const tel = mv.telegraphMs ?? 620;
  const act = 340;
  const shift = (rt.subStep % 2) * 0.5;

  // Full-height vertical laser columns across the ENTIRE room
  for (let i = 0; i < count; i++) {
    const frac = (i + 0.3 + shift * 0.5) / count;
    const lx = loX + spanX * Math.min(0.96, Math.max(0.04, frac));
    hazards.push({
      kind: 'laser_line',
      x1: lx,
      y1: topY,
      x2: lx,
      y2: botY,
      width: 9,
      color: i % 2 === 0 ? bossCol : accentCol,
      ageMs: 0,
      telegraphMs: tel,
      activeMs: act,
    });
  }

  // Full-width horizontal laser bands spanning wall-to-wall!
  if (mv.dualAxis || rt.phase >= 2) {
    const hCount = rt.phase === 3 ? 4 : 3;
    for (let j = 0; j < hCount; j++) {
      const ly =
        j === 0
          ? Math.min(botY - 22, Math.max(topY + 26, py - 14))
          : topY + ((j + 0.45) / hCount) * (spanY - 36);
      hazards.push({
        kind: 'laser_line',
        x1: loX,
        y1: ly,
        x2: hiX,
        y2: ly,
        width: 9,
        color: accentCol,
        ageMs: 0,
        telegraphMs: tel + 100,
        activeMs: act,
      });
    }
  }

  // Always add a full-screen diagonal sniper beam tracking player position!
  const diagLen = Math.hypot(room.width, room.height);
  const ang = Math.atan2(py - 16 - (en.y - 28), px - en.x);
  hazards.push({
    kind: 'laser_line',
    x1: en.x - Math.cos(ang) * diagLen * 0.35,
    y1: en.y - 28 - Math.sin(ang) * diagLen * 0.35,
    x2: en.x + Math.cos(ang) * diagLen,
    y2: en.y - 28 + Math.sin(ang) * diagLen,
    width: 11,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
    activeMs: act + 60,
  });
  earshotAudio.play('boss_laser_charge', 0.9);
}

function spawnSweepBeamWave(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string,
  waveIdx: number
): void {
  const { en, room, px, py, hazards } = ctx;
  const fullDiag = Math.hypot(room.width, room.height);
  const aim = Math.atan2(py - 16 - (en.y - 28), px - en.x);
  const sweepArc = 1.48 * (waveIdx % 2 === 0 ? 1 : -1);
  const tel = mv.telegraphMs ?? 600;
  hazards.push({
    kind: 'sweep_beam',
    ox: en.x,
    oy: en.y - 28,
    startAngle: aim - sweepArc * 0.62,
    endAngle: aim + sweepArc * 0.72,
    length: fullDiag,
    width: 16,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
    activeMs: 920,
    followBossId: en.id,
  });
  if (mv.dualAxis || (en.bossRuntime?.phase ?? 1) >= 2) {
    hazards.push({
      kind: 'sweep_beam',
      ox: en.x,
      oy: en.y - 28,
      startAngle: aim + Math.PI - sweepArc * 0.6,
      endAngle: aim + Math.PI + sweepArc * 0.65,
      length: fullDiag,
      width: 14,
      color: accentCol,
      ageMs: 0,
      telegraphMs: tel,
      activeMs: 920,
      followBossId: en.id,
    });
  }
  earshotAudio.play('boss_laser_charge', 1.0);
}

function spawnPillarBarrage(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, hazards } = ctx;
  const count = Math.max(6, (mv.count ?? 6) + 2);
  const loX = 34;
  const hiX = Math.max(240, room.width - 34);
  const span = hiX - loX;
  const fullH = Math.max(280, en.homeFloorY - 22);
  const tel = mv.telegraphMs ?? 560;
  const leadDir = px >= en.x ? 1 : -1;

  // Full-room Flarenado/Holy-Lance columns + 2 dedicated player-tracking columns!
  for (let i = 0; i < count; i++) {
    let cx: number;
    if (i === 0) {
      cx = clampArenaX(room, px);
    } else if (i === 1) {
      cx = clampArenaX(room, px + leadDir * 88);
    } else {
      cx = loX + ((i - 1.5) / Math.max(1, count - 2)) * span;
    }
    hazards.push({
      kind: 'pillar',
      x: cx,
      floorY: en.homeFloorY,
      width: 28,
      height: fullH,
      color: i % 2 === 0 ? bossCol : accentCol,
      ageMs: 0,
      telegraphMs: tel + (i % 2) * 80,
      activeMs: 560,
    });
  }
  earshotAudio.play('boss_laser_charge', 0.85);
}

function fireRingBurstWave(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, spawnProjectile, spawnRing, playDash } = ctx;
  const n = Math.max(12, (mv.density ?? 14) + 2);
  const spd = (mv.speed ?? 5.0) * 1.1;
  rt.ringRotOffset += 0.24 * (rt.subStep % 2 === 0 ? 1 : -1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rt.ringRotOffset;
    spawnProjectile({
      x: en.x,
      y: en.y - 28,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 4800,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: i % 3 === 0 ? 'bolt' : 'orb',
      radius: 5.5,
      sineWave: Boolean(mv.special),
      waveAmp: mv.special ? 2.2 : 0,
      wavePhase: i * 0.7,
    });
  }
  spawnRing(en.x, en.y - 28, 52, bossCol, 240);
  playDash();
}

function fireCurtainWave(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, spawnProjectile, playDash } = ctx;
  const n = Math.max(8, (mv.density ?? 8) + 2);
  const spd = (mv.speed ?? 5.2) * 1.12;
  const loX = 28;
  const hiX = Math.max(240, room.width - 28);
  const topY = 26;
  const fromLeft = rt.subStep % 2 === 0;
  const startX = fromLeft ? loX : hiX;
  const dirX = fromLeft ? 1 : -1;
  const gapIdx = 1 + ((rt.subStep * 2 + rt.phase) % Math.max(2, n - 2));

  // Full-height horizontal bullet-hell wall sweeping across the ENTIRE room!
  for (let i = 0; i < n; i++) {
    if (i === gapIdx) continue;
    const pyLine = topY + (i / Math.max(1, n - 1)) * (en.homeFloorY - topY - 12);
    spawnProjectile({
      x: startX,
      y: pyLine,
      vx: dirX * spd,
      vy: 0,
      life: 5400,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 5.5,
      sineWave: true,
      waveAmp: 1.5,
      wavePhase: i * 0.5,
    });
  }
  if (mv.dualAxis || rt.phase >= 2) {
    const topN = Math.max(7, Math.floor(n * 0.9));
    const topGap = (rt.subStep + 2) % topN;
    for (let j = 0; j < topN; j++) {
      if (j === topGap) continue;
      const sx = loX + ((j + 0.5) / topN) * (hiX - loX);
      spawnProjectile({
        x: sx,
        y: topY,
        vx: fromLeft ? 0.65 : -0.65,
        vy: spd * 0.8,
        life: 4800,
        color: accentCol,
        kind: 'orb',
        radius: 5.5,
      });
    }
  }
  playDash();
}

function fireMeteorRain(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, spawnProjectile, playDash } = ctx;
  const count = Math.max(8, (mv.count ?? 8) + 3);
  const spd = (mv.speed ?? 5.2) * 1.1;
  const loX = 32;
  const hiX = Math.max(240, room.width - 32);
  const topY = 26;

  for (let i = 0; i < count; i++) {
    const sx =
      i < 2
        ? clampArenaX(room, px + (i === 0 ? 0 : (Math.random() - 0.5) * 110))
        : loX + ((i - 1.5 + Math.random() * 0.5) / Math.max(1, count - 2)) * (hiX - loX);
    spawnProjectile({
      x: sx,
      y: topY - (i % 3) * 14,
      vx: (px - sx) * 0.009 + (Math.random() - 0.5) * 1.6,
      vy: spd * (0.76 + Math.random() * 0.28),
      life: 2700 + (i % 3) * 240,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bomb',
      gravity: 0.075,
      radius: 6.5,
      splitOnExpire: Boolean(mv.special) || i % 2 === 0,
      splitCount: 6,
    });
  }
  playDash();
}

function fireBoomerangStorm(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, px, py, spawnProjectile, playSlash } = ctx;
  const count = Math.max(6, (mv.count ?? 6) + 2);
  const spd = (mv.speed ?? 6.2) * 1.16;
  const baseA = Math.atan2(py - 16 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.24;
    const a = baseA + spread;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 4400,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 6,
      boomerang: true,
      originX: en.x,
      originY: en.y - 26,
    });
  }
  playSlash();
}

function fireHomingSwarm(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, spawnProjectile, playDash } = ctx;
  const count = Math.max(6, (mv.count ?? 6) + 2);
  const spd = (mv.speed ?? 4.6) * 1.12;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * 0.92 + (i / Math.max(1, count - 1)) * (Math.PI * 0.84);
    spawnProjectile({
      x: en.x,
      y: en.y - 34,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 4600,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 5.5,
      homing: true,
    });
  }
  playDash();
}

function fireBouncingChaos(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, px, py, spawnProjectile, playDash } = ctx;
  const count = Math.max(8, (mv.count ?? 9) + 2);
  const spd = (mv.speed ?? 5.4) * 1.15;
  const baseA = Math.atan2(py - 18 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const a = baseA + (i - (count - 1) / 2) * 0.28;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 1.4,
      life: 5200,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 6,
      gravity: 0.075,
      bouncesLeft: 5,
    });
  }
  playDash();
}

// ============================================================================
// Exact Segment-to-AABB Collision & Arena Hazard Lifecycle Updater
// ============================================================================
function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function updateAndCheckBossHazards(
  hazards: BossArenaHazard[],
  boss: ActiveEnemy | undefined,
  dt: number,
  px: number,
  py: number,
  dashInvulnMs: number
): { hit: boolean; sourceX: number } {
  let hit = false;
  let sourceX = px;
  const pCx = px;
  const pCy = py - 15;
  const canHurt = dashInvulnMs <= 0;

  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i]!;
    h.ageMs += dt;
    if (h.ageMs >= h.telegraphMs + h.activeMs) {
      hazards.splice(i, 1);
      continue;
    }

    if (h.kind === 'sweep_beam' && boss && boss.hp > 0 && h.followBossId === boss.id) {
      h.ox = boss.x;
      h.oy = boss.y - 28;
    }

    const isActive = h.ageMs >= h.telegraphMs;
    if (!isActive || h.kind === 'dash_rail') continue;

    if (!h.firedSfx) {
      h.firedSfx = true;
      if (h.kind === 'laser_line' || h.kind === 'sweep_beam') {
        earshotAudio.play('boss_laser_fire', 0.9);
      } else if (h.kind === 'pillar') {
        earshotAudio.play('quake_slam', 0.72);
      }
    }

    if (!canHurt || hit) continue;

    if (h.kind === 'laser_line') {
      const dist = pointToSegmentDist(pCx, pCy, h.x1, h.y1, h.x2, h.y2);
      if (dist <= h.width * 0.5 + 6.5) {
        hit = true;
        sourceX = (h.x1 + h.x2) * 0.5;
      }
    } else if (h.kind === 'sweep_beam') {
      const activeProg = Math.min(1, (h.ageMs - h.telegraphMs) / Math.max(1, h.activeMs));
      const curAng = h.startAngle + (h.endAngle - h.startAngle) * activeProg;
      const ex = h.ox + Math.cos(curAng) * h.length;
      const ey = h.oy + Math.sin(curAng) * h.length;
      const dist = pointToSegmentDist(pCx, pCy, h.ox, h.oy, ex, ey);
      if (dist <= h.width * 0.5 + 6.5) {
        hit = true;
        sourceX = h.ox;
      }
    } else if (h.kind === 'pillar') {
      const halfW = h.width * 0.5;
      if (
        pCx + 6 >= h.x - halfW &&
        pCx - 6 <= h.x + halfW &&
        py >= h.floorY - h.height &&
        py - 28 <= h.floorY
      ) {
        hit = true;
        sourceX = h.x;
      }
    } else if (h.kind === 'rift_circle') {
      if (Math.hypot(pCx - h.x, pCy - h.y) <= h.radius + 4) {
        hit = true;
        sourceX = h.x;
      }
    }
  }

  return { hit, sourceX };
}

// ============================================================================
// Pure Integer Pixel Renderers (ZERO `ctx.shadowBlur`!)
// ============================================================================
export function drawBossArenaHazards(
  ctx: CanvasRenderingContext2D,
  hazards: readonly BossArenaHazard[],
  now: number
): void {
  if (hazards.length === 0) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (const h of hazards) {
    const isActive = h.ageMs >= h.telegraphMs;
    const telProg = Math.min(1, h.ageMs / Math.max(1, h.telegraphMs));
    const blink = Math.floor(now / (telProg > 0.7 ? 55 : 105)) % 2 === 0;

    if (h.kind === 'dash_rail') {
      ctx.save();
      ctx.globalAlpha = blink ? 0.85 : 0.45;
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(h.x1), Math.round(h.y1));
      ctx.lineTo(Math.round(h.x2), Math.round(h.y2));
      ctx.stroke();
      ctx.restore();
    } else if (h.kind === 'laser_line') {
      if (!isActive) {
        ctx.save();
        ctx.globalAlpha = blink ? 0.85 : 0.35;
        ctx.strokeStyle = telProg > 0.72 ? '#fef08a' : '#fb7185';
        ctx.lineWidth = telProg > 0.72 ? 2 : 1;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(Math.round(h.x1), Math.round(h.y1));
        ctx.lineTo(Math.round(h.x2), Math.round(h.y2));
        ctx.stroke();
        ctx.restore();
      } else {
        const fade = 1 - Math.max(0, (h.ageMs - h.telegraphMs) / Math.max(1, h.activeMs)) * 0.35;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = h.color;
        ctx.lineWidth = h.width + 4;
        ctx.beginPath();
        ctx.moveTo(Math.round(h.x1), Math.round(h.y1));
        ctx.lineTo(Math.round(h.x2), Math.round(h.y2));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, h.width * 0.45);
        ctx.beginPath();
        ctx.moveTo(Math.round(h.x1), Math.round(h.y1));
        ctx.lineTo(Math.round(h.x2), Math.round(h.y2));
        ctx.stroke();
        ctx.restore();
      }
    } else if (h.kind === 'sweep_beam') {
      const activeProg = isActive
        ? Math.min(1, (h.ageMs - h.telegraphMs) / Math.max(1, h.activeMs))
        : 0;
      const ang = h.startAngle + (h.endAngle - h.startAngle) * activeProg;
      const ex = h.ox + Math.cos(ang) * h.length;
      const ey = h.oy + Math.sin(ang) * h.length;
      if (!isActive) {
        ctx.save();
        ctx.globalAlpha = blink ? 0.9 : 0.4;
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(Math.round(h.ox), Math.round(h.oy));
        ctx.lineTo(Math.round(ex), Math.round(ey));
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = h.color;
        ctx.lineWidth = h.width + 6;
        ctx.beginPath();
        ctx.moveTo(Math.round(h.ox), Math.round(h.oy));
        ctx.lineTo(Math.round(ex), Math.round(ey));
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = h.width;
        ctx.beginPath();
        ctx.moveTo(Math.round(h.ox), Math.round(h.oy));
        ctx.lineTo(Math.round(ex), Math.round(ey));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(3, h.width * 0.4);
        ctx.beginPath();
        ctx.moveTo(Math.round(h.ox), Math.round(h.oy));
        ctx.lineTo(Math.round(ex), Math.round(ey));
        ctx.stroke();
        ctx.restore();
      }
    } else if (h.kind === 'pillar') {
      const px0 = Math.round(h.x - h.width * 0.5);
      const py0 = Math.round(h.floorY - h.height);
      if (!isActive) {
        ctx.fillStyle = blink ? 'rgba(244, 63, 94, 0.32)' : 'rgba(244, 63, 94, 0.14)';
        ctx.fillRect(px0, py0, h.width, h.height);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(px0, Math.round(h.floorY - 4), h.width, 4);
        ctx.fillRect(px0, py0, 2, h.height);
        ctx.fillRect(px0 + h.width - 2, py0, 2, h.height);
      } else {
        const w = Math.round(h.width * (0.9 + Math.sin(now * 0.04) * 0.12));
        const x0 = Math.round(h.x - w * 0.5);
        ctx.fillStyle = h.color;
        ctx.fillRect(x0 - 2, py0, w + 4, h.height);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x0 + 3, py0, Math.max(4, w - 6), h.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(h.x - 2), py0, 4, h.height);
      }
    } else if (h.kind === 'rift_circle') {
      const cx = Math.round(h.x);
      const cy = Math.round(h.y);
      const r = Math.round(isActive ? h.radius * 1.15 : h.radius * (0.6 + telProg * 0.4));
      ctx.save();
      ctx.globalAlpha = isActive ? 0.85 : blink ? 0.85 : 0.4;
      ctx.strokeStyle = isActive ? '#ffffff' : h.color;
      ctx.lineWidth = isActive ? 3 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      if (!isActive) {
        // Crosshair inside rift telegraph
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 5, cy - 1, 10, 2);
        ctx.fillRect(cx - 1, cy - 5, 2, 10);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Draws Boss orbiting crystal shield cores & Calamity phase / stagger visual aura (zero shadowBlur!).
 */
export function drawBossOrbitShieldAndAura(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number
): void {
  const rt = en.bossRuntime;
  if (!rt || en.hp <= 0) return;
  const cx = Math.round(en.x);
  const cy = Math.round(en.y - en.h * 0.55);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Phase 2 / Phase 3 Calamity pixel aura corners around boss
  if (rt.phase >= 2 && rt.staggerMs <= 0) {
    const auraCol = rt.phase === 3 ? '#f43f5e' : (en.biomeBoss?.accentColor ?? '#f59e0b');
    const pulse = Math.round(Math.sin(now * 0.012) * 3);
    const rx = Math.round(en.w * 0.62) + pulse;
    const ry = Math.round(en.h * 0.58) + pulse;
    ctx.globalAlpha = rt.phase === 3 ? 0.72 : 0.45;
    ctx.fillStyle = auraCol;
    ctx.fillRect(cx - rx, cy - ry, 6, 2);
    ctx.fillRect(cx + rx - 6, cy - ry, 6, 2);
    ctx.fillRect(cx - rx, cy + ry - 2, 6, 2);
    ctx.fillRect(cx + rx - 6, cy + ry - 2, 6, 2);
    ctx.fillRect(cx - rx, cy - ry, 2, 6);
    ctx.fillRect(cx + rx - 2, cy - ry, 2, 6);
    ctx.fillRect(cx - rx, cy + ry - 6, 2, 6);
    ctx.fillRect(cx + rx - 2, cy + ry - 6, 2, 6);
  }

  // Orbiting Shield Crystal Cores!
  if (rt.shieldHp > 0 && rt.shieldCores > 0) {
    const orbitR = Math.max(36, en.w * 0.82);
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    for (let i = 0; i < rt.shieldCores; i++) {
      const ang = rt.shieldOrbitRad + (i / rt.shieldCores) * Math.PI * 2;
      const ox = Math.round(cx + Math.cos(ang) * orbitR);
      const oy = Math.round(cy + Math.sin(ang) * orbitR * 0.8);
      // Crisp pixel crystal diamond
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(ox - 5, oy - 5, 10, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ox - 4, oy - 4, 8, 8);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(ox - 2, oy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox - 1, oy - 1, 2, 2);
    }
  }

  // Stagger / Shield-Break 1.6x Vulnerable indicator stars orbiting Boss crown!
  if (rt.staggerMs > 0) {
    const starY = Math.round(en.y - en.h - 10);
    for (let i = 0; i < 3; i++) {
      const a = now * 0.008 + (i * Math.PI * 2) / 3;
      const sx = Math.round(cx + Math.cos(a) * 18);
      const sy = Math.round(starY + Math.sin(a) * 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx - 2, sy, 5, 1);
      ctx.fillRect(sx, sy - 2, 1, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  // Anti-Kite Pre-Blink / Post-Blink flashing pixel "!" alert above Boss crown!
  if (rt.antiKiteStage === 1 || rt.antiKiteStage === 2) {
    const alertY = Math.round(en.y - en.h - 22);
    const flashOn = Math.floor(now / 55) % 2 === 0;
    const colOuter = rt.antiKiteStage === 2 ? '#f43f5e' : '#f59e0b';
    const colCore = flashOn ? '#ffffff' : '#fef08a';
    // Dark outline box + bold pixel exclamation mark
    ctx.fillStyle = '#09080f';
    ctx.fillRect(cx - 4, alertY - 2, 8, 15);
    ctx.fillStyle = colOuter;
    ctx.fillRect(cx - 3, alertY - 1, 6, 9);
    ctx.fillRect(cx - 3, alertY + 9, 6, 3);
    ctx.fillStyle = colCore;
    ctx.fillRect(cx - 1, alertY, 2, 7);
    ctx.fillRect(cx - 1, alertY + 10, 2, 2);
  }

  ctx.restore();
}
