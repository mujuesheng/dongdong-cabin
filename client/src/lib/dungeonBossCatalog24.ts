import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { EnemyKind } from './dungeonEnemies';
import type { BossVariant } from './roguelikeDungeon';

// ============================================================================
// 《东东的小屋》 Calamity-Grade 24 Independent Biome Boss AI Scripts
// ============================================================================
// Every single one of the 24 dungeon biomes (covering all 55 named bosses!)
// executes its OWN deterministic, learnable, high-intensity 3-Phase Calamity
// combat choreography:
//   • Phase 1 (100%–55%): Signature rhythm & clear visual telegraphs
//   • Phase 2 (55%–25% · 灾厄觉醒): Enraged roar + multi-part combos & hazards
//   • Phase 3 (≤25% · 终局绝望): Desperation bullet-hell / laser grid finale
//     culminating in a rewarding 2.2s stagger-punish window (1.6× damage!)
// ============================================================================

export type BossMovementMode =
  | 'grounded_hunter'
  | 'hover_weaver'
  | 'blink_assassin'
  | 'juggernaut_tank';

export type BossMoveKind =
  | 'chain_dash'       // Multi-segment red-rail telegraphed high-speed dashes
  | 'laser_grid'       // DoG-style horizontal + vertical warning lines -> lethal laser grid
  | 'sweep_beam'       // Moon-Lord / SCal rotating sweeping pixel gigabeam
  | 'pillar_barrage'   // Yharon Flarenado / Vine / Holy Lance vertical hazard columns
  | 'curtain_wave'     // SCal bullet-hell horizontal or top-down wave wall with safe gaps
  | 'ring_burst'       // 12–20 way expanding / rotating double-spiral projectile rings
  | 'teleport_ambush'  // Rift warning circle -> instant blink slash + cross burst
  | 'meteor_rain'      // Targeted angled bombardment (bombs/eggs/meteors splitting on impact!)
  | 'boomerang_storm'  // Curving returning blades / gears / anchors / chalks
  | 'orbit_shield'     // Summons 3–4 orbiting shield cores (55% DR until shattered -> 1.6× stun!)
  | 'slam_quake'       // Multi-hop heavy ground slam unleashing twin tall shockwaves
  | 'homing_swarm'     // Curved homing soul/bat/drone/firefly volley forcing constant movement
  | 'bouncing_chaos'   // Ricocheting wall/floor bounce orbs (dice/candy/chalk/sunballs)
  | 'summon_escorts';  // Summons 2 biome-themed minions (capped cleanly at max 3 active)

export interface BossMoveSpec {
  kind: BossMoveKind;
  /** Number of chained dashes / rings / beams / pillars / waves */
  count?: number;
  /** Telegraph warning duration in ms (fair, readable, crisp!) */
  telegraphMs?: number;
  /** Speed multiplier for projectiles/dashes */
  speed?: number;
  /** Extra spacing/count parameter (e.g., orbs per ring, grid density) */
  density?: number;
  /** Recovery pause in ms after this move (shorter in P2/P3!) */
  recoverMs?: number;
  /** True for horizontal+vertical grid or dual-axis curtain */
  dualAxis?: boolean;
  /** True for sine-wave / splitting projectiles */
  special?: boolean;
}

export interface BiomeBossAIScript {
  biomeId: BiomeBackdropStyle;
  /** Short badass combat trait badge shown on Boss HUD */
  combatBadge: string;
  movementMode: BossMovementMode;
  /** Base hover height above floor for hover_weaver / blink_assassin (px) */
  hoverHeight: number;
  /** Calamity difficulty tempo multiplier (higher = snappier cadence) */
  tempoMult: number;
  /** Bonus HP multiplier so players experience all 3 Calamity phases */
  hpMult: number;
  /** Orbiting shield core count when orbit_shield activates (0 = none) */
  shieldCoreCount: number;
  /** Biome-native minion kind summoned by summon_escorts */
  escortKind: EnemyKind;
  p1Cycle: readonly BossMoveSpec[];
  p2Cycle: readonly BossMoveSpec[];
  p3DesperationCycle: readonly BossMoveSpec[];
}

