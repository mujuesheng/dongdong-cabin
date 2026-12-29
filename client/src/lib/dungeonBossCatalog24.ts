import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { EnemyKind } from './dungeonEnemies';
import type { BossVariant } from './roguelikeDungeon';

// ============================================================================
// 《东东的小屋》 Calamity-Grade 24 Independent Biome Boss AI Scripts (v2)
// ============================================================================
// Designed around Hollow Knight + Terraria Calamity musical combat rhythm:
//   • Distinct signature telegraph BEFORE every move
//   • Clear, skill-rewarding counterplay (jump arcs, Pogo wheels, escape gaps,
//     vertical platforms over floor hazards, dash-through aim-locked spears)
//   • 5 Exotic Projectile Trajectories + 5 Signature Dash Trajectories +
//     5 Mechanic-Changing Arena Specialties tailored uniquely to all 24 biomes!
// ============================================================================

export type BossMovementMode =
  | 'grounded_hunter'
  | 'hover_weaver'
  | 'blink_assassin'
  | 'juggernaut_tank';

export type BossDashStyle =
  | 'straight'
  | 'swoop_arc'
  | 'zigzag_blitz'
  | 'boomerang_dive'
  | 'pinball_ricochet'
  | 'figure8_ram';

export type BossFloorZoneTheme = 'magma' | 'acid' | 'frost' | 'void';

export type BossMoveKind =
  | 'chain_dash'         // Multi-segment / signature curved-trajectory dashes (dashStyle!)
  | 'laser_grid'         // DoG-style horizontal + vertical warning lines -> lethal laser grid
  | 'sweep_beam'         // Moon-Lord / SCal rotating sweeping pixel gigabeam
  | 'pillar_barrage'     // Yharon Flarenado / Vine / Holy Lance vertical hazard columns
  | 'curtain_wave'       // SCal bullet-hell horizontal or top-down wave wall with safe gaps
  | 'ring_burst'         // 12–20 way expanding / rotating double-spiral projectile rings
  | 'teleport_ambush'    // Rift warning circle -> instant blink slash + cross burst
  | 'meteor_rain'        // Targeted angled bombardment (bombs/eggs/meteors splitting on impact!)
  | 'boomerang_storm'    // Curving returning blades / gears / anchors / chalks
  | 'orbit_shield'       // Summons 3–4 orbiting shield cores (55% DR until shattered -> 1.6× stun!)
  | 'slam_quake'         // Multi-hop heavy ground slam unleashing twin tall shockwaves
  | 'homing_swarm'       // Curved homing soul/bat/drone/firefly volley forcing constant movement
  | 'bouncing_chaos'     // Ricocheting wall/floor bounce orbs (dice/candy/chalk/sunballs)
  | 'summon_escorts'     // Summons 2 biome-themed minions (capped cleanly at max 3 active)
  // ---- 5 Exotic Projectile Trajectory Moves ----
  | 'spear_array'        // Empress of Light hovering lock-on prism spear array with aim lines!
  | 'vortex_spiral'      // Expanding / contracting Archimedean spiral vortex arms!
  | 'glitch_turn_volley' // 90° right-angle mid-air glitch snapping bolts!
  | 'minefield_burst'    // High-speed braking hover-minefield detonating in radial shrapnel!
  | 'bloom_petals'       // Mid-flight blooming dual-tone counter-rotating lotus petals!
  // ---- 5 Mechanic-Changing Arena Specialties ----
  | 'gravity_vortex'     // Spinning pixel black hole pulling player inward + spiral barrage!
  | 'time_stop_barrage'  // Clockwork octagon time-freeze arranging spears around player -> shatter fire!
  | 'floor_hazard_zone'  // Ignites/freezes 60% of arena floor for 4s forcing aerial platform play!
  | 'phantom_pincer'     // Spawns translucent Boss phantoms on opposite flanks for synchronized pincer!
  | 'arena_sweeper';     // Giant spinning gears/boulders rolling across floor & ceiling (Pogo-able!)

export interface BossMoveSpec {
  kind: BossMoveKind;
  count?: number;
  telegraphMs?: number;
  speed?: number;
  density?: number;
  recoverMs?: number;
  dualAxis?: boolean;
  special?: boolean;
  dashStyle?: BossDashStyle;
  zoneTheme?: BossFloorZoneTheme;
}

export interface BiomeBossAIScript {
  biomeId: BiomeBackdropStyle;
  combatBadge: string;
  movementMode: BossMovementMode;
  hoverHeight: number;
  tempoMult: number;
  hpMult: number;
  shieldCoreCount: number;
  escortKind: EnemyKind;
  p1Cycle: readonly BossMoveSpec[];
  p2Cycle: readonly BossMoveSpec[];
  p3DesperationCycle: readonly BossMoveSpec[];
}

