import { earshotAudio } from './earshotAudio';
import { playBossTelegraphWarnSfx } from './weaponSfx';
import {
  resolveBossAIScript,
  type BiomeBossAIScript,
  type BossFloorZoneTheme,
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
    }
  | {
      kind: 'arc_rail';
      points: Array<{ x: number; y: number }>;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
    }
  | {
      kind: 'gravity_vortex';
      x: number;
      y: number;
      radius: number;
      pullStrength: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'floor_zone';
      x1: number;
      x2: number;
      floorY: number;
      height: number;
      theme: BossFloorZoneTheme;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'sweeper_wheel';
      x: number;
      y: number;
      vx: number;
      radius: number;
      onCeiling?: boolean;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'phantom_clone';
      x: number;
      y: number;
      vx: number;
      vy: number;
      facing: -1 | 1;
      color: string;
      accentColor: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    }
  | {
      kind: 'time_stop_field';
      x: number;
      y: number;
      radius: number;
      color: string;
      ageMs: number;
      telegraphMs: number;
      activeMs: number;
      firedSfx?: boolean;
    };

const MAX_BOSS_HAZARDS = 48;
function pushBossHazard(hazards: BossArenaHazard[], h: BossArenaHazard): void {
  if (hazards.length >= MAX_BOSS_HAZARDS) hazards.shift();
  hazards.push(h);
}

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
  shieldMaxCores: number;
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
  /** Parametric path trajectory waypoints for swoop_arc / zigzag_blitz / boomerang_dive / figure8_ram / pinball_ricochet */
  dashWaypoints: Array<{ x: number; y: number }>;
  dashElapsedMs: number;
  dashDurationMs: number;
  dashLiftStartY: number;
  dashLiftTargetY: number;
  dashWindupTotalMs: number;
  pinballBouncesLeft: number;
  /** Phase shift shockwave & PHASE II / III banner countdown (~1100ms, purely visual) */
  phaseBannerMs: number;
  /** Pre-attack danger glint countdown & aim target for high-danger windups (purely visual) */
  dangerGlintMs: number;
  dangerGlintMaxMs: number;
  dangerGlintKind: 'none' | 'charge' | 'slam' | 'laser' | 'barrage';
  dangerAimX: number;
  dangerAimY: number;
}

const PHASE_BANNER_DURATION_MS = 1100;
const PHASE_SHOCKWAVE_DURATION_MS = 680;

/** 3x5 integer-pixel bitmap font (bit2=col0, bit1=col1, bit0=col2) for crisp zero-allocation PHASE II / III banners */
const PIXEL_GLYPHS_3X5: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  P: [0b111, 0b101, 0b111, 0b100, 0b100],
  H: [0b101, 0b101, 0b111, 0b101, 0b101],
  A: [0b010, 0b101, 0b111, 0b101, 0b101],
  S: [0b111, 0b100, 0b111, 0b001, 0b111],
  E: [0b111, 0b100, 0b110, 0b100, 0b111],
  I: [0b111, 0b010, 0b010, 0b010, 0b111],
};

function triggerDangerGlint(
  rt: BossRuntimeState,
  kind: BossRuntimeState['dangerGlintKind'],
  durationMs: number,
  aimX: number,
  aimY: number
): void {
  const dur = Math.max(140, Math.round(durationMs));
  rt.dangerGlintKind = kind;
  rt.dangerGlintMs = dur;
  rt.dangerGlintMaxMs = dur;
  rt.dangerAimX = aimX;
  rt.dangerAimY = aimY;
  if (kind !== 'none') {
    playBossTelegraphWarnSfx();
  }
}

function clearDangerGlint(rt: BossRuntimeState): void {
  rt.dangerGlintMs = 0;
  rt.dangerGlintMaxMs = 0;
  rt.dangerGlintKind = 'none';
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

function getBossArenaBounds(
  en: ActiveEnemy,
  room: RoguelikeRoomDef
): { minX: number; maxX: number; minY: number; maxY: number } {
  const halfW = en.w * 0.5;
  const minX = 30 + halfW;
  const maxX = Math.max(minX + 80, room.width - 30 - halfW);
  const maxY = Math.min(room.height - 32, en.homeFloorY);
  const minY = Math.min(maxY - 24, 28 + en.h);
  return { minX, maxX, minY, maxY };
}

function clampArenaX(room: RoguelikeRoomDef, x: number, en?: ActiveEnemy): number {
  const lo = en ? 30 + en.w * 0.5 : 36;
  const hi = Math.max(lo + 80, en ? room.width - 30 - en.w * 0.5 : room.width - 36);
  if (!Number.isFinite(x)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, x));
}

function clampArenaY(en: ActiveEnemy, room: RoguelikeRoomDef, y: number): number {
  const { minY, maxY } = getBossArenaBounds(en, room);
  if (!Number.isFinite(y)) return Number.isFinite(maxY) ? maxY : room.height - 32;
  return Math.max(minY, Math.min(maxY, y));
}

/** Refresh-rate-invariant per-frame probability check (matches 60Hz chance `p60` on 120Hz/240Hz). */
function rollPerFrameChance(p60: number, dt: number): boolean {
  const frameStep = Math.max(0.05, dt / 16.667);
  return Math.random() < 1 - Math.pow(1 - p60, frameStep);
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
      shieldMaxCores: 0,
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
      dashWaypoints: [],
      dashElapsedMs: 0,
      dashDurationMs: 600,
      dashLiftStartY: en.y,
      dashLiftTargetY: en.y,
      dashWindupTotalMs: 0,
      pinballBouncesLeft: 0,
      phaseBannerMs: 0,
      dangerGlintMs: 0,
      dangerGlintMaxMs: 0,
      dangerGlintKind: 'none',
      dangerAimX: en.x,
      dangerAimY: en.y - 24,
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
  if (!Number.isFinite(dmg) || dmg <= 0) {
    return { hpDmg: 0, shieldHit: false, shieldShattered: false, staggerBonus: false };
  }
  const safeDmg = Math.min(dmg, 1e9);
  const rt = en.bossRuntime;
  if (!rt) {
    return { hpDmg: safeDmg, shieldHit: false, shieldShattered: false, staggerBonus: false };
  }
  if (rt.staggerMs > 0) {
    // 1.6x Calamity punish window!
    return {
      hpDmg: Math.round(safeDmg * 1.6 * 10) / 10,
      shieldHit: false,
      shieldShattered: false,
      staggerBonus: true,
    };
  }
  if (rt.shieldHp > 0) {
    rt.shieldHp = Math.max(0, rt.shieldHp - safeDmg);
    const ratio = rt.shieldMaxHp > 0 ? rt.shieldHp / rt.shieldMaxHp : 0;
    const baseCores = Math.max(1, rt.shieldMaxCores || rt.shieldCores);
    rt.shieldCores = rt.shieldHp <= 0 ? 0 : Math.max(1, Math.ceil(ratio * baseCores));
    if (rt.shieldHp <= 0) {
      rt.staggerMs = 1250;
      rt.moveStage = 'stagger';
      rt.subTimerMs = 1250;
      rt.activeMove = null;
      rt.antiKiteStage = 0;
      rt.antiKiteTimerMs = 0;
      clearDangerGlint(rt);
      en.aiState = 'recover';
      earshotAudio.play('boss_shield_break', 1.0);
      return {
        hpDmg: Math.max(0.5, Math.round(safeDmg * 0.6 * 10) / 10),
        shieldHit: true,
        shieldShattered: true,
        staggerBonus: false,
      };
    }
    return {
      hpDmg: Math.max(0.4, Math.round(safeDmg * 0.45 * 10) / 10),
      shieldHit: true,
      shieldShattered: false,
      staggerBonus: false,
    };
  }
  return { hpDmg: safeDmg, shieldHit: false, shieldShattered: false, staggerBonus: false };
}

/**
 * Advances one tick of the Calamity 24-Boss Independent AI State Machine.
 */