// ============================================================================
// Complete 24 Independent Biome Boss AI Scripts (Handcrafted per Biome Theme!)
// ============================================================================
export const BOSS_AI_CATALOG_24: Readonly<Record<BiomeBackdropStyle, BiomeBossAIScript>> = {
  // 01. 绒森古林 — 彩蛋兔王 / 狂暴古树精 / 森林狼王 (Yharon-style Hunter + Cluster Egg Barrage)
  forest: {
    biomeId: 'forest',
    combatBadge: '古藤猎杀 · 分裂轰炸',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.05,
    hpMult: 1.25,
    shieldCoreCount: 0,
    escortKind: 'slime',
    p1Cycle: [
      { kind: 'chain_dash', count: 2, telegraphMs: 360, speed: 9.2, recoverMs: 520 },
      { kind: 'meteor_rain', count: 5, telegraphMs: 420, speed: 4.5, special: true, recoverMs: 560 },
      { kind: 'pillar_barrage', count: 4, telegraphMs: 680, recoverMs: 520 },
      { kind: 'slam_quake', count: 2, speed: 5.0, recoverMs: 620 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', count: 4, telegraphMs: 280, speed: 10.8, recoverMs: 420 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 580, recoverMs: 420 },
      { kind: 'meteor_rain', count: 8, telegraphMs: 360, speed: 5.1, special: true, recoverMs: 460 },
      { kind: 'ring_burst', count: 2, density: 14, speed: 4.6, recoverMs: 460 },
      { kind: 'slam_quake', count: 3, speed: 5.6, recoverMs: 540 },
    ],
    p3DesperationCycle: [
      { kind: 'pillar_barrage', count: 7, telegraphMs: 540, recoverMs: 320 },
      { kind: 'chain_dash', count: 5, telegraphMs: 240, speed: 11.6, recoverMs: 300 },
      { kind: 'meteor_rain', count: 10, telegraphMs: 320, speed: 5.5, special: true, recoverMs: 320 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 5.0, recoverMs: 360 },
    ],
  },

  // 02. 遗忘古寺 — 远古石巨人 / 太阳大祭司 (Golem Quakes + Blazing Solar Sweep Beams)
  temple: {
    biomeId: 'temple',
    combatBadge: '烈阳巨像 · 日蚀光束',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.02,
    hpMult: 1.32,
    shieldCoreCount: 3,
    escortKind: 'crawler',
    p1Cycle: [
      { kind: 'slam_quake', count: 2, speed: 4.9, recoverMs: 560 },
      { kind: 'sweep_beam', count: 1, telegraphMs: 740, speed: 1.0, recoverMs: 600 },
      { kind: 'ring_burst', count: 2, density: 12, speed: 4.3, recoverMs: 520 },
      { kind: 'pillar_barrage', count: 5, telegraphMs: 660, recoverMs: 560 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 360 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 640, speed: 1.25, recoverMs: 460 },
      { kind: 'slam_quake', count: 3, speed: 5.6, recoverMs: 480 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 4.8, special: true, recoverMs: 440 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 580, recoverMs: 460 },
    ],
    p3DesperationCycle: [
      { kind: 'sweep_beam', count: 2, telegraphMs: 580, speed: 1.4, dualAxis: true, recoverMs: 320 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 540, recoverMs: 300 },
      { kind: 'slam_quake', count: 3, speed: 6.2, recoverMs: 340 },
      { kind: 'ring_burst', count: 3, density: 18, speed: 5.2, recoverMs: 360 },
    ],
  },

  // 03. 极地雪原 — 暴雪雪人王 / 霜尾雪狐大将 / 冰晶哨兵 (Cryogen Shield + Ice Laser Grid + Blizzard Curtain)
  snow: {
    biomeId: 'snow',
    combatBadge: '永冻冰网 · 暴雪帘幕',
    movementMode: 'hover_weaver',
    hoverHeight: 54,
    tempoMult: 1.06,
    hpMult: 1.28,
    shieldCoreCount: 3,
    escortKind: 'frostWisp',
    p1Cycle: [
      { kind: 'curtain_wave', count: 2, density: 7, speed: 4.2, recoverMs: 560 },
      { kind: 'laser_grid', count: 1, density: 3, telegraphMs: 780, recoverMs: 580 },
      { kind: 'ring_burst', count: 2, density: 12, speed: 4.4, special: true, recoverMs: 520 },
      { kind: 'chain_dash', count: 2, telegraphMs: 340, speed: 9.5, recoverMs: 520 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 340 },
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 680, dualAxis: true, recoverMs: 460 },
      { kind: 'curtain_wave', count: 3, density: 8, speed: 4.8, dualAxis: true, recoverMs: 440 },
      { kind: 'boomerang_storm', count: 5, speed: 5.6, recoverMs: 440 },
      { kind: 'chain_dash', count: 3, telegraphMs: 280, speed: 10.6, recoverMs: 460 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 620, dualAxis: true, recoverMs: 300 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.2, dualAxis: true, recoverMs: 320 },
      { kind: 'ring_burst', count: 3, density: 18, speed: 5.0, special: true, recoverMs: 340 },
    ],
  },

  // 04. 荧光菌林 — 剧毒巨菌王 / 幽光孢子后 (Crabulon / Spore Bullet Hell + Sine Homing Swarm)
  fungal: {
    biomeId: 'fungal',
    combatBadge: '剧毒菌毯 · 幻蝶追踪',
    movementMode: 'hover_weaver',
    hoverHeight: 46,
    tempoMult: 1.05,
    hpMult: 1.26,
    shieldCoreCount: 0,
    escortKind: 'fungalSpore',
    p1Cycle: [
      { kind: 'ring_burst', count: 2, density: 14, speed: 3.9, special: true, recoverMs: 520 },
      { kind: 'homing_swarm', count: 5, speed: 3.6, recoverMs: 560 },
      { kind: 'bouncing_chaos', count: 6, speed: 4.2, recoverMs: 520 },
      { kind: 'summon_escorts', count: 2, recoverMs: 620 },
    ],
    p2Cycle: [
      { kind: 'ring_burst', count: 3, density: 16, speed: 4.4, special: true, recoverMs: 420 },
      { kind: 'homing_swarm', count: 7, speed: 4.1, recoverMs: 440 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 600, recoverMs: 420 },
      { kind: 'bouncing_chaos', count: 9, speed: 4.8, recoverMs: 440 },
      { kind: 'curtain_wave', count: 2, density: 8, speed: 4.5, recoverMs: 440 },
    ],
    p3DesperationCycle: [
      { kind: 'ring_burst', count: 4, density: 18, speed: 4.8, special: true, recoverMs: 300 },
      { kind: 'homing_swarm', count: 9, speed: 4.4, recoverMs: 300 },
      { kind: 'bouncing_chaos', count: 12, speed: 5.2, recoverMs: 320 },
    ],
  },

  // 05. 迷雾毒沼 — 沼泽巨蛙王 / 鳄甲统领 (Relentless Frog Leap Quakes + Acid Rain + Tongue Dash)
  swamp: {
    biomeId: 'swamp',
    combatBadge: '毒沼震击 · 极速飞舌',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.08,
    hpMult: 1.28,
    shieldCoreCount: 0,
    escortKind: 'acidPuffer',
    p1Cycle: [
      { kind: 'slam_quake', count: 3, speed: 4.8, recoverMs: 540 },
      { kind: 'chain_dash', count: 2, telegraphMs: 340, speed: 9.8, recoverMs: 500 },
      { kind: 'meteor_rain', count: 6, telegraphMs: 400, speed: 4.4, special: true, recoverMs: 540 },
      { kind: 'pillar_barrage', count: 5, telegraphMs: 640, recoverMs: 520 },
    ],
    p2Cycle: [
      { kind: 'slam_quake', count: 4, speed: 5.6, recoverMs: 440 },
      { kind: 'chain_dash', count: 4, telegraphMs: 260, speed: 11.2, recoverMs: 400 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 560, recoverMs: 420 },
      { kind: 'meteor_rain', count: 9, telegraphMs: 340, speed: 5.0, special: true, recoverMs: 440 },
      { kind: 'summon_escorts', count: 2, recoverMs: 500 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', count: 5, telegraphMs: 230, speed: 11.8, recoverMs: 280 },
      { kind: 'slam_quake', count: 4, speed: 6.2, recoverMs: 300 },
      { kind: 'pillar_barrage', count: 8, telegraphMs: 520, recoverMs: 300 },
      { kind: 'meteor_rain', count: 11, telegraphMs: 300, speed: 5.4, special: true, recoverMs: 320 },
    ],
  },

  // 06. 甜心糖果镇 — 奶油蛋糕魔像 / 软糖熊霸主 (Queen Slime Bouncing Pinball Hell + Cluster Candy)
  candy: {
    biomeId: 'candy',
    combatBadge: '彩虹弹珠 · 糖霜重压',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.07,
    hpMult: 1.30,
    shieldCoreCount: 0,
    escortKind: 'candyBazooka',
    p1Cycle: [
      { kind: 'bouncing_chaos', count: 8, speed: 4.5, recoverMs: 520 },
      { kind: 'slam_quake', count: 3, speed: 5.0, recoverMs: 540 },
      { kind: 'meteor_rain', count: 6, telegraphMs: 400, speed: 4.5, special: true, recoverMs: 520 },
      { kind: 'ring_burst', count: 2, density: 14, speed: 4.4, recoverMs: 500 },
    ],
    p2Cycle: [
      { kind: 'bouncing_chaos', count: 12, speed: 5.2, recoverMs: 420 },
      { kind: 'slam_quake', count: 4, speed: 5.8, recoverMs: 420 },
      { kind: 'meteor_rain', count: 9, telegraphMs: 340, speed: 5.0, special: true, recoverMs: 420 },
      { kind: 'chain_dash', count: 3, telegraphMs: 290, speed: 10.2, recoverMs: 440 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 4.9, recoverMs: 420 },
    ],
    p3DesperationCycle: [
      { kind: 'bouncing_chaos', count: 16, speed: 5.6, recoverMs: 300 },
      { kind: 'slam_quake', count: 4, speed: 6.4, recoverMs: 300 },
      { kind: 'meteor_rain', count: 12, telegraphMs: 300, speed: 5.5, special: true, recoverMs: 300 },
    ],
  },

  // 07. 樱花狐社 — 绯樱九尾巫女 / 风铃剑圣 (Blink Iaido Assassin + Kitsune Foxfire + Returning Wind Blades)
  sakura: {
    biomeId: 'sakura',
    combatBadge: '绯樱居合 · 九尾狐火',
    movementMode: 'blink_assassin',
    hoverHeight: 38,
    tempoMult: 1.12,
    hpMult: 1.28,
    shieldCoreCount: 0,
    escortKind: 'boomerangFox',
    p1Cycle: [
      { kind: 'teleport_ambush', count: 2, telegraphMs: 520, speed: 5.2, recoverMs: 500 },
      { kind: 'boomerang_storm', count: 5, speed: 5.6, recoverMs: 480 },
      { kind: 'homing_swarm', count: 5, speed: 4.0, recoverMs: 520 },
      { kind: 'chain_dash', count: 3, telegraphMs: 300, speed: 10.6, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'teleport_ambush', count: 4, telegraphMs: 430, speed: 5.8, recoverMs: 380 },
      { kind: 'chain_dash', count: 4, telegraphMs: 240, speed: 11.8, recoverMs: 380 },
      { kind: 'boomerang_storm', count: 7, speed: 6.2, recoverMs: 400 },
      { kind: 'homing_swarm', count: 7, speed: 4.4, recoverMs: 400 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 5.0, special: true, recoverMs: 400 },
    ],
    p3DesperationCycle: [
      { kind: 'teleport_ambush', count: 5, telegraphMs: 380, speed: 6.2, recoverMs: 260 },
      { kind: 'chain_dash', count: 5, telegraphMs: 220, speed: 12.4, recoverMs: 260 },
      { kind: 'boomerang_storm', count: 9, speed: 6.6, recoverMs: 280 },
      { kind: 'ring_burst', count: 3, density: 18, speed: 5.4, special: true, recoverMs: 300 },
    ],
  },

  // 08. 隐藏·像素积木屋 — 巨型泰迪机甲 / 骰子魔术师 (Chaos Ricochet Dice + Homing Button Missiles + Toy Laser Grid)
  toybox: {
    biomeId: 'toybox',
    combatBadge: '六面幻弹 · 纽扣导弹',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.12,
    hpMult: 1.38,
    shieldCoreCount: 3,
    escortKind: 'sawDrone',
    p1Cycle: [
      { kind: 'bouncing_chaos', count: 9, speed: 4.8, recoverMs: 480 },
      { kind: 'homing_swarm', count: 6, speed: 4.1, recoverMs: 500 },
      { kind: 'laser_grid', count: 1, density: 3, telegraphMs: 720, dualAxis: true, recoverMs: 520 },
      { kind: 'boomerang_storm', count: 5, speed: 5.4, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 320 },
      { kind: 'bouncing_chaos', count: 13, speed: 5.4, recoverMs: 400 },
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 640, dualAxis: true, recoverMs: 420 },
      { kind: 'homing_swarm', count: 8, speed: 4.5, recoverMs: 400 },
      { kind: 'meteor_rain', count: 9, telegraphMs: 340, speed: 5.2, special: true, recoverMs: 420 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 580, dualAxis: true, recoverMs: 280 },
      { kind: 'bouncing_chaos', count: 16, speed: 5.8, recoverMs: 280 },
      { kind: 'homing_swarm', count: 10, speed: 4.8, recoverMs: 280 },
    ],
  },

  // 09. 暗影骑士堡 — 大骑士长 / 暗黑双刃狼卫 / 幽灵王座 (Hollow Knight x Calamitas Knight Relentless Rush)
  castle: {
    biomeId: 'castle',
    combatBadge: '十字裂空 · 暗影连斩',
    movementMode: 'blink_assassin',
    hoverHeight: 24,
    tempoMult: 1.14,
    hpMult: 1.35,
    shieldCoreCount: 0,
    escortKind: 'skeletonWarrior',
    p1Cycle: [
      { kind: 'chain_dash', count: 3, telegraphMs: 310, speed: 10.6, recoverMs: 460 },
      { kind: 'teleport_ambush', count: 2, telegraphMs: 480, speed: 5.4, recoverMs: 460 },
      { kind: 'boomerang_storm', count: 6, speed: 5.8, recoverMs: 460 },
      { kind: 'curtain_wave', count: 2, density: 8, speed: 4.8, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'teleport_ambush', count: 4, telegraphMs: 400, speed: 6.0, recoverMs: 360 },
      { kind: 'chain_dash', count: 5, telegraphMs: 240, speed: 12.0, recoverMs: 360 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.2, dualAxis: true, recoverMs: 380 },
      { kind: 'boomerang_storm', count: 8, speed: 6.4, recoverMs: 380 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 540, recoverMs: 400 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', count: 6, telegraphMs: 210, speed: 12.8, recoverMs: 260 },
      { kind: 'teleport_ambush', count: 5, telegraphMs: 360, speed: 6.4, recoverMs: 260 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.6, dualAxis: true, recoverMs: 280 },
    ],
  },

  // 10. 紫晶矿窟 — 水晶巨蟹王 / 晶翼女皇 (Empress of Light Prism Grid + Orbiting Crystal Shield)
  crystal: {
    biomeId: 'crystal',
    combatBadge: '虹光棱镜 · 晶核护盾',
    movementMode: 'hover_weaver',
    hoverHeight: 62,
    tempoMult: 1.14,
    hpMult: 1.36,
    shieldCoreCount: 4,
    escortKind: 'spiralWeaver',
    p1Cycle: [
      { kind: 'laser_grid', count: 1, density: 4, telegraphMs: 740, dualAxis: true, recoverMs: 500 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 4.8, special: true, recoverMs: 460 },
      { kind: 'homing_swarm', count: 6, speed: 4.3, recoverMs: 480 },
      { kind: 'sweep_beam', count: 1, telegraphMs: 680, speed: 1.2, recoverMs: 520 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 320 },
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 640, dualAxis: true, recoverMs: 400 },
      { kind: 'ring_burst', count: 4, density: 18, speed: 5.2, special: true, recoverMs: 380 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 580, speed: 1.45, recoverMs: 400 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.2, recoverMs: 400 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 3, density: 5, telegraphMs: 560, dualAxis: true, recoverMs: 260 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.6, special: true, recoverMs: 280 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 520, speed: 1.6, dualAxis: true, recoverMs: 300 },
    ],
  },

  // 11. 奇幻学院·晚自习 — 粉笔班主任 / 拖堂校长 / 期末试卷魔像 (Sniper Chalk Beams + Red-X Rain + Bell Quakes)
  school: {
    biomeId: 'school',
    combatBadge: '后窗狙击 · 红叉轰炸',
    movementMode: 'hover_weaver',
    hoverHeight: 42,
    tempoMult: 1.12,
    hpMult: 1.34,
    shieldCoreCount: 0,
    escortKind: 'chalkSniper',
    p1Cycle: [
      { kind: 'sweep_beam', count: 1, telegraphMs: 680, speed: 1.15, recoverMs: 480 },
      { kind: 'bouncing_chaos', count: 8, speed: 5.0, recoverMs: 480 },
      { kind: 'meteor_rain', count: 7, telegraphMs: 380, speed: 4.8, special: true, recoverMs: 480 },
      { kind: 'slam_quake', count: 2, speed: 5.4, recoverMs: 500 },
    ],
    p2Cycle: [
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 640, dualAxis: true, recoverMs: 400 },
      { kind: 'meteor_rain', count: 10, telegraphMs: 320, speed: 5.4, special: true, recoverMs: 380 },
      { kind: 'bouncing_chaos', count: 12, speed: 5.6, recoverMs: 400 },
      { kind: 'summon_escorts', count: 2, recoverMs: 440 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 580, speed: 1.35, recoverMs: 400 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 560, dualAxis: true, recoverMs: 280 },
      { kind: 'meteor_rain', count: 14, telegraphMs: 280, speed: 5.8, special: true, recoverMs: 260 },
      { kind: 'bouncing_chaos', count: 15, speed: 6.0, recoverMs: 280 },
    ],
  },

  // 12. 深夜写字楼·996大厦 — 咖啡因总监 / PPT巨龙 / 暴走打印机 (Hyper-Caffeine 5x Dash + PPT Gigabeam + Toner Curtain)
  office: {
    biomeId: 'office',
    combatBadge: '浓缩狂冲 · 饼图巨炮',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.18,
    hpMult: 1.34,
    shieldCoreCount: 0,
    escortKind: 'laserTurret',
    p1Cycle: [
      { kind: 'chain_dash', count: 3, telegraphMs: 290, speed: 11.2, recoverMs: 440 },
      { kind: 'sweep_beam', count: 1, telegraphMs: 660, speed: 1.25, recoverMs: 480 },
      { kind: 'curtain_wave', count: 2, density: 8, speed: 5.0, recoverMs: 460 },
      { kind: 'laser_grid', count: 1, density: 4, telegraphMs: 700, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', count: 5, telegraphMs: 220, speed: 12.4, recoverMs: 340 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 560, speed: 1.5, recoverMs: 380 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.5, dualAxis: true, recoverMs: 360 },
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 600, dualAxis: true, recoverMs: 380 },
      { kind: 'boomerang_storm', count: 7, speed: 6.2, recoverMs: 380 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', count: 6, telegraphMs: 190, speed: 13.0, recoverMs: 240 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 500, speed: 1.65, dualAxis: true, recoverMs: 260 },
      { kind: 'curtain_wave', count: 4, density: 10, speed: 5.8, dualAxis: true, recoverMs: 260 },
    ],
  },

  // 13. 囚徒牢房 — 牢狱看守巨兽 / 铁链刽子手 (Iron Cage Pillars + Hook Chain Boomerangs + Executioner Cleave)
  prison: {
    biomeId: 'prison',
    combatBadge: '铁牢封位 · 钩锁旋风',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.12,
    hpMult: 1.40,
    shieldCoreCount: 0,
    escortKind: 'shieldKnight',
    p1Cycle: [
      { kind: 'pillar_barrage', count: 5, telegraphMs: 620, recoverMs: 480 },
      { kind: 'boomerang_storm', count: 6, speed: 5.8, recoverMs: 460 },
      { kind: 'slam_quake', count: 3, speed: 5.4, recoverMs: 500 },
      { kind: 'chain_dash', count: 3, telegraphMs: 300, speed: 10.6, recoverMs: 460 },
    ],
    p2Cycle: [
      { kind: 'pillar_barrage', count: 7, telegraphMs: 540, recoverMs: 380 },
      { kind: 'boomerang_storm', count: 9, speed: 6.4, recoverMs: 380 },
      { kind: 'chain_dash', count: 4, telegraphMs: 240, speed: 11.8, recoverMs: 360 },
      { kind: 'slam_quake', count: 4, speed: 6.0, recoverMs: 380 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 5.2, recoverMs: 380 },
    ],
    p3DesperationCycle: [
      { kind: 'pillar_barrage', count: 9, telegraphMs: 480, recoverMs: 260 },
      { kind: 'boomerang_storm', count: 11, speed: 6.8, recoverMs: 260 },
      { kind: 'chain_dash', count: 5, telegraphMs: 210, speed: 12.6, recoverMs: 260 },
    ],
  },

  // 14. 黄金金字塔 — 沙暴法老猫 / 圣甲虫巨像 (Desert Scourge Sandstorm Curtain + Bouncing Sun Orbs + Pharaoh Shield)
  pyramid: {
    biomeId: 'pyramid',
    combatBadge: '沙暴诅咒 · 烈日滚球',
    movementMode: 'hover_weaver',
    hoverHeight: 48,
    tempoMult: 1.12,
    hpMult: 1.36,
    shieldCoreCount: 3,
    escortKind: 'mortarTurtle',
    p1Cycle: [
      { kind: 'curtain_wave', count: 2, density: 8, speed: 4.8, recoverMs: 480 },
      { kind: 'bouncing_chaos', count: 8, speed: 5.0, recoverMs: 480 },
      { kind: 'pillar_barrage', count: 5, telegraphMs: 620, recoverMs: 480 },
      { kind: 'homing_swarm', count: 6, speed: 4.2, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 320 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.4, dualAxis: true, recoverMs: 380 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 540, recoverMs: 380 },
      { kind: 'bouncing_chaos', count: 12, speed: 5.6, recoverMs: 380 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 580, speed: 1.35, recoverMs: 400 },
    ],
    p3DesperationCycle: [
      { kind: 'curtain_wave', count: 4, density: 10, speed: 5.8, dualAxis: true, recoverMs: 260 },
      { kind: 'pillar_barrage', count: 8, telegraphMs: 500, recoverMs: 260 },
      { kind: 'bouncing_chaos', count: 15, speed: 6.0, recoverMs: 280 },
    ],
  },

  // 15. 蒸汽齿轮工坊 — 蒸汽机车巨像 / 齿轮发明家 (Destroyer / Prime High-Speed Train Charge + Flying Sawblades + Steam Pillars)
  steampunk: {
    biomeId: 'steampunk',
    combatBadge: '钢铁列车 · 飞锯齿轮',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.15,
    hpMult: 1.38,
    shieldCoreCount: 0,
    escortKind: 'sawDrone',
    p1Cycle: [
      { kind: 'chain_dash', count: 3, telegraphMs: 300, speed: 11.4, recoverMs: 460 },
      { kind: 'boomerang_storm', count: 7, speed: 5.8, recoverMs: 460 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 600, recoverMs: 460 },
      { kind: 'sweep_beam', count: 1, telegraphMs: 660, speed: 1.25, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', count: 5, telegraphMs: 230, speed: 12.6, recoverMs: 340 },
      { kind: 'boomerang_storm', count: 10, speed: 6.5, recoverMs: 360 },
      { kind: 'pillar_barrage', count: 8, telegraphMs: 520, recoverMs: 360 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 560, speed: 1.45, recoverMs: 380 },
      { kind: 'summon_escorts', count: 2, recoverMs: 420 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', count: 6, telegraphMs: 200, speed: 13.4, recoverMs: 240 },
      { kind: 'boomerang_storm', count: 12, speed: 6.8, recoverMs: 260 },
      { kind: 'pillar_barrage', count: 9, telegraphMs: 480, recoverMs: 260 },
    ],
  },

  // 16. 隐藏·东东无限书库 — 活体百科全书 / 知识守护鸮 (Arcane Grimoire Spiral + 4-Tome Shield + Rune Matrix Grid)
  library: {
    biomeId: 'library',
    combatBadge: '禁典螺旋 · 四书护壁',
    movementMode: 'hover_weaver',
    hoverHeight: 60,
    tempoMult: 1.16,
    hpMult: 1.42,
    shieldCoreCount: 4,
    escortKind: 'astralMage',
    p1Cycle: [
      { kind: 'ring_burst', count: 3, density: 16, speed: 4.8, special: true, recoverMs: 460 },
      { kind: 'homing_swarm', count: 7, speed: 4.3, recoverMs: 460 },
      { kind: 'laser_grid', count: 1, density: 4, telegraphMs: 680, dualAxis: true, recoverMs: 480 },
      { kind: 'teleport_ambush', count: 2, telegraphMs: 460, speed: 5.5, recoverMs: 440 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 300 },
      { kind: 'ring_burst', count: 4, density: 18, speed: 5.3, special: true, recoverMs: 360 },
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 600, dualAxis: true, recoverMs: 360 },
      { kind: 'homing_swarm', count: 9, speed: 4.7, recoverMs: 360 },
      { kind: 'curtain_wave', count: 3, density: 9, speed: 5.3, dualAxis: true, recoverMs: 380 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 3, density: 5, telegraphMs: 540, dualAxis: true, recoverMs: 240 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.7, special: true, recoverMs: 260 },
      { kind: 'homing_swarm', count: 11, speed: 5.0, recoverMs: 260 },
    ],
  },

  // 17. 熔岩地狱 — 熔岩炎魔皇 / 火山黑龙王 / 熔核锻造魔像 (Yharon Peak: Flarenado Walls + Meteor Hell + 5x Dragon Dash)
  volcano: {
    biomeId: 'volcano',
    combatBadge: '业火龙卷 · 焚天陨雨',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.20,
    hpMult: 1.45,
    shieldCoreCount: 0,
    escortKind: 'magmaElemental',
    p1Cycle: [
      { kind: 'pillar_barrage', count: 6, telegraphMs: 580, recoverMs: 440 },
      { kind: 'chain_dash', count: 3, telegraphMs: 280, speed: 11.4, recoverMs: 420 },
      { kind: 'meteor_rain', count: 8, telegraphMs: 350, speed: 5.2, special: true, recoverMs: 440 },
      { kind: 'slam_quake', count: 3, speed: 5.8, recoverMs: 460 },
    ],
    p2Cycle: [
      { kind: 'pillar_barrage', count: 8, telegraphMs: 500, recoverMs: 340 },
      { kind: 'chain_dash', count: 5, telegraphMs: 220, speed: 12.6, recoverMs: 320 },
      { kind: 'meteor_rain', count: 12, telegraphMs: 300, speed: 5.7, special: true, recoverMs: 340 },
      { kind: 'ring_burst', count: 3, density: 18, speed: 5.4, special: true, recoverMs: 340 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 560, speed: 1.5, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'pillar_barrage', count: 10, telegraphMs: 460, recoverMs: 240 },
      { kind: 'chain_dash', count: 6, telegraphMs: 190, speed: 13.5, recoverMs: 220 },
      { kind: 'meteor_rain', count: 15, telegraphMs: 260, speed: 6.0, special: true, recoverMs: 240 },
      { kind: 'slam_quake', count: 4, speed: 6.6, recoverMs: 260 },
    ],
  },

  // 18. 外星母舰空间站 — 瓦克恩星际领主 / 巨像祖兰母舰 (Exo Mechs Ares: Floating Turret Laser Grid + Plasma Gigabeam + Drone Swarm)
  alien: {
    biomeId: 'alien',
    combatBadge: '祖兰浮游 · 等离子死光',
    movementMode: 'hover_weaver',
    hoverHeight: 72,
    tempoMult: 1.20,
    hpMult: 1.46,
    shieldCoreCount: 4,
    escortKind: 'laserTurret',
    p1Cycle: [
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 680, dualAxis: true, recoverMs: 440 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 620, speed: 1.35, recoverMs: 440 },
      { kind: 'homing_swarm', count: 7, speed: 4.5, recoverMs: 440 },
      { kind: 'summon_escorts', count: 2, recoverMs: 480 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'laser_grid', count: 3, density: 5, telegraphMs: 580, dualAxis: true, recoverMs: 340 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 520, speed: 1.6, dualAxis: true, recoverMs: 340 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.5, dualAxis: true, recoverMs: 340 },
      { kind: 'homing_swarm', count: 9, speed: 4.9, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 3, density: 6, telegraphMs: 520, dualAxis: true, recoverMs: 220 },
      { kind: 'sweep_beam', count: 3, telegraphMs: 480, speed: 1.75, dualAxis: true, recoverMs: 240 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.8, recoverMs: 240 },
    ],
  },

  // 19. 赛博霓虹都市 — 霓虹骇客狼皇 / 全息核心主脑 / 浮游炮矩阵 (DoG Cyber Laser Web + Glitch Blink Slash + Neon Helix Curtain)
  cyber: {
    biomeId: 'cyber',
    combatBadge: '全息激光网 · 故障闪斩',
    movementMode: 'blink_assassin',
    hoverHeight: 46,
    tempoMult: 1.22,
    hpMult: 1.46,
    shieldCoreCount: 4,
    escortKind: 'cyberHacker',
    p1Cycle: [
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 660, dualAxis: true, recoverMs: 420 },
      { kind: 'teleport_ambush', count: 3, telegraphMs: 440, speed: 5.8, recoverMs: 400 },
      { kind: 'curtain_wave', count: 2, density: 9, speed: 5.2, recoverMs: 420 },
      { kind: 'chain_dash', count: 3, telegraphMs: 260, speed: 11.8, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'laser_grid', count: 3, density: 5, telegraphMs: 560, dualAxis: true, recoverMs: 320 },
      { kind: 'teleport_ambush', count: 4, telegraphMs: 360, speed: 6.4, recoverMs: 320 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.7, dualAxis: true, recoverMs: 320 },
      { kind: 'chain_dash', count: 5, telegraphMs: 210, speed: 12.8, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 3, density: 6, telegraphMs: 500, dualAxis: true, recoverMs: 220 },
      { kind: 'teleport_ambush', count: 5, telegraphMs: 320, speed: 6.8, recoverMs: 220 },
      { kind: 'curtain_wave', count: 4, density: 11, speed: 6.0, dualAxis: true, recoverMs: 240 },
    ],
  },

  // 20. 亚特兰蒂斯深海 — 深渊铁鲨舰长 / 沧海巨妖王 (Old Duke / Aquatic Scourge Torpedo Dash + Giant Anchor Boomerangs + Abyssal Geysers)
  ocean: {
    biomeId: 'ocean',
    combatBadge: '深海鱼雷冲 · 漩涡水柱',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.20,
    hpMult: 1.48,
    shieldCoreCount: 0,
    escortKind: 'acidPuffer',
    p1Cycle: [
      { kind: 'chain_dash', count: 3, telegraphMs: 270, speed: 11.6, recoverMs: 420 },
      { kind: 'boomerang_storm', count: 7, speed: 6.0, recoverMs: 420 },
      { kind: 'pillar_barrage', count: 6, telegraphMs: 580, recoverMs: 420 },
      { kind: 'ring_burst', count: 3, density: 16, speed: 5.0, special: true, recoverMs: 440 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', count: 5, telegraphMs: 210, speed: 12.8, recoverMs: 320 },
      { kind: 'pillar_barrage', count: 8, telegraphMs: 500, recoverMs: 320 },
      { kind: 'boomerang_storm', count: 10, speed: 6.6, recoverMs: 320 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.5, recoverMs: 340 },
      { kind: 'ring_burst', count: 4, density: 18, speed: 5.5, special: true, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', count: 6, telegraphMs: 185, speed: 13.6, recoverMs: 220 },
      { kind: 'pillar_barrage', count: 10, telegraphMs: 460, recoverMs: 220 },
      { kind: 'boomerang_storm', count: 12, speed: 7.0, recoverMs: 240 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.8, special: true, recoverMs: 240 },
    ],
  },

  // 21. 星穹深渊圣殿 — 终焉深渊守望者 / 星界织梦龙 (Supreme Witch Calamitas: Dual-Axis Bullet Hell + Void Blink + Gigabeam)
  astral: {
    biomeId: 'astral',
    combatBadge: '灾厄炼狱幕 · 星渊死光',
    movementMode: 'blink_assassin',
    hoverHeight: 58,
    tempoMult: 1.24,
    hpMult: 1.52,
    shieldCoreCount: 4,
    escortKind: 'necroAcolyte',
    p1Cycle: [
      { kind: 'curtain_wave', count: 2, density: 9, speed: 5.2, dualAxis: true, recoverMs: 420 },
      { kind: 'teleport_ambush', count: 3, telegraphMs: 420, speed: 6.0, recoverMs: 400 },
      { kind: 'meteor_rain', count: 8, telegraphMs: 340, speed: 5.4, special: true, recoverMs: 420 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 600, speed: 1.4, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.8, dualAxis: true, recoverMs: 320 },
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 560, dualAxis: true, recoverMs: 320 },
      { kind: 'teleport_ambush', count: 5, telegraphMs: 340, speed: 6.6, recoverMs: 300 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 500, speed: 1.65, dualAxis: true, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'curtain_wave', count: 4, density: 11, speed: 6.2, dualAxis: true, recoverMs: 220 },
      { kind: 'laser_grid', count: 3, density: 6, telegraphMs: 500, dualAxis: true, recoverMs: 220 },
      { kind: 'sweep_beam', count: 3, telegraphMs: 460, speed: 1.8, dualAxis: true, recoverMs: 220 },
      { kind: 'meteor_rain', count: 14, telegraphMs: 260, speed: 6.2, special: true, recoverMs: 240 },
    ],
  },

  // 22. 幽灵古墓园 — 无头骑士王 / 血月伯爵 (Polterghast / Blood Moon: Crimson Bat Swarms + Bouncing Pumpkins + 5x Phantom Charge)
  graveyard: {
    biomeId: 'graveyard',
    combatBadge: '血月蝠潮 · 灵焰五连冲',
    movementMode: 'blink_assassin',
    hoverHeight: 40,
    tempoMult: 1.22,
    hpMult: 1.48,
    shieldCoreCount: 4,
    escortKind: 'necroAcolyte',
    p1Cycle: [
      { kind: 'homing_swarm', count: 7, speed: 4.5, recoverMs: 420 },
      { kind: 'chain_dash', count: 3, telegraphMs: 270, speed: 11.6, recoverMs: 400 },
      { kind: 'bouncing_chaos', count: 9, speed: 5.2, recoverMs: 420 },
      { kind: 'teleport_ambush', count: 3, telegraphMs: 440, speed: 5.8, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'homing_swarm', count: 10, speed: 5.0, recoverMs: 320 },
      { kind: 'chain_dash', count: 5, telegraphMs: 210, speed: 12.8, recoverMs: 300 },
      { kind: 'bouncing_chaos', count: 14, speed: 5.8, recoverMs: 320 },
      { kind: 'summon_escorts', count: 2, recoverMs: 380 },
    ],
    p3DesperationCycle: [
      { kind: 'homing_swarm', count: 12, speed: 5.3, recoverMs: 220 },
      { kind: 'chain_dash', count: 6, telegraphMs: 185, speed: 13.5, recoverMs: 220 },
      { kind: 'bouncing_chaos', count: 16, speed: 6.2, recoverMs: 220 },
    ],
  },

  // 23. 苍白圣殿 — 苍白近卫统领 / 虚空圣君 (Absolute Radiance x Empress of Light: Radiant Lance Grid + Platinum Boomerangs + Holy Pillars)
  palace: {
    biomeId: 'palace',
    combatBadge: '辉光圣枪 · 白金剑阵',
    movementMode: 'hover_weaver',
    hoverHeight: 64,
    tempoMult: 1.24,
    hpMult: 1.54,
    shieldCoreCount: 4,
    escortKind: 'mantisAssassin',
    p1Cycle: [
      { kind: 'laser_grid', count: 2, density: 4, telegraphMs: 650, dualAxis: true, recoverMs: 400 },
      { kind: 'boomerang_storm', count: 7, speed: 6.2, recoverMs: 400 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 560, recoverMs: 400 },
      { kind: 'teleport_ambush', count: 3, telegraphMs: 420, speed: 6.2, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'laser_grid', count: 3, density: 5, telegraphMs: 540, dualAxis: true, recoverMs: 300 },
      { kind: 'pillar_barrage', count: 9, telegraphMs: 480, recoverMs: 300 },
      { kind: 'boomerang_storm', count: 10, speed: 6.8, recoverMs: 300 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.6, special: true, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 4, density: 6, telegraphMs: 480, dualAxis: true, recoverMs: 200 },
      { kind: 'pillar_barrage', count: 10, telegraphMs: 440, recoverMs: 200 },
      { kind: 'teleport_ambush', count: 5, telegraphMs: 320, speed: 6.8, recoverMs: 220 },
      { kind: 'boomerang_storm', count: 12, speed: 7.2, recoverMs: 220 },
    ],
  },

  // 24. 隐藏·0与1代码矩阵 — 终极BUG巨兽 / 像素架构师 (ULTIMATE SUPERBOSS — Infernum SCal + DoG + Exo Mechs Combined!)
  matrix: {
    biomeId: 'matrix',
    combatBadge: '终极源码 · 矩阵死光',
    movementMode: 'blink_assassin',
    hoverHeight: 62,
    tempoMult: 1.28,
    hpMult: 1.65,
    shieldCoreCount: 4,
    escortKind: 'cyberHacker',
    p1Cycle: [
      { kind: 'laser_grid', count: 2, density: 5, telegraphMs: 620, dualAxis: true, recoverMs: 380 },
      { kind: 'teleport_ambush', count: 4, telegraphMs: 400, speed: 6.4, recoverMs: 360 },
      { kind: 'curtain_wave', count: 3, density: 10, speed: 5.5, dualAxis: true, recoverMs: 380 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 560, speed: 1.5, dualAxis: true, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 240 },
      { kind: 'laser_grid', count: 3, density: 6, telegraphMs: 520, dualAxis: true, recoverMs: 280 },
      { kind: 'curtain_wave', count: 4, density: 11, speed: 6.0, dualAxis: true, recoverMs: 280 },
      { kind: 'teleport_ambush', count: 5, telegraphMs: 330, speed: 6.8, recoverMs: 280 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 480, speed: 1.75, dualAxis: true, recoverMs: 280 },
      { kind: 'ring_burst', count: 4, density: 20, speed: 5.9, special: true, recoverMs: 280 },
    ],
    p3DesperationCycle: [
      { kind: 'laser_grid', count: 4, density: 6, telegraphMs: 460, dualAxis: true, recoverMs: 180 },
      { kind: 'curtain_wave', count: 4, density: 12, speed: 6.4, dualAxis: true, recoverMs: 180 },
      { kind: 'sweep_beam', count: 3, telegraphMs: 440, speed: 1.9, dualAxis: true, recoverMs: 200 },
      { kind: 'teleport_ambush', count: 6, telegraphMs: 300, speed: 7.2, recoverMs: 200 },
    ],
  },
};