// ============================================================================
// Complete 24 Independent Biome Boss AI Scripts (Unique Rhythm + Mechanics!)
// ============================================================================
export const BOSS_AI_CATALOG_24: Readonly<Record<BiomeBackdropStyle, BiomeBossAIScript>> =
  Object.assign(Object.create(null), {
  // 01. 绒森古林 — 回旋狼扑 + 花瓣绽放 + 藤蔓冲天柱
  forest: {
    biomeId: 'forest',
    combatBadge: '回旋古藤 · 花瓣绽放',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.21,
    hpMult: 1.25,
    shieldCoreCount: 0,
    escortKind: 'slime',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 1, telegraphMs: 420, recoverMs: 440 },
      { kind: 'bloom_petals', count: 4, density: 6, speed: 4.5, telegraphMs: 360, recoverMs: 420 },
      { kind: 'pillar_barrage', count: 5, telegraphMs: 620, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 360, recoverMs: 360 },
      { kind: 'bloom_petals', count: 6, density: 6, speed: 5.0, telegraphMs: 320, recoverMs: 360 },
      { kind: 'meteor_rain', count: 8, telegraphMs: 340, speed: 5.2, special: true, recoverMs: 360 },
      { kind: 'summon_escorts', count: 2, recoverMs: 420 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 320, recoverMs: 280 },
      { kind: 'bloom_petals', count: 7, density: 8, speed: 5.4, telegraphMs: 280, recoverMs: 280 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 520, recoverMs: 280 },
    ],
  },

  // 02. 遗迹神庙 — 全屏巨型石轮(可下劈弹刀) + U型烈日俯冲 + 棱镜圣矛阵
  temple: {
    biomeId: 'temple',
    combatBadge: '神庙石轮 · 烈日圣矛',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.18,
    hpMult: 1.32,
    shieldCoreCount: 3,
    escortKind: 'crawler',
    p1Cycle: [
      { kind: 'arena_sweeper', speed: 5.8, telegraphMs: 520, recoverMs: 440 },
      { kind: 'spear_array', count: 6, speed: 9.0, telegraphMs: 420, recoverMs: 440 },
      { kind: 'slam_quake', count: 2, speed: 5.0, recoverMs: 440 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 320 },
      { kind: 'arena_sweeper', speed: 6.6, dualAxis: true, telegraphMs: 460, recoverMs: 360 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 360, recoverMs: 360 },
      { kind: 'spear_array', count: 8, speed: 9.6, dualAxis: true, telegraphMs: 380, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'arena_sweeper', speed: 7.2, dualAxis: true, special: true, telegraphMs: 420, recoverMs: 280 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 320, recoverMs: 280 },
      { kind: 'spear_array', count: 10, speed: 10.4, dualAxis: true, special: true, telegraphMs: 340, recoverMs: 280 },
    ],
  },

  // 03. 极寒雪原 — 极寒冰刺封地 + 弹珠连环撞墙 + 急刹冰晶雷区
  snow: {
    biomeId: 'snow',
    combatBadge: '极寒封地 · 冰雷弹珠',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.22,
    hpMult: 1.3,
    shieldCoreCount: 3,
    escortKind: 'frostWisp',
    p1Cycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'frost', telegraphMs: 580, recoverMs: 440 },
      { kind: 'minefield_burst', count: 6, speed: 7.0, telegraphMs: 360, recoverMs: 420 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 11.4, telegraphMs: 400, recoverMs: 440 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 300 },
      { kind: 'floor_hazard_zone', zoneTheme: 'frost', telegraphMs: 520, recoverMs: 360 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 12.6, telegraphMs: 340, recoverMs: 360 },
      { kind: 'minefield_burst', count: 8, speed: 7.6, special: true, telegraphMs: 320, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'frost', telegraphMs: 460, recoverMs: 280 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 13.4, telegraphMs: 300, recoverMs: 280 },
      { kind: 'minefield_burst', count: 10, speed: 8.2, special: true, telegraphMs: 280, recoverMs: 280 },
    ],
  },

  // 04. 幽光菌林 — 毒沼地面封锁 + 阿基米德螺旋孢云 + 花瓣孢子 + 引力孢涡
  fungal: {
    biomeId: 'fungal',
    combatBadge: '毒孢星璇 · 菌雾漩涡',
    movementMode: 'hover_weaver',
    hoverHeight: 58,
    tempoMult: 1.2,
    hpMult: 1.28,
    shieldCoreCount: 0,
    escortKind: 'fungalSpore',
    p1Cycle: [
      { kind: 'vortex_spiral', count: 4, density: 12, speed: 1.9, telegraphMs: 380, recoverMs: 440 },
      { kind: 'floor_hazard_zone', zoneTheme: 'acid', telegraphMs: 580, recoverMs: 440 },
      { kind: 'bloom_petals', count: 5, density: 6, speed: 4.4, telegraphMs: 360, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'gravity_vortex', telegraphMs: 540, recoverMs: 380 },
      { kind: 'vortex_spiral', count: 5, density: 15, speed: 2.2, telegraphMs: 340, recoverMs: 360 },
      { kind: 'bloom_petals', count: 6, density: 8, speed: 4.8, telegraphMs: 320, recoverMs: 360 },
      { kind: 'floor_hazard_zone', zoneTheme: 'acid', telegraphMs: 500, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'gravity_vortex', telegraphMs: 480, recoverMs: 300 },
      { kind: 'vortex_spiral', count: 6, density: 18, speed: 2.5, telegraphMs: 300, recoverMs: 280 },
      { kind: 'bloom_petals', count: 7, density: 8, speed: 5.2, telegraphMs: 280, recoverMs: 280 },
    ],
  },

  // 05. 剧毒沼泽 — 毒沼封地 + 回旋鳄扑 + 急刹毒雷 + 毒球滚轮
  swamp: {
    biomeId: 'swamp',
    combatBadge: '腐沼回旋 · 毒雷滚球',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.2,
    hpMult: 1.34,
    shieldCoreCount: 0,
    escortKind: 'acidPuffer',
    p1Cycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'acid', telegraphMs: 580, recoverMs: 440 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 1, telegraphMs: 420, recoverMs: 440 },
      { kind: 'minefield_burst', count: 6, speed: 6.8, telegraphMs: 360, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'arena_sweeper', speed: 6.2, dualAxis: true, telegraphMs: 480, recoverMs: 360 },
      { kind: 'floor_hazard_zone', zoneTheme: 'acid', telegraphMs: 520, recoverMs: 360 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 360, recoverMs: 360 },
      { kind: 'minefield_burst', count: 8, speed: 7.4, special: true, telegraphMs: 320, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'acid', telegraphMs: 460, recoverMs: 280 },
      { kind: 'arena_sweeper', speed: 7.0, dualAxis: true, telegraphMs: 420, recoverMs: 280 },
      { kind: 'minefield_burst', count: 10, speed: 8.0, special: true, telegraphMs: 280, recoverMs: 280 },
    ],
  },

  // 06. 糖果奇境 — 弹珠糖果连撞 + 糖霜花瓣 + 巨型糖球滚轮 + 礼花雷区
  candy: {
    biomeId: 'candy',
    combatBadge: '糖果弹珠 · 礼花爆绽',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.22,
    hpMult: 1.32,
    shieldCoreCount: 3,
    escortKind: 'candyBazooka',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 11.4, telegraphMs: 420, recoverMs: 440 },
      { kind: 'bloom_petals', count: 5, density: 6, speed: 4.6, telegraphMs: 360, recoverMs: 420 },
      { kind: 'arena_sweeper', speed: 6.0, telegraphMs: 500, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 300 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 12.6, telegraphMs: 340, recoverMs: 360 },
      { kind: 'minefield_burst', count: 8, speed: 7.6, special: true, telegraphMs: 320, recoverMs: 360 },
      { kind: 'bloom_petals', count: 6, density: 8, speed: 5.0, telegraphMs: 300, recoverMs: 360 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 13.6, telegraphMs: 300, recoverMs: 280 },
      { kind: 'arena_sweeper', speed: 7.0, dualAxis: true, telegraphMs: 420, recoverMs: 280 },
      { kind: 'bloom_petals', count: 8, density: 8, speed: 5.4, telegraphMs: 280, recoverMs: 280 },
    ],
  },

  // 07. 绯樱神域 — Z字三连折斩 + 镜像九尾夹击 + 绯樱花瓣绽放 + 悬停樱刃阵
  sakura: {
    biomeId: 'sakura',
    combatBadge: 'Z字樱闪 · 幻影九尾',
    movementMode: 'blink_assassin',
    hoverHeight: 46,
    tempoMult: 1.28,
    hpMult: 1.32,
    shieldCoreCount: 0,
    escortKind: 'boomerangFox',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 1, telegraphMs: 400, recoverMs: 420 },
      { kind: 'bloom_petals', count: 5, density: 6, speed: 4.8, telegraphMs: 340, recoverMs: 400 },
      { kind: 'phantom_pincer', count: 2, speed: 9.8, telegraphMs: 520, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 340, recoverMs: 340 },
      { kind: 'phantom_pincer', count: 2, speed: 11.0, telegraphMs: 460, recoverMs: 340 },
      { kind: 'spear_array', count: 8, speed: 9.8, special: true, telegraphMs: 360, recoverMs: 340 },
      { kind: 'bloom_petals', count: 7, density: 8, speed: 5.2, telegraphMs: 300, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 300, recoverMs: 260 },
      { kind: 'phantom_pincer', count: 2, speed: 12.2, telegraphMs: 420, recoverMs: 260 },
      { kind: 'spear_array', count: 10, speed: 10.6, dualAxis: true, special: true, telegraphMs: 320, recoverMs: 260 },
    ],
  },

  // 08. 隐藏·玩具箱 — 弹珠撞墙 + 双轨发条锯轮 + 90°直角骰子 + 急刹玩具雷
  toybox: {
    biomeId: 'toybox',
    combatBadge: '弹珠发条 · 折转雷阵',
    movementMode: 'hover_weaver',
    hoverHeight: 44,
    tempoMult: 1.28,
    hpMult: 1.38,
    shieldCoreCount: 3,
    escortKind: 'mimicBox',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 11.8, telegraphMs: 380, recoverMs: 420 },
      { kind: 'arena_sweeper', speed: 6.2, dualAxis: true, telegraphMs: 480, recoverMs: 420 },
      { kind: 'glitch_turn_volley', count: 7, speed: 5.4, telegraphMs: 360, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 300 },
      { kind: 'arena_sweeper', speed: 7.0, dualAxis: true, special: true, telegraphMs: 440, recoverMs: 340 },
      { kind: 'minefield_burst', count: 9, speed: 7.8, special: true, telegraphMs: 320, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 13.0, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 14.0, telegraphMs: 280, recoverMs: 260 },
      { kind: 'glitch_turn_volley', count: 10, speed: 6.2, dualAxis: true, telegraphMs: 300, recoverMs: 260 },
      { kind: 'arena_sweeper', speed: 7.6, dualAxis: true, special: true, telegraphMs: 380, recoverMs: 260 },
    ],
  },

  // 09. 暗黑城堡 — Z字折返斩 + 镜像近卫夹击 + 悬停圣剑阵 + U型俯冲
  castle: {
    biomeId: 'castle',
    combatBadge: '暗影Z斩 · 镜像剑阵',
    movementMode: 'grounded_hunter',
    hoverHeight: 0,
    tempoMult: 1.28,
    hpMult: 1.4,
    shieldCoreCount: 3,
    escortKind: 'shieldKnight',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 1, telegraphMs: 380, recoverMs: 420 },
      { kind: 'phantom_pincer', count: 2, speed: 10.2, telegraphMs: 500, recoverMs: 420 },
      { kind: 'spear_array', count: 7, speed: 9.4, telegraphMs: 380, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 300 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 340, recoverMs: 340 },
      { kind: 'phantom_pincer', count: 2, speed: 11.4, telegraphMs: 440, recoverMs: 340 },
      { kind: 'spear_array', count: 9, speed: 10.0, dualAxis: true, telegraphMs: 360, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 290, recoverMs: 260 },
      { kind: 'phantom_pincer', count: 2, speed: 12.4, telegraphMs: 400, recoverMs: 260 },
      { kind: 'spear_array', count: 11, speed: 10.8, dualAxis: true, special: true, telegraphMs: 320, recoverMs: 260 },
    ],
  },

  // 10. 水晶秘窟 — 光之女皇棱镜剑阵 + 90°直角折射 + 8字螺旋冲 + 星核护盾
  crystal: {
    biomeId: 'crystal',
    combatBadge: '棱镜剑阵 · 8字折射',
    movementMode: 'hover_weaver',
    hoverHeight: 62,
    tempoMult: 1.3,
    hpMult: 1.42,
    shieldCoreCount: 4,
    escortKind: 'crystalGolem',
    p1Cycle: [
      { kind: 'spear_array', count: 7, speed: 9.6, special: true, telegraphMs: 400, recoverMs: 400 },
      { kind: 'glitch_turn_volley', count: 8, speed: 5.6, dualAxis: true, telegraphMs: 360, recoverMs: 400 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 400, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'spear_array', count: 10, speed: 10.4, dualAxis: true, special: true, telegraphMs: 360, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 340, recoverMs: 340 },
      { kind: 'glitch_turn_volley', count: 10, speed: 6.2, dualAxis: true, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'spear_array', count: 12, speed: 11.0, dualAxis: true, special: true, telegraphMs: 320, recoverMs: 260 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 300, recoverMs: 260 },
      { kind: 'vortex_spiral', count: 5, density: 16, speed: 2.4, telegraphMs: 280, recoverMs: 260 },
    ],
  },

  // 11. 校园奇谭 — 时停几何粉笔笼 + 90°粉笔急拐 + 全屏时钟滚轮 + 试卷雷区
  school: {
    biomeId: 'school',
    combatBadge: '时停粉笔 · 考场雷阵',
    movementMode: 'hover_weaver',
    hoverHeight: 54,
    tempoMult: 1.28,
    hpMult: 1.38,
    shieldCoreCount: 3,
    escortKind: 'chalkSniper',
    p1Cycle: [
      { kind: 'time_stop_barrage', count: 9, speed: 9.4, telegraphMs: 780, recoverMs: 420 },
      { kind: 'glitch_turn_volley', count: 8, speed: 5.6, telegraphMs: 360, recoverMs: 400 },
      { kind: 'arena_sweeper', speed: 6.2, telegraphMs: 500, recoverMs: 420 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 280 },
      { kind: 'time_stop_barrage', count: 11, speed: 10.2, telegraphMs: 700, recoverMs: 340 },
      { kind: 'minefield_burst', count: 8, speed: 7.6, special: true, telegraphMs: 320, recoverMs: 340 },
      { kind: 'glitch_turn_volley', count: 10, speed: 6.2, dualAxis: true, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'time_stop_barrage', count: 13, speed: 11.0, telegraphMs: 640, recoverMs: 260 },
      { kind: 'arena_sweeper', speed: 7.2, dualAxis: true, special: true, telegraphMs: 420, recoverMs: 260 },
      { kind: 'minefield_burst', count: 10, speed: 8.2, special: true, telegraphMs: 280, recoverMs: 260 },
    ],
  },

  // 12. 摸鱼大厦 — 双轨打印滚轮 + Z字PPT狂冲 + 需求雷区 + 90°KPI急拐
  office: {
    biomeId: 'office',
    combatBadge: '卡纸滚轮 · Z字KPI斩',
    movementMode: 'hover_weaver',
    hoverHeight: 50,
    tempoMult: 1.29,
    hpMult: 1.4,
    shieldCoreCount: 3,
    escortKind: 'laserTurret',
    p1Cycle: [
      { kind: 'arena_sweeper', speed: 6.4, dualAxis: true, telegraphMs: 480, recoverMs: 420 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 1, telegraphMs: 380, recoverMs: 400 },
      { kind: 'minefield_burst', count: 7, speed: 7.4, telegraphMs: 360, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 280 },
      { kind: 'glitch_turn_volley', count: 9, speed: 6.0, dualAxis: true, telegraphMs: 340, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 320, recoverMs: 340 },
      { kind: 'arena_sweeper', speed: 7.2, dualAxis: true, special: true, telegraphMs: 420, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 280, recoverMs: 260 },
      { kind: 'minefield_burst', count: 10, speed: 8.2, special: true, telegraphMs: 280, recoverMs: 260 },
      { kind: 'glitch_turn_volley', count: 11, speed: 6.6, dualAxis: true, telegraphMs: 280, recoverMs: 260 },
    ],
  },

  // 13. 深渊牢狱 — 巨型铁球滚轮 + 回旋锁链扑 + 虚空牢狱封地 + 悬停刑矛阵
  prison: {
    biomeId: 'prison',
    combatBadge: '铁球碾压 · 刑矛锁链',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.26,
    hpMult: 1.45,
    shieldCoreCount: 3,
    escortKind: 'skeletonWarrior',
    p1Cycle: [
      { kind: 'arena_sweeper', speed: 6.4, telegraphMs: 500, recoverMs: 420 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 1, telegraphMs: 400, recoverMs: 420 },
      { kind: 'spear_array', count: 7, speed: 9.4, telegraphMs: 380, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 280 },
      { kind: 'floor_hazard_zone', zoneTheme: 'void', telegraphMs: 520, recoverMs: 340 },
      { kind: 'arena_sweeper', speed: 7.2, dualAxis: true, telegraphMs: 440, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 340, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'void', telegraphMs: 460, recoverMs: 260 },
      { kind: 'arena_sweeper', speed: 7.8, dualAxis: true, special: true, telegraphMs: 400, recoverMs: 260 },
      { kind: 'spear_array', count: 10, speed: 10.6, dualAxis: true, telegraphMs: 320, recoverMs: 260 },
    ],
  },

  // 14. 黄金金字塔 — 引力流沙漩涡 + U型太阳俯冲 + 阿基米德烈日螺旋 + 石轮
  pyramid: {
    biomeId: 'pyramid',
    combatBadge: '流沙漩涡 · 烈日俯冲',
    movementMode: 'hover_weaver',
    hoverHeight: 56,
    tempoMult: 1.28,
    hpMult: 1.42,
    shieldCoreCount: 3,
    escortKind: 'mortarTurtle',
    p1Cycle: [
      { kind: 'gravity_vortex', telegraphMs: 560, recoverMs: 420 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 1, telegraphMs: 400, recoverMs: 420 },
      { kind: 'vortex_spiral', count: 4, density: 12, speed: 2.1, telegraphMs: 360, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 280 },
      { kind: 'gravity_vortex', telegraphMs: 500, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 340, recoverMs: 340 },
      { kind: 'arena_sweeper', speed: 6.8, dualAxis: true, telegraphMs: 440, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'gravity_vortex', telegraphMs: 460, recoverMs: 260 },
      { kind: 'vortex_spiral', count: 6, density: 18, speed: 2.6, telegraphMs: 300, recoverMs: 260 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 300, recoverMs: 260 },
    ],
  },

  // 15. 蒸汽朋克 — 天地双轨巨型齿轮 + 弹珠蒸汽冲 + 急刹蒸汽雷 + 回旋锯风暴
  steampunk: {
    biomeId: 'steampunk',
    combatBadge: '天地齿轮 · 弹珠蒸汽',
    movementMode: 'juggernaut_tank',
    hoverHeight: 0,
    tempoMult: 1.28,
    hpMult: 1.44,
    shieldCoreCount: 3,
    escortKind: 'sawDrone',
    p1Cycle: [
      { kind: 'arena_sweeper', speed: 6.6, dualAxis: true, special: true, telegraphMs: 480, recoverMs: 420 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 12.0, telegraphMs: 380, recoverMs: 420 },
      { kind: 'minefield_burst', count: 7, speed: 7.4, telegraphMs: 360, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 3, recoverMs: 280 },
      { kind: 'arena_sweeper', speed: 7.4, dualAxis: true, special: true, telegraphMs: 420, recoverMs: 340 },
      { kind: 'boomerang_storm', count: 9, speed: 6.6, telegraphMs: 320, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 13.2, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'arena_sweeper', speed: 8.0, dualAxis: true, special: true, telegraphMs: 380, recoverMs: 260 },
      { kind: 'minefield_burst', count: 10, speed: 8.4, special: true, telegraphMs: 280, recoverMs: 260 },
      { kind: 'chain_dash', dashStyle: 'pinball_ricochet', count: 1, speed: 14.2, telegraphMs: 280, recoverMs: 260 },
    ],
  },

  // 16. 隐藏·遗忘图书馆 — 时停几何书刃 + 引力知识漩涡 + 90°符文折转 + 8字星轨冲
  library: {
    biomeId: 'library',
    combatBadge: '时停书阵 · 8字星涡',
    movementMode: 'blink_assassin',
    hoverHeight: 60,
    tempoMult: 1.32,
    hpMult: 1.46,
    shieldCoreCount: 4,
    escortKind: 'spiralWeaver',
    p1Cycle: [
      { kind: 'time_stop_barrage', count: 10, speed: 9.8, telegraphMs: 760, recoverMs: 400 },
      { kind: 'glitch_turn_volley', count: 8, speed: 5.8, dualAxis: true, telegraphMs: 340, recoverMs: 400 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 380, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'gravity_vortex', telegraphMs: 500, recoverMs: 340 },
      { kind: 'time_stop_barrage', count: 12, speed: 10.6, telegraphMs: 680, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'time_stop_barrage', count: 14, speed: 11.4, telegraphMs: 620, recoverMs: 260 },
      { kind: 'gravity_vortex', telegraphMs: 440, recoverMs: 260 },
      { kind: 'glitch_turn_volley', count: 12, speed: 6.6, dualAxis: true, telegraphMs: 280, recoverMs: 260 },
    ],
  },

  // 17. 炼狱火山 — 岩浆地面封锁 + U型丛林龙俯冲 + 急刹熔岩雷 + 烈焰冲天柱
  volcano: {
    biomeId: 'volcano',
    combatBadge: '岩浆封地 · 炎龙U冲',
    movementMode: 'hover_weaver',
    hoverHeight: 54,
    tempoMult: 1.34,
    hpMult: 1.5,
    shieldCoreCount: 4,
    escortKind: 'flamethrowerImp',
    p1Cycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'magma', telegraphMs: 560, recoverMs: 400 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 1, telegraphMs: 380, recoverMs: 400 },
      { kind: 'minefield_burst', count: 7, speed: 7.4, special: true, telegraphMs: 340, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'floor_hazard_zone', zoneTheme: 'magma', telegraphMs: 500, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 320, recoverMs: 340 },
      { kind: 'pillar_barrage', count: 7, telegraphMs: 500, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'magma', telegraphMs: 440, recoverMs: 260 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 280, recoverMs: 260 },
      { kind: 'minefield_burst', count: 11, speed: 8.4, special: true, telegraphMs: 260, recoverMs: 260 },
    ],
  },

  // 18. 外星母舰 — 引力黑洞漩涡 + 8字母舰冲 + 90°折转等离子 + 旋转死光
  alien: {
    biomeId: 'alien',
    combatBadge: '母舰黑洞 · 8字死光',
    movementMode: 'hover_weaver',
    hoverHeight: 72,
    tempoMult: 1.36,
    hpMult: 1.52,
    shieldCoreCount: 4,
    escortKind: 'laserTurret',
    p1Cycle: [
      { kind: 'gravity_vortex', telegraphMs: 540, recoverMs: 400 },
      { kind: 'glitch_turn_volley', count: 8, speed: 6.0, dualAxis: true, telegraphMs: 340, recoverMs: 400 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 380, recoverMs: 400 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 280 },
      { kind: 'gravity_vortex', telegraphMs: 480, recoverMs: 340 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 520, speed: 1.6, dualAxis: true, recoverMs: 340 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 320, recoverMs: 340 },
    ],
    p3DesperationCycle: [
      { kind: 'gravity_vortex', telegraphMs: 440, recoverMs: 260 },
      { kind: 'glitch_turn_volley', count: 12, speed: 6.8, dualAxis: true, telegraphMs: 280, recoverMs: 260 },
      { kind: 'sweep_beam', count: 2, telegraphMs: 460, speed: 1.85, dualAxis: true, recoverMs: 260 },
    ],
  },

  // 19. 赛博霓虹城 — 90°直角故障弹 + Z字电光三连斩 + 镜像全息夹击 + 时停刀阵
  cyber: {
    biomeId: 'cyber',
    combatBadge: '直角故障 · 全息Z闪',
    movementMode: 'blink_assassin',
    hoverHeight: 46,
    tempoMult: 1.38,
    hpMult: 1.5,
    shieldCoreCount: 4,
    escortKind: 'cyberHacker',
    p1Cycle: [
      { kind: 'glitch_turn_volley', count: 8, speed: 6.0, dualAxis: true, telegraphMs: 340, recoverMs: 380 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 1, telegraphMs: 360, recoverMs: 380 },
      { kind: 'phantom_pincer', count: 2, speed: 10.6, telegraphMs: 480, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'time_stop_barrage', count: 12, speed: 10.6, telegraphMs: 660, recoverMs: 320 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 300, recoverMs: 320 },
      { kind: 'phantom_pincer', count: 2, speed: 11.8, telegraphMs: 420, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'glitch_turn_volley', count: 12, speed: 6.8, dualAxis: true, telegraphMs: 260, recoverMs: 240 },
      { kind: 'time_stop_barrage', count: 14, speed: 11.4, telegraphMs: 600, recoverMs: 240 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 260, recoverMs: 240 },
    ],
  },

  // 20. 深海遗迹 — 回旋鲨扑 + 深海引力漩涡 + 阿基米德潮汐螺旋 + 悬停鱼叉阵
  ocean: {
    biomeId: 'ocean',
    combatBadge: '深海漩涡 · 回旋鱼叉',
    movementMode: 'hover_weaver',
    hoverHeight: 54,
    tempoMult: 1.36,
    hpMult: 1.5,
    shieldCoreCount: 4,
    escortKind: 'acidPuffer',
    p1Cycle: [
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 1, telegraphMs: 380, recoverMs: 400 },
      { kind: 'gravity_vortex', telegraphMs: 540, recoverMs: 400 },
      { kind: 'vortex_spiral', count: 4, density: 14, speed: 2.2, telegraphMs: 340, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'spear_array', count: 9, speed: 10.2, dualAxis: true, telegraphMs: 360, recoverMs: 320 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 320, recoverMs: 320 },
      { kind: 'gravity_vortex', telegraphMs: 480, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'gravity_vortex', telegraphMs: 440, recoverMs: 260 },
      { kind: 'vortex_spiral', count: 6, density: 18, speed: 2.7, telegraphMs: 280, recoverMs: 260 },
      { kind: 'spear_array', count: 12, speed: 11.0, dualAxis: true, special: true, telegraphMs: 300, recoverMs: 260 },
    ],
  },

  // 21. 星穹深渊圣殿 — 星渊黑洞 + 8字星穹冲 + 悬停星辰剑阵 + 阿基米德星璇 + 灾厄炼狱幕
  astral: {
    biomeId: 'astral',
    combatBadge: '星渊黑洞 · 8字星剑',
    movementMode: 'blink_assassin',
    hoverHeight: 60,
    tempoMult: 1.4,
    hpMult: 1.54,
    shieldCoreCount: 4,
    escortKind: 'necroAcolyte',
    p1Cycle: [
      { kind: 'spear_array', count: 8, speed: 10.0, dualAxis: true, telegraphMs: 380, recoverMs: 380 },
      { kind: 'gravity_vortex', telegraphMs: 520, recoverMs: 380 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 360, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'vortex_spiral', count: 5, density: 16, speed: 2.4, telegraphMs: 320, recoverMs: 320 },
      { kind: 'curtain_wave', count: 2, density: 10, speed: 5.8, dualAxis: true, recoverMs: 320 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 320, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'gravity_vortex', telegraphMs: 440, recoverMs: 240 },
      { kind: 'spear_array', count: 12, speed: 11.2, dualAxis: true, special: true, telegraphMs: 300, recoverMs: 240 },
      { kind: 'vortex_spiral', count: 6, density: 18, speed: 2.8, telegraphMs: 260, recoverMs: 240 },
    ],
  },

  // 22. 幽灵古墓园 — 镜像骑士夹击 + 冥火封地 + 回旋血月扑 + 血莲花瓣
  graveyard: {
    biomeId: 'graveyard',
    combatBadge: '冥火封地 · 血月幻影',
    movementMode: 'blink_assassin',
    hoverHeight: 42,
    tempoMult: 1.38,
    hpMult: 1.5,
    shieldCoreCount: 4,
    escortKind: 'necroAcolyte',
    p1Cycle: [
      { kind: 'phantom_pincer', count: 2, speed: 10.4, telegraphMs: 480, recoverMs: 380 },
      { kind: 'floor_hazard_zone', zoneTheme: 'void', telegraphMs: 540, recoverMs: 380 },
      { kind: 'bloom_petals', count: 6, density: 6, speed: 5.0, telegraphMs: 340, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'chain_dash', dashStyle: 'boomerang_dive', count: 2, telegraphMs: 320, recoverMs: 320 },
      { kind: 'phantom_pincer', count: 2, speed: 11.8, telegraphMs: 420, recoverMs: 320 },
      { kind: 'minefield_burst', count: 9, speed: 7.8, special: true, telegraphMs: 300, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'floor_hazard_zone', zoneTheme: 'void', telegraphMs: 440, recoverMs: 240 },
      { kind: 'phantom_pincer', count: 2, speed: 12.6, telegraphMs: 380, recoverMs: 240 },
      { kind: 'bloom_petals', count: 8, density: 8, speed: 5.6, telegraphMs: 260, recoverMs: 240 },
    ],
  },

  // 23. 苍白圣殿 — 悬停白金圣枪阵 + U型光翼俯冲 + 镜像圣卫夹击 + 时停圣光笼
  palace: {
    biomeId: 'palace',
    combatBadge: '白金圣枪 · 时停光翼',
    movementMode: 'hover_weaver',
    hoverHeight: 64,
    tempoMult: 1.4,
    hpMult: 1.56,
    shieldCoreCount: 4,
    escortKind: 'mantisAssassin',
    p1Cycle: [
      { kind: 'spear_array', count: 8, speed: 10.2, special: true, telegraphMs: 380, recoverMs: 380 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 1, telegraphMs: 360, recoverMs: 380 },
      { kind: 'phantom_pincer', count: 2, speed: 10.8, telegraphMs: 460, recoverMs: 380 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 260 },
      { kind: 'time_stop_barrage', count: 12, speed: 10.8, telegraphMs: 660, recoverMs: 320 },
      { kind: 'chain_dash', dashStyle: 'swoop_arc', count: 2, telegraphMs: 300, recoverMs: 320 },
      { kind: 'spear_array', count: 11, speed: 10.8, dualAxis: true, special: true, telegraphMs: 320, recoverMs: 320 },
    ],
    p3DesperationCycle: [
      { kind: 'time_stop_barrage', count: 14, speed: 11.6, telegraphMs: 580, recoverMs: 240 },
      { kind: 'phantom_pincer', count: 2, speed: 12.4, telegraphMs: 380, recoverMs: 240 },
      { kind: 'spear_array', count: 13, speed: 11.6, dualAxis: true, special: true, telegraphMs: 280, recoverMs: 240 },
    ],
  },

  // 24. 隐藏·0与1代码矩阵 — 时停源码刀阵 + 90°直角代码 + 引力BUG黑洞 + Z字折斩 + 镜像架构师
  matrix: {
    biomeId: 'matrix',
    combatBadge: '时停源码 · BUG黑洞',
    movementMode: 'blink_assassin',
    hoverHeight: 62,
    tempoMult: 1.44,
    hpMult: 1.65,
    shieldCoreCount: 4,
    escortKind: 'cyberHacker',
    p1Cycle: [
      { kind: 'time_stop_barrage', count: 10, speed: 10.2, telegraphMs: 700, recoverMs: 360 },
      { kind: 'glitch_turn_volley', count: 9, speed: 6.2, dualAxis: true, telegraphMs: 320, recoverMs: 360 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 1, telegraphMs: 340, recoverMs: 360 },
    ],
    p2Cycle: [
      { kind: 'orbit_shield', count: 4, recoverMs: 240 },
      { kind: 'gravity_vortex', telegraphMs: 460, recoverMs: 300 },
      { kind: 'phantom_pincer', count: 2, speed: 12.0, telegraphMs: 400, recoverMs: 300 },
      { kind: 'time_stop_barrage', count: 13, speed: 11.0, telegraphMs: 620, recoverMs: 300 },
      { kind: 'chain_dash', dashStyle: 'figure8_ram', count: 1, telegraphMs: 300, recoverMs: 300 },
    ],
    p3DesperationCycle: [
      { kind: 'time_stop_barrage', count: 15, speed: 11.8, telegraphMs: 560, recoverMs: 220 },
      { kind: 'gravity_vortex', telegraphMs: 420, recoverMs: 220 },
      { kind: 'glitch_turn_volley', count: 13, speed: 7.0, dualAxis: true, telegraphMs: 260, recoverMs: 220 },
      { kind: 'chain_dash', dashStyle: 'zigzag_blitz', count: 2, telegraphMs: 260, recoverMs: 220 },
    ],
  },
  });

