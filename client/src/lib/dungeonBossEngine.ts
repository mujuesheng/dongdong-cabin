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
  desperationWaves: number;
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

function clampArenaX(en: ActiveEnemy, x: number): number {
  const lo = Math.max(46, en.patrolMin);
  const hi = Math.max(lo + 40, en.patrolMax);
  return Math.max(lo, Math.min(hi, x));
}

function clampArenaY(en: ActiveEnemy, room: RoguelikeRoomDef, y: number): number {
  const minY = Math.max(76, en.homeFloorY - Math.min(185, room.height * 0.52));
  return Math.max(minY, Math.min(en.homeFloorY, y));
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
      subTimerMs: 650,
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
      desperationWaves: 0,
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
      rt.staggerMs = 2250;
      rt.moveStage = 'stagger';
      rt.subTimerMs = 2250;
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
  const bossCol = en.biomeBoss?.projectileColor ?? en.biomeBoss?.accentColor ?? '#f43f5e';
  const accentCol = en.biomeBoss?.accentColor ?? '#facc15';
  const targetY = py - 15;
  const dx = px - en.x;
  const dy = targetY - (en.y - 26);

  // Rotate orbiting shield cores smoothly
  if (rt.shieldHp > 0) {
    rt.shieldOrbitRad = (rt.shieldOrbitRad + dt * 0.0036) % (Math.PI * 2);
  }

  // Advance timers
  const tempo = script.tempoMult * (rt.phase === 3 ? 1.24 : rt.phase === 2 ? 1.12 : 1.0);
  const scaledDt = dt * tempo;

  // Check Phase Transitions (P1 -> P2 at 55%, P2 -> P3 Desperation at 25%)
  const hpRatio = en.hp / Math.max(1, en.maxHp);
  const desiredPhase: 1 | 2 | 3 = hpRatio <= 0.25 ? 3 : hpRatio <= 0.55 ? 2 : 1;
  if (desiredPhase > rt.phase && !cutscenePlaying) {
    rt.phase = desiredPhase;
    rt.cycleIdx = 0;
    rt.activeMove = null;
    rt.moveStage = 'reposition';
    rt.phaseTransitionMs = 560;
    rt.subTimerMs = 560;
    en.aiState = 'telegraph';
    en.vx = 0;
    en.vy = 0;
    earshotAudio.play('boss_roar', 1.0);
    addCameraShake(desiredPhase === 3 ? 12 : 9, 440);
    spawnRing(en.x, en.y - 28, desiredPhase === 3 ? 115 : 85, desiredPhase === 3 ? '#f43f5e' : accentCol, 420);
    spawnRing(en.x, en.y - 28, 60, '#ffffff', 320);

    // Phase-transition radial push-back burst (fair slow ring so player steps back!)
    const ringCount = desiredPhase === 3 ? 16 : 12;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      spawnProjectile({
        x: en.x,
        y: en.y - 28,
        vx: Math.cos(a) * 3.4,
        vy: Math.sin(a) * 3.4,
        life: 2400,
        color: i % 2 === 0 ? bossCol : accentCol,
        kind: 'orb',
        radius: 6,
      });
    }
    return;
  }

  // Phase transition roar pause
  if (rt.phaseTransitionMs > 0) {
    rt.phaseTransitionMs = Math.max(0, rt.phaseTransitionMs - dt);
    en.facing = dx < 0 ? -1 : 1;
    // In P3 Desperation transition, smoothly glide back toward arena center!
    if (rt.phase === 3) {
      const midX = (en.patrolMin + en.patrolMax) * 0.5;
      en.x += (midX - en.x) * Math.min(1, dt * 0.008);
      const midY = en.homeFloorY - Math.max(36, script.hoverHeight);
      en.y += (midY - en.y) * Math.min(1, dt * 0.008);
    }
    return;
  }

  // Stagger / Shield-Break Vulnerable Window (1.6x damage!)
  if (rt.staggerMs > 0) {
    rt.staggerMs = Math.max(0, rt.staggerMs - dt);
    en.aiState = 'recover';
    en.vx *= Math.pow(0.82, step);
    en.x = clampArenaX(en, en.x + en.vx * step);
    if (en.y < en.homeFloorY) {
      en.y = Math.min(en.homeFloorY, en.y + 4.8 * step);
    }
    en.grounded = en.y >= en.homeFloorY;
    if (rt.staggerMs <= 0) {
      rt.moveStage = 'reposition';
      rt.subTimerMs = 260;
    }
    return;
  }

  if (cutscenePlaying) {
    en.facing = dx < 0 ? -1 : 1;
    en.aiState = 'patrol';
    return;
  }

  const cycle =
    rt.phase === 3
      ? script.p3DesperationCycle
      : rt.phase === 2
        ? script.p2Cycle
        : script.p1Cycle;

  // Idle Reposition / Picking Next Scripted Move
  if (rt.moveStage === 'reposition' || rt.moveStage === 'recover' || !rt.activeMove) {
    rt.subTimerMs -= scaledDt;
    en.facing = dx < 0 ? -1 : 1;
    en.aiState = rt.moveStage === 'recover' ? 'recover' : 'patrol';

    // Movement behavior between attacks depends on Boss archetype!
    if (script.movementMode === 'hover_weaver' || script.movementMode === 'blink_assassin') {
      const targetHoverY = clampArenaY(
        en,
        room,
        en.homeFloorY - script.hoverHeight + Math.sin(ctx.now * 0.004) * 14
      );
      en.y += (targetHoverY - en.y) * Math.min(1, dt * 0.007);
      const idealDist = script.movementMode === 'hover_weaver' ? 145 : 115;
      const desiredX = clampArenaX(en, px + (dx >= 0 ? -idealDist : idealDist));
      en.x = clampArenaX(en, en.x + Math.max(-3.6, Math.min(3.6, (desiredX - en.x) * 0.05)) * step);
      en.grounded = false;
    } else {
      // Grounded hunter / juggernaut actively stalks player
      if (en.y < en.homeFloorY) {
        en.y = Math.min(en.homeFloorY, en.y + 5.2 * step);
      }
      en.grounded = en.y >= en.homeFloorY;
      const stalkSpd = script.movementMode === 'juggernaut_tank' ? 1.55 : 2.35;
      if (Math.abs(dx) > 95) {
        en.vx = Math.sign(dx) * stalkSpd;
      } else {
        en.vx *= Math.pow(0.84, step);
      }
      en.x = clampArenaX(en, en.x + en.vx * step);
    }

    if (rt.subTimerMs <= 0) {
      // Trigger brief desperation breather stagger after every full P3 loop so the fight has fair punish windows!
      if (rt.phase === 3 && rt.cycleIdx >= cycle.length) {
        rt.cycleIdx = 0;
        rt.desperationWaves += 1;
        rt.staggerMs = 2100;
        rt.moveStage = 'stagger';
        spawnRing(en.x, en.y - 26, 70, '#fde047', 340);
        return;
      }
      const nextSpec = cycle[rt.cycleIdx % cycle.length]!;
      rt.cycleIdx = (rt.cycleIdx + 1) % (rt.phase === 3 ? cycle.length + 1 : cycle.length);
      // Skip duplicate orbit_shield if shield is already active
      if (nextSpec.kind === 'orbit_shield' && rt.shieldHp > 0) {
        rt.subTimerMs = 80;
        return;
      }
      rt.activeMove = nextSpec;
      rt.subStep = 0;
      rt.moveStage = 'windup';
      rt.subTimerMs = Math.max(160, (nextSpec.telegraphMs ?? 380) / Math.sqrt(tempo));
      en.aiState = 'telegraph';
      en.vx = 0;
      en.vy = 0;
      beginMoveWindup(ctx, rt, script, nextSpec, bossCol, accentCol);
    }
    return;
  }

  // Execute Active Scripted Move
  const mv = rt.activeMove;
  rt.subTimerMs -= dt;

  // ---- 1. CHAIN DASH (Red-rail telegraphed multi-dash!) ----
  if (mv.kind === 'chain_dash') {
    const totalDashes = mv.count ?? 3;
    if (rt.moveStage === 'windup') {
      en.aiState = 'telegraph';
      en.vx *= Math.pow(0.76, step);
      en.x = clampArenaX(en, en.x + en.vx * step);
      if (rt.subTimerMs <= 0) {
        rt.moveStage = 'active';
        en.aiState = 'attack';
        en.vx = rt.dashVx;
        en.vy = rt.dashVy;
        rt.subTimerMs = 310;
        playSlash();
        earshotAudio.play('dash_whoosh', 0.95);
      }
    } else if (rt.moveStage === 'active') {
      en.aiState = 'attack';
      en.x += en.vx * step;
      en.y = clampArenaY(en, room, en.y + en.vy * step);
      spawnAfterimage(en.x, en.y, bossCol);
      // Leave trailing embers on P2/P3 dashes!
      if (rt.phase >= 2 && Math.random() < 0.24) {
        spawnProjectile({
          x: en.x,
          y: en.y - 24,
          vx: -en.vx * 0.12,
          vy: (Math.random() - 0.5) * 1.4,
          life: 1350,
          color: accentCol,
          kind: 'orb',
          radius: 4.5,
        });
      }
      const hitWall = en.x <= en.patrolMin || en.x >= en.patrolMax;
      if (hitWall || rt.subTimerMs <= 0) {
        en.x = clampArenaX(en, en.x);
        en.vx = 0;
        en.vy = 0;
        rt.subStep += 1;
        if (rt.subStep < totalDashes) {
          rt.moveStage = 'windup';
          rt.subTimerMs = Math.max(170, (mv.telegraphMs ?? 280) * 0.85);
          setupDashRail(ctx, rt, mv, bossCol);
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- 2. TELEPORT AMBUSH (Void Rift Circle -> Blink Slash + Cross Burst!) ----
  if (mv.kind === 'teleport_ambush') {
    const totalBlinks = mv.count ?? 3;
    if (rt.moveStage === 'windup') {
      en.aiState = 'telegraph';
      if (rt.subTimerMs <= 0) {
        // Blink right to telegraphed rift spot!
        spawnRing(en.x, en.y - 26, 42, bossCol, 220);
        en.x = rt.blinkTargetX;
        en.y = rt.blinkTargetY;
        en.facing = px < en.x ? -1 : 1;
        en.aiState = 'attack';
        rt.moveStage = 'active';
        rt.subTimerMs = 210;
        playSlash();
        earshotAudio.play('portal_warp', 0.9);
        addCameraShake(5.5, 160);
        spawnRing(en.x, en.y - 26, 58, accentCol, 260);
        // Cross + aimed slash burst!
        const spd = mv.speed ?? 5.6;
        const baseA = Math.atan2(targetY - (en.y - 26), px - en.x);
        const dirs = rt.phase >= 2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
        for (const off of dirs) {
          spawnProjectile({
            x: en.x,
            y: en.y - 26,
            vx: Math.cos(baseA + off) * spd,
            vy: Math.sin(baseA + off) * spd,
            life: 2200,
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
          rt.subTimerMs = Math.max(260, (mv.telegraphMs ?? 420) * 0.88);
          setupBlinkRift(ctx, rt, mv, bossCol);
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- 3. SLAM QUAKE (Multi-Hop Heavy Ground Slams + Twin Tall Shockwaves!) ----
  if (mv.kind === 'slam_quake') {
    const totalHops = mv.count ?? 2;
    if (rt.moveStage === 'windup') {
      en.aiState = 'jump';
      en.grounded = false;
      en.vy = -10.2;
      en.vx = Math.max(-6.4, Math.min(6.4, dx / 36));
      rt.moveStage = 'active';
      rt.subTimerMs = 1200;
      playDash();
    } else if (rt.moveStage === 'active') {
      en.vy += 0.42 * step;
      en.x = clampArenaX(en, en.x + en.vx * step);
      en.y += en.vy * step;
      spawnAfterimage(en.x, en.y, bossCol);
      if (en.y >= en.homeFloorY) {
        en.y = en.homeFloorY;
        en.vy = 0;
        en.vx = 0;
        en.grounded = true;
        addCameraShake(8.5, 240);
        playHit();
        earshotAudio.play('quake_slam', 0.95);
        spawnRing(en.x, en.homeFloorY - 2, 72, bossCol, 320);
        const wSpd = (mv.speed ?? 5.2) * (rt.phase >= 2 ? 1.15 : 1.0);
        for (const dir of [-1, 1] as const) {
          spawnProjectile({
            x: en.x + dir * 18,
            y: en.homeFloorY - 12,
            vx: dir * wSpd,
            vy: 0,
            life: 2400,
            color: bossCol,
            kind: 'wave',
            radius: 11,
          });
          if (rt.phase >= 2) {
            spawnProjectile({
              x: en.x + dir * 10,
              y: en.homeFloorY - 28,
              vx: dir * (wSpd * 0.72),
              vy: -5.4,
              life: 2200,
              color: accentCol,
              kind: 'bomb',
              gravity: 0.18,
              radius: 5.5,
            });
          }
        }
        rt.subStep += 1;
        if (rt.subStep < totalHops) {
          rt.moveStage = 'windup';
          rt.subTimerMs = 120;
        } else {
          finishMove(rt, mv, tempo);
        }
      }
    }
    return;
  }

  // ---- 4. LASER GRID (DoG Multi-Wave Laser Webs!) ----
  if (mv.kind === 'laser_grid') {
    const waves = mv.count ?? 1;
    if (rt.subTimerMs <= 0) {
      rt.subStep += 1;
      if (rt.subStep < waves) {
        rt.subTimerMs = Math.max(480, (mv.telegraphMs ?? 660) + 180);
        spawnLaserGridWave(ctx, rt, mv, bossCol, accentCol);
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 5. SWEEP BEAM (Moon Lord / SCal Sweeping Gigabeam!) ----
  if (mv.kind === 'sweep_beam') {
    const beams = mv.count ?? 1;
    if (rt.subTimerMs <= 0) {
      rt.subStep += 1;
      if (rt.subStep < beams) {
        rt.subTimerMs = (mv.telegraphMs ?? 640) + 980;
        spawnSweepBeamWave(ctx, mv, bossCol, accentCol, rt.subStep);
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 6. RING BURST (Multi-Wave Alternating Rotating Spiral Star Rings!) ----
  if (mv.kind === 'ring_burst') {
    const waves = mv.count ?? 2;
    if (rt.subTimerMs <= 0) {
      en.aiState = 'orbCast';
      fireRingBurstWave(ctx, rt, mv, bossCol, accentCol);
      rt.subStep += 1;
      if (rt.subStep < waves) {
        rt.subTimerMs = rt.phase === 3 ? 280 : 340;
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 7. CURTAIN WAVE (SCal Bullet-Hell Wave Curtain with Calibrated Safe Gaps!) ----
  if (mv.kind === 'curtain_wave') {
    const waves = mv.count ?? 2;
    if (rt.subTimerMs <= 0) {
      en.aiState = 'orbCast';
      fireCurtainWave(ctx, rt, mv, bossCol, accentCol);
      rt.subStep += 1;
      if (rt.subStep < waves) {
        rt.subTimerMs = rt.phase === 3 ? 420 : 520;
      } else {
        finishMove(rt, mv, tempo);
      }
    }
    return;
  }

  // ---- 8. ALL OTHER TIMED CASTS (pillar_barrage, meteor_rain, boomerang_storm, orbit_shield, homing_swarm, bouncing_chaos, summon_escorts) ----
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
      rt.shieldMaxHp = Math.max(22, Math.round(en.maxHp * 0.16));
      rt.shieldHp = rt.shieldMaxHp;
      rt.shieldUsedInP2 = true;
      earshotAudio.play('boss_laser_charge', 0.9);
      spawnRing(en.x, en.y - 28, 72, '#38bdf8', 360);
    } else if (mv.kind === 'homing_swarm') {
      fireHomingSwarm(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'bouncing_chaos') {
      fireBouncingChaos(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'summon_escorts' && summonEscort) {
      const toSpawn = Math.min(mv.count ?? 2, Math.max(0, 3 - activeNonBossCount));
      for (let i = 0; i < toSpawn; i++) {
        const sx = clampArenaX(en, en.x + (i === 0 ? -74 : 74));
        summonEscort(script.escortKind, sx, en.homeFloorY);
        spawnRing(sx, en.homeFloorY - 18, 36, accentCol, 280);
      }
      earshotAudio.play('portal_warp', 0.85);
    }
    finishMove(rt, mv, tempo);
  }
}

function finishMove(rt: BossRuntimeState, mv: BossMoveSpec, tempo: number): void {
  rt.activeMove = null;
  rt.moveStage = 'recover';
  rt.subTimerMs = Math.max(180, (mv.recoverMs ?? 480) / tempo);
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
  const spd = mv.speed ?? 10.5;
  const tx = px;
  const ty = Math.min(en.homeFloorY, Math.max(82, py));
  const ang = Math.atan2(ty - en.y, tx - en.x);
  en.facing = tx < en.x ? -1 : 1;
  rt.dashVx = Math.cos(ang) * spd;
  rt.dashVy = Math.sin(ang) * spd * 0.72;
  const railLen = 210;
  hazards.push({
    kind: 'dash_rail',
    x1: en.x,
    y1: en.y - 24,
    x2: clampArenaX(en, en.x + Math.cos(ang) * railLen),
    y2: clampArenaY(en, room, en.y - 24 + Math.sin(ang) * railLen * 0.72),
    color: bossCol,
    ageMs: 0,
    telegraphMs: Math.max(180, rt.subTimerMs),
    activeMs: 60,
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
  const bx = clampArenaX(en, px + side * (72 + Math.random() * 34));
  const by = clampArenaY(en, room, Math.min(en.homeFloorY, py - (rt.phase >= 2 ? 26 : 0)));
  rt.blinkTargetX = bx;
  rt.blinkTargetY = by;
  hazards.push({
    kind: 'rift_circle',
    x: bx,
    y: by - 24,
    radius: 30,
    color: bossCol,
    ageMs: 0,
    telegraphMs: Math.max(260, mv.telegraphMs ?? 420),
    activeMs: 180,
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
  const loX = Math.max(36, en.patrolMin - 30);
  const hiX = Math.min(room.width - 36, en.patrolMax + 30);
  const topY = Math.max(48, en.homeFloorY - 210);
  const botY = en.homeFloorY + 6;
  const count = Math.max(3, mv.density ?? 4);
  const tel = mv.telegraphMs ?? 660;
  const act = 300;
  const shift = (rt.subStep % 2) * 0.5;

  // Vertical laser columns with wide fair gaps!
  const spanX = Math.max(180, hiX - loX);
  for (let i = 0; i < count; i++) {
    const frac = (i + 0.35 + shift * 0.45) / count;
    const lx = loX + spanX * Math.min(0.95, Math.max(0.05, frac));
    hazards.push({
      kind: 'laser_line',
      x1: lx,
      y1: topY,
      x2: lx,
      y2: botY,
      width: 8,
      color: i % 2 === 0 ? bossCol : accentCol,
      ageMs: 0,
      telegraphMs: tel,
      activeMs: act,
    });
  }
  // Horizontal laser bands (leave safe jump/ground channels!)
  if (mv.dualAxis || rt.phase >= 2) {
    const hCount = rt.phase === 3 ? 3 : 2;
    for (let j = 0; j < hCount; j++) {
      const ly =
        j === 0
          ? Math.min(en.homeFloorY - 16, Math.max(topY + 24, py - 14))
          : topY + ((j + 0.5) / hCount) * (botY - topY - 40);
      hazards.push({
        kind: 'laser_line',
        x1: loX,
        y1: ly,
        x2: hiX,
        y2: ly,
        width: 8,
        color: accentCol,
        ageMs: 0,
        telegraphMs: tel + 110,
        activeMs: act,
      });
    }
  } else {
    // Single diagonal aimed laser right across player position
    const ang = Math.atan2(py - 16 - (en.y - 28), px - en.x);
    hazards.push({
      kind: 'laser_line',
      x1: en.x,
      y1: en.y - 28,
      x2: en.x + Math.cos(ang) * 460,
      y2: en.y - 28 + Math.sin(ang) * 460,
      width: 10,
      color: bossCol,
      ageMs: 0,
      telegraphMs: tel,
      activeMs: act + 60,
    });
  }
  earshotAudio.play('boss_laser_charge', 0.9);
}

function spawnSweepBeamWave(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string,
  waveIdx: number
): void {
  const { en, px, py, hazards } = ctx;
  const aim = Math.atan2(py - 16 - (en.y - 28), px - en.x);
  const sweepArc = 1.05 * (waveIdx % 2 === 0 ? 1 : -1);
  const tel = mv.telegraphMs ?? 660;
  hazards.push({
    kind: 'sweep_beam',
    ox: en.x,
    oy: en.y - 28,
    startAngle: aim - sweepArc * 0.62,
    endAngle: aim + sweepArc * 0.68,
    length: 440,
    width: 14,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
    activeMs: 920,
    followBossId: en.id,
  });
  if (mv.dualAxis) {
    hazards.push({
      kind: 'sweep_beam',
      ox: en.x,
      oy: en.y - 28,
      startAngle: aim + Math.PI - sweepArc * 0.55,
      endAngle: aim + Math.PI + sweepArc * 0.55,
      length: 380,
      width: 12,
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
  const { en, px, hazards } = ctx;
  const count = Math.max(4, mv.count ?? 5);
  const loX = Math.max(44, en.patrolMin - 16);
  const hiX = Math.max(loX + 180, en.patrolMax + 16);
  const span = hiX - loX;
  const tel = mv.telegraphMs ?? 600;
  // Guarantee at least one pillar tracks player X and rest form evenly gapped Flarenado columns!
  for (let i = 0; i < count; i++) {
    const cx =
      i === 0
        ? Math.max(loX + 18, Math.min(hiX - 18, px))
        : loX + ((i + 0.35) / count) * span;
    hazards.push({
      kind: 'pillar',
      x: cx,
      floorY: en.homeFloorY,
      width: 24,
      height: 195,
      color: i % 2 === 0 ? bossCol : accentCol,
      ageMs: 0,
      telegraphMs: tel + (i % 2) * 90,
      activeMs: 520,
    });
  }
  earshotAudio.play('boss_laser_charge', 0.8);
}

function fireRingBurstWave(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, spawnProjectile, spawnRing, playDash } = ctx;
  const n = Math.max(10, mv.density ?? 14);
  const spd = mv.speed ?? 4.6;
  rt.ringRotOffset += 0.24 * (rt.subStep % 2 === 0 ? 1 : -1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rt.ringRotOffset;
    spawnProjectile({
      x: en.x,
      y: en.y - 28,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 2700,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: i % 3 === 0 ? 'bolt' : 'orb',
      radius: 5.5,
      sineWave: Boolean(mv.special),
      waveAmp: mv.special ? 2.1 : 0,
      wavePhase: i * 0.7,
    });
  }
  spawnRing(en.x, en.y - 28, 48, bossCol, 240);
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
  const n = Math.max(6, mv.density ?? 8);
  const spd = mv.speed ?? 4.8;
  const loX = Math.max(36, en.patrolMin - 30);
  const hiX = Math.min(room.width - 36, en.patrolMax + 30);
  const topY = Math.max(46, en.homeFloorY - 210);
  const fromLeft = rt.subStep % 2 === 0;
  const startX = fromLeft ? loX : hiX;
  const dirX = fromLeft ? 1 : -1;
  // Leave a clear 2-slot jumpable gap!
  const gapIdx = 1 + ((rt.subStep * 2 + rt.phase) % Math.max(2, n - 2));

  for (let i = 0; i < n; i++) {
    if (i === gapIdx) continue;
    const pyLine = topY + (i / Math.max(1, n - 1)) * (en.homeFloorY - topY - 12);
    spawnProjectile({
      x: startX,
      y: pyLine,
      vx: dirX * spd,
      vy: 0,
      life: 3200,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 5.5,
      sineWave: true,
      waveAmp: 1.4,
      wavePhase: i * 0.5,
    });
  }
  if (mv.dualAxis) {
    const topN = Math.max(5, Math.floor(n * 0.75));
    const topGap = (rt.subStep + 2) % topN;
    for (let j = 0; j < topN; j++) {
      if (j === topGap) continue;
      const sx = loX + ((j + 0.5) / topN) * (hiX - loX);
      spawnProjectile({
        x: sx,
        y: topY,
        vx: (fromLeft ? 0.5 : -0.5),
        vy: spd * 0.78,
        life: 3000,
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
  const { en, px, spawnProjectile, playDash } = ctx;
  const count = Math.max(5, mv.count ?? 7);
  const spd = mv.speed ?? 4.8;
  const loX = Math.max(48, en.patrolMin - 10);
  const hiX = Math.max(loX + 160, en.patrolMax + 10);
  const topY = Math.max(44, en.homeFloorY - 220);

  for (let i = 0; i < count; i++) {
    const sx =
      i === 0
        ? px + (Math.random() - 0.5) * 30
        : loX + ((i + Math.random() * 0.6) / count) * (hiX - loX);
    spawnProjectile({
      x: sx,
      y: topY - (i % 3) * 18,
      vx: (px - sx) * 0.008 + (Math.random() - 0.5) * 1.4,
      vy: spd * (0.72 + Math.random() * 0.25),
      life: 1650 + (i % 3) * 180,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bomb',
      gravity: 0.07,
      radius: 6.5,
      splitOnExpire: Boolean(mv.special) && i % 2 === 0,
      splitCount: 4,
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
  const count = Math.max(4, mv.count ?? 6);
  const spd = mv.speed ?? 5.8;
  const baseA = Math.atan2(py - 16 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.24;
    const a = baseA + spread;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 2400,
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
  const count = Math.max(4, mv.count ?? 6);
  const spd = mv.speed ?? 4.2;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * 0.85 + (i / Math.max(1, count - 1)) * (Math.PI * 0.7);
    spawnProjectile({
      x: en.x,
      y: en.y - 34,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 2900,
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
  const count = Math.max(6, mv.count ?? 9);
  const spd = mv.speed ?? 5.0;
  const baseA = Math.atan2(py - 18 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const a = baseA + (i - (count - 1) / 2) * 0.28;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 1.2,
      life: 3200,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 6,
      gravity: 0.08,
      bouncesLeft: 3,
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

  ctx.restore();
}
