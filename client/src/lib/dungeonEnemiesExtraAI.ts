import type { ActiveEnemy, EnemyKind, EnemyProjectile } from './dungeonEnemies';
import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { RoguelikeRoomDef } from './roguelikeDungeon';

// ============================================================================
// 1. Metadata for the 20 Biome-Native Extra Enemy Species
// ============================================================================
export interface ExtraEnemyMeta {
  w: number;
  h: number;
  grounded: boolean;
  hpMult: number;
  names: readonly [string, string, string];
}

export const EXTRA_ENEMY_META: Partial<Record<EnemyKind, ExtraEnemyMeta>> = {
  // --- Grounded (12) ---
  boarCharger: {
    w: 30,
    h: 24,
    grounded: true,
    hpMult: 1.25,
    names: ['狂暴野猪冲锋手', '铁牙蛮猪', '赤鬃裂地豚'],
  },
  mantisAssassin: {
    w: 22,
    h: 30,
    grounded: true,
    hpMult: 1.0,
    names: ['螳螂暗影刺客', '幽影镰螳', '绯刃瞬杀虫'],
  },
  shieldKnight: {
    w: 28,
    h: 34,
    grounded: true,
    hpMult: 1.5,
    names: ['重盾铁卫犬', '圣垒巨盾狼', '玄钢壁垒守卫'],
  },
  yetiCrusher: {
    w: 34,
    h: 40,
    grounded: true,
    hpMult: 1.65,
    names: ['雪原巨熊砸地手', '极地撼山熊', '霜怒裂岩巨兽'],
  },
  mimicBox: {
    w: 24,
    h: 22,
    grounded: true,
    hpMult: 1.15,
    names: ['伪装宝箱怪', '贪婪鎏金匣', '暗齿噬财箱'],
  },
  skeletonWarrior: {
    w: 22,
    h: 32,
    grounded: true,
    hpMult: 1.05,
    names: ['骸骨剑士', '霜骨断刃兵', '幽冥白骨武士'],
  },
  candyBazooka: {
    w: 26,
    h: 30,
    grounded: true,
    hpMult: 1.1,
    names: ['糖果礼花炮手', '焦糖轰炸熊', '彩虹糖炮顽童'],
  },
  chalkSniper: {
    w: 22,
    h: 28,
    grounded: true,
    hpMult: 0.9,
    names: ['黑板粉笔狙击猫', '夜自习神射喵', '粉尘弹道学霸猫'],
  },
  mortarTurtle: {
    w: 32,
    h: 26,
    grounded: true,
    hpMult: 1.45,
    names: ['重炮龟炮手', '铁甲迫击龟', '熔壳轰城玄龟'],
  },
  boomerangFox: {
    w: 22,
    h: 28,
    grounded: true,
    hpMult: 0.95,
    names: ['飞镖忍狐', '樱风回旋狐', '赤影手里剑狐'],
  },
  magmaElemental: {
    w: 34,
    h: 40,
    grounded: true,
    hpMult: 1.6,
    names: ['熔岩震荡巨灵', '炽核火岩魔像', '黑曜焚世巨灵'],
  },
  cyberHacker: {
    w: 22,
    h: 30,
    grounded: true,
    hpMult: 1.0,
    names: ['赛博霓虹黑客猫', '故障终端骇客喵', '量子协议猫客'],
  },

  // --- Aerial / Hovering (8) ---
  sawDrone: {
    w: 26,
    h: 24,
    grounded: false,
    hpMult: 1.05,
    names: ['发条锯刃无人机', '齿轮旋锯哨机', '赤钢高速圆锯机'],
  },
  flamethrowerImp: {
    w: 22,
    h: 24,
    grounded: false,
    hpMult: 0.95,
    names: ['喷火小恶魔', '焦炎翼魔童', '狱火炽翼小鬼'],
  },
  laserTurret: {
    w: 24,
    h: 24,
    grounded: false,
    hpMult: 1.1,
    names: ['悬浮激光浮游炮', '棱镜电磁哨塔', '轨道脉冲浮游炮'],
  },
  spiralWeaver: {
    w: 24,
    h: 26,
    grounded: false,
    hpMult: 1.15,
    names: ['星环弹幕织法枭', '秘纹旋弹星枭', '天穹织星夜枭'],
  },
  frostWisp: {
    w: 20,
    h: 22,
    grounded: false,
    hpMult: 0.85,
    names: ['极寒冰霜灵', '霜华浮晶灵', '永冬寒魄鬼火'],
  },
  thunderHawk: {
    w: 30,
    h: 22,
    grounded: false,
    hpMult: 1.0,
    names: ['雷鸣猎鹰', '疾电雷羽隼', '天穹霹雳狂鹰'],
  },
  acidPuffer: {
    w: 26,
    h: 24,
    grounded: false,
    hpMult: 1.1,
    names: ['深海剧毒河豚', '酸泡膨刺豚', '腐雾毒棘河豚'],
  },
  necroAcolyte: {
    w: 24,
    h: 32,
    grounded: false,
    hpMult: 1.15,
    names: ['幽冥唤灵巫师', '冥烛招魂祭司', '死灵幽骨咏者'],
  },
};

// ============================================================================
// 2. Complete 24-Biome Ecological Enemy Pools
// ============================================================================
export const BIOME_ENEMY_POOLS: Record<
  BiomeBackdropStyle,
  { ground: readonly EnemyKind[]; air: readonly EnemyKind[] }