// Direct mapping from ALL 55 named biomeBoss.id strings -> their exact Biome AI Script
const BOSS_ID_TO_BIOME: Readonly<Record<string, BiomeBackdropStyle>> = Object.assign(
  Object.create(null),
  {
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
  // 24 matrix
  ultimate_bug_behemoth: 'matrix',
  pixel_architect: 'matrix',
  }
);

/** Resolves the exact handcrafted Calamity AI script for ANY of the 55 named bosses or 3 fallback variants. */
export function resolveBossAIScript(
  biomeBossId?: string,
  bossVariant?: BossVariant
): BiomeBossAIScript {
  if (biomeBossId && Object.prototype.hasOwnProperty.call(BOSS_ID_TO_BIOME, biomeBossId)) {
    const biome = BOSS_ID_TO_BIOME[biomeBossId];
    if (biome && Object.prototype.hasOwnProperty.call(BOSS_AI_CATALOG_24, biome)) {
      return BOSS_AI_CATALOG_24[biome];
    }
  }
  if (bossVariant === 'forestWolf') return BOSS_AI_CATALOG_24.forest;
  if (bossVariant === 'crystalQueen') return BOSS_AI_CATALOG_24.crystal;
  return BOSS_AI_CATALOG_24.astral;
}

const BOSS_PHASE_ROARS_24: Readonly<Record<BiomeBackdropStyle, readonly [string, string]>> = {
  forest: ['古藤狂啸 · 猎杀提速', '森灵怒放 · 荆棘终幕'],
  temple: ['烈日圣辉 · 石轮暴走', '神庙天罚 · 圣矛降世'],
  snow: ['霜风凛冽 · 冰雷封域', '极寒零度 · 暴雪吞天'],
  fungal: ['幽孢沸腾 · 引力漩涡', '菌皇觉醒 · 毒雾弥天'],
  swamp: ['腐沼翻涌 · 剧毒连环', '渊鳄狂噬 · 毒潮绝境'],
  candy: ['糖霜过载 · 礼花爆绽', '甜心暴走 · 糖果狂欢'],
  sakura: ['绯樱剑舞 · 瞬影绝杀', '落樱千刃 · 剑圣真境'],
  toybox: ['发条超频 · 魔方狂乱', '积木暴君 · 终极合体'],
  castle: ['暗影双刃 · 铁骑冲锋', '王座黑潮 · 绝影终章'],
  crystal: ['棱镜折射 · 晶阵觉醒', '晶翼崩裂 · 极光倾泻'],
  school: ['铃声急促 · 随堂加试', '期末暴走 · 全卷压顶'],
  office: ['咖啡超载 · 紧急加班', '死线降临 · 终极答辩'],
  prison: ['铁链崩断 · 重刑追猎', '狱兽暴走 · 绝命锁链'],
  pyramid: ['沙暴骤起 · 法老咒印', '黄金圣甲 · 烈沙蔽日'],
  steampunk: ['锅炉超压 · 齿轮全开', '蒸汽巨兽 · 极速冲撞'],
  library: ['禁书翻涌 · 符文风暴', '真知凝视 · 秘典终章'],
  volcano: ['熔核沸腾 · 炎狱狂袭', '黑龙咆哮 · 焚天灭地'],
  alien: ['星舰充能 · 曲率锁敌', '母舰歼灭 · 轨道齐射'],
  cyber: ['火墙击穿 · 超频入侵', '核心过载 · 霓虹终焉'],
  ocean: ['深海暗流 · 巨鲨猎杀', '渊王怒涛 · 狂澜吞海'],
  astral: ['星轨错位 · 虚空裂隙', '星穹终焉 · 群星陨落'],
  graveyard: ['血月高悬 · 亡灵苏醒', '猩红伯爵 · 永夜降临'],
  palace: ['苍白圣裁 · 剑阵齐发', '虚空君主 · 苍白终末'],
  matrix: ['堆栈溢出 · 异常扩散', '架构重构 · 致命崩坏'],
};

/** Returns a crisp, emoji-free signature Phase II / Phase III enrage roar for any Boss. */
export function getBossPhaseRoar(
  biomeBossId?: string,
  bossVariant?: BossVariant,
  phase: 2 | 3 = 2
): string {
  const script = resolveBossAIScript(biomeBossId, bossVariant);
  const pair = Object.prototype.hasOwnProperty.call(BOSS_PHASE_ROARS_24, script.biomeId)
    ? BOSS_PHASE_ROARS_24[script.biomeId]
    : undefined;
  if (!pair) return phase === 3 ? '灾厄全开 · 极限闪避' : '攻势提速 · 狂暴觉醒';
  return phase === 3 ? pair[1] : pair[0];
}