// Direct mapping from ALL 55 named biomeBoss.id strings -> their exact Biome AI Script
const BOSS_ID_TO_BIOME: Readonly<Record<string, BiomeBackdropStyle>> = {
  // 01 forest
  easter_rabbit_king: 'forest',
  furious_treant: 'forest',
  forest_wolf_king: 'forest',
  // 02 temple
  ancient_stone_golem: 'temple',
  sun_high_priest: 'temple',
  // 03 snow
  blizzard_yeti_king: 'snow',
  frost_tail_fox_general: 'snow',
  glacier_sentinel_golem: 'snow',
  // 04 fungal
  toxic_mega_shroom: 'fungal',
  glowing_spore_queen: 'fungal',
  // 05 swamp
  swamp_giant_frog_king: 'swamp',
  croc_armor_commander: 'swamp',
  // 06 candy
  cream_cake_golem: 'candy',
  gummy_bear_overlord: 'candy',
  // 07 sakura
  crimson_sakura_kitsune: 'sakura',
  windchime_blade_saint: 'sakura',
  // 08 toybox
  giant_teddy_mech: 'toybox',
  dice_magician: 'toybox',
  // 09 castle
  grand_knight_captain: 'castle',
  dark_twinblade_wolf: 'castle',
  phantom_throne_lord: 'castle',
  // 10 crystal
  crystal_giant_crab: 'crystal',
  crystal_wing_queen: 'crystal',
  // 11 school
  chalk_storm_homeroom: 'school',
  bell_mage_principal: 'school',
  final_exam_golem: 'school',
  // 12 office
  caffeine_berserk_director: 'office',
  ppt_dragon_manager: 'office',
  jammed_printer_mech: 'office',
  // 13 prison
  prison_warden_beast: 'prison',
  iron_chain_executioner: 'prison',
  // 14 pyramid
  sandstorm_pharaoh_cat: 'pyramid',
  scarab_colossus: 'pyramid',
  // 15 steampunk
  steam_locomotive_colossus: 'steampunk',
  clockwork_inventor: 'steampunk',
  // 16 library
  living_encyclopedia: 'library',
  knowledge_guardian_owl: 'library',
  // 17 volcano
  magma_balrog_emperor: 'volcano',
  volcanic_black_dragon: 'volcano',
  molten_forge_colossus: 'volcano',
  // 18 alien
  varkolyn_star_lord: 'alien',
  zulan_colossus_mothership: 'alien',
  // 19 cyber
  neon_hacker_wolf_emperor: 'cyber',
  hologram_core_overmind: 'cyber',
  drone_turret_matrix: 'cyber',
  // 20 ocean
  abyss_iron_shark_captain: 'ocean',
  deep_sea_kraken_king: 'ocean',
  // 21 astral
  final_abyss_watcher: 'astral',
  astral_dreamweaver_dragon: 'astral',
  // 22 graveyard
  headless_knight_king: 'graveyard',
  blood_moon_count: 'graveyard',
  // 23 palace
  pale_kingsmould_commander: 'palace',
  void_pale_sovereign: 'palace',
  // 24 secret_matrix
  ultimate_bug_behemoth: 'matrix',
  pixel_architect: 'matrix',
};

/** Resolves the exact handcrafted Calamity AI script for ANY of the 55 named bosses or 3 fallback variants. */
export function resolveBossAIScript(
  biomeBossId?: string,
  bossVariant?: BossVariant
): BiomeBossAIScript {
  if (biomeBossId && BOSS_ID_TO_BIOME[biomeBossId]) {
    return BOSS_AI_CATALOG_24[BOSS_ID_TO_BIOME[biomeBossId]];
  }
  if (bossVariant === 'forestWolf') return BOSS_AI_CATALOG_24.forest;
  if (bossVariant === 'crystalQueen') return BOSS_AI_CATALOG_24.crystal;
  return BOSS_AI_CATALOG_24.astral;
}