> = {
  forest: {
    ground: ['boarCharger', 'boomerangFox', 'slime', 'goblin', 'furryMerc'],
    air: ['fungalSpore', 'thunderHawk', 'spiralWeaver'],
  },
  temple: {
    ground: ['shieldKnight', 'skeletonWarrior', 'mortarTurtle', 'crystalGolem'],
    air: ['spiralWeaver', 'laserTurret', 'flamethrowerImp'],
  },
  snow: {
    ground: ['yetiCrusher', 'boarCharger', 'shieldKnight', 'furryCrossbow'],
    air: ['frostWisp', 'thunderHawk', 'spiralWeaver'],
  },
  fungal: {
    ground: ['slime', 'crawler', 'mimicBox', 'mantisAssassin'],
    air: ['fungalSpore', 'acidPuffer', 'necroAcolyte'],
  },
  swamp: {
    ground: ['crawler', 'mortarTurtle', 'boarCharger', 'slime', 'mimicBox'],
    air: ['acidPuffer', 'fungalSpore', 'necroAcolyte'],
  },
  candy: {
    ground: ['candyBazooka', 'mimicBox', 'yetiCrusher', 'slime'],
    air: ['flamethrowerImp', 'frostWisp', 'spiralWeaver'],
  },
  sakura: {
    ground: ['boomerangFox', 'mantisAssassin', 'furryMerc', 'furryCrossbow'],
    air: ['spiralWeaver', 'thunderHawk', 'frostWisp'],
  },
  toybox: {
    ground: ['candyBazooka', 'mimicBox', 'mortarTurtle', 'goblin'],
    air: ['sawDrone', 'laserTurret', 'flamethrowerImp'],
  },
  castle: {
    ground: ['shieldKnight', 'skeletonWarrior', 'furryMerc', 'furryCrossbow', 'mimicBox'],
    air: ['necroAcolyte', 'flamethrowerImp', 'thunderHawk'],
  },
  crystal: {
    ground: ['crystalGolem', 'mantisAssassin', 'shieldKnight', 'slime'],
    air: ['frostWisp', 'laserTurret', 'astralMage'],
  },
  school: {
    ground: ['chalkSniper', 'mimicBox', 'boomerangFox', 'goblin'],
    air: ['spiralWeaver', 'sawDrone', 'necroAcolyte'],
  },
  office: {
    ground: ['cyberHacker', 'chalkSniper', 'mimicBox', 'shieldKnight'],
    air: ['sawDrone', 'laserTurret', 'thunderHawk'],
  },
  prison: {
    ground: ['shieldKnight', 'skeletonWarrior', 'boarCharger', 'crawler'],
    air: ['sawDrone', 'necroAcolyte', 'flamethrowerImp'],
  },
  pyramid: {
    ground: ['skeletonWarrior', 'mimicBox', 'mortarTurtle', 'mantisAssassin'],
    air: ['flamethrowerImp', 'necroAcolyte', 'spiralWeaver'],
  },
  steampunk: {
    ground: ['mortarTurtle', 'candyBazooka', 'shieldKnight', 'boarCharger'],
    air: ['sawDrone', 'flamethrowerImp', 'laserTurret'],
  },
  library: {
    ground: ['chalkSniper', 'mimicBox', 'skeletonWarrior', 'furryCrossbow'],
    air: ['astralMage', 'spiralWeaver', 'necroAcolyte'],
  },
  volcano: {
    ground: ['magmaElemental', 'mortarTurtle', 'boarCharger', 'yetiCrusher'],
    air: ['flamethrowerImp', 'thunderHawk', 'acidPuffer'],
  },
  alien: {
    ground: ['mantisAssassin', 'cyberHacker', 'magmaElemental', 'crawler'],
    air: ['laserTurret', 'acidPuffer', 'sawDrone', 'astralMage'],
  },
  cyber: {
    ground: ['cyberHacker', 'mantisAssassin', 'chalkSniper', 'furryMerc'],
    air: ['laserTurret', 'sawDrone', 'thunderHawk'],
  },
  ocean: {
    ground: ['mortarTurtle', 'yetiCrusher', 'crawler', 'mimicBox'],
    air: ['acidPuffer', 'frostWisp', 'spiralWeaver'],
  },
  astral: {
    ground: ['shieldKnight', 'crystalGolem', 'boomerangFox', 'mantisAssassin'],
    air: ['astralMage', 'spiralWeaver', 'laserTurret', 'frostWisp'],
  },
  graveyard: {
    ground: ['skeletonWarrior', 'mimicBox', 'mantisAssassin', 'magmaElemental'],
    air: ['necroAcolyte', 'frostWisp', 'flamethrowerImp'],
  },
  palace: {
    ground: ['shieldKnight', 'furryMerc', 'crystalGolem', 'boomerangFox'],
    air: ['astralMage', 'spiralWeaver', 'thunderHawk', 'laserTurret'],
  },
  matrix: {
    ground: ['cyberHacker', 'chalkSniper', 'mantisAssassin', 'magmaElemental'],
    air: ['laserTurret', 'sawDrone', 'spiralWeaver', 'necroAcolyte'],
  },
};

// ============================================================================
// 3. AI Parameters & Safety Helpers
// ============================================================================
export interface ExtraEnemyAIParams {
  en: ActiveEnemy;
  room: RoguelikeRoomDef;
  px: number;
  py: number;
  dt: number;
  step: number;
  now: number;
  cutscenePlaying: boolean;
  spawnProjectile: (p: EnemyProjectile) => void;
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void;
  spawnAfterimage: (x: number, y: number, color: string) => void;
  addCameraShake: (power: number, ms: number) => void;
  playDash: () => void;
  playSlash: () => void;
  playHit: () => void;
}

function getSafePatrolBounds(en: ActiveEnemy, room: RoguelikeRoomDef): { minX: number; maxX: number } {
  const roomMin = 28;
  const roomMax = Math.max(roomMin, room.width - 28);
  const rawMin = Number.isFinite(en.patrolMin) ? en.patrolMin : roomMin;
  const rawMax = Number.isFinite(en.patrolMax) ? en.patrolMax : roomMax;
  const minX = Math.max(roomMin, Math.min(roomMax, Math.min(rawMin, rawMax)));
  const maxX = Math.max(minX, Math.min(roomMax, Math.max(rawMin, rawMax)));
  return { minX, maxX };
}

function clampPatrolX(en: ActiveEnemy, room: RoguelikeRoomDef): boolean {
  const { minX, maxX } = getSafePatrolBounds(en, room);
  if (en.x < minX) {
    en.x = minX;
    if (en.vx < 0) en.vx = 0;
    return true;
  }
  if (en.x > maxX) {
    en.x = maxX;
    if (en.vx > 0) en.vx = 0;
    return true;
  }
  return false;
}

function clampRoomBounds(en: ActiveEnemy, room: RoguelikeRoomDef): void {
  const minX = 28;
  const maxX = Math.max(minX, room.width - 28);
  const minY = 56;
  const maxY = Math.max(minY, room.height - 48);

  if (!Number.isFinite(en.vx)) en.vx = 0;
  if (!Number.isFinite(en.vy)) en.vy = 0;
  if (!Number.isFinite(en.x)) en.x = (minX + maxX) * 0.5;
  if (!Number.isFinite(en.y)) en.y = Math.max(minY, Math.min(maxY, en.homeFloorY || maxY));

  if (en.x < minX) {
    en.x = minX;
    if (en.vx < 0) en.vx = 0;
  } else if (en.x > maxX) {
    en.x = maxX;
    if (en.vx > 0) en.vx = 0;
  }
  if (en.y < minY) {
    en.y = minY;
    if (en.vy < 0) en.vy = 0;
  } else if (en.y > maxY) {
    en.y = maxY;
    if (en.vy > 0) en.vy = 0;
  }

  if (!Number.isFinite(en.aiTimer)) en.aiTimer = 450;
}

function patrolWalk(en: ActiveEnemy, room: RoguelikeRoomDef, speed: number, step: number): void {
  const { minX, maxX } = getSafePatrolBounds(en, room);
  if (Math.abs(en.vx) > speed + 0.45) {
    en.vx *= Math.pow(0.86, step);
  } else {
    en.vx = en.facing * speed;
  }
  en.x += en.vx * step;
  if (en.x <= minX) {
    en.x = minX;
    en.facing = 1;
  } else if (en.x >= maxX) {
    en.x = maxX;
    en.facing = -1;
  }
}

function patrolHover(
  en: ActiveEnemy,
  room: RoguelikeRoomDef,
  speed: number,
  step: number,
  now: number,
  homeY: number,
  bobAmp: number,
  bobDiv: number
): void {
  en.grounded = false;
  en.vy = 0;
  const targetY = Math.max(56, Math.min(room.height - 48, homeY + Math.sin(now / bobDiv + en.x * 0.022) * bobAmp));
  en.y += (targetY - en.y) * Math.min(1, 0.16 * step);
  patrolWalk(en, room, speed, step);
}