export function updateCalamityBossAI(rawCtx: CalamityBossUpdateCtx): void {
  if (!Number.isFinite(rawCtx.en.hp) || rawCtx.en.hp <= 0) return;
  const safeRoomW =
    Number.isFinite(rawCtx.room.width) && rawCtx.room.width > 0 ? rawCtx.room.width : 960;
  const safeRoomH =
    Number.isFinite(rawCtx.room.height) && rawCtx.room.height > 0 ? rawCtx.room.height : 420;
  const fallbackFloorY = Number.isFinite(rawCtx.en.homeFloorY)
    ? rawCtx.en.homeFloorY
    : safeRoomH - 32;
  if (!Number.isFinite(rawCtx.en.homeFloorY)) rawCtx.en.homeFloorY = fallbackFloorY;
  if (!Number.isFinite(rawCtx.en.x)) rawCtx.en.x = safeRoomW * 0.5;
  if (!Number.isFinite(rawCtx.en.y)) rawCtx.en.y = fallbackFloorY;
  if (!Number.isFinite(rawCtx.en.vx)) rawCtx.en.vx = 0;
  if (!Number.isFinite(rawCtx.en.vy)) rawCtx.en.vy = 0;

  const playerCoordsValid = Number.isFinite(rawCtx.px) && Number.isFinite(rawCtx.py);
  const safePx = Number.isFinite(rawCtx.px) ? rawCtx.px : rawCtx.en.x;
  const safePy = Number.isFinite(rawCtx.py) ? rawCtx.py : fallbackFloorY;
  const safeDt = Number.isFinite(rawCtx.dt) && rawCtx.dt > 0 ? Math.min(rawCtx.dt, 100) : 0;
  const safeStep =
    Number.isFinite(rawCtx.step) && rawCtx.step >= 0
      ? Math.min(rawCtx.step, 6)
      : safeDt / 16.667;
  const ctx: CalamityBossUpdateCtx =
    safeDt === rawCtx.dt &&
    safeStep === rawCtx.step &&
    safePx === rawCtx.px &&
    safePy === rawCtx.py
      ? rawCtx
      : { ...rawCtx, px: safePx, py: safePy, dt: safeDt, step: safeStep };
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
  if (rt.phaseBannerMs > 0) {
    rt.phaseBannerMs = Math.max(0, rt.phaseBannerMs - dt);
  }
  if (rt.dangerGlintMs > 0) {
    rt.dangerGlintMs = Math.max(0, rt.dangerGlintMs - dt);
    if (rt.dangerGlintMs <= 0) {
      rt.dangerGlintKind = 'none';
    }
  }

  if (!playerCoordsValid) return;

  // Advance timers
  const tempo = script.tempoMult * (rt.phase === 3 ? 1.32 : rt.phase === 2 ? 1.18 : 1.04);
  const scaledDt = dt * tempo;

  // Check Phase Transitions (P1 -> P2 at 55%, P2 -> P3 Desperation at 25%)
  const hpRatio = en.hp / Math.max(1, en.maxHp);
  const desiredPhase: 1 | 2 | 3 = hpRatio <= 0.25 ? 3 : hpRatio <= 0.55 ? 2 : 1;
  if (desiredPhase > rt.phase && !cutscenePlaying && rt.staggerMs <= 0) {
    rt.phase = desiredPhase;
    rt.cycleIdx = 0;
    rt.activeMove = null;
    rt.moveStage = 'reposition';
    rt.phaseTransitionMs = 520;
    rt.phaseBannerMs = PHASE_BANNER_DURATION_MS;
    rt.subTimerMs = 520;
    rt.staggerMs = 0;
    rt.closeCampMs = 0;
    rt.farKiteMs = 0;
    rt.antiKiteStage = 0;
    rt.antiKiteTimerMs = 0;
    clearDangerGlint(rt);
    en.aiState = 'telegraph';
    en.vx = 0;
    en.vy = 0;
    earshotAudio.play('boss_roar', 1.0);
    addCameraShake(desiredPhase === 3 ? 13 : 9.5, 420);
    spawnRing(en.x, en.y - 28, desiredPhase === 3 ? 128 : 92, desiredPhase === 3 ? '#f43f5e' : accentCol, 420);
    spawnRing(en.x, en.y - 28, 64, '#ffffff', 320);

    // Notify HUD/audio layers cleanly with zero circular imports
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      const bossName = en.biomeBoss?.name ?? en.displayName;
      window?.dispatchEvent?.(
        new CustomEvent('furry-dungeon-boss-phase', {
          detail: { phase: desiredPhase, bossName },
        })
      );
    }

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
    for (let hi = hazards.length - 1; hi >= 0; hi--) {
      const h = hazards[hi]!;
      if (
        h.kind === 'dash_rail' ||
        h.kind === 'arc_rail' ||
        (h.kind === 'rift_circle' && h.ageMs < h.telegraphMs) ||
        (h.kind === 'sweep_beam' && h.followBossId === en.id)
      ) {
        hazards.splice(hi, 1);
      }
    }
    return;
  }

  // Phase transition roar glide
  if (rt.phaseTransitionMs > 0) {
    rt.phaseTransitionMs = Math.max(0, rt.phaseTransitionMs - dt);
    en.facing = dx < 0 ? -1 : 1;
    // Reposition swiftly away from player to create dramatic phase spacing!
    const escapeX = px < room.width * 0.5 ? room.width * 0.76 : room.width * 0.24;
    en.x = clampArenaX(room, en.x + (escapeX - en.x) * Math.min(1, dt * 0.011), en);
    const midY = clampArenaY(en, room, en.homeFloorY - Math.max(48, script.hoverHeight));
    en.y += (midY - en.y) * Math.min(1, dt * 0.01);
    return;
  }

  // Shield-Break Stagger Vulnerable Window (1.25s crisp 1.6x damage window!)
  if (rt.staggerMs > 0) {
    rt.staggerMs = Math.max(0, rt.staggerMs - dt);
    en.aiState = 'recover';
    en.vx *= Math.pow(0.84, step);
    en.x = clampArenaX(room, en.x + en.vx * step, en);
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
    (rt.moveStage === 'active' || rt.moveStage === 'windup') &&
    (rt.activeMove.kind === 'chain_dash' ||
      rt.activeMove.kind === 'slam_quake' ||
      rt.activeMove.kind === 'sweep_beam' ||
      rt.activeMove.kind === 'teleport_ambush');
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
          rt.shieldMaxCores = script.shieldCoreCount;
          rt.shieldMaxHp = Math.max(60, Math.round(en.maxHp * 0.13));
          rt.shieldHp = rt.shieldMaxHp;
          earshotAudio.play('boss_laser_charge', 0.95);
          spawnRing(en.x, en.y - 28, 86, '#38bdf8', 360);
        }
      }
      const nextSpec = cycle[rt.cycleIdx % cycle.length]!;
      rt.cycleIdx = (rt.cycleIdx + 1) % (rt.phase === 3 ? cycle.length + 1 : cycle.length);
      // Skip duplicate orbit_shield if shield is already active or already cast once in Phase 2
      if (
        nextSpec.kind === 'orbit_shield' &&
        (rt.shieldHp > 0 || (rt.phase === 2 && rt.shieldUsedInP2))
      ) {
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

  // ---- 1. SIGNATURE TRAJECTORY DASHES (straight / swoop_arc / zigzag_blitz / boomerang_dive / pinball_ricochet / figure8_ram) ----
  if (mv.kind === 'chain_dash') {
    const style = mv.dashStyle ?? 'straight';
    const isParametric =
      style === 'swoop_arc' ||
      style === 'zigzag_blitz' ||
      style === 'boomerang_dive' ||
      style === 'figure8_ram';
    const totalDashes =
      style === 'pinball_ricochet' || isParametric
        ? Math.max(1, mv.count ?? (rt.phase >= 2 ? 2 : 1))
        : Math.max(3, (mv.count ?? 3) + (rt.phase >= 2 ? 1 : 0));

    if (rt.moveStage === 'windup') {
      en.aiState = 'telegraph';
      en.vx *= Math.pow(0.84, step);
      en.x = clampArenaX(room, en.x + en.vx * step, en);
      if (style === 'swoop_arc' && rt.dashWindupTotalMs > 0) {
        const liftT = Math.max(0, Math.min(1, 1 - rt.subTimerMs / rt.dashWindupTotalMs));
        const easedLift = 1 - (1 - liftT) * (1 - liftT);
        en.y = clampArenaY(
          en,
          room,
          rt.dashLiftStartY + (rt.dashLiftTargetY - rt.dashLiftStartY) * easedLift
        );
        en.grounded = en.y >= en.homeFloorY - 2;
      }
      if (rt.subTimerMs <= 0) {
        rt.moveStage = 'active';
        en.aiState = 'attack';
        clearDangerGlint(rt);
        rt.dashElapsedMs = 0;
        if (isParametric) {
          rt.subTimerMs = rt.dashDurationMs;
        } else if (style === 'pinball_ricochet') {
          en.vx = rt.dashVx;
          en.vy = rt.dashVy;
          rt.pinballBouncesLeft = rt.phase === 3 ? 5 : 4;
          rt.subTimerMs = 1550;
        } else {
          en.vx = rt.dashVx;
          en.vy = rt.dashVy;
          rt.subTimerMs = 560;
        }
        playSlash();
        earshotAudio.play('dash_whoosh', 0.98);
      }
    } else if (rt.moveStage === 'active') {
      en.aiState = 'attack';
      if (isParametric && rt.dashWaypoints.length >= 2) {
        rt.dashElapsedMs += dt;
        const prog = Math.min(1, rt.dashElapsedMs / Math.max(1, rt.dashDurationMs));
        const segFloat = prog * (rt.dashWaypoints.length - 1);
        const idx = Math.min(rt.dashWaypoints.length - 2, Math.floor(segFloat));
        const frac = segFloat - idx;
        const p0 = rt.dashWaypoints[idx]!;
        const p1 = rt.dashWaypoints[idx + 1]!;
        const nx = p0.x + (p1.x - p0.x) * frac;
        const ny = p0.y + (p1.y - p0.y) * frac;
        en.facing = nx >= en.x ? 1 : -1;
        en.x = clampArenaX(room, nx, en);
        en.y = clampArenaY(en, room, ny);
        en.grounded = en.y >= en.homeFloorY - 2;
        spawnAfterimage(en.x, en.y, bossCol);

        // Style-specific trail emissions!
        if (style === 'swoop_arc' && en.y >= en.homeFloorY - 28 && rollPerFrameChance(0.45, dt)) {
          spawnProjectile({
            x: en.x,
            y: en.homeFloorY - 10,
            vx: (Math.random() - 0.5) * 3.4,
            vy: -3.8 - Math.random() * 2.2,
            life: 2400,
            color: accentCol,
            kind: 'orb',
            gravity: 0.14,
            radius: 5.5,
          });
        } else if (rollPerFrameChance(rt.phase >= 2 ? 0.32 : 0.2, dt)) {
          spawnProjectile({
            x: en.x,
            y: en.y - 24,
            vx: (Math.random() - 0.5) * 2.2,
            vy: (Math.random() - 0.5) * 2.2,
            life: 2600,
            color: style === 'figure8_ram' ? '#fde047' : accentCol,
            kind: style === 'zigzag_blitz' ? 'bolt' : 'orb',
            radius: 5,
          });
        }

        if (prog >= 1) {
          rt.subStep += 1;
          if (rt.subStep < totalDashes) {
            rt.moveStage = 'windup';
            rt.subTimerMs = Math.max(180, (mv.telegraphMs ?? 300) * 0.85);
            setupSignatureDash(ctx, rt, mv, bossCol);
          } else {
            finishMove(rt, mv, tempo);
          }
        }
      } else if (style === 'pinball_ricochet') {
        en.x += en.vx * step;
        en.y += en.vy * step;
        en.facing = en.vx >= 0 ? 1 : -1;
        en.grounded = false;
        spawnAfterimage(en.x, en.y, bossCol);
        const bounds = getBossArenaBounds(en, room);
        let bounced = false;
        if (en.x <= bounds.minX) {
          en.x = bounds.minX;
          en.vx = Math.abs(en.vx);
          bounced = true;
        } else if (en.x >= bounds.maxX) {
          en.x = bounds.maxX;
          en.vx = -Math.abs(en.vx);
          bounced = true;
        }
        if (en.y <= bounds.minY) {
          en.y = bounds.minY;
          en.vy = Math.abs(en.vy);
          bounced = true;
        } else if (en.y >= bounds.maxY) {
          en.y = bounds.maxY;
          en.vy = -Math.abs(en.vy);
          bounced = true;
        }
        if (bounced) {
          rt.pinballBouncesLeft -= 1;
          playHit();
          addCameraShake(6.5, 160);
          spawnRing(en.x, en.y - 24, 58, accentCol, 240);
          const shrap = rt.phase === 3 ? 8 : 6;
          for (let si = 0; si < shrap; si++) {
            const sa = (si / shrap) * Math.PI * 2 + rt.ringRotOffset;
            spawnProjectile({
              x: en.x,
              y: en.y - 24,
              vx: Math.cos(sa) * 4.8,
              vy: Math.sin(sa) * 4.8,
              life: 3200,
              color: si % 2 === 0 ? bossCol : accentCol,
              kind: 'orb',
              radius: 5,
            });
          }
          // Slightly re-angle toward player on bounce so player can't hide in center!
          if (rt.pinballBouncesLeft > 0) {
            const toP = Math.atan2(targetY - (en.y - 24), px - en.x);
            const sp = Math.max(12.5, Math.hypot(en.vx, en.vy));
            en.vx = en.vx * 0.65 + Math.cos(toP) * sp * 0.35;
            en.vy = en.vy * 0.65 + Math.sin(toP) * sp * 0.35;
            const norm = Math.hypot(en.vx, en.vy) || 1;
            en.vx = (en.vx / norm) * sp;
            en.vy = (en.vy / norm) * sp;
          }
        }
        if (rt.pinballBouncesLeft <= 0 || rt.subTimerMs <= 0) {
          en.vx = 0;
          en.vy = 0;
          rt.subStep += 1;
          if (rt.subStep < totalDashes) {
            rt.moveStage = 'windup';
            rt.subTimerMs = Math.max(180, (mv.telegraphMs ?? 300) * 0.85);
            setupSignatureDash(ctx, rt, mv, bossCol);
          } else {
            finishMove(rt, mv, tempo);
          }
        }
      } else {
        // Classic high-speed straight multi-dash
        en.x += en.vx * step;
        en.y = clampArenaY(en, room, en.y + en.vy * step);
        spawnAfterimage(en.x, en.y, bossCol);
        if (rollPerFrameChance(rt.phase >= 2 ? 0.34 : 0.18, dt)) {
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
        const bounds = getBossArenaBounds(en, room);
        const hitWall = (en.x <= bounds.minX && en.vx <= 0) || (en.x >= bounds.maxX && en.vx >= 0);
        if (hitWall || rt.subTimerMs <= 0) {
          en.x = clampArenaX(room, en.x, en);
          en.vx = 0;
          en.vy = 0;
          rt.subStep += 1;
          if (rt.subStep < totalDashes) {
            rt.moveStage = 'windup';
            rt.subTimerMs = Math.max(135, (mv.telegraphMs ?? 240) * 0.78);
            setupSignatureDash(ctx, rt, mv, bossCol);
          } else {
            finishMove(rt, mv, tempo);
          }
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
        clearDangerGlint(rt);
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
      en.aiState = 'telegraph';
      if (rt.subTimerMs <= 0) {
        en.aiState = 'jump';
        en.grounded = false;
        en.vy = -11.4;
        en.vx = Math.max(-9.4, Math.min(9.4, dx / 28));
        rt.moveStage = 'active';
        rt.subTimerMs = 1350;
        triggerDangerGlint(rt, 'slam', 260, en.x + en.vx * 14, en.homeFloorY);
        playDash();
      }
    } else if (rt.moveStage === 'active') {
      const slamBounds = getBossArenaBounds(en, room);
      const landedOnTerrace =
        Boolean(en.grounded) && en.vy <= 0.05 && rt.subTimerMs < 1350 - 120;
      if (!landedOnTerrace) {
        en.vy += 0.44 * step;
        en.x = clampArenaX(room, en.x + en.vx * step, en);
        en.y = Math.max(slamBounds.minY, en.y + en.vy * step);
        if (en.y <= slamBounds.minY && en.vy < 0) en.vy = 0;
        spawnAfterimage(en.x, en.y, bossCol);
        // Downward plunge pre-impact danger glint so players can time jump / dash iframes cleanly!
        if (en.vy > 1.8 && en.y < en.homeFloorY - 6) {
          const estFallMs = Math.max(90, Math.min(340, ((en.homeFloorY - en.y) / Math.max(2, en.vy)) * 16.667));
          if (rt.dangerGlintKind !== 'slam' || rt.dangerGlintMs <= 0) {
            triggerDangerGlint(rt, 'slam', estFallMs, en.x, en.homeFloorY);
          } else {
            rt.dangerAimX = en.x;
            rt.dangerAimY = en.homeFloorY;
            rt.dangerGlintMs = Math.min(rt.dangerGlintMs, estFallMs);
          }
        }
      }
      if (en.y >= en.homeFloorY || rt.subTimerMs <= 0 || landedOnTerrace) {
        if (en.y >= en.homeFloorY) {
          en.y = en.homeFloorY;
        }
        const landY = en.y;
        en.vy = 0;
        en.vx = 0;
        en.grounded = true;
        clearDangerGlint(rt);
        addCameraShake(9.5, 240);
        playHit();
        earshotAudio.play('quake_slam', 0.98);
        spawnRing(en.x, landY - 2, 82, bossCol, 320);
        const wSpd = (mv.speed ?? 6.0) * (rt.phase >= 2 ? 1.2 : 1.05);
        for (const dir of [-1, 1] as const) {
          // Screen-wide tall shockwave!
          spawnProjectile({
            x: en.x + dir * 18,
            y: landY - 12,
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
              y: landY - 28,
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
        const beamActiveMs = Math.max(460, Math.round(920 / Math.max(0.5, mv.speed ?? 1)));
        rt.subTimerMs = (mv.telegraphMs ?? 580) + beamActiveMs;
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
        triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, targetY);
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
        triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, targetY);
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
      rt.shieldMaxCores = cores;
      rt.shieldMaxHp = Math.max(65, Math.round(en.maxHp * 0.14));
      rt.shieldHp = rt.shieldMaxHp;
      rt.shieldUsedInP2 = true;
      earshotAudio.play('boss_laser_charge', 0.95);
      spawnRing(en.x, en.y - 28, 80, '#38bdf8', 360);
    } else if (mv.kind === 'homing_swarm') {
      fireHomingSwarm(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'bouncing_chaos') {
      fireBouncingChaos(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'spear_array') {
      fireSpearArray(ctx, rt, mv, bossCol, accentCol);
    } else if (mv.kind === 'vortex_spiral') {
      fireVortexSpiral(ctx, rt, mv, bossCol, accentCol);
    } else if (mv.kind === 'glitch_turn_volley') {
      fireGlitchTurnVolley(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'minefield_burst') {
      fireMinefieldBurst(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'bloom_petals') {
      fireBloomPetals(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'gravity_vortex') {
      spawnGravityVortex(ctx, rt, mv, bossCol, accentCol);
    } else if (mv.kind === 'time_stop_barrage') {
      spawnTimeStopBarrage(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'floor_hazard_zone') {
      spawnFloorHazardZone(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'phantom_pincer') {
      spawnPhantomPincer(ctx, mv, bossCol, accentCol);
    } else if (mv.kind === 'arena_sweeper') {
      spawnArenaSweeper(ctx, mv, bossCol, accentCol);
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
  clearDangerGlint(rt);
  // Crisp Hollow-Knight / Calamity musical rhythm cadence: readable beat between distinct attacks!
  rt.subTimerMs = Math.max(190, Math.round(((mv.recoverMs ?? 360) * 0.68) / tempo));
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
    const desiredX = clampArenaX(room, orbitX, en);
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
    en.x = clampArenaX(room, en.x + en.vx * step, en);
    en.y = clampArenaY(en, room, en.y + en.vy * step);
    en.grounded = false;
    if (Math.hypot(en.vx, en.vy) > 4.6 && rollPerFrameChance(0.28, dt)) {
      spawnAfterimage(en.x, en.y, bossCol);
    }
    return;
  }

  // Grounded Hunter & Juggernaut Tank: relentless sprinting + periodic vaulting hops across the map!
  const isJugg = script.movementMode === 'juggernaut_tank';
  if (!en.grounded) {
    const bounds = getBossArenaBounds(en, room);
    en.vy += 0.42 * step;
    en.x = clampArenaX(room, en.x + en.vx * step, en);
    en.y = Math.max(bounds.minY, en.y + en.vy * step);
    if (en.y <= bounds.minY && en.vy < 0) en.vy = 0;
    if (Math.abs(en.vx) > 4.5 && rollPerFrameChance(0.3, dt)) {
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
  en.x = clampArenaX(room, en.x + en.vx * step, en);
  // If boss sprints off a solid terrace edge above homeFloorY, release grounded so gravity resumes cleanly
  if (en.y < en.homeFloorY) {
    const halfW = en.w * 0.5;
    const supportedByTerrace = room.platforms.some(
      (p) =>
        !p.oneWay &&
        !p.bounce &&
        en.x + halfW > p.x &&
        en.x - halfW < p.x + p.w &&
        Math.abs(en.y - p.y) <= 3
    );
    if (!supportedByTerrace) {
      en.grounded = false;
    }
  }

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
      : room.width * (0.1 + Math.random() * 0.22),
    en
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
  for (let hi = hazards.length - 1; hi >= 0; hi--) {
    const h = hazards[hi]!;
    if (
      h.kind === 'dash_rail' ||
      h.kind === 'arc_rail' ||
      (h.kind === 'rift_circle' && h.ageMs < h.telegraphMs) ||
      (h.kind === 'sweep_beam' && h.followBossId === en.id)
    ) {
      hazards.splice(hi, 1);
    }
  }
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
  const tx = clampArenaX(room, px + side * 68, en);
  const ty = clampArenaY(en, room, Math.min(en.homeFloorY, py));
  rt.antiKiteTargetX = tx;
  rt.antiKiteTargetY = ty;

  // PRE-BLINK VISUAL & AUDIO TELEGRAPH: Boss charge ring + Warp Dash Rail + Rift Circle beside player!
  triggerDangerGlint(rt, 'charge', preWarnMs, tx, ty - 24);
  spawnRing(en.x, en.y - 26, 66, '#fde047', preWarnMs);
  spawnRing(en.x, en.y - 26, 44, bossCol, preWarnMs);
  pushBossHazard(hazards, {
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
  pushBossHazard(hazards, {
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
      triggerDangerGlint(rt, 'barrage', postWarnMs, px, targetY);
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
      const railEndX = clampArenaX(room, en.x + Math.cos(dashAng) * railLen, en);
      const railEndY = clampArenaY(en, room, en.y - 24 + Math.sin(dashAng) * railLen * 0.8);
      triggerDangerGlint(rt, 'charge', dashWarnMs, railEndX, railEndY);
      pushBossHazard(hazards, {
        kind: 'dash_rail',
        x1: en.x,
        y1: en.y - 24,
        x2: railEndX,
        y2: railEndY,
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
      clearDangerGlint(rt);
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
    if (rollPerFrameChance(0.36, dt)) {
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
    const bounds = getBossArenaBounds(en, room);
    const hitWall = (en.x <= bounds.minX && en.vx <= 0) || (en.x >= bounds.maxX && en.vx >= 0);
    if (hitWall || rt.antiKiteTimerMs <= 0) {
      en.x = clampArenaX(room, en.x, en);
      en.vx = 0;
      en.vy = 0;
      en.facing = px < en.x ? -1 : 1;

      // HIT 3 FINISHER: Full-Screen X-Cross Diagonal Laser centered on player + 12-Way Finisher Star Ring!
      const diagLen = Math.hypot(room.width, room.height);
      const cx = px;
      const cy = py - 16;
      const xTel = rt.phase === 3 ? 430 : 500;
      for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
        pushBossHazard(hazards, {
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
  const { en, room, px, py, spawnRing } = ctx;
  spawnRing(en.x, en.y - 28, 42, accentCol, 260);
  if (mv.kind === 'chain_dash') {
    setupSignatureDash(ctx, rt, mv, bossCol);
    earshotAudio.play('boss_laser_charge', 0.68);
  } else if (mv.kind === 'teleport_ambush') {
    setupBlinkRift(ctx, rt, mv, bossCol);
  } else if (mv.kind === 'laser_grid') {
    rt.subTimerMs = (mv.telegraphMs ?? 660) + 200;
    spawnLaserGridWave(ctx, rt, mv, bossCol, accentCol);
  } else if (mv.kind === 'sweep_beam') {
    const beamActiveMs = Math.max(460, Math.round(920 / Math.max(0.5, mv.speed ?? 1)));
    rt.subTimerMs = (mv.telegraphMs ?? 640) + beamActiveMs + 60;
    spawnSweepBeamWave(ctx, mv, bossCol, accentCol, 0);
  } else if (mv.kind === 'pillar_barrage') {
    // Spawn pillars immediately during windup so their built-in telegraph handles warning cleanly!
    const tel = mv.telegraphMs ?? 600;
    rt.subTimerMs = tel + 260;
    triggerDangerGlint(rt, 'barrage', tel, px, en.homeFloorY - 20);
    spawnPillarBarrage(ctx, mv, bossCol, accentCol);
    // Mark subStep so post-windup doesn't double-spawn
    rt.activeMove = { ...mv, kind: 'ring_burst', count: 1, density: 8, speed: 4.2, recoverMs: mv.recoverMs };
  } else if (mv.kind === 'slam_quake') {
    triggerDangerGlint(rt, 'slam', Math.max(220, rt.subTimerMs), en.x, en.homeFloorY);
  } else if (mv.kind === 'spear_array') {
    // Signature Radiant Crown Windup
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
    spawnRing(en.x, en.y - 34, 68, '#fef08a', 340);
    spawnRing(en.x, en.y - 34, 44, bossCol, 280);
    earshotAudio.play('boss_laser_charge', 0.85);
  } else if (mv.kind === 'vortex_spiral') {
    // Signature Double Spiral Ring Windup
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
    spawnRing(en.x, en.y - 30, 62, bossCol, 320);
    spawnRing(en.x, en.y - 30, 34, '#ffffff', 240);
    earshotAudio.play('dash_whoosh', 0.75);
  } else if (mv.kind === 'glitch_turn_volley') {
    // Digital Cyber Glitch Flash Windup
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
    spawnRing(en.x, en.y - 28, 56, '#22d3ee', 300);
    spawnRing(en.x, en.y - 28, 30, '#ffffff', 220);
    earshotAudio.play('boss_laser_charge', 0.72);
  } else if (mv.kind === 'minefield_burst') {
    // Crimson Mine-Drop Warning Ring
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
    spawnRing(en.x, en.y - 28, 64, '#f43f5e', 340);
    earshotAudio.play('quake_slam', 0.65);
  } else if (mv.kind === 'bloom_petals') {
    // Floral Dual-Petal Windup Ring
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
    spawnRing(en.x, en.y - 30, 58, '#f472b6', 320);
    spawnRing(en.x, en.y - 30, 36, '#fde047', 260);
    earshotAudio.play('portal_warp', 0.65);
  } else if (mv.kind === 'gravity_vortex') {
    // Deep Violet Singularity Contraction Windup
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, (px + room.width * 0.5) * 0.5, en.homeFloorY - 115);
    spawnRing(en.x, en.y - 32, 82, '#a78bfa', 380);
    spawnRing(en.x, en.y - 32, 46, '#ffffff', 280);
    earshotAudio.play('portal_warp', 0.9);
  } else if (mv.kind === 'time_stop_barrage') {
    // Golden Clockwork Freeze Flare Windup
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 24);
    spawnRing(en.x, en.y - 30, 88, '#fde047', 400);
    spawnRing(en.x, en.y - 30, 52, '#ffffff', 300);
    earshotAudio.play('boss_laser_charge', 0.95);
  } else if (mv.kind === 'floor_hazard_zone') {
    // Ground-Level Elemental Slam Warning
    triggerDangerGlint(rt, 'slam', rt.subTimerMs, px, en.homeFloorY - 4);
    spawnRing(en.x, en.homeFloorY - 4, 78, mv.zoneTheme === 'frost' ? '#38bdf8' : '#f97316', 360);
    earshotAudio.play('quake_slam', 0.85);
  } else if (mv.kind === 'phantom_pincer') {
    // Shadow Split Twin Ripple Windup
    triggerDangerGlint(rt, 'charge', rt.subTimerMs, px, py - 16);
    spawnRing(en.x - 24, en.y - 28, 44, bossCol, 320);
    spawnRing(en.x + 24, en.y - 28, 44, accentCol, 320);
    earshotAudio.play('portal_warp', 0.85);
  } else if (mv.kind === 'arena_sweeper') {
    // Edge Gear-Spawn Alert Ping on Left & Right Walls!
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, en.homeFloorY - 20);
    spawnRing(48, en.homeFloorY - 20, 52, bossCol, 360);
    spawnRing(room.width - 48, en.homeFloorY - 20, 52, accentCol, 360);
    earshotAudio.play('quake_slam', 0.82);
  } else if (mv.kind !== 'orbit_shield' && mv.kind !== 'summon_escorts') {
    // Remaining high-danger offensive barrages (curtain_wave, ring_burst, meteor_rain, boomerang_storm, homing_swarm, bouncing_chaos)
    triggerDangerGlint(rt, 'barrage', rt.subTimerMs, px, py - 16);
  }
}

function setupSignatureDash(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string
): void {
  const { en, px, py, room, hazards } = ctx;
  const style = mv.dashStyle ?? 'straight';
  const tel = Math.max(175, rt.subTimerMs);
  rt.dashWaypoints = [];
  rt.dashWindupTotalMs = 0;

  if (style === 'swoop_arc') {
    // U-shaped high parabolic swoop grazing the floor across the ENTIRE room!
    // Smoothly lift from current en.y toward startY during windup instead of frame-1 upward teleport!
    const startX = en.x;
    const startY = clampArenaY(en, room, Math.min(en.y, en.homeFloorY - 135));
    rt.dashLiftStartY = en.y;
    rt.dashLiftTargetY = startY;
    rt.dashWindupTotalMs = Math.max(1, rt.subTimerMs);
    const dir = px >= startX ? 1 : -1;
    const endX = clampArenaX(room, dir > 0 ? room.width - 54 : 54, en);
    const midX = (startX + endX) * 0.5;
    const dipY = en.homeFloorY - 4;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const omt = 1 - t;
      const x = omt * omt * startX + 2 * omt * t * midX + t * t * endX;
      const y = omt * omt * startY + 2 * omt * t * (dipY + 55) + t * t * startY;
      pts.push({ x: clampArenaX(room, x, en), y: clampArenaY(en, room, y) });
    }
    rt.dashWaypoints = pts;
    rt.dashDurationMs = rt.phase === 3 ? 640 : 760;
    triggerDangerGlint(rt, 'charge', tel, pts[3]?.x ?? midX, (pts[3]?.y ?? dipY) - 24);
    pushBossHazard(hazards, { kind: 'arc_rail', points: pts, color: bossCol, ageMs: 0, telegraphMs: tel, activeMs: 120 });
    return;
  }

  if (style === 'zigzag_blitz') {
    // 3 connected Z-shape lightning blitz segments slashing the entire arena!
    const dir = px >= en.x ? 1 : -1;
    const p0 = { x: en.x, y: en.y };
    const p1 = { x: clampArenaX(room, px + dir * 90, en), y: clampArenaY(en, room, Math.min(en.homeFloorY - 110, py - 80)) };
    const p2 = { x: clampArenaX(room, px - dir * 130, en), y: clampArenaY(en, room, en.homeFloorY - 12) };
    const p3 = { x: clampArenaX(room, dir > 0 ? room.width - 64 : 64, en), y: clampArenaY(en, room, en.homeFloorY - 130) };
    rt.dashWaypoints = [p0, p1, p2, p3];
    rt.dashDurationMs = rt.phase === 3 ? 680 : 820;
    triggerDangerGlint(rt, 'charge', tel, p1.x, p1.y - 24);
    pushBossHazard(hazards, { kind: 'arc_rail', points: rt.dashWaypoints, color: '#fde047', ageMs: 0, telegraphMs: tel, activeMs: 120 });
    return;
  }

  if (style === 'boomerang_dive') {
    // Sweeps past player, carves a giant 180° elliptical U-turn, and rockets right back!
    const startX = en.x;
    const startY = en.y;
    const dir = px >= startX ? 1 : -1;
    const farX = clampArenaX(room, px + dir * 210, en);
    const highY = clampArenaY(en, room, en.homeFloorY - 155);
    const lowY = clampArenaY(en, room, Math.min(en.homeFloorY - 6, py));
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 16; i++) {
      const t = (i / 16) * Math.PI * 2;
      const cx = (startX + farX) * 0.5;
      const rx = Math.max(120, Math.abs(farX - startX) * 0.55);
      const cy = (highY + lowY) * 0.5;
      const ry = Math.max(48, Math.abs(lowY - highY) * 0.55);
      const ang = dir > 0 ? Math.PI - t : t;
      pts.push({
        x: clampArenaX(room, cx + Math.cos(ang) * rx, en),
        y: clampArenaY(en, room, cy + Math.sin(ang) * ry),
      });
    }
    rt.dashWaypoints = pts;
    rt.dashDurationMs = rt.phase === 3 ? 820 : 960;
    triggerDangerGlint(rt, 'charge', tel, pts[3]?.x ?? farX, (pts[3]?.y ?? lowY) - 24);
    pushBossHazard(hazards, { kind: 'arc_rail', points: pts, color: bossCol, ageMs: 0, telegraphMs: tel, activeMs: 120 });
    return;
  }

  if (style === 'figure8_ram') {
    // Giant full-screen Lissajous ∞ figure-8 spiral ram centered on player!
    const cx = clampArenaX(room, Math.max(160, Math.min(room.width - 160, px)), en);
    const cy = clampArenaY(en, room, en.homeFloorY - 105);
    const rx = Math.min(room.width * 0.38, 280);
    const ry = Math.min(105, room.height * 0.28);
    const pts: Array<{ x: number; y: number }> = [{ x: en.x, y: en.y }];
    for (let i = 1; i <= 20; i++) {
      const t = (i / 20) * Math.PI * 2;
      pts.push({
        x: clampArenaX(room, cx + Math.sin(t) * rx, en),
        y: clampArenaY(en, room, cy + Math.sin(t * 2) * ry),
      });
    }
    rt.dashWaypoints = pts;
    rt.dashDurationMs = rt.phase === 3 ? 980 : 1140;
    triggerDangerGlint(rt, 'charge', tel, pts[2]?.x ?? cx, (pts[2]?.y ?? cy) - 24);
    pushBossHazard(hazards, { kind: 'arc_rail', points: pts, color: '#c084fc', ageMs: 0, telegraphMs: tel, activeMs: 120 });
    return;
  }

  if (style === 'pinball_ricochet') {
    // High-speed supersonic diagonal launch bouncing 4-5 times off walls/ceiling/floor!
    const spd = (mv.speed ?? 12.6) * 1.15;
    const aimA = Math.atan2(py - 20 - (en.y - 24), px - en.x) + (Math.random() < 0.5 ? 0.24 : -0.24);
    rt.dashVx = Math.cos(aimA) * spd;
    rt.dashVy = Math.sin(aimA) * spd;
    if (Math.abs(rt.dashVy) < 4.5) {
      rt.dashVy = (rt.dashVy >= 0 ? 1 : -1) * 5.8;
    }
    const endX = clampArenaX(room, en.x + Math.cos(aimA) * 360, en);
    const endY = clampArenaY(en, room, en.y - 24 + Math.sin(aimA) * 360);
    triggerDangerGlint(rt, 'charge', tel, endX, endY);
    pushBossHazard(hazards, {
      kind: 'dash_rail',
      x1: en.x,
      y1: en.y - 24,
      x2: endX,
      y2: endY,
      color: '#fde047',
      ageMs: 0,
      telegraphMs: tel,
      activeMs: 70,
    });
    return;
  }

  setupDashRail(ctx, rt, mv, bossCol);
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
  const endX = clampArenaX(room, en.x + Math.cos(ang) * railLen, en);
  const endY = clampArenaY(en, room, en.y - 24 + Math.sin(ang) * railLen * 0.85);
  const tel = Math.max(145, rt.subTimerMs);
  triggerDangerGlint(rt, 'charge', tel, endX, endY);
  pushBossHazard(hazards, {
    kind: 'dash_rail',
    x1: en.x,
    y1: en.y - 24,
    x2: endX,
    y2: endY,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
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
  const bx = clampArenaX(room, px + side * (86 + Math.random() * 58), en);
  const by = clampArenaY(en, room, Math.min(en.homeFloorY, py - (rt.phase >= 2 ? 32 : 8)));
  rt.blinkTargetX = bx;
  rt.blinkTargetY = by;
  const tel = Math.max(180, rt.subTimerMs);
  triggerDangerGlint(rt, 'charge', tel, bx, by - 24);
  pushBossHazard(hazards, {
    kind: 'rift_circle',
    x: bx,
    y: by - 24,
    radius: 34,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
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
    pushBossHazard(hazards, {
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
      pushBossHazard(hazards, {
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
  pushBossHazard(hazards, {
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
  triggerDangerGlint(rt, 'laser', tel, px, py - 16);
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
  const beamActiveMs = Math.max(460, Math.round(920 / Math.max(0.5, mv.speed ?? 1)));
  if (en.bossRuntime) {
    triggerDangerGlint(en.bossRuntime, 'laser', tel, px, py - 16);
  }
  pushBossHazard(hazards, {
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
    activeMs: beamActiveMs,
    followBossId: en.id,
  });
  if (mv.dualAxis || (en.bossRuntime?.phase ?? 1) >= 2) {
    pushBossHazard(hazards, {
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
      activeMs: beamActiveMs,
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
    pushBossHazard(hazards, {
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

  for (let i = 0; i < count; i++) {
    const sx =
      i < 2
        ? clampArenaX(room, px + (i === 0 ? 0 : (Math.random() - 0.5) * 110))
        : loX + ((i - 1.5 + Math.random() * 0.5) / Math.max(1, count - 2)) * (hiX - loX);
    let ceilBot = 24;
    for (const plat of room.platforms) {
      if (!plat.oneWay && plat.y <= 140 && sx + 6 >= plat.x && sx - 6 <= plat.x + plat.w) {
        ceilBot = Math.max(ceilBot, plat.y + plat.h);
      }
    }
    const spawnY = Math.min(en.homeFloorY - 40, ceilBot + 10);
    spawnProjectile({
      x: sx,
      y: spawnY,
      vx: (px - sx) * 0.009 + (Math.random() - 0.5) * 1.6,
      vy: spd * (0.72 + (i % 3) * 0.14 + Math.random() * 0.14),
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
// 5 Brand-New Exotic Projectile Trajectory Generators
// ============================================================================

/** 1) Empress of Light Hovering Prism Spear Array (aim lines -> ultra-fast burst!) */
function fireSpearArray(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, py, spawnProjectile, spawnRing } = ctx;
  const count = Math.max(6, (mv.count ?? 7) + (rt.phase >= 2 ? 2 : 0));
  const spd = (mv.speed ?? 9.8) * (rt.phase === 3 ? 1.15 : 1.0);
  const aroundPlayer = Boolean(mv.dualAxis) || rt.phase === 3;
  const cx = aroundPlayer ? px : en.x;
  const cy = aroundPlayer ? py - 24 : en.y - 42;
  const rad = aroundPlayer ? 145 : 74;

  for (let i = 0; i < count; i++) {
    const a = aroundPlayer
      ? (i / count) * Math.PI * 2 + rt.ringRotOffset
      : -Math.PI * 0.92 + (i / Math.max(1, count - 1)) * Math.PI * 0.84;
    const sx = clampArenaX(room, cx + Math.cos(a) * rad);
    const sy = clampArenaY(en, room, cy + Math.sin(a) * rad);
    const aim = Math.atan2(py - 16 - sy, px - sx);
    spawnProjectile({
      x: sx,
      y: sy,
      vx: Math.cos(a) * 1.4,
      vy: Math.sin(a) * 1.4,
      life: 3600,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 5.5,
      delayedLockMs: 520 + (mv.special ? i * 70 : 0),
      lockSpeed: spd,
      lockAngle: aim,
      trackUntilLock: true,
    });
  }
  spawnRing(cx, cy, 56, accentCol, 280);
  earshotAudio.play('boss_laser_charge', 0.9);
}

/** 2) Archimedean Spiral Vortex Arms (hypnotic rotating spiral curtains!) */
function fireVortexSpiral(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, spawnProjectile, spawnRing, playDash } = ctx;
  const arms = Math.max(3, Math.min(6, mv.count ?? 4));
  const perArm = Math.max(3, Math.floor((mv.density ?? 12) / arms));
  const dir = rt.phase % 2 === 0 ? -1 : 1;
  const cx = en.x;
  const cy = en.y - 32;

  for (let a = 0; a < arms; a++) {
    for (let k = 0; k < perArm; k++) {
      const startAng = (a / arms) * Math.PI * 2 + k * 0.22 * dir + rt.ringRotOffset;
      spawnProjectile({
        x: cx + Math.cos(startAng) * (20 + k * 24),
        y: cy + Math.sin(startAng) * (20 + k * 24),
        vx: 0,
        vy: 0,
        life: 4400,
        color: a % 2 === 0 ? bossCol : accentCol,
        kind: k === 0 ? 'bolt' : 'orb',
        radius: 5.5,
        vortexCx: cx,
        vortexCy: cy,
        vortexAng: startAng,
        vortexRadius: 20 + k * 24,
        vortexAngVel: 0.042 * dir,
        vortexRadVel: (mv.speed ?? 2.0) * (rt.phase === 3 ? 1.25 : 1.0),
      });
    }
  }
  rt.ringRotOffset += 0.45;
  spawnRing(cx, cy, 62, bossCol, 280);
  playDash();
}

/** 3) 90° Right-Angle Glitch Turn Volley (snaps perpendicular at player mid-flight!) */
function fireGlitchTurnVolley(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, spawnProjectile, playSlash } = ctx;
  const count = Math.max(6, mv.count ?? 8);
  const spd = mv.speed ?? 5.6;
  const fromLeft = en.x < room.width * 0.5;
  for (let i = 0; i < count; i++) {
    const spreadAng =
      mv.dualAxis && i % 2 === 1
        ? -Math.PI * 0.5 + (i - count * 0.5) * 0.14
        : (fromLeft ? 0 : Math.PI) + (i - (count - 1) * 0.5) * 0.18;
    spawnProjectile({
      x: en.x,
      y: en.y - 28,
      vx: Math.cos(spreadAng) * spd,
      vy: Math.sin(spreadAng) * spd,
      life: 4200,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 5.5,
      turnAtMs: 420 + (i % 3) * 110,
      turnSpeed: spd * 1.25,
    });
  }
  playSlash();
}

/** 4) Decel Hover Minefield Burst (brakes mid-air across screen -> detonates!) */
function fireMinefieldBurst(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, px, py, spawnProjectile, playDash } = ctx;
  const count = Math.max(6, mv.count ?? 7);
  const baseA = Math.atan2(py - 20 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const a = baseA + (i - (count - 1) * 0.5) * 0.34;
    const initSpd = (mv.speed ?? 7.4) * (0.72 + (i % 3) * 0.24);
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * initSpd,
      vy: Math.sin(a) * initSpd,
      life: 2400,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 6.5,
      decelMineMs: 1150 + (i % 3) * 180,
      mineBurstCount: mv.special ? 8 : 6,
    });
  }
  playDash();
}

/** 5) Mid-Flight Petal Bloom Volley (blooms into dual-tone counter-rotating flower rings!) */
function fireBloomPetals(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, px, py, spawnProjectile, playDash } = ctx;
  const count = Math.max(4, mv.count ?? 5);
  const spd = mv.speed ?? 4.8;
  const baseA = Math.atan2(py - 20 - (en.y - 26), px - en.x);
  for (let i = 0; i < count; i++) {
    const a = baseA + (i - (count - 1) * 0.5) * 0.32;
    spawnProjectile({
      x: en.x,
      y: en.y - 26,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 3600,
      color: bossCol,
      kind: 'orb',
      radius: 7,
      bloomAtMs: 560 + (i % 2) * 180,
      bloomCount: mv.density ?? 6,
      bloomAccent: accentCol,
    });
  }
  playDash();
}

// ============================================================================
// 5 Brand-New Mechanic-Changing Arena Specialties
// ============================================================================

/** 1) Spinning Pixel Gravity Black Hole (pulls player inward + erupts spiral orbs!) */
function spawnGravityVortex(
  ctx: CalamityBossUpdateCtx,
  rt: BossRuntimeState,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, hazards, spawnProjectile, spawnRing } = ctx;
  const vx = clampArenaX(room, (px + room.width * 0.5) * 0.5);
  const vy = clampArenaY(en, room, en.homeFloorY - 115);
  pushBossHazard(hazards, {
    kind: 'gravity_vortex',
    x: vx,
    y: vy,
    radius: 34,
    pullStrength: rt.phase === 3 ? 0.52 : 0.42,
    color: bossCol,
    ageMs: 0,
    telegraphMs: mv.telegraphMs ?? 520,
    activeMs: 3600,
  });
  // Emit a spiral ring originating from the black hole!
  const orbN = rt.phase === 3 ? 12 : 8;
  for (let i = 0; i < orbN; i++) {
    const a = (i / orbN) * Math.PI * 2;
    spawnProjectile({
      x: vx,
      y: vy,
      vx: 0,
      vy: 0,
      life: 3600,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      radius: 5.5,
      vortexCx: vx,
      vortexCy: vy,
      vortexAng: a,
      vortexRadius: 24,
      vortexAngVel: 0.048,
      vortexRadVel: 1.85,
    });
  }
  spawnRing(vx, vy, 74, '#a78bfa', 380);
  earshotAudio.play('portal_warp', 1.0);
}

/** 2) Clockwork Time-Stop Geometric Blade Cage (half-map octagon ring around player -> shatters!) */
function spawnTimeStopBarrage(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, py, hazards, spawnProjectile, spawnRing } = ctx;
  // Half-map diameter (~50% of room width, radius ~220-265px) so players have generous space to read & weave!
  const rad = Math.max(220, Math.min(265, Math.round(room.width * 0.25)));
  const cx = Math.max(120, Math.min(room.width - 120, px));
  const cy = clampArenaY(en, room, py - 24);
  const freezeMs = Math.max(820, mv.telegraphMs ?? 820);
  pushBossHazard(hazards, {
    kind: 'time_stop_field',
    x: cx,
    y: cy,
    radius: rad,
    color: accentCol,
    ageMs: 0,
    telegraphMs: freezeMs,
    activeMs: 240,
  });
  const count = Math.max(8, mv.count ?? 10);
  const spd = mv.speed ?? 10.2;
  // Orient a wide 2-slot escape corridor toward the open center of the arena so corner casts are always fair!
  const centerAngle = (Math.atan2(en.homeFloorY - 96 - cy, room.width * 0.5 - cx) + Math.PI * 2) % (Math.PI * 2);
  const gapIdx = Math.round((centerAngle / (Math.PI * 2)) * count) % count;
  const gapIdx2 = (gapIdx + 1) % count;
  for (let i = 0; i < count; i++) {
    // Leave a generous escape corridor facing the open arena!
    if (i === gapIdx || i === gapIdx2) continue;
    const a = (i / count) * Math.PI * 2;
    const dirX = Math.cos(a);
    const dirY = Math.sin(a);
    // Ray-clamp along angle `a` against room bounds so outer blades never bunch up on walls/ceiling
    let maxR = rad;
    if (dirX < -0.001) maxR = Math.min(maxR, (cx - 34) / -dirX);
    if (dirX > 0.001) maxR = Math.min(maxR, (room.width - 34 - cx) / dirX);
    if (dirY < -0.001) maxR = Math.min(maxR, (cy - 44) / -dirY);
    if (dirY > 0.001) maxR = Math.min(maxR, (en.homeFloorY - 12 - cy) / dirY);
    const rSpawn = Math.max(96, maxR);
    const sx = clampArenaX(room, cx + dirX * rSpawn);
    const sy = clampArenaY(en, room, cy + dirY * rSpawn);
    spawnProjectile({
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      life: 4000,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'bolt',
      radius: 5.5,
      delayedLockMs: freezeMs,
      lockSpeed: spd,
      lockAngle: Math.atan2(cy - sy, cx - sx),
    });
  }
  spawnRing(cx, cy, rad, '#fde047', freezeMs);
  earshotAudio.play('boss_laser_charge', 1.0);
}

/** 3) Persistent Elemental Floor Hazard Zone (ignites/freezes 60% floor forcing platform combat!) */
function spawnFloorHazardZone(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, hazards, spawnProjectile } = ctx;
  const theme: BossFloorZoneTheme = mv.zoneTheme ?? 'magma';
  const span = Math.round(room.width * 0.62);
  const cx = Math.max(span * 0.5 + 32, Math.min(room.width - span * 0.5 - 32, px));
  const x1 = Math.max(32, Math.round(cx - span * 0.5));
  const x2 = Math.min(room.width - 32, Math.round(cx + span * 0.5));
  pushBossHazard(hazards, {
    kind: 'floor_zone',
    x1,
    x2,
    floorY: en.homeFloorY,
    height: 22,
    theme,
    color:
      theme === 'magma'
        ? '#f97316'
        : theme === 'acid'
          ? '#84cc16'
          : theme === 'frost'
            ? '#38bdf8'
            : bossCol,
    ageMs: 0,
    telegraphMs: mv.telegraphMs ?? 560,
    activeMs: 4200,
  });
  // Toss 4 arcing bubbles/shards upward from the ignited floor zone!
  for (let i = 0; i < 4; i++) {
    const fx = x1 + ((i + 0.5) / 4) * (x2 - x1);
    spawnProjectile({
      x: fx,
      y: en.homeFloorY - 10,
      vx: (Math.random() - 0.5) * 3.0,
      vy: -6.2 - Math.random() * 2.2,
      life: 2600,
      color: i % 2 === 0 ? bossCol : accentCol,
      kind: 'orb',
      gravity: 0.16,
      radius: 5.5,
    });
  }
  earshotAudio.play('quake_slam', 0.9);
}

/** 4) Phantom Clone Pincer (spawns 1-2 translucent neon Boss phantoms flanking player!) */
function spawnPhantomPincer(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, px, py, hazards, spawnProjectile, spawnRing } = ctx;
  const clones = Math.max(1, Math.min(2, mv.count ?? 2));
  const spd = (mv.speed ?? 10.6);
  const tel = mv.telegraphMs ?? 480;

  for (let i = 0; i < clones; i++) {
    const side = i === 0 ? (px >= en.x ? 1 : -1) : -(px >= en.x ? 1 : -1);
    const sx = clampArenaX(room, px + side * 220);
    const sy = clampArenaY(en, room, Math.min(en.homeFloorY, py));
    const dir = px >= sx ? 1 : -1;
    pushBossHazard(hazards, {
      kind: 'phantom_clone',
      x: sx,
      y: sy,
      vx: dir * spd,
      vy: 0,
      facing: dir,
      color: bossCol,
      accentColor: accentCol,
      ageMs: 0,
      telegraphMs: tel,
      activeMs: 680,
    });
    spawnRing(sx, sy - 26, 48, bossCol, tel);
    // Synchronized pincer crescent wave from each phantom — fires right when telegraph finishes!
    spawnProjectile({
      x: sx,
      y: sy - 24,
      vx: 0,
      vy: 0,
      life: 4000 + tel,
      color: accentCol,
      kind: 'wave',
      radius: 10,
      delayedLockMs: tel,
      lockSpeed: 5.8,
      lockAngle: dir > 0 ? 0 : Math.PI,
      trackUntilLock: false,
    });
  }
  earshotAudio.play('portal_warp', 0.95);
}

/** 5) Giant Arena Sweeper Wheels / Saws (rolls across floor & ceiling — Pogo-bounceable!) */
function spawnArenaSweeper(
  ctx: CalamityBossUpdateCtx,
  mv: BossMoveSpec,
  bossCol: string,
  accentCol: string
): void {
  const { en, room, hazards } = ctx;
  const spd = (mv.speed ?? 6.4);
  const fromLeft = en.x < room.width * 0.5;
  const startX = fromLeft ? 48 : room.width - 48;
  const vx = (fromLeft ? 1 : -1) * spd;
  const tel = mv.telegraphMs ?? 460;
  // Floor sweeper wheel
  pushBossHazard(hazards, {
    kind: 'sweeper_wheel',
    x: startX,
    y: en.homeFloorY - 20,
    vx,
    radius: 20,
    onCeiling: false,
    color: bossCol,
    ageMs: 0,
    telegraphMs: tel,
    activeMs: 3600,
  });
  // Second counter-rolling wheel (opposite edge or ceiling!)
  if (mv.dualAxis || (en.bossRuntime?.phase ?? 1) >= 2) {
    pushBossHazard(hazards, {
      kind: 'sweeper_wheel',
      x: fromLeft ? room.width - 48 : 48,
      y: mv.special ? 58 : en.homeFloorY - 20,
      vx: -vx * 0.92,
      radius: 19,
      onCeiling: Boolean(mv.special),
      color: accentCol,
      ageMs: 0,
      telegraphMs: tel + 180,
      activeMs: 3600,
    });
  }
  earshotAudio.play('quake_slam', 0.92);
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

function isBossHazardFinite(h: BossArenaHazard | null | undefined): boolean {
  if (!h || typeof h !== 'object') return false;
  if (
    !Number.isFinite(h.ageMs) ||
    !Number.isFinite(h.telegraphMs) ||
    !Number.isFinite(h.activeMs)
  ) {
    return false;
  }
  switch (h.kind) {
    case 'laser_line':
      return (
        Number.isFinite(h.x1) &&
        Number.isFinite(h.y1) &&
        Number.isFinite(h.x2) &&
        Number.isFinite(h.y2) &&
        Number.isFinite(h.width) &&
        h.width >= 0
      );
    case 'sweep_beam':
      return (
        Number.isFinite(h.ox) &&
        Number.isFinite(h.oy) &&
        Number.isFinite(h.startAngle) &&
        Number.isFinite(h.endAngle) &&
        Number.isFinite(h.length) &&
        h.length >= 0 &&
        Number.isFinite(h.width) &&
        h.width >= 0
      );
    case 'pillar':
      return (
        Number.isFinite(h.x) &&
        Number.isFinite(h.floorY) &&
        Number.isFinite(h.width) &&
        h.width >= 0 &&
        Number.isFinite(h.height) &&
        h.height >= 0
      );
    case 'rift_circle':
    case 'time_stop_field':
      return (
        Number.isFinite(h.x) &&
        Number.isFinite(h.y) &&
        Number.isFinite(h.radius) &&
        h.radius >= 0
      );
    case 'dash_rail':
      return (
        Number.isFinite(h.x1) &&
        Number.isFinite(h.y1) &&
        Number.isFinite(h.x2) &&
        Number.isFinite(h.y2)
      );
    case 'arc_rail':
      return (
        Array.isArray(h.points) &&
        h.points.every((pt) => pt && Number.isFinite(pt.x) && Number.isFinite(pt.y))
      );
    case 'gravity_vortex':
      return (
        Number.isFinite(h.x) &&
        Number.isFinite(h.y) &&
        Number.isFinite(h.radius) &&
        h.radius >= 0 &&
        Number.isFinite(h.pullStrength)
      );
    case 'floor_zone':
      return (
        Number.isFinite(h.x1) &&
        Number.isFinite(h.x2) &&
        Number.isFinite(h.floorY) &&
        Number.isFinite(h.height) &&
        h.height >= 0
      );
    case 'sweeper_wheel':
      return (
        Number.isFinite(h.x) &&
        Number.isFinite(h.y) &&
        Number.isFinite(h.vx) &&
        Number.isFinite(h.radius) &&
        h.radius >= 0
      );
    case 'phantom_clone':
      return (
        Number.isFinite(h.x) &&
        Number.isFinite(h.y) &&
        Number.isFinite(h.vx) &&
        Number.isFinite(h.vy)
      );
    default:
      return false;
  }
}

export function updateAndCheckBossHazards(
  hazards: BossArenaHazard[],
  boss: ActiveEnemy | undefined,
  dt: number,
  px: number,
  py: number,
  dashInvulnMs: number,
  roomWidth = 960,
  pogoGraceMs = 0
): {
  hit: boolean;
  sourceX: number;
  hitKind?: BossArenaHazard['kind'];
  pullX: number;
  pullY: number;
} {
  const playerCoordsValid = Number.isFinite(px) && Number.isFinite(py);
  const safeRoomWidth = Number.isFinite(roomWidth) && roomWidth > 0 ? roomWidth : 960;
  const safePx = Number.isFinite(px)
    ? px
    : boss && Number.isFinite(boss.x)
      ? boss.x
      : safeRoomWidth * 0.5;
  const safePy = Number.isFinite(py)
    ? py
    : boss && Number.isFinite(boss.y)
      ? boss.y
      : 0;
  let hit = false;
  let sourceX = safePx;
  let hitKind: BossArenaHazard['kind'] | undefined;
  let pullX = 0;
  let pullY = 0;
  const pCx = safePx;
  const pCy = safePy - 15;
  void dashInvulnMs;
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 100) : 0;
  const step = safeDt / 16.667;

  const bossInterrupted =
    !boss ||
    boss.hp <= 0 ||
    Boolean(
      boss.bossRuntime &&
        (boss.bossRuntime.staggerMs > 0 || boss.bossRuntime.phaseTransitionMs > 0)
    );

  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i]!;
    if (!isBossHazardFinite(h)) {
      hazards.splice(i, 1);
      continue;
    }
    h.ageMs += safeDt;
    if (!Number.isFinite(h.ageMs) || h.ageMs >= h.telegraphMs + h.activeMs) {
      hazards.splice(i, 1);
      continue;
    }

    if (bossInterrupted) {
      const isBossSweepBeam =
        h.kind === 'sweep_beam' && (!boss || h.followBossId === boss.id);
      const isUnfiredTelegraph =
        (h.kind === 'dash_rail' ||
          h.kind === 'arc_rail' ||
          h.kind === 'rift_circle') &&
        h.ageMs < h.telegraphMs;
      if (isBossSweepBeam || isUnfiredTelegraph) {
        hazards.splice(i, 1);
        continue;
      }
    }

    if (
      h.kind === 'sweep_beam' &&
      boss &&
      boss.hp > 0 &&
      h.followBossId === boss.id &&
      Number.isFinite(boss.x) &&
      Number.isFinite(boss.y)
    ) {
      h.ox = boss.x;
      h.oy = boss.y - 28;
    }

    const isActive = h.ageMs >= h.telegraphMs;
    if (!isActive || h.kind === 'dash_rail' || h.kind === 'arc_rail' || h.kind === 'time_stop_field') continue;

    if (!h.firedSfx) {
      h.firedSfx = true;
      if (h.kind === 'laser_line' || h.kind === 'sweep_beam') {
        earshotAudio.play('boss_laser_fire', 0.9);
      } else if (h.kind === 'pillar' || h.kind === 'floor_zone') {
        earshotAudio.play('quake_slam', 0.72);
      } else if (h.kind === 'phantom_clone') {
        earshotAudio.play('dash_whoosh', 0.85);
      }
    }

    // Dynamic hazard motion & special arena interactions (runs even during dash i-frames!)
    if (h.kind === 'sweeper_wheel') {
      h.x += h.vx * step;
      if (!Number.isFinite(h.x) || !Number.isFinite(h.vx)) {
        hazards.splice(i, 1);
        continue;
      }
      const minX = 36 + h.radius * 0.5;
      const maxX = Math.max(minX + 40, safeRoomWidth - 36 - h.radius * 0.5);
      if (h.x < minX) {
        h.x = minX;
        h.vx = Math.abs(h.vx);
      } else if (h.x > maxX) {
        h.x = maxX;
        h.vx = -Math.abs(h.vx);
      }
    } else if (h.kind === 'phantom_clone') {
      h.x += h.vx * step;
      h.y += h.vy * step;
      if (!Number.isFinite(h.x) || !Number.isFinite(h.y) || h.x < 28 || h.x > safeRoomWidth - 28) {
        hazards.splice(i, 1);
        continue;
      }
    } else if (h.kind === 'gravity_vortex') {
      if (playerCoordsValid) {
        const gdx = h.x - pCx;
        const gdy = h.y - pCy;
        const gdist = Math.hypot(gdx, gdy);
        if (Number.isFinite(gdist) && gdist > 18 && gdist < 360) {
          const falloff = 1 - gdist / 360;
          // Gentle, escapable suction: strictly weaker than player walk accel (0.88) and gravity (0.36)
          const strength = h.pullStrength * (0.38 + falloff * 0.62);
          const dxPull = (gdx / gdist) * strength * step;
          const dyPull = (gdy / gdist) * Math.min(0.20, strength * 0.36) * step;
          if (Number.isFinite(dxPull)) pullX += dxPull;
          if (Number.isFinite(dyPull)) pullY += dyPull;
        }
      }
    }

    if (hit || !playerCoordsValid) continue;

    if (h.kind === 'laser_line') {
      const dist = pointToSegmentDist(pCx, pCy, h.x1, h.y1, h.x2, h.y2);
      if (dist <= h.width * 0.5 + 6.5) {
        hit = true;
        hitKind = 'laser_line';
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
        hitKind = 'sweep_beam';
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
        hitKind = 'pillar';
        sourceX = h.x;
      }
    } else if (h.kind === 'rift_circle') {
      if (Math.hypot(pCx - h.x, pCy - h.y) <= h.radius + 4) {
        hit = true;
        hitKind = 'rift_circle';
        sourceX = h.x;
      }
    } else if (h.kind === 'gravity_vortex') {
      // Event horizon core hurts on direct touch
      if (Math.hypot(pCx - h.x, pCy - h.y) <= h.radius * 0.65 + 5) {
        hit = true;
        hitKind = 'gravity_vortex';
        sourceX = h.x;
      }
    } else if (h.kind === 'floor_zone') {
      if (pCx + 6 >= h.x1 && pCx - 6 <= h.x2 && py >= h.floorY - h.height + 4 && py - 24 <= h.floorY) {
        hit = true;
        hitKind = 'floor_zone';
        sourceX = (h.x1 + h.x2) * 0.5;
      }
    } else if (h.kind === 'sweeper_wheel' && pogoGraceMs <= 0) {
      if (Math.hypot(pCx - h.x, pCy - h.y) <= h.radius + 6) {
        hit = true;
        hitKind = 'sweeper_wheel';
        sourceX = h.x;
      }
    } else if (h.kind === 'phantom_clone') {
      if (Math.abs(pCx - h.x) <= 22 && py >= h.y - 46 && py - 28 <= h.y) {
        hit = true;
        hitKind = 'phantom_clone';
        sourceX = h.x;
      }
    }
  }

  return {
    hit,
    sourceX: Number.isFinite(sourceX) ? sourceX : safePx,
    hitKind,
    pullX: Number.isFinite(pullX) ? pullX : 0,
    pullY: Number.isFinite(pullY) ? pullY : 0,
  };
}

// ============================================================================
// Pure Integer Pixel Renderers (ZERO `ctx.shadowBlur`!)
// ============================================================================
const DASH_RAIL: number[] = [6, 4];
const DASH_LASER: number[] = [7, 5];
const DASH_SWEEP: number[] = [8, 4];
const DASH_ARC: number[] = [7, 4];
const DASH_NONE: number[] = [];

export function drawBossArenaHazards(
  ctx: CanvasRenderingContext2D,
  hazards: readonly BossArenaHazard[],
  now: number
): void {
  if (hazards.length === 0) return;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    for (const h of hazards) {
    const isActive = h.ageMs >= h.telegraphMs;
    const telProg = Math.min(1, h.ageMs / Math.max(1, h.telegraphMs));
    const blink = Math.floor(now / (telProg > 0.7 ? 55 : 105)) % 2 === 0;

    if (h.kind === 'dash_rail') {
      const rx1 = Math.round(h.x1);
      const ry1 = Math.round(h.y1);
      const rx2 = Math.round(h.x2);
      const ry2 = Math.round(h.y2);
      ctx.save();
      try {
        ctx.setLineDash(DASH_RAIL);
        // 1px-wider dark backing stroke so telegraph stays razor-readable on bright snow/cloud & dark biomes
        ctx.globalAlpha = blink ? 0.9 : 0.62;
        ctx.strokeStyle = '#09080f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx2, ry2);
        ctx.stroke();

        ctx.globalAlpha = blink ? 0.92 : 0.52;
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx2, ry2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'laser_line') {
      const lx1 = Math.round(h.x1);
      const ly1 = Math.round(h.y1);
      const lx2 = Math.round(h.x2);
      const ly2 = Math.round(h.y2);
      if (!isActive) {
        const dx = lx2 - lx1;
        const dy = ly2 - ly1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const halfBand = Math.max(4, h.width * 0.5 + 2);
        const convergeOff = Math.max(1.2, halfBand * (1 - telProg * 0.88));
        ctx.save();
        try {
          // Translucent full lethal-width danger band
          ctx.strokeStyle = `rgba(244, 63, 94, ${(0.12 + 0.18 * telProg).toFixed(3)})`;
          ctx.lineWidth = halfBand * 2;
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lx2, ly2);
          ctx.stroke();

          // Converging inner warning rails as telProg -> 1
          for (const side of [-1, 1] as const) {
            const ox = nx * convergeOff * side;
            const oy = ny * convergeOff * side;
            ctx.globalAlpha = 0.72;
            ctx.strokeStyle = '#09080f';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(lx1 + ox, ly1 + oy);
            ctx.lineTo(lx2 + ox, ly2 + oy);
            ctx.stroke();

            ctx.globalAlpha = 0.5 + 0.45 * telProg;
            ctx.strokeStyle = telProg > 0.72 ? '#fef08a' : '#fb7185';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lx1 + ox, ly1 + oy);
            ctx.lineTo(lx2 + ox, ly2 + oy);
            ctx.stroke();
          }

          // High-contrast central dashed telegraph with dark #09080f backing
          const coreW = telProg > 0.72 ? 2 : 1;
          ctx.setLineDash(DASH_LASER);
          ctx.globalAlpha = blink ? 0.9 : 0.55;
          ctx.strokeStyle = '#09080f';
          ctx.lineWidth = coreW + 2;
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lx2, ly2);
          ctx.stroke();

          ctx.globalAlpha = blink ? 0.92 : 0.45;
          ctx.strokeStyle = telProg > 0.72 ? '#fef08a' : '#fb7185';
          ctx.lineWidth = coreW;
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lx2, ly2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      } else {
        const fade = 1 - Math.max(0, (h.ageMs - h.telegraphMs) / Math.max(1, h.activeMs)) * 0.35;
        ctx.save();
        try {
          ctx.globalAlpha = fade;
          ctx.strokeStyle = h.color;
          ctx.lineWidth = h.width + 4;
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lx2, ly2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, h.width * 0.45);
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lx2, ly2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
    } else if (h.kind === 'sweep_beam') {
      const activeProg = isActive
        ? Math.min(1, (h.ageMs - h.telegraphMs) / Math.max(1, h.activeMs))
        : 0;
      const ang = h.startAngle + (h.endAngle - h.startAngle) * activeProg;
      const ox = Math.round(h.ox);
      const oy = Math.round(h.oy);
      const ex = h.ox + Math.cos(ang) * h.length;
      const ey = h.oy + Math.sin(ang) * h.length;
      if (!isActive) {
        const sweepDelta = h.endAngle - h.startAngle;
        const sweepSign = sweepDelta >= 0 ? 1 : -1;
        const anticlockwise = sweepDelta < 0;
        const wedgeR = Math.min(h.length, 460);
        ctx.save();
        try {
          // Translucent angular sweep sector wedge showing exact danger zone
          ctx.fillStyle = `rgba(244, 63, 94, ${(0.1 + 0.14 * telProg).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.arc(ox, oy, wedgeR, h.startAngle, h.endAngle, anticlockwise);
          ctx.closePath();
          ctx.fill();

          // Crisp directional sweep arc + chevron at radius 54 so direction reads in <150ms
          const chevR = 54;
          const arcSpan = Math.min(Math.abs(sweepDelta), 0.58);
          const arcEnd = h.startAngle + sweepSign * arcSpan;
          ctx.strokeStyle = '#09080f';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(ox, oy, chevR, h.startAngle, arcEnd, anticlockwise);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ox, oy, chevR, h.startAngle, arcEnd, anticlockwise);
          ctx.stroke();

          const tipX = ox + Math.cos(arcEnd) * chevR;
          const tipY = oy + Math.sin(arcEnd) * chevR;
          const tangentAng = arcEnd + sweepSign * (Math.PI * 0.5);
          ctx.save();
          try {
            ctx.translate(Math.round(tipX), Math.round(tipY));
            ctx.rotate(tangentAng);
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#09080f';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(7, 0);
            ctx.lineTo(-4, -5);
            ctx.lineTo(-2, 0);
            ctx.lineTo(-4, 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } finally {
            ctx.restore();
          }

          // High-contrast initial beam rail with 1px-wider dark #09080f backing
          ctx.setLineDash(DASH_SWEEP);
          ctx.globalAlpha = blink ? 0.92 : 0.6;
          ctx.strokeStyle = '#09080f';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(Math.round(ex), Math.round(ey));
          ctx.stroke();

          ctx.globalAlpha = blink ? 0.95 : 0.5;
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(Math.round(ex), Math.round(ey));
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      } else {
        ctx.save();
        try {
          ctx.strokeStyle = h.color;
          ctx.lineWidth = h.width + 6;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(Math.round(ex), Math.round(ey));
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = h.width;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(Math.round(ex), Math.round(ey));
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(3, h.width * 0.4);
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(Math.round(ex), Math.round(ey));
          ctx.stroke();
        } finally {
          ctx.restore();
        }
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
      try {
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
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'arc_rail' && h.points.length >= 2) {
      // Curved / Z-shaped / Figure-8 Signature Dash Telegraph Curve with high-contrast #09080f backing!
      ctx.save();
      try {
        ctx.setLineDash(DASH_ARC);
        ctx.globalAlpha = blink ? 0.92 : 0.62;
        ctx.strokeStyle = '#09080f';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(Math.round(h.points[0]!.x), Math.round(h.points[0]!.y - 24));
        for (let pi = 1; pi < h.points.length; pi++) {
          ctx.lineTo(Math.round(h.points[pi]!.x), Math.round(h.points[pi]!.y - 24));
        }
        ctx.stroke();

        ctx.globalAlpha = blink ? 0.94 : 0.52;
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.round(h.points[0]!.x), Math.round(h.points[0]!.y - 24));
        for (let pi = 1; pi < h.points.length; pi++) {
          ctx.lineTo(Math.round(h.points[pi]!.x), Math.round(h.points[pi]!.y - 24));
        }
        ctx.stroke();
        ctx.setLineDash(DASH_NONE);
        // Waypoint vertex diamonds with dark backing
        for (const pt of h.points) {
          const vx = Math.round(pt.x);
          const vy = Math.round(pt.y - 24);
          ctx.fillStyle = '#09080f';
          ctx.fillRect(vx - 3, vy - 3, 6, 6);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(vx - 2, vy - 2, 4, 4);
        }
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'gravity_vortex') {
      const cx = Math.round(h.x);
      const cy = Math.round(h.y);
      ctx.save();
      try {
        // Spinning concentric suction rings
        for (let ri = 0; ri < 3; ri++) {
          const phaseR = ((now * 0.08 + ri * 34) % 102);
          const rr = Math.max(10, 112 - phaseR);
          ctx.globalAlpha = isActive ? 0.55 * (1 - rr / 120) : 0.28;
          ctx.strokeStyle = ri % 2 === 0 ? h.color : '#e9d5ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Event Horizon dark core + glowing violet accretion rim
        ctx.globalAlpha = isActive ? 0.96 : 0.5;
        ctx.fillStyle = '#090512';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.round(h.radius * 0.68), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = blink ? '#ffffff' : h.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'floor_zone') {
      const w = Math.max(20, Math.round(h.x2 - h.x1));
      const x0 = Math.round(h.x1);
      const y0 = Math.round(h.floorY - h.height);
      if (!isActive) {
        ctx.fillStyle = blink ? 'rgba(249, 115, 22, 0.35)' : 'rgba(249, 115, 22, 0.14)';
        ctx.fillRect(x0, y0, w, h.height);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x0, Math.round(h.floorY - 3), w, 3);
      } else {
        ctx.fillStyle = h.color;
        ctx.fillRect(x0, Math.round(h.floorY - 12), w, 12);
        ctx.fillStyle = h.theme === 'frost' ? '#e0f2fe' : '#fef08a';
        ctx.fillRect(x0, Math.round(h.floorY - 14), w, 3);
        // Animated elemental pixel spikes / magma bubbles along floor strip!
        const stepPx = 18;
        for (let fx = x0 + 6; fx < x0 + w - 8; fx += stepPx) {
          const wave = Math.round(Math.sin(now * 0.015 + fx * 0.14) * 5);
          if (h.theme === 'frost') {
            ctx.fillStyle = '#bae6fd';
            ctx.fillRect(fx - 2, Math.round(h.floorY - 22 + Math.abs(wave)), 4, 10);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(fx - 1, Math.round(h.floorY - 24 + Math.abs(wave)), 2, 4);
          } else {
            ctx.fillStyle = h.theme === 'acid' ? '#bef264' : '#fde047';
            ctx.fillRect(fx - 2, Math.round(h.floorY - 18 - Math.abs(wave)), 5, 5);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(fx - 1, Math.round(h.floorY - 17 - Math.abs(wave)), 2, 2);
          }
        }
      }
    } else if (h.kind === 'sweeper_wheel') {
      const cx = Math.round(h.x);
      const cy = Math.round(h.y);
      const r = h.radius;
      ctx.save();
      try {
        ctx.translate(cx, cy);
        ctx.rotate((now * 0.012) * (h.vx >= 0 ? 1 : -1));
        ctx.globalAlpha = isActive ? 1 : blink ? 0.85 : 0.4;
        // 8-tooth spinning pixel gear / sawblade (Pogo-able!)
        ctx.fillStyle = '#09080f';
        ctx.fillRect(-r - 3, -4, (r + 3) * 2, 8);
        ctx.fillRect(-4, -r - 3, 8, (r + 3) * 2);
        ctx.fillStyle = h.color;
        ctx.fillRect(-r - 2, -3, (r + 2) * 2, 6);
        ctx.fillRect(-3, -r - 2, 6, (r + 2) * 2);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-r, -3, r * 2, 6);
        ctx.fillRect(-3, -r, 6, r * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-8, -8, 16, 16);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -3, 6, 6);
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'phantom_clone') {
      const cx = Math.round(h.x);
      const cy = Math.round(h.y);
      ctx.save();
      try {
        ctx.globalAlpha = isActive ? 0.72 : blink ? 0.55 : 0.24;
        // Translucent neon-outlined pixel Boss Phantom silhouette!
        ctx.fillStyle = '#09080f';
        ctx.fillRect(cx - 18, cy - 48, 36, 48);
        ctx.fillStyle = h.color;
        ctx.fillRect(cx - 16, cy - 46, 32, 44);
        ctx.fillStyle = h.accentColor;
        ctx.fillRect(cx - 12, cy - 40, 24, 14);
        // Glowing phantom eyes & energy blade!
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx + h.facing * 4 - 4, cy - 36, 4, 3);
        ctx.fillRect(cx + h.facing * 4 + 2, cy - 36, 4, 3);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx + h.facing * 16, cy - 38, h.facing * 18, 6);
      } finally {
        ctx.restore();
      }
    } else if (h.kind === 'time_stop_field') {
      const cx = Math.round(h.x);
      const cy = Math.round(h.y);
      ctx.save();
      try {
        ctx.globalAlpha = isActive ? 0.9 : 0.52;
        ctx.strokeStyle = isActive ? '#ffffff' : h.color;
        ctx.lineWidth = isActive ? 4 : 2;
        // Octagon clockwork sigil + rotating hands!
        ctx.beginPath();
        for (let oi = 0; oi <= 8; oi++) {
          const oa = (oi / 8) * Math.PI * 2 + now * 0.0012;
          const ox = cx + Math.cos(oa) * h.radius;
          const oy = cy + Math.sin(oa) * h.radius;
          if (oi === 0) ctx.moveTo(Math.round(ox), Math.round(oy));
          else ctx.lineTo(Math.round(ox), Math.round(oy));
        }
        ctx.stroke();
        // Clock hands inside
        const hAng = now * 0.006;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(Math.round(cx + Math.cos(hAng) * (h.radius * 0.55)), Math.round(cy + Math.sin(hAng) * (h.radius * 0.55)));
        ctx.moveTo(cx, cy);
        ctx.lineTo(Math.round(cx + Math.cos(-hAng * 0.4) * (h.radius * 0.35)), Math.round(cy + Math.sin(-hAng * 0.4) * (h.radius * 0.35)));
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }
  }
  } finally {
    ctx.restore();
  }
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
  try {
    ctx.imageSmoothingEnabled = false;

    // Phase 2 / Phase 3 Calamity Enrage Aura Pulse (zero shadowBlur, zero per-frame allocations!)
  if (rt.phase >= 2 && rt.staggerMs <= 0) {
    const isP3 = rt.phase === 3;
    const auraCol = isP3 ? '#f43f5e' : (en.biomeBoss?.accentColor ?? '#f59e0b');
    const trimCol = isP3 ? '#facc15' : '#fb7185';
    const breath = 0.5 + 0.5 * Math.sin(now * (isP3 ? 0.011 : 0.008));
    const pulse = Math.round(Math.sin(now * 0.012) * 3);
    const rx = Math.round(en.w * 0.64) + pulse;
    const ry = Math.round(en.h * 0.6) + pulse;

    // 1. Breathing stepped-pixel octagonal enrage halo around the Boss
    const haloSteps = isP3 ? 24 : 20;
    const haloRx = Math.round(en.w * 0.68 + breath * 5);
    const haloRy = Math.round(en.h * 0.58 + breath * 4);
    const rotOff = now * (isP3 ? 0.0024 : 0.0015);
    ctx.globalAlpha = (isP3 ? 0.34 : 0.24) + breath * (isP3 ? 0.28 : 0.22);
    for (let i = 0; i < haloSteps; i++) {
      const a = rotOff + (i / haloSteps) * Math.PI * 2;
      const hx = Math.round(cx + Math.cos(a) * haloRx);
      const hy = Math.round(cy + Math.sin(a) * haloRy);
      const sz = i % 4 === 0 ? 3 : 2;
      ctx.fillStyle = i % 2 === 0 ? auraCol : trimCol;
      ctx.fillRect(hx - 1, hy - 1, sz, sz);
    }

    // 2. Grounded enrage pressure rim right beneath the Boss silhouette
    const footW = Math.round(en.w * (0.95 + breath * 0.16));
    const footY = Math.round(en.y - 2);
    ctx.globalAlpha = (isP3 ? 0.48 : 0.34) + breath * 0.2;
    ctx.fillStyle = auraCol;
    ctx.fillRect(cx - Math.floor(footW / 2), footY, footW, 2);
    ctx.fillStyle = trimCol;
    ctx.fillRect(cx - Math.floor(footW * 0.3), footY - 1, Math.max(8, Math.floor(footW * 0.6)), 1);

    // 3. Deterministic rising pixel enrage embers (zero array allocations!)
    const emberCount = isP3 ? 10 : 6;
    const riseSpan = Math.max(40, Math.round(en.h * 1.15));
    const spreadX = Math.max(20, Math.round(en.w * 0.66));
    for (let i = 0; i < emberCount; i++) {
      const seed = i * 137.5;
      const prog = ((now * (0.045 + (i % 3) * 0.012) + seed) % riseSpan) / riseSpan;
      const sway = Math.sin(now * 0.006 + seed) * 5;
      const ex = Math.round(cx + Math.sin(seed * 0.37) * spreadX + sway);
      const ey = Math.round(en.y - 4 - prog * riseSpan);
      const emberSz = i % 3 === 0 ? 3 : 2;
      ctx.globalAlpha = Math.sin(prog * Math.PI) * (isP3 ? 0.85 : 0.65);
      ctx.fillStyle = i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? trimCol : auraCol;
      ctx.fillRect(ex - 1, ey - 1, emberSz, emberSz);
    }

    // 4. High-contrast Calamity pixel aura corner brackets (with dark 1px backing)
    ctx.globalAlpha = isP3 ? 0.82 : 0.58;
    ctx.fillStyle = '#09080f';
    ctx.fillRect(cx - rx - 1, cy - ry - 1, 8, 4);
    ctx.fillRect(cx + rx - 7, cy - ry - 1, 8, 4);
    ctx.fillRect(cx - rx - 1, cy + ry - 3, 8, 4);
    ctx.fillRect(cx + rx - 7, cy + ry - 3, 8, 4);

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

  // Pre-Attack Danger Glint + Subtle Dashed Pixel Aim/Danger Indicator (zero shadowBlur!)
  if (rt.dangerGlintMs > 0 && rt.dangerGlintKind !== 'none' && rt.staggerMs <= 0) {
    drawPreAttackDangerGlint(ctx, en, rt, cx, cy, now);
  }

  // Phase Shift Expanding Pixel Shockwave Ring + PHASE II / PHASE III Banner (~1.1s, zero shadowBlur!)
  if (rt.phase >= 2 && rt.phaseBannerMs > 0) {
    drawPhaseShiftShockwaveAndBanner(ctx, en, rt, cx, cy, now);
  }

  // Anti-Kite Pre-Blink / Post-Blink flashing pixel "!" alert above Boss crown!
  if (rt.antiKiteStage === 1 || rt.antiKiteStage === 2) {
    const alertY = Math.round(en.y - en.h - 22);
    const flashOn = Math.floor(now / 55) % 2 === 0;
    const colOuter = rt.antiKiteStage === 2 ? '#f43f5e' : '#f59e0b';
    const colCore = flashOn ? '#ffffff' : '#fef08a';
    // Dark outline box + bold pixel exclamation mark
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#09080f';
    ctx.fillRect(cx - 4, alertY - 2, 8, 15);
    ctx.fillStyle = colOuter;
    ctx.fillRect(cx - 3, alertY - 1, 6, 9);
    ctx.fillRect(cx - 3, alertY + 9, 6, 3);
    ctx.fillStyle = colCore;
    ctx.fillRect(cx - 1, alertY, 2, 7);
    ctx.fillRect(cx - 1, alertY + 10, 2, 2);
  }
  } finally {
    ctx.restore();
  }
}

function measurePixelLabel3x5(text: string, scale: number): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === ' ') {
      w += scale * 2;
    } else {
      w += scale * 3;
      if (i + 1 < text.length && text.charAt(i + 1) !== ' ') {
        w += scale;
      }
    }
  }
  return w;
}

function drawPixelLabel3x5(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  startY: number,
  scale: number,
  primaryColor: string,
  numeralColor: string
): void {
  let penX = Math.round(startX);
  const baseY = Math.round(startY);
  let pastSpace = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === ' ') {
      penX += scale * 2;
      pastSpace = true;
      continue;
    }
    const glyph = PIXEL_GLYPHS_3X5[ch];
    if (glyph) {
      ctx.fillStyle = pastSpace ? numeralColor : primaryColor;
      for (let row = 0; row < 5; row++) {
        const bits = glyph[row]!;
        const py = baseY + row * scale;
        if (bits & 0b100) ctx.fillRect(penX, py, scale, scale);
        if (bits & 0b010) ctx.fillRect(penX + scale, py, scale, scale);
        if (bits & 0b001) ctx.fillRect(penX + scale * 2, py, scale, scale);
      }
    }
    penX += scale * 3;
    if (i + 1 < text.length && text.charAt(i + 1) !== ' ') {
      penX += scale;
    }
  }
}

/**
 * Pure integer-pixel expanding shockwave ring + crisp PHASE II / PHASE III callout tag (~1.1s).
 * Zero ctx.shadowBlur, zero per-frame allocations, zero emojis.
 */
function drawPhaseShiftShockwaveAndBanner(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  rt: BossRuntimeState,
  cx: number,
  cy: number,
  now: number
): void {
  const isP3 = rt.phase === 3;
  const auraCol = isP3 ? '#f43f5e' : (en.biomeBoss?.accentColor ?? '#f59e0b');
  const trimCol = isP3 ? '#facc15' : '#fef08a';
  const elapsed = Math.max(0, PHASE_BANNER_DURATION_MS - rt.phaseBannerMs);

  // 1. Expanding integer-pixel shockwave ring (drawn via pixel dots & cardinal crest bars, zero blur!)
  if (elapsed < PHASE_SHOCKWAVE_DURATION_MS) {
    const t = Math.min(1, elapsed / PHASE_SHOCKWAVE_DURATION_MS);
    const easeOut = 1 - (1 - t) * (1 - t);
    const startR = Math.round(en.w * 0.42);
    const maxR = Math.round(en.w * 0.45 + (isP3 ? 116 : 88));
    const outerR = Math.round(startR + easeOut * (maxR - startR));
    const ringAlpha = Math.max(0, (1 - t) * 0.95);
    const segs = 32;

    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = Math.round(cx + Math.cos(a) * outerR);
      const sy = Math.round(cy + Math.sin(a) * outerR);
      const isMajor = i % 8 === 0;
      const isAccent = i % 4 === 0;
      const sz = isMajor ? 4 : isAccent ? 3 : 2;
      const half = Math.floor(sz * 0.5);

      ctx.globalAlpha = ringAlpha * 0.78;
      ctx.fillStyle = '#09080f';
      ctx.fillRect(sx - half - 1, sy - half - 1, sz + 2, sz + 2);

      ctx.globalAlpha = ringAlpha;
      ctx.fillStyle = isMajor ? '#ffffff' : isAccent ? trimCol : auraCol;
      ctx.fillRect(sx - half, sy - half, sz, sz);
    }

    // 4 Cardinal pixel shockwave crest bars (N/S/E/W)
    ctx.globalAlpha = ringAlpha;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 3, cy - outerR - 1, 7, 2);
    ctx.fillRect(cx - 3, cy + outerR - 1, 7, 2);
    ctx.fillRect(cx - outerR - 1, cy - 3, 2, 7);
    ctx.fillRect(cx + outerR - 1, cy - 3, 2, 7);

    // Trailing inner echo pixel ring for double-beat punch
    if (t > 0.14) {
      const echoT = Math.min(1, (t - 0.14) / 0.86);
      const echoEase = 1 - (1 - echoT) * (1 - echoT);
      const echoR = Math.round(en.w * 0.3 + echoEase * (maxR * 0.72));
      const echoAlpha = Math.max(0, (1 - echoT) * 0.78);
      const echoSegs = 20;
      for (let i = 0; i < echoSegs; i++) {
        const a = (i / echoSegs) * Math.PI * 2 + 0.15;
        const ex = Math.round(cx + Math.cos(a) * echoR);
        const ey = Math.round(cy + Math.sin(a) * echoR);
        ctx.globalAlpha = echoAlpha;
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : trimCol;
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      }
    }

    // Initial 4-point impact cross flare (first 220ms)
    if (elapsed < 220) {
      const ft = elapsed / 220;
      const flareLen = Math.round(18 + ft * (isP3 ? 44 : 32));
      ctx.globalAlpha = Math.max(0.1, (1 - ft) * 0.92);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - flareLen, cy - 1, flareLen * 2 + 1, 3);
      ctx.fillRect(cx - 1, cy - flareLen, 3, flareLen * 2 + 1);
      ctx.fillStyle = trimCol;
      ctx.fillRect(cx - flareLen - 4, cy, flareLen * 2 + 9, 1);
      ctx.fillRect(cx, cy - flareLen - 4, 1, flareLen * 2 + 9);
    }
  }

  // 2. Crisp 16-bit integer-pixel PHASE II / PHASE III callout banner above Boss (~1.1s)
  const label = isP3 ? 'PHASE III' : 'PHASE II';
  const scale = 2;
  const textW = measurePixelLabel3x5(label, scale);
  const textH = 5 * scale;
  const padX = 11;
  const padY = 4;
  const plateW = textW + padX * 2;
  const plateH = textH + padY * 2;

  const popT = Math.min(1, elapsed / 140);
  const fadeT = rt.phaseBannerMs < 240 ? Math.max(0, rt.phaseBannerMs / 240) : 1;
  const risePx = Math.round(popT * 6 + (1 - fadeT) * 5);
  const bobPx = elapsed >= 140 && rt.phaseBannerMs >= 240 ? (Math.floor(now / 180) % 2) : 0;
  const bx = Math.round(cx - plateW * 0.5);
  const by = Math.max(20, Math.round(en.y - en.h - plateH - 16 - risePx - bobPx));
  const flashIntro = elapsed < 120;

  ctx.globalAlpha = fadeT;

  // Clipped-corner dark pixel frame (#09080f) for guaranteed contrast on bright & dark biomes
  ctx.fillStyle = '#09080f';
  ctx.fillRect(bx, by + 2, plateW, plateH - 4);
  ctx.fillRect(bx + 2, by, plateW - 4, plateH);
  ctx.fillRect(bx + 1, by + 1, plateW - 2, plateH - 2);

  // Inner beveled dark plate fill
  ctx.fillStyle = flashIntro ? auraCol : isP3 ? '#1f0912' : '#120d1d';
  ctx.fillRect(bx + 2, by + 2, plateW - 4, plateH - 4);

  // 1px top highlight bevel & bottom accent trim
  ctx.fillStyle = flashIntro ? '#ffffff' : trimCol;
  ctx.fillRect(bx + 3, by + 2, plateW - 6, 1);
  ctx.fillStyle = auraCol;
  ctx.fillRect(bx + 3, by + plateH - 3, plateW - 6, 1);

  // Flanking 3x3 integer-pixel diamond pips
  const pipY = Math.round(by + plateH * 0.5);
  const leftPipX = bx + 5;
  const rightPipX = bx + plateW - 6;
  ctx.fillStyle = flashIntro ? '#ffffff' : auraCol;
  ctx.fillRect(leftPipX - 1, pipY - 1, 3, 3);
  ctx.fillRect(rightPipX - 1, pipY - 1, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(leftPipX, pipY, 1, 1);
  ctx.fillRect(rightPipX, pipY, 1, 1);

  // 1px drop shadow + crisp 3x5 bitmap glyphs (scale 2 => razor-sharp 2x2 pixel blocks)
  const textX = bx + padX;
  const textY = by + padY;
  drawPixelLabel3x5(ctx, label, textX + 1, textY + 1, scale, '#09080f', '#09080f');
  drawPixelLabel3x5(
    ctx,
    label,
    textX,
    textY,
    scale,
    flashIntro ? '#ffffff' : '#f8fafc',
    flashIntro ? '#ffffff' : trimCol
  );
}

/**
 * Pure integer-pixel 4-point telegraph star glint + subtle dashed pixel aim/danger indicator
 * during high-danger windup frames (charge, slam, laser, arena barrage).
 * Zero ctx.shadowBlur, zero per-frame allocations, zero emojis.
 */
function drawPreAttackDangerGlint(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  rt: BossRuntimeState,
  cx: number,
  cy: number,
  now: number
): void {
  const prog = 1 - Math.max(0, Math.min(1, rt.dangerGlintMs / Math.max(1, rt.dangerGlintMaxMs)));
  const gx = Math.round(cx + en.facing * Math.max(7, Math.round(en.w * 0.22)));
  const gy = Math.round(en.y - en.h * 0.68);
  const kind = rt.dangerGlintKind;

  const outerCol =
    kind === 'slam'
      ? '#f97316'
      : kind === 'laser'
        ? rt.phase === 3
          ? '#e879f9'
          : '#38bdf8'
        : kind === 'barrage'
          ? '#fb7185'
          : '#f43f5e';
  const innerCol = kind === 'slam' || kind === 'barrage' ? '#fde047' : '#fef08a';
  const peakFlash = prog > 0.82;
  const fastBlink = Math.floor(now / (peakFlash ? 42 : 75)) % 2 === 0;

  // 1. Subtle marching integer-pixel dashed aim / danger indicator toward target
  const dx = rt.dangerAimX - gx;
  const dy = rt.dangerAimY - gy;
  const dist = Math.hypot(dx, dy);
  if (dist > 18) {
    const ux = dx / dist;
    const uy = dy / dist;
    const maxLen = Math.min(dist, kind === 'slam' ? 190 : 124);
    const stride = 10;
    const marchOff = (now * 0.05) % stride;
    for (let d = 14 + marchOff; d < maxLen; d += stride) {
      const px = Math.round(gx + ux * d);
      const py = Math.round(gy + uy * d);
      const falloff = 1 - (d / maxLen) * 0.62;
      ctx.globalAlpha = 0.54 * falloff;
      ctx.fillStyle = '#09080f';
      ctx.fillRect(px - 2, py - 2, 4, 4);
      ctx.globalAlpha = (0.64 + prog * 0.28) * falloff;
      ctx.fillStyle = peakFlash && fastBlink ? '#ffffff' : prog > 0.72 ? innerCol : outerCol;
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }

  // Slam-specific converging ground landing bracket so jump/dash timing is razor-clear
  if (kind === 'slam') {
    const ix = Math.round(rt.dangerAimX);
    const iy = Math.round(rt.dangerAimY);
    const span = Math.round(24 - prog * 12);
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = '#09080f';
    ctx.fillRect(ix - span - 1, iy - 5, 4, 7);
    ctx.fillRect(ix + span - 3, iy - 5, 4, 7);
    ctx.fillRect(ix - 3, iy - 3, 6, 4);
    ctx.fillStyle = peakFlash ? '#ffffff' : innerCol;
    ctx.fillRect(ix - span, iy - 4, 2, 5);
    ctx.fillRect(ix + span - 2, iy - 4, 2, 5);
    ctx.fillStyle = outerCol;
    ctx.fillRect(ix - 2, iy - 2, 4, 2);
  } else if (kind === 'barrage') {
    // Outward 4-way cardinal danger pips signaling arena-wide / multi-angle barrage
    const pipR = Math.round(Math.max(en.w, en.h) * 0.56 + prog * 10);
    ctx.globalAlpha = 0.48 + prog * 0.36;
    ctx.fillStyle = '#09080f';
    ctx.fillRect(cx - 2, cy - pipR - 2, 5, 5);
    ctx.fillRect(cx - 2, cy + pipR - 2, 5, 5);
    ctx.fillRect(cx - pipR - 2, cy - 2, 5, 5);
    ctx.fillRect(cx + pipR - 2, cy - 2, 5, 5);
    ctx.fillStyle = peakFlash ? '#ffffff' : innerCol;
    ctx.fillRect(cx - 1, cy - pipR - 1, 3, 3);
    ctx.fillRect(cx - 1, cy + pipR - 1, 3, 3);
    ctx.fillRect(cx - pipR - 1, cy - 1, 3, 3);
    ctx.fillRect(cx + pipR - 1, cy - 1, 3, 3);
  }

  // 2. Contracting 8-dot integer-pixel iframe timing ring converging onto star glint
  const ringR = Math.round(20 - prog * 15);
  if (ringR >= 5) {
    const rot = prog * 0.75;
    for (let i = 0; i < 8; i++) {
      const a = rot + (i / 8) * Math.PI * 2;
      const rx = Math.round(gx + Math.cos(a) * ringR);
      const ry = Math.round(gy + Math.sin(a) * ringR);
      ctx.globalAlpha = 0.42 + prog * 0.45;
      ctx.fillStyle = '#09080f';
      ctx.fillRect(rx - 1, ry - 1, 3, 3);
      ctx.fillStyle = i % 2 === 0 ? innerCol : outerCol;
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  // 3. Crisp tapered 4-point integer-pixel telegraph star glint (zero shadowBlur!)
  const armLen = peakFlash ? 17 : Math.round(5 + (prog / 0.82) * 9);
  const halfArm = Math.max(3, Math.floor(armLen * 0.46));

  // Dark #09080f backing outline for universal legibility on snow, candy, sky & dark biomes
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#09080f';
  ctx.fillRect(gx - armLen - 1, gy - 1, armLen * 2 + 3, 3);
  ctx.fillRect(gx - 1, gy - armLen - 1, 3, armLen * 2 + 3);
  ctx.fillRect(gx - halfArm - 1, gy - 2, halfArm * 2 + 3, 5);
  ctx.fillRect(gx - 2, gy - halfArm - 1, 5, halfArm * 2 + 3);
  ctx.fillRect(gx - 4, gy - 3, 9, 7);
  ctx.fillRect(gx - 3, gy - 4, 7, 9);

  // Colored outer tapered 4-point star spires
  ctx.globalAlpha = 1;
  ctx.fillStyle = peakFlash && fastBlink ? '#ffffff' : outerCol;
  ctx.fillRect(gx - armLen, gy, armLen * 2 + 1, 1);
  ctx.fillRect(gx, gy - armLen, 1, armLen * 2 + 1);
  ctx.fillRect(gx - halfArm, gy - 1, halfArm * 2 + 1, 3);
  ctx.fillRect(gx - 1, gy - halfArm, 3, halfArm * 2 + 1);

  // Inner bright golden diamond
  ctx.fillStyle = peakFlash ? '#ffffff' : innerCol;
  ctx.fillRect(gx - 3, gy - 1, 7, 3);
  ctx.fillRect(gx - 1, gy - 3, 3, 7);
  ctx.fillRect(gx - 2, gy - 2, 5, 5);

  // Pure white 3x3 sparkling core
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(gx - 1, gy - 1, 3, 3);

  // 4 diagonal spark pixels during late windup / peak iframe window
  if (prog > 0.45) {
    const diagOff = peakFlash ? 6 : 4;
    ctx.fillStyle = '#09080f';
    ctx.fillRect(gx - diagOff - 1, gy - diagOff - 1, 3, 3);
    ctx.fillRect(gx + diagOff - 1, gy - diagOff - 1, 3, 3);
    ctx.fillRect(gx - diagOff - 1, gy + diagOff - 1, 3, 3);
    ctx.fillRect(gx + diagOff - 1, gy + diagOff - 1, 3, 3);
    ctx.fillStyle = peakFlash ? '#ffffff' : innerCol;
    ctx.fillRect(gx - diagOff, gy - diagOff, 2, 2);
    ctx.fillRect(gx + diagOff, gy - diagOff, 2, 2);
    ctx.fillRect(gx - diagOff, gy + diagOff, 2, 2);
    ctx.fillRect(gx + diagOff, gy + diagOff, 2, 2);
  }
}