// ============================================================================
// 4. Telegraphed Combat AI for All 20 Extra Enemy Species
//    NOTE: `dungeonEnemies.ts` chill-slows `step` and decrements `en.aiTimer -= dt`
//    prior to calling `updateExtraEnemyAI`.
// ============================================================================
export function updateExtraEnemyAI(params: ExtraEnemyAIParams): boolean {
  const {
    en,
    room,
    px,
    py,
    dt,
    step: rawStep,
    now,
    cutscenePlaying,
    spawnProjectile,
    spawnRing,
    spawnAfterimage,
    addCameraShake,
    playDash,
    playSlash,
    playHit,
  } = params;

  const meta = Object.prototype.hasOwnProperty.call(EXTRA_ENEMY_META, en.kind)
    ? EXTRA_ENEMY_META[en.kind]
    : undefined;
  if (!meta) return false;

  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 100) : 0;
  const step =
    Number.isFinite(rawStep) && rawStep >= 0
      ? Math.min(rawStep, 6)
      : safeDt / 16.667;
  const fallbackX = Number.isFinite(en.patrolMin)
    ? en.patrolMin
    : Number.isFinite(room.width)
      ? room.width * 0.5
      : 0;
  const fallbackY = Number.isFinite(en.homeFloorY)
    ? en.homeFloorY
    : Number.isFinite(room.height)
      ? room.height - 48
      : 0;
  if (!Number.isFinite(en.homeFloorY)) en.homeFloorY = fallbackY;
  if (!Number.isFinite(en.x)) en.x = fallbackX;
  if (!Number.isFinite(en.y)) en.y = fallbackY;
  if (!Number.isFinite(en.vx)) en.vx = 0;
  if (!Number.isFinite(en.vy)) en.vy = 0;
  if ((safeDt === 0 && step === 0) || !Number.isFinite(px) || !Number.isFinite(py)) {
    return true;
  }
  if (!Number.isFinite(en.aiTimer)) en.aiTimer = 450;
  const prevTimer = en.aiTimer + safeDt;

  const homeY = Math.max(56, Math.min(room.height - 48, Number.isFinite(en.homeFloorY) ? en.homeFloorY : room.height - 48));

  // Cutscene safety: gentle idle patrol only, zero attacks/telegraphs/projectiles
  if (cutscenePlaying) {
    en.aimAngle = undefined;
    en.shieldFront = en.kind === 'shieldKnight';
    if (meta.grounded) {
      if (en.y < homeY - 1) {
        en.vy = Math.min(6, (Number.isFinite(en.vy) ? en.vy : 0) + 0.25 * step);
        en.y = Math.min(homeY, en.y + en.vy * step);
        en.vx *= Math.pow(0.85, step);
        en.x += en.vx * step;
      } else {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        if (en.kind === 'mimicBox') {
          en.vx *= Math.pow(0.78, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
        } else {
          patrolWalk(en, room, 0.85, step);
        }
      }
    } else {
      patrolHover(en, room, 0.85, step, now, homeY, 10, 420);
    }
    en.aiState = 'patrol';
    en.aiTimer = Math.max(360, en.aiTimer);
    clampRoomBounds(en, room);
    return true;
  }

  const dx = px - en.x;
  const dy = py - en.y;
  const targetY = py - 18;
  const bodyY = en.y - en.h * 0.5;
  const dist = Math.hypot(dx, targetY - bodyY);
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  switch (en.kind) {
    // ------------------------------------------------------------------------
    // 1. BOAR CHARGER: stamps hoofs (520ms) -> unstoppable bull-rush (6.2)
    // ------------------------------------------------------------------------
    case 'boarCharger': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        patrolWalk(en, room, 1.35, step);
        if (en.aiTimer <= 0 && absDx < 270 && absDy < 96) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 520;
          en.vx = -en.facing * 0.65;
          spawnRing(en.x - en.facing * 8, homeY - 2, 18, '#f59e0b', 240);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (prevTimer > 260 && en.aiTimer <= 260) {
          spawnRing(en.x - en.facing * 9, homeY - 2, 22, '#fb923c', 220);
        }
        if (en.aiTimer <= 0) {
          en.aiState = 'attack';
          en.aiTimer = 560;
          en.vx = en.facing * 6.2;
          playDash();
          spawnRing(en.x - en.facing * 10, homeY - 4, 24, '#ef4444', 220);
        }
      } else if (en.aiState === 'attack') {
        en.x += en.vx * step;
        if (
          (prevTimer > 460 && en.aiTimer <= 460) ||
          (prevTimer > 350 && en.aiTimer <= 350) ||
          (prevTimer > 240 && en.aiTimer <= 240) ||
          (prevTimer > 130 && en.aiTimer <= 130)
        ) {
          spawnRing(en.x - en.facing * 12, homeY - 3, 15, '#fb923c', 180);
          spawnAfterimage(en.x, en.y, '#ef4444');
        }
        const hitEdge = clampPatrolX(en, room);
        if (hitEdge || en.aiTimer <= 0) {
          if (hitEdge) {
            addCameraShake(2.0, 90);
            playHit();
            spawnRing(en.x + en.facing * 10, bodyY, 22, '#f97316', 180);
          }
          en.vx *= 0.2;
          en.aiState = 'recover';
          en.aiTimer = 820;
        }
      } else {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 420;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 2. MANTIS ASSASSIN: shadow-blink behind player (420ms) -> dash slash + twin claw bolts
    // ------------------------------------------------------------------------
    case 'mantisAssassin': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        if (absDx < 290 && absDy < 115) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 68 ? en.facing * 1.6 : en.vx * Math.pow(0.82, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0 && absDx < 250) {
            en.aiState = 'telegraph';
            en.aiTimer = 420;
            en.vx *= 0.3;
            spawnRing(en.x, bodyY, 22, '#a855f7', 300);
            spawnAfterimage(en.x, en.y, '#a855f7');
          }
        } else {
          patrolWalk(en, room, 1.5, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (
          (prevTimer > 280 && en.aiTimer <= 280) ||
          (prevTimer > 140 && en.aiTimer <= 140)
        ) {
          spawnAfterimage(en.x, en.y, '#a855f7');
        }
        if (en.aiTimer <= 0) {
          // Departure shadow burst
          spawnAfterimage(en.x, en.y, '#9333ea');
          spawnRing(en.x, bodyY, 24, '#9333ea', 220);

          // Blink behind player, strictly clamped to room & patrol bounds
          const { minX, maxX } = getSafePatrolBounds(en, room);
          const blinkX = px - Math.sign(dx || 1) * 76;
          en.x = Math.max(minX, Math.min(maxX, blinkX));
          en.facing = px < en.x ? -1 : 1;

          // Arrival flash + dash slash + twin angled claw bolts
          spawnRing(en.x, bodyY, 26, '#c084fc', 220);
          spawnAfterimage(en.x, en.y, '#c084fc');
          en.aiState = 'attack';
          en.aiTimer = 260;
          en.vx = en.facing * 6.8;
          playSlash();

          const clawAng = Math.atan2(targetY - bodyY, px - en.x);
          for (const spread of [-0.22, 0.22]) {
            const ang = clawAng + spread;
            spawnProjectile({
              x: en.x + en.facing * 10,
              y: bodyY,
              vx: Math.cos(ang) * 5.4,
              vy: Math.sin(ang) * 5.4,
              life: 1450,
              maxLife: 1450,
              color: '#c084fc',
              kind: 'bolt',
              gravity: 0,
              radius: 4,
            });
          }
        }
      } else if (en.aiState === 'attack') {
        en.x += en.vx * step;
        if (Math.floor(now / 38) % 2 === 0) {
          spawnAfterimage(en.x, en.y, '#a855f7');
        }
        const hitEdge = clampPatrolX(en, room);
        if (hitEdge || en.aiTimer <= 0) {
          en.vx *= 0.2;
          en.aiState = 'recover';
          en.aiTimer = 780;
        }
      } else {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 420;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 3. SHIELD KNIGHT: frontal shield up in patrol/telegraph -> shield bash + ground wave -> lowers in recover
    // ------------------------------------------------------------------------
    case 'shieldKnight': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        en.shieldFront = true;
        if (absDx < 290 && absDy < 100) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 56 ? en.facing * 1.05 : en.vx * Math.pow(0.8, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0 && absDx < 210 && absDy < 85) {
            en.aiState = 'telegraph';
            en.aiTimer = 460;
            spawnRing(en.x + en.facing * 12, bodyY, 22, '#38bdf8', 300);
          }
        } else {
          patrolWalk(en, room, 1.0, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.shieldFront = true;
        en.vx *= Math.pow(0.75, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.shieldFront = true;
          en.aiState = 'attack';
          en.aiTimer = 380;
          en.vx = en.facing * 4.4;
          playSlash();
          spawnRing(en.x + en.facing * 14, homeY - 8, 26, '#60a5fa', 220);
          spawnProjectile({
            x: en.x + en.facing * 16,
            y: homeY - 10,
            vx: en.facing * 4.0,
            vy: 0,
            life: 1700,
            maxLife: 1700,
            color: '#60a5fa',
            kind: 'wave',
            gravity: 0,
            radius: 9,
          });
        }
      } else if (en.aiState === 'attack') {
        en.shieldFront = true;
        en.x += en.vx * step;
        if (Math.floor(now / 52) % 2 === 0) {
          spawnAfterimage(en.x, en.y, '#38bdf8');
        }
        const hitEdge = clampPatrolX(en, room);
        if (hitEdge || en.aiTimer <= 0) {
          en.vx *= 0.22;
          en.shieldFront = false;
          en.aiState = 'recover';
          en.aiTimer = 920;
        }
      } else {
        // Guard lowered briefly during recovery!
        en.shieldFront = false;
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.shieldFront = true;
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 4. YETI CRUSHER: high leap (vy=-7.2, g=0.28) -> slam shake + twin waves + 3 falling ice/rock shards
    // ------------------------------------------------------------------------
    case 'yetiCrusher': {
      if (en.aiState === 'patrol') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        if (absDx < 320 && absDy < 140) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 64 ? en.facing * 0.9 : en.vx * Math.pow(0.8, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0 && absDx < 260) {
            en.aiState = 'telegraph';
            en.aiTimer = 480;
            spawnRing(en.x, homeY - 8, 28, '#7dd3fc', 340);
          }
        } else {
          patrolWalk(en, room, 0.85, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.74, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'jump';
          en.grounded = false;
          en.vx = Math.max(-3.6, Math.min(3.6, dx / 44));
          en.vy = -7.2;
          en.aiTimer = 1800;
          playDash();
          spawnRing(en.x, homeY - 2, 24, '#bae6fd', 220);
        }
      } else if (en.aiState === 'jump') {
        en.grounded = false;
        en.vy += 0.28 * step;
        en.x += en.vx * step;
        en.y += en.vy * step;
        const { minX, maxX } = getSafePatrolBounds(en, room);
        if (en.x <= minX || en.x >= maxX) {
          en.x = Math.max(minX, Math.min(maxX, en.x));
          en.vx = -en.vx * 0.3;
        }
        if ((en.vy >= 0 && en.y >= homeY) || en.aiTimer <= 0) {
          en.y = homeY;
          en.vy = 0;
          en.vx *= 0.2;
          en.grounded = true;
          addCameraShake(3.5, 160);
          playHit();
          spawnRing(en.x, homeY - 2, 46, '#7dd3fc', 300);

          // Twin directional ground shockwaves
          for (const dir of [-1, 1] as const) {
            spawnProjectile({
              x: en.x + dir * 16,
              y: homeY - 10,
              vx: dir * 3.7,
              vy: 0,
              life: 1850,
              maxLife: 1850,
              color: '#7dd3fc',
              kind: 'wave',
              gravity: 0,
              radius: 9,
            });
          }

          // 3 falling ice/rock shards
          const dropY = Math.max(64, homeY - 148);
          for (let i = -1; i <= 1; i++) {
            const shardX = Math.max(36, Math.min(room.width - 36, en.x + i * 68));
            spawnRing(shardX, dropY, 14, '#e0f2fe', 200);
            spawnProjectile({
              x: shardX,
              y: dropY,
              vx: i * 0.35,
              vy: 0.4,
              life: 2200,
              maxLife: 2200,
              color: '#bae6fd',
              kind: 'orb',
              gravity: 0.14,
              radius: 6,
            });
          }

          en.aiState = 'recover';
          en.aiTimer = 1150;
        }
      } else {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 500;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 5. MIMIC BOX: waits crouched (<230px) -> springs open hopping (vy=-4.2) + 4-way bouncing tooth pellets
    // ------------------------------------------------------------------------
    case 'mimicBox': {
      if (en.aiState === 'patrol') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.78, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);

        if (dist < 230 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 320;
          playHit();
          spawnRing(en.x, en.y - 12, 24, '#f59e0b', 260);
        }
      } else if (en.aiState === 'telegraph') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'attack';
          en.aiTimer = 1150;
          en.grounded = false;
          en.vy = -4.2;
          en.vx = en.facing * 2.9;
          playDash();
          spawnRing(en.x, en.y - 12, 24, '#fbbf24', 200);

          // 4-way burst of bouncing tooth-pellets
          const spreads = [-0.9, -0.5, -0.18, 0.12];
          for (const a of spreads) {
            const spd = 3.9;
            spawnProjectile({
              x: en.x + en.facing * 8,
              y: en.y - 14,
              vx: en.facing * Math.cos(a) * spd,
              vy: Math.sin(a) * spd - 1.35,
              life: 2200,
              maxLife: 2200,
              color: '#fef08a',
              kind: 'orb',
              gravity: 0.12,
              radius: 4,
              bouncesLeft: 1,
            });
          }
        }
      } else if (en.aiState === 'attack') {
        en.vy += 0.25 * step;
        en.x += en.vx * step;
        en.y += en.vy * step;
        const { minX, maxX } = getSafePatrolBounds(en, room);
        if (en.x <= minX || en.x >= maxX) {
          en.x = Math.max(minX, Math.min(maxX, en.x));
          en.vx = -en.vx * 0.6;
          en.facing = en.vx >= 0 ? 1 : -1;
        }
        if (en.y >= homeY) {
          en.y = homeY;
          if (en.aiTimer > 120) {
            en.facing = dx < 0 ? -1 : 1;
            en.vy = -4.2;
            en.vx = en.facing * 2.85;
            en.grounded = false;
            playDash();
            spawnRing(en.x, homeY - 2, 14, '#fbbf24', 150);
          } else {
            en.vy = 0;
            en.vx *= 0.25;
            en.grounded = true;
            en.aiState = 'recover';
            en.aiTimer = 900;
          }
        } else if (en.aiTimer < -600) {
          en.y = homeY;
          en.vy = 0;
          en.grounded = true;
          en.aiState = 'recover';
          en.aiTimer = 900;
        }
      } else {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 480;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 6. SAW DRONE: hovers chasing -> lock-on (480ms, aimAngle) -> spinning dive (6.4) + sparks/afterimages
    // ------------------------------------------------------------------------
    case 'sawDrone': {
      en.grounded = false;
      if (en.aiState === 'patrol') {
        if (dist < 350) {
          en.facing = dx < 0 ? -1 : 1;
          const chaseVx = Math.max(-1.65, Math.min(1.65, dx * 0.015));
          en.vx += (chaseVx - en.vx) * Math.min(1, 0.14 * step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          const desiredY = Math.max(66, Math.min(room.height - 92, targetY - 52 + Math.sin(now / 320) * 12));
          en.y += (desiredY - en.y) * Math.min(1, 0.08 * step);

          if (en.aiTimer <= 0 && dist < 300) {
            en.aiState = 'telegraph';
            en.aiTimer = 480;
            en.vx *= 0.3;
            en.vy = 0;
            en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
            spawnRing(en.x, bodyY, 24, '#f97316', 320);
          }
        } else {
          patrolHover(en, room, 1.25, step, now, homeY, 12, 340);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer > 160) {
          en.facing = dx < 0 ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
        }
        if (en.aiTimer <= 0) {
          const ang = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
          en.vx = Math.cos(ang) * 6.4;
          en.vy = Math.sin(ang) * 6.4;
          en.aiState = 'attack';
          en.aiTimer = 460;
          playSlash();
          spawnRing(en.x, bodyY, 26, '#fbbf24', 200);
        }
      } else if (en.aiState === 'attack') {
        en.x += en.vx * step;
        en.y += en.vy * step;
        if (Math.floor(now / 36) % 2 === 0) {
          spawnAfterimage(en.x, en.y, '#f97316');
        }
        if (
          (prevTimer > 360 && en.aiTimer <= 360) ||
          (prevTimer > 240 && en.aiTimer <= 240) ||
          (prevTimer > 120 && en.aiTimer <= 120)
        ) {
          spawnRing(en.x, bodyY, 12, '#facc15', 130);
        }
        const hitWall =
          en.x <= 30 || en.x >= room.width - 30 || en.y <= 58 || en.y >= room.height - 50;
        if (hitWall || en.aiTimer <= 0) {
          if (hitWall) {
            spawnRing(en.x, bodyY, 20, '#fb923c', 180);
            playHit();
          }
          en.vx *= 0.25;
          en.vy *= 0.25;
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 880;
        }
      } else {
        en.vx *= Math.pow(0.86, step);
        en.vy *= Math.pow(0.86, step);
        en.x += en.vx * step;
        const returnY = Math.max(64, Math.min(room.height - 84, homeY));
        en.y += (returnY - en.y) * Math.min(1, 0.08 * step);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 7. SKELETON WARRIOR: alternates agile sword-lunge (5.2) & returning boomerang bone
    // ------------------------------------------------------------------------
    case 'skeletonWarrior': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        if (absDx < 290 && absDy < 105) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 56 ? en.facing * 1.5 : en.vx * Math.pow(0.82, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0 && absDx < 240 && absDy < 96) {
            const nextPhase = ((en.specialPhase ?? 0) + 1) % 2;
            en.specialPhase = nextPhase;
            en.aiState = 'telegraph';
            en.aiTimer = 380;
            en.vx = -en.facing * 0.85;
            spawnRing(
              en.x + en.facing * 8,
              bodyY,
              20,
              nextPhase === 0 ? '#e2e8f0' : '#fde047',
              260
            );
          }
        } else {
          patrolWalk(en, room, 1.4, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.78, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          if ((en.specialPhase ?? 0) === 0) {
            // Agile sword-lunge cleave
            en.aiState = 'attack';
            en.aiTimer = 280;
            en.vx = en.facing * 5.2;
            playSlash();
            spawnRing(en.x + en.facing * 14, bodyY, 24, '#f8fafc', 180);
          } else {
            // Returning boomerang bone
            const ang = Math.atan2(targetY - bodyY, px - en.x);
            spawnProjectile({
              x: en.x + en.facing * 10,
              y: bodyY,
              vx: Math.cos(ang) * 5.0,
              vy: Math.sin(ang) * 5.0,
              life: 2200,
              maxLife: 2200,
              color: '#f1f5f9',
              kind: 'bolt',
              gravity: 0,
              radius: 5,
              boomerang: true,
              originX: en.x,
              originY: bodyY,
              ageMs: 0,
            });
            playDash();
            en.vx = -en.facing * 1.1;
            en.aiState = 'recover';
            en.aiTimer = 920;
          }
        }
      } else if (en.aiState === 'attack') {
        en.x += en.vx * step;
        if (Math.floor(now / 42) % 2 === 0) {
          spawnAfterimage(en.x, en.y, '#e2e8f0');
        }
        const hitEdge = clampPatrolX(en, room);
        if (hitEdge || en.aiTimer <= 0) {
          en.vx *= 0.2;
          en.aiState = 'recover';
          en.aiTimer = 740;
        }
      } else {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 380;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 8. CANDY BAZOOKA: giant cluster gumdrop bomb (splitOnExpire: 6, life: 950)
    // ------------------------------------------------------------------------
    case 'candyBazooka': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;
      const muzzleY = en.y - 18;

      if (en.aiState === 'patrol') {
        if (dist < 350 && absDy < 160) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 105) en.vx = -en.facing * 1.35;
          else if (absDx > 265) en.vx = en.facing * 1.2;
          else en.vx *= Math.pow(0.82, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);

          if (en.aiTimer <= 0) {
            en.aiState = 'telegraph';
            en.aiTimer = 480;
            en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
            spawnRing(en.x + en.facing * 10, muzzleY, 22, '#f472b6', 320);
          }
        } else {
          patrolWalk(en, room, 1.15, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer > 180) {
          en.facing = dx < 0 ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
        }
        if (en.aiTimer <= 0) {
          const ang = en.aimAngle ?? (en.facing === 1 ? 0 : Math.PI);
          const palette = ['#f472b6', '#fb923c', '#38bdf8', '#a3e635'] as const;
          const phase = en.specialPhase ?? 0;
          en.specialPhase = (phase + 1) % palette.length;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 14,
            y: muzzleY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * 2.55,
            vy: Math.sin(ang) * 2.55,
            life: 950,
            maxLife: 950,
            color: palette[phase % palette.length],
            kind: 'orb',
            gravity: 0,
            radius: 9,
            splitOnExpire: true,
            splitCount: 6,
          });
          playHit();
          spawnRing(en.x + Math.cos(ang) * 14, muzzleY + Math.sin(ang) * 10, 20, '#f472b6', 180);
          en.vx = -Math.cos(ang) * 1.8;
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 1280;
        }
      } else {
        en.vx *= Math.pow(0.84, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 9. CHALK SNIPER: pulsing red laser lock -> 3-round staggered bouncing chalk bolts (bouncesLeft: 2)
    // ------------------------------------------------------------------------
    case 'chalkSniper': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;
      const muzzleY = en.y - 18;

      const fireChalkBolt = (ang: number) => {
        spawnProjectile({
          x: en.x + Math.cos(ang) * 14,
          y: muzzleY + Math.sin(ang) * 10,
          vx: Math.cos(ang) * 6.8,
          vy: Math.sin(ang) * 6.8,
          life: 2100,
          maxLife: 2100,
          color: '#f8fafc',
          kind: 'bolt',
          gravity: 0,
          radius: 4,
          bouncesLeft: 2,
        });
        playSlash();
      };

      if (en.aiState === 'patrol') {
        if (dist < 380 && absDy < 180) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 110) en.vx = -en.facing * 1.45;
          else if (absDx > 310) en.vx = en.facing * 1.25;
          else en.vx *= Math.pow(0.8, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);

          if (en.aiTimer <= 0 && absDx <= 340) {
            en.aiState = 'telegraph';
            en.aiTimer = 560;
            en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
            spawnRing(en.x + en.facing * 8, muzzleY, 18, '#ef4444', 320);
          }
        } else {
          patrolWalk(en, room, 1.15, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer > 200) {
          en.facing = dx < 0 ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
        }
        if (en.aiTimer <= 0) {
          const ang = en.aimAngle ?? (en.facing === 1 ? 0 : Math.PI);
          fireChalkBolt(ang);
          en.aiState = 'attack';
          en.aiTimer = 280;
        }
      } else if (en.aiState === 'attack') {
        en.vx *= Math.pow(0.78, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        const ang = en.aimAngle ?? (en.facing === 1 ? 0 : Math.PI);
        if (prevTimer > 140 && en.aiTimer <= 140) {
          fireChalkBolt(ang);
        }
        if (en.aiTimer <= 0) {
          fireChalkBolt(ang);
          en.vx = -Math.cos(ang) * 1.4;
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 1180;
        }
      } else {
        en.vx *= Math.pow(0.84, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 420;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 10. MORTAR TURTLE: armored shell (shieldFront=true in telegraph) -> 3 high-arc artillery bombs (g=0.16)
    // ------------------------------------------------------------------------
    case 'mortarTurtle': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        en.shieldFront = false;
        if (dist < 360 && absDy < 180) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 240 ? en.facing * 0.75 : en.vx * Math.pow(0.8, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0) {
            en.aiState = 'telegraph';
            en.aiTimer = 540;
            en.shieldFront = true;
            spawnRing(en.x, en.y - 20, 24, '#f97316', 340);
          }
        } else {
          patrolWalk(en, room, 0.75, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.shieldFront = true;
        en.vx *= Math.pow(0.72, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          const g = 0.16;
          for (const spreadX of [-56, 0, 56]) {
            const aimDx = px + spreadX - en.x;
            const flight = Math.max(36, Math.min(62, Math.abs(aimDx) / 3.4 + 26));
            const bvx = Math.max(-4.8, Math.min(4.8, aimDx / flight));
            const bvy = Math.max(
              -7.8,
              Math.min(-4.2, (targetY - (en.y - 22) - 0.5 * g * flight * flight) / flight)
            );
            spawnProjectile({
              x: en.x,
              y: en.y - 22,
              vx: bvx,
              vy: bvy,
              life: 2800,
              maxLife: 2800,
              color: '#fb923c',
              kind: 'bomb',
              gravity: g,
              radius: 6,
            });
          }
          addCameraShake(2.2, 110);
          playHit();
          spawnRing(en.x, en.y - 22, 26, '#facc15', 220);
          en.shieldFront = false;
          en.aiState = 'recover';
          en.aiTimer = 1420;
        }
      } else {
        en.shieldFront = false;
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 520;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 11. FLAMETHROWER IMP: hovers at mid-range -> 5-orb fanning cone of flame orbs
    // ------------------------------------------------------------------------
    case 'flamethrowerImp': {
      en.grounded = false;
      const fireFlameOrb = (baseAng: number, offset: number) => {
        const ang = baseAng + offset;
        spawnProjectile({
          x: en.x + Math.cos(ang) * 10,
          y: bodyY + Math.sin(ang) * 8,
          vx: Math.cos(ang) * 3.55,
          vy: Math.sin(ang) * 3.55,
          life: 1650,
          maxLife: 1650,
          color: '#fb923c',
          kind: 'orb',
          gravity: 0,
          radius: 5,
        });
      };

      if (en.aiState === 'patrol') {
        if (dist < 340) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 90) en.vx = -en.facing * 1.35;
          else if (absDx > 195) en.vx = en.facing * 1.45;
          else en.vx *= Math.pow(0.84, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          const hoverTarget = Math.max(66, Math.min(room.height - 84, targetY - 26 + Math.sin(now / 280) * 12));
          en.y += (hoverTarget - en.y) * Math.min(1, 0.1 * step);

          if (en.aiTimer <= 0 && dist < 270) {
            en.aiState = 'telegraph';
            en.aiTimer = 440;
            en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
            spawnRing(en.x + en.facing * 8, bodyY, 22, '#fb923c', 300);
          }
        } else {
          patrolHover(en, room, 1.25, step, now, homeY, 12, 300);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer > 150) {
          en.facing = dx < 0 ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
        }
        if (en.aiTimer <= 0) {
          const baseAng = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
          fireFlameOrb(baseAng, -0.42);
          playDash();
          en.aiState = 'attack';
          en.aiTimer = 400;
        }
      } else if (en.aiState === 'attack') {
        en.vx *= Math.pow(0.86, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        const baseAng = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
        if (prevTimer > 300 && en.aiTimer <= 300) {
          fireFlameOrb(baseAng, -0.21);
        }
        if (prevTimer > 200 && en.aiTimer <= 200) {
          fireFlameOrb(baseAng, 0);
          playDash();
        }
        if (prevTimer > 100 && en.aiTimer <= 100) {
          fireFlameOrb(baseAng, 0.21);
        }
        if (en.aiTimer <= 0) {
          fireFlameOrb(baseAng, 0.42);
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 1120;
        }
      } else {
        patrolHover(en, room, 0.75, step, now, homeY, 10, 340);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 440;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 12. LASER TURRET: steady hover, tracks aimAngle (650ms) -> 4-bolt straight plasma rail volley
    // ------------------------------------------------------------------------
    case 'laserTurret': {
      en.grounded = false;
      const fireRailBolt = (ang: number) => {
        spawnProjectile({
          x: en.x + Math.cos(ang) * 12,
          y: bodyY + Math.sin(ang) * 12,
          vx: Math.cos(ang) * 7.6,
          vy: Math.sin(ang) * 7.6,
          life: 1850,
          maxLife: 1850,
          color: '#38bdf8',
          kind: 'bolt',
          gravity: 0,
          radius: 4,
        });
        playSlash();
      };

      if (en.aiState === 'patrol') {
        patrolHover(en, room, 0.65, step, now, homeY, 6, 480);
        if (dist < 380 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 650;
          en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
          spawnRing(en.x, bodyY, 22, '#38bdf8', 380);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer > 200) {
          en.facing = dx < 0 ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
        }
        if (en.aiTimer <= 0) {
          const ang = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
          fireRailBolt(ang);
          en.aiState = 'attack';
          en.aiTimer = 330;
        }
      } else if (en.aiState === 'attack') {
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        const ang = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
        if (prevTimer > 220 && en.aiTimer <= 220) {
          fireRailBolt(ang);
        }
        if (prevTimer > 110 && en.aiTimer <= 110) {
          fireRailBolt(ang);
        }
        if (en.aiTimer <= 0) {
          fireRailBolt(ang);
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 1260;
        }
      } else {
        patrolHover(en, room, 0.55, step, now, homeY, 6, 480);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 13. BOOMERANG FOX: agile hops across patrol + twin angled curving boomerang shurikens
    // ------------------------------------------------------------------------
    case 'boomerangFox': {
      if (en.aiState === 'patrol') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        if (dist < 330 && absDy < 150) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 96) en.vx = -en.facing * 1.85;
          else if (absDx > 240) en.vx = en.facing * 1.65;
          else en.vx *= Math.pow(0.82, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);

          if (en.aiTimer <= 0) {
            en.aiState = 'telegraph';
            en.aiTimer = 380;
            spawnRing(en.x + en.facing * 8, bodyY, 20, '#fb7185', 260);
          }
        } else {
          patrolWalk(en, room, 1.75, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          const baseAng = Math.atan2(targetY - bodyY, px - en.x);
          for (const offset of [-0.24, 0.24]) {
            const ang = baseAng + offset;
            spawnProjectile({
              x: en.x + en.facing * 10,
              y: bodyY,
              vx: Math.cos(ang) * 5.2,
              vy: Math.sin(ang) * 5.2,
              life: 2100,
              maxLife: 2100,
              color: '#fb7185',
              kind: 'bolt',
              gravity: 0,
              radius: 5,
              boomerang: true,
              originX: en.x,
              originY: bodyY,
              ageMs: 0,
            });
          }
          playSlash();
          // Agile ninja hop across patrol bounds
          en.aiState = 'jump';
          en.grounded = false;
          en.vy = -4.8;
          en.vx = (absDx < 150 ? -en.facing : en.facing) * 2.9;
          en.aiTimer = 1100;
          playDash();
        }
      } else if (en.aiState === 'jump') {
        en.vy += 0.26 * step;
        en.x += en.vx * step;
        en.y += en.vy * step;
        const { minX, maxX } = getSafePatrolBounds(en, room);
        if (en.x <= minX || en.x >= maxX) {
          en.x = Math.max(minX, Math.min(maxX, en.x));
          en.vx = -en.vx * 0.65;
          en.facing = en.vx >= 0 ? 1 : -1;
        }
        if ((en.vy >= 0 && en.y >= homeY) || en.aiTimer <= 0) {
          en.y = homeY;
          en.vy = 0;
          en.vx *= 0.25;
          en.grounded = true;
          spawnRing(en.x, homeY - 2, 14, '#fda4af', 160);
          en.aiState = 'recover';
          en.aiTimer = 820;
        }
      } else {
        en.y = homeY;
        en.vy = 0;
        en.grounded = true;
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 380;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 14. SPIRAL WEAVER: floats aloft & unleashes rotating 6-way spiral pinwheel barrage
    // ------------------------------------------------------------------------
    case 'spiralWeaver': {
      en.grounded = false;
      const fireSpiralWave = () => {
        const phase = en.specialPhase ?? 0;
        const baseAng = phase * 0.44;
        for (let i = 0; i < 6; i++) {
          const ang = baseAng + (i * Math.PI * 2) / 6;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: bodyY + Math.sin(ang) * 10,
            vx: Math.cos(ang) * 2.65,
            vy: Math.sin(ang) * 2.65,
            life: 2600,
            maxLife: 2600,
            color: i % 2 === 0 ? '#c084fc' : '#f472b6',
            kind: 'orb',
            gravity: 0,
            radius: 5,
          });
        }
        en.specialPhase = (phase + 1) % 24;
        playDash();
      };

      if (en.aiState === 'patrol') {
        patrolHover(en, room, 0.9, step, now, homeY, 12, 420);
        if (dist < 360 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 480;
          spawnRing(en.x, bodyY, 26, '#c084fc', 340);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.84, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          fireSpiralWave();
          en.aiState = 'orbCast';
          en.aiTimer = 340;
        }
      } else if (en.aiState === 'orbCast') {
        en.vx *= Math.pow(0.88, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          fireSpiralWave();
          en.aiState = 'recover';
          en.aiTimer = 1240;
        }
      } else {
        patrolHover(en, room, 0.7, step, now, homeY, 10, 440);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 480;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 15. FROST WISP: sine-waves aloft -> expanding 8-way diamond snowflake ring burst
    // ------------------------------------------------------------------------
    case 'frostWisp': {
      en.grounded = false;
      if (en.aiState === 'patrol') {
        patrolHover(en, room, 1.25, step, now, homeY, 18, 300);
        if (dist < 330 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 460;
          spawnRing(en.x, bodyY, 24, '#7dd3fc', 320);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.84, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4;
            // Alternating speeds form an expanding diamond snowflake silhouette!
            const spd = i % 2 === 0 ? 3.1 : 2.35;
            spawnProjectile({
              x: en.x + Math.cos(ang) * 8,
              y: bodyY + Math.sin(ang) * 8,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 2400,
              maxLife: 2400,
              color: '#7dd3fc',
              kind: 'orb',
              gravity: 0,
              radius: 5,
            });
          }
          spawnRing(en.x, bodyY, 34, '#e0f2fe', 240);
          playDash();
          en.aiState = 'recover';
          en.aiTimer = 1260;
        }
      } else {
        patrolHover(en, room, 0.8, step, now, homeY, 14, 340);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 16. THUNDER HAWK: swoops fast across upper room (homeY-24) dropping 3 vertical lightning bolts
    // ------------------------------------------------------------------------
    case 'thunderHawk': {
      en.grounded = false;
      const swoopY = Math.max(62, Math.min(room.height - 90, homeY - 24));
      const dropLightning = () => {
        spawnProjectile({
          x: en.x,
          y: en.y,
          vx: 0,
          vy: 5.2,
          life: 2000,
          maxLife: 2000,
          color: '#facc15',
          kind: 'bolt',
          gravity: 0,
          radius: 5,
        });
        spawnRing(en.x, en.y, 16, '#fef08a', 150);
        playSlash();
      };

      if (en.aiState === 'patrol') {
        patrolHover(en, room, 1.65, step, now, swoopY, 8, 360);
        if (absDx < 330 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 420;
          spawnRing(en.x, bodyY, 24, '#facc15', 300);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        en.y += (swoopY - en.y) * Math.min(1, 0.2 * step);
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'attack';
          en.aiTimer = 720;
          en.vx = en.facing * 4.9;
          en.vy = 0;
          playDash();
        }
      } else if (en.aiState === 'attack') {
        en.x += en.vx * step;
        en.y += (swoopY - en.y) * Math.min(1, 0.25 * step);
        if (Math.floor(now / 42) % 2 === 0) {
          spawnAfterimage(en.x, en.y, '#facc15');
        }
        if (prevTimer > 540 && en.aiTimer <= 540) dropLightning();
        if (prevTimer > 340 && en.aiTimer <= 340) dropLightning();
        if (prevTimer > 140 && en.aiTimer <= 140) dropLightning();

        const hitEdge = clampPatrolX(en, room);
        if (hitEdge || en.aiTimer <= 0) {
          if (hitEdge) en.facing = en.facing === 1 ? -1 : 1;
          en.vx *= 0.3;
          en.aiState = 'recover';
          en.aiTimer = 980;
        }
      } else {
        patrolHover(en, room, 1.0, step, now, swoopY, 8, 400);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 460;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 17. ACID PUFFER: floats to mid-range, inflates (620ms) -> 8-direction radial venom spike nova (g=0.04)
    // ------------------------------------------------------------------------
    case 'acidPuffer': {
      en.grounded = false;
      if (en.aiState === 'patrol') {
        if (dist < 320) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 85) en.vx = -en.facing * 1.0;
          else if (absDx > 180) en.vx = en.facing * 1.15;
          else en.vx *= Math.pow(0.84, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          const hoverY = Math.max(66, Math.min(room.height - 84, homeY + Math.sin(now / 360) * 12));
          en.y += (hoverY - en.y) * Math.min(1, 0.12 * step);

          if (en.aiTimer <= 0 && dist < 240) {
            en.aiState = 'telegraph';
            en.aiTimer = 620;
            spawnRing(en.x, bodyY, 22, '#84cc16', 360);
          }
        } else {
          patrolHover(en, room, 0.95, step, now, homeY, 12, 380);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (prevTimer > 300 && en.aiTimer <= 300) {
          spawnRing(en.x, bodyY, 32, '#a3e635', 260);
        }
        if (en.aiTimer <= 0) {
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4 + 0.19;
            spawnProjectile({
              x: en.x + Math.cos(ang) * 12,
              y: bodyY + Math.sin(ang) * 12,
              vx: Math.cos(ang) * 3.25,
              vy: Math.sin(ang) * 3.25,
              life: 2200,
              maxLife: 2200,
              color: '#84cc16',
              kind: 'venom',
              gravity: 0.04,
              radius: 5,
            });
          }
          spawnRing(en.x, bodyY, 40, '#a3e635', 260);
          addCameraShake(1.8, 90);
          playHit();
          en.aiState = 'recover';
          en.aiTimer = 1320;
        }
      } else {
        patrolHover(en, room, 0.75, step, now, homeY, 10, 400);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 480;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 18. NECRO ACOLYTE: teleports with violet ring between perches -> 2 slow homing spirit skulls
    // ------------------------------------------------------------------------
    case 'necroAcolyte': {
      en.grounded = false;
      if (en.aiState === 'patrol') {
        patrolHover(en, room, 0.85, step, now, homeY, 10, 450);
        if (dist < 380 && en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          en.aiState = 'telegraph';
          en.aiTimer = 500;
          spawnRing(en.x, bodyY, 26, '#a855f7', 340);
          spawnAfterimage(en.x, en.y, '#c084fc');
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);

        if (prevTimer > 260 && en.aiTimer <= 260) {
          // Teleport between perches inside patrolMin..patrolMax
          spawnRing(en.x, bodyY, 28, '#a855f7', 260);
          spawnAfterimage(en.x, en.y, '#a855f7');
          const { minX, maxX } = getSafePatrolBounds(en, room);
          const span = Math.max(0, maxX - minX);
          const phase = (en.specialPhase ?? 0) % 3;
          en.specialPhase = phase + 1;
          const frac = phase === 0 ? 0.18 : phase === 1 ? 0.82 : 0.5;
          en.x = minX + span * frac;
          en.y = Math.max(68, Math.min(room.height - 96, homeY + (phase === 1 ? -16 : 8)));
          en.facing = px < en.x ? -1 : 1;
          spawnRing(en.x, en.y - en.h * 0.5, 28, '#c084fc', 260);
        }

        if (en.aiTimer <= 0) {
          const curBodyY = en.y - en.h * 0.5;
          const baseAng = Math.atan2(targetY - curBodyY, px - en.x);
          for (const offset of [-0.38, 0.38]) {
            const ang = baseAng + offset;
            spawnProjectile({
              x: en.x + Math.cos(ang) * 12,
              y: curBodyY + Math.sin(ang) * 10,
              vx: Math.cos(ang) * 2.05,
              vy: Math.sin(ang) * 2.05,
              life: 2800,
              maxLife: 2800,
              color: '#c084fc',
              kind: 'orb',
              homing: true,
              gravity: 0,
              radius: 6,
            });
          }
          playDash();
          en.aiState = 'orbCast';
          en.aiTimer = 320;
        }
      } else if (en.aiState === 'orbCast') {
        en.vx *= Math.pow(0.86, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'recover';
          en.aiTimer = 1350;
        }
      } else {
        patrolHover(en, room, 0.7, step, now, homeY, 10, 460);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 480;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 19. MAGMA ELEMENTAL: heavy stomp -> triple staggered ground shockwaves + 4 upward volcanic fountain orbs
    // ------------------------------------------------------------------------
    case 'magmaElemental': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        if (absDx < 320 && absDy < 120) {
          en.facing = dx < 0 ? -1 : 1;
          en.vx = absDx > 68 ? en.facing * 0.8 : en.vx * Math.pow(0.8, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);
          if (en.aiTimer <= 0 && absDx < 250) {
            en.aiState = 'telegraph';
            en.aiTimer = 540;
            spawnRing(en.x, homeY - 8, 32, '#f97316', 380);
          }
        } else {
          patrolWalk(en, room, 0.78, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.72, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.facing = dx < 0 ? -1 : 1;
          addCameraShake(4.2, 180);
          playHit();
          spawnRing(en.x, homeY - 2, 46, '#ef4444', 300);

          // 4 upward volcanic fountain orbs (gravity: 0.14)
          const fountainVxs = [-2.5, -0.95, 0.95, 2.5];
          const fountainVys = [-5.8, -6.7, -6.7, -5.8];
          for (let i = 0; i < 4; i++) {
            spawnProjectile({
              x: en.x + fountainVxs[i] * 4,
              y: en.y - en.h + 4,
              vx: fountainVxs[i],
              vy: fountainVys[i],
              life: 2400,
              maxLife: 2400,
              color: i % 2 === 0 ? '#f97316' : '#facc15',
              kind: 'orb',
              gravity: 0.14,
              radius: 6,
            });
          }

          // Staggered ground shockwave #1 (+ back-guard wave)
          spawnProjectile({
            x: en.x + en.facing * 16,
            y: homeY - 10,
            vx: en.facing * 3.8,
            vy: 0,
            life: 1900,
            maxLife: 1900,
            color: '#f97316',
            kind: 'wave',
            gravity: 0,
            radius: 9,
          });
          spawnProjectile({
            x: en.x - en.facing * 16,
            y: homeY - 10,
            vx: -en.facing * 3.2,
            vy: 0,
            life: 1600,
            maxLife: 1600,
            color: '#fb923c',
            kind: 'wave',
            gravity: 0,
            radius: 9,
          });

          en.aiState = 'attack';
          en.aiTimer = 380;
        }
      } else if (en.aiState === 'attack') {
        en.vx *= Math.pow(0.76, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (prevTimer > 190 && en.aiTimer <= 190) {
          spawnProjectile({
            x: en.x + en.facing * 16,
            y: homeY - 10,
            vx: en.facing * 4.0,
            vy: 0,
            life: 1900,
            maxLife: 1900,
            color: '#fb923c',
            kind: 'wave',
            gravity: 0,
            radius: 9,
          });
          spawnRing(en.x + en.facing * 14, homeY - 2, 24, '#fb923c', 180);
          playHit();
        }
        if (en.aiTimer <= 0) {
          spawnProjectile({
            x: en.x + en.facing * 16,
            y: homeY - 10,
            vx: en.facing * 4.2,
            vy: 0,
            life: 1900,
            maxLife: 1900,
            color: '#ef4444',
            kind: 'wave',
            gravity: 0,
            radius: 9,
          });
          spawnRing(en.x + en.facing * 14, homeY - 2, 28, '#ef4444', 200);
          playHit();
          en.aiState = 'recover';
          en.aiTimer = 1400;
        }
      } else {
        en.vx *= Math.pow(0.8, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 540;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 20. CYBER HACKER: digital glitch blink + twin sinusoidal dual-helix plasma shots
    // ------------------------------------------------------------------------
    case 'cyberHacker': {
      en.y = homeY;
      en.vy = 0;
      en.grounded = true;

      if (en.aiState === 'patrol') {
        if (dist < 350 && absDy < 160) {
          en.facing = dx < 0 ? -1 : 1;
          if (absDx < 105) en.vx = -en.facing * 1.5;
          else if (absDx > 265) en.vx = en.facing * 1.4;
          else en.vx *= Math.pow(0.82, step);
          en.x += en.vx * step;
          clampPatrolX(en, room);

          if (en.aiTimer <= 0) {
            en.aiState = 'telegraph';
            en.aiTimer = 440;
            spawnRing(en.x, bodyY, 22, '#22d3ee', 280);
            spawnAfterimage(en.x, en.y, '#22d3ee');
          }
        } else {
          patrolWalk(en, room, 1.4, step);
        }
      } else if (en.aiState === 'telegraph') {
        en.vx *= Math.pow(0.78, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);

        if (prevTimer > 220 && en.aiTimer <= 220) {
          // Digital glitch blink teleport within patrol bounds
          spawnAfterimage(en.x, en.y, '#22d3ee');
          spawnRing(en.x, bodyY, 22, '#e879f9', 220);
          const { minX, maxX } = getSafePatrolBounds(en, room);
          const blinkDir = px >= en.x ? 1 : -1;
          const desiredX = px + blinkDir * 145;
          en.x = Math.max(minX, Math.min(maxX, desiredX));
          en.facing = px < en.x ? -1 : 1;
          en.aimAngle = Math.atan2(targetY - bodyY, px - en.x);
          spawnAfterimage(en.x, en.y, '#e879f9');
          spawnRing(en.x, bodyY, 24, '#22d3ee', 240);
        }

        if (en.aiTimer <= 0) {
          const ang = en.aimAngle ?? Math.atan2(targetY - bodyY, px - en.x);
          const spd = 3.9;
          for (const wavePhase of [0, Math.PI]) {
            spawnProjectile({
              x: en.x + Math.cos(ang) * 12,
              y: bodyY + Math.sin(ang) * 10,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 2400,
              maxLife: 2400,
              color: '#22d3ee',
              kind: 'orb',
              gravity: 0,
              radius: 5,
              sineWave: true,
              waveAmp: 2.2,
              wavePhase,
              ageMs: 0,
            });
          }
          playSlash();
          spawnRing(en.x + Math.cos(ang) * 12, bodyY + Math.sin(ang) * 10, 20, '#22d3ee', 200);
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 1120;
        }
      } else {
        en.vx *= Math.pow(0.82, step);
        en.x += en.vx * step;
        clampPatrolX(en, room);
        if (en.aiTimer <= 0) {
          en.aiState = 'patrol';
          en.aiTimer = 420;
        }
      }
      break;
    }

    default:
      return false;
  }

  clampRoomBounds(en, room);
  return true;
}
