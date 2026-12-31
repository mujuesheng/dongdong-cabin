import { rect, bevelRect, hash2d } from './pixelRenderer';
import { drawModularBoss } from './modularHdSprites';
import { drawHdInstanceBackdrop, isHdSceneReady, type HdSceneId } from './hdSceneBackdrop';

const DUNGEON_BIOME_HD_IDS: Record<BiomeBackdropStyle, HdSceneId> = {
  forest: 'inst_dungeon_forest',
  temple: 'inst_dungeon_temple',
  snow: 'inst_dungeon_snow',
  fungal: 'inst_dungeon_fungal',
  swamp: 'inst_dungeon_swamp',
  candy: 'inst_dungeon_candy',
  sakura: 'inst_dungeon_sakura',
  toybox: 'inst_dungeon_toybox',
  castle: 'inst_dungeon_castle',
  crystal: 'inst_dungeon_crystal',
  school: 'inst_dungeon_school',
  office: 'inst_dungeon_office',
  prison: 'inst_dungeon_prison',
  pyramid: 'inst_dungeon_pyramid',
  steampunk: 'inst_dungeon_steampunk',
  library: 'inst_dungeon_library',
  volcano: 'inst_dungeon_volcano',
  alien: 'inst_dungeon_alien',
  cyber: 'inst_dungeon_cyber',
  ocean: 'inst_dungeon_ocean',
  astral: 'inst_dungeon_astral',
  graveyard: 'inst_dungeon_graveyard',
  palace: 'inst_dungeon_palace',
  matrix: 'inst_dungeon_matrix',
};

export function hasHdBiomeBackdrop(style: BiomeBackdropStyle): boolean {
  return isHdSceneReady(DUNGEON_BIOME_HD_IDS[style]);
}

// ============================================================================
// 1. Core Types & Interfaces
// ============================================================================
export type DungeonStage = 1 | 2 | 3;
export type BiomeId = string;

export type BiomeBackdropStyle =
  | 'forest'
  | 'temple'
  | 'snow'
  | 'fungal'
  | 'swamp'
  | 'candy'
  | 'sakura'
  | 'toybox'
  | 'castle'
  | 'crystal'
  | 'school'
  | 'office'
  | 'prison'
  | 'pyramid'
  | 'steampunk'
  | 'library'
  | 'volcano'
  | 'alien'
  | 'cyber'
  | 'ocean'
  | 'astral'
  | 'graveyard'
  | 'palace'
  | 'matrix';

export type BossVisualArchetype =
  | 'rabbit'     // 彩蛋兔王 / 法老猫
  | 'treant'     // 狂暴古树精 / 剧毒菌王
  | 'golem'      // 远古石巨人 / 奶油蛋糕魔像 / 蒸汽机车
  | 'priest'     // 太阳大祭司 / 班主任 / 总监 / 百科全书
  | 'beast'      // 森林狼王 / 暴雪雪人王 / 炎魔皇 / 深渊铁鲨
  | 'queen'      // 晶翼女皇 / 绯樱九尾巫女 / 幽光孢子后
  | 'ufo'        // 巨像祖兰母舰 / 外星领主 / 霓虹主脑
  | 'overlord';  // 终焉深渊守望者 / 苍白圣君 / 终极BUG巨兽

export interface BiomeBossDef {
  id: string;
  name: string;
  subtitle: string;
  archetype: BossVisualArchetype;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  projectileColor: string;
  hpBonus?: number;
}

export interface BiomePalette {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  farCol: string;
  farHi: string;
  midCol: string;
  midAccent: string;
  rock: string;
  rockDark: string;
  rockTop: string;
  rockTrim: string;
  sporeA: string;
  sporeB: string;
  beamRgba: string;
}

export interface BiomeDef {
  id: string;
  stage: DungeonStage;
  name: string;
  enName: string;
  emoji: string;
  isSecret?: boolean;
  backdropStyle: BiomeBackdropStyle;
  /** Maps cleanly onto legacy RoomTheme for prop/enemy flavoring */
  legacyTheme: 'forestRuins' | 'crystal' | 'fungal' | 'pathOfPain' | 'starSanctum';
  palette: BiomePalette;
  roomNamePrefix: string;
  combatRoomNames: string[];
  bossPool: BiomeBossDef[];
}

// ============================================================================
// 2. Complete 24-Biome Catalog (8 Biomes × 3 Stages, 55 Named Bosses!)
// ============================================================================
export const DUNGEON_BIOMES: BiomeDef[] = [
  // --------------------------------------------------------------------------
  // STAGE 1 (8 Biomes: 7 Standard + 1 Secret)
  // --------------------------------------------------------------------------
  {
    id: 'forest',
    stage: 1,
    name: '绒森古林',
    enName: 'Fluffwood Glade',
    emoji: '◆',
    backdropStyle: 'forest',
    legacyTheme: 'forestRuins',
    palette: {
      skyTop: '#071b18',
      skyMid: '#0f332c',
      skyBot: '#1d4d3e',
      farCol: '#0d2b24',
      farHi: '#1c5443',
      midCol: '#133a2d',
      midAccent: '#34d399',
      rock: '#324844',
      rockDark: '#1b2b29',
      rockTop: '#2e8b57',
      rockTrim: '#6ee7b7',
      sporeA: '#a7f3d0',
      sporeB: '#fde68a',
      beamRgba: 'rgba(134, 239, 172, 0.09)',
    },
    roomNamePrefix: '绒森',
    combatRoomNames: ['古藤猎场', '苔藓石环', '翡翠树冠道', '林间试炼台'],
    bossPool: [
      {
        id: 'easter_rabbit_king',
        name: '彩蛋兔王',
        subtitle: '绒森庆典暴君 · 彩蛋轰炸',
        archetype: 'rabbit',
        primaryColor: '#f8fafc',
        secondaryColor: '#f472b6',
        accentColor: '#facc15',
        projectileColor: '#fb7185',
        hpBonus: 10,
      },
      {
        id: 'furious_treant',
        name: '狂暴古树精',
        subtitle: '千年圣木化身 · 荆棘重击',
        archetype: 'treant',
        primaryColor: '#5c3a21',
        secondaryColor: '#15803d',
        accentColor: '#a3e635',
        projectileColor: '#4ade80',
        hpBonus: 25,
      },
      {
        id: 'forest_wolf_king',
        name: '森林狼王',
        subtitle: '翡翠群狼之主 · 古藤战斧',
        archetype: 'beast',
        primaryColor: '#166534',
        secondaryColor: '#14532d',
        accentColor: '#4ade80',
        projectileColor: '#34d399',
        hpBonus: 20,
      },
    ],
  },
  {
    id: 'temple',
    stage: 1,
    name: '遗忘古寺',
    enName: 'Forgotten Sun Temple',
    emoji: '◆',
    backdropStyle: 'temple',
    legacyTheme: 'forestRuins',
    palette: {
      skyTop: '#1d140c',
      skyMid: '#3a2614',
      skyBot: '#5c3c1e',
      farCol: '#2e1d10',
      farHi: '#6b4724',
      midCol: '#422a16',
      midAccent: '#f59e0b',
      rock: '#6c5338',
      rockDark: '#3f2e1d',
      rockTop: '#a17a45',
      rockTrim: '#fcd34d',
      sporeA: '#fde68a',
      sporeB: '#fb923c',
      beamRgba: 'rgba(251, 191, 36, 0.11)',
    },
    roomNamePrefix: '古寺',
    combatRoomNames: ['曜日石阶', '碑林回廊', '祭坛前殿', '遗忘圣柱厅'],
    bossPool: [
      {
        id: 'ancient_stone_golem',
        name: '远古石巨人',
        subtitle: '铭文守卫巨像 · 震地巨拳',
        archetype: 'golem',
        primaryColor: '#78716c',
        secondaryColor: '#44403c',
        accentColor: '#f59e0b',
        projectileColor: '#fbbf24',
        hpBonus: 30,
      },
      {
        id: 'sun_high_priest',
        name: '太阳大祭司',
        subtitle: '炽日神谕使 · 烈阳星环',
        archetype: 'priest',
        primaryColor: '#b45309',
        secondaryColor: '#78350f',
        accentColor: '#fde047',
        projectileColor: '#f97316',
        hpBonus: 15,
      },
    ],
  },
  {
    id: 'snowfield',
    stage: 1,
    name: '极地雪原',
    enName: 'Frostbite Tundra',
    emoji: '◆',
    backdropStyle: 'snow',
    legacyTheme: 'crystal',
    palette: {
      skyTop: '#07152a',
      skyMid: '#0f2d4f',
      skyBot: '#214e78',
      farCol: '#16385c',
      farHi: '#60a5fa',
      midCol: '#1e4b73',
      midAccent: '#67e8f9',
      rock: '#476b8c',
      rockDark: '#263e54',
      rockTop: '#e0f2fe',
      rockTrim: '#38bdf8',
      sporeA: '#ffffff',
      sporeB: '#a5f3fc',
      beamRgba: 'rgba(103, 232, 249, 0.10)',
    },
    roomNamePrefix: '雪原',
    combatRoomNames: ['冰崖风口', '极光冰桥', '霜狼巢穴', '寒晶冰窟'],
    bossPool: [
      {
        id: 'blizzard_yeti_king',
        name: '暴雪雪人王',
        subtitle: '冻土巨兽之王 · 冰雹怒吼',
        archetype: 'beast',
        primaryColor: '#e2e8f0',
        secondaryColor: '#64748b',
        accentColor: '#38bdf8',
        projectileColor: '#7dd3fc',
        hpBonus: 25,
      },
      {
        id: 'frost_tail_fox_general',
        name: '霜尾雪狐大将',
        subtitle: '极地银狐统帅 · 霜刃冰雨',
        archetype: 'queen',
        primaryColor: '#bae6fd',
        secondaryColor: '#0369a1',
        accentColor: '#f0f9ff',
        projectileColor: '#38bdf8',
        hpBonus: 15,
      },
      {
        id: 'glacier_sentinel_golem',
        name: '冰晶哨兵巨像',
        subtitle: '永冻核能傀儡 · 极寒激光',
        archetype: 'golem',
        primaryColor: '#0284c7',
        secondaryColor: '#0c4a6e',
        accentColor: '#a5f3fc',
        projectileColor: '#67e8f9',
        hpBonus: 20,
      },
    ],
  },
  {
    id: 'mushroom',
    stage: 1,
    name: '荧光菌林',
    enName: 'Luminous Mycelium',
    emoji: '◆',
    backdropStyle: 'fungal',
    legacyTheme: 'fungal',
    palette: {
      skyTop: '#081822',
      skyMid: '#0f2c3a',
      skyBot: '#16424a',
      farCol: '#0d2630',
      farHi: '#2dd4bf',
      midCol: '#133540',
      midAccent: '#a855f7',
      rock: '#2b4752',
      rockDark: '#172830',
      rockTop: '#14b8a6',
      rockTrim: '#5eead4',
      sporeA: '#5eead4',
      sporeB: '#e879f9',
      beamRgba: 'rgba(45, 212, 191, 0.09)',
    },
    roomNamePrefix: '菌林',
    combatRoomNames: ['伞盖步道', '孢子回谷', '微光菌床', '幻彩菌丛'],
    bossPool: [
      {
        id: 'toxic_mega_shroom',
        name: '剧毒巨菌王',
        subtitle: '深窟菌毯主宰 · 毒雾弹幕',
        archetype: 'treant',
        primaryColor: '#7e22ce',
        secondaryColor: '#0f766e',
        accentColor: '#2dd4bf',
        projectileColor: '#c084fc',
        hpBonus: 20,
      },
      {
        id: 'glowing_spore_queen',
        name: '幽光孢子后',
        subtitle: '荧光飞蛾女皇 · 幻光蝶阵',
        archetype: 'queen',
        primaryColor: '#14b8a6',
        secondaryColor: '#581c87',
        accentColor: '#f0abfc',
        projectileColor: '#2dd4bf',
        hpBonus: 15,
      },
    ],
  },
  {
    id: 'swamp',
    stage: 1,
    name: '迷雾毒沼',
    enName: 'Miasma Mire',
    emoji: '◆',
    backdropStyle: 'swamp',
    legacyTheme: 'fungal',
    palette: {
      skyTop: '#0c1610',
      skyMid: '#182b1d',
      skyBot: '#243d26',
      farCol: '#142419',
      farHi: '#4d7c0f',
      midCol: '#1e3322',
      midAccent: '#84cc16',
      rock: '#3a4a35',
      rockDark: '#1f291c',
      rockTop: '#65a30d',
      rockTrim: '#bef264',
      sporeA: '#bef264',
      sporeB: '#86efac',
      beamRgba: 'rgba(132, 204, 22, 0.08)',
    },
    roomNamePrefix: '毒沼',
    combatRoomNames: ['腐木栈道', '泥泡险滩', '毒藤泥洼', '迷雾沼心'],
    bossPool: [
      {
        id: 'swamp_giant_frog_king',
        name: '沼泽巨蛙王',
        subtitle: '毒液池塘霸主 · 飞舌毒爆',
        archetype: 'beast',
        primaryColor: '#4d7c0f',
        secondaryColor: '#365314',
        accentColor: '#bef264',
        projectileColor: '#a3e635',
        hpBonus: 20,
      },
      {
        id: 'croc_armor_commander',
        name: '鳄甲统领',
        subtitle: '沼泽铁鳞猎手 · 裂地尾斩',
        archetype: 'beast',
        primaryColor: '#166534',
        secondaryColor: '#3f6212',
        accentColor: '#facc15',
        projectileColor: '#84cc16',
        hpBonus: 25,
      },
    ],
  },
  {
    id: 'candy',
    stage: 1,
    name: '甜心糖果镇',
    enName: 'Sugarplum Town',
    emoji: '◆',
    backdropStyle: 'candy',
    legacyTheme: 'crystal',
    palette: {
      skyTop: '#2e1038',
      skyMid: '#581c5c',
      skyBot: '#863078',
      farCol: '#4a1b54',
      farHi: '#f472b6',
      midCol: '#6b2768',
      midAccent: '#67e8f9',
      rock: '#9d4edd',
      rockDark: '#5a189a',
      rockTop: '#f9a8d4',
      rockTrim: '#fef08a',
      sporeA: '#fbcfe8',
      sporeB: '#fef08a',
      beamRgba: 'rgba(249, 168, 212, 0.11)',
    },
    roomNamePrefix: '糖果',
    combatRoomNames: ['拐杖糖大道', '棉花糖广场', '夹心饼干桥', '焦糖甜点屋'],
    bossPool: [
      {
        id: 'cream_cake_golem',
        name: '奶油蛋糕魔像',
        subtitle: '草莓糖霜巨怪 · 奶油重压',
        archetype: 'golem',
        primaryColor: '#fff1f2',
        secondaryColor: '#fb7185',
        accentColor: '#fde047',
        projectileColor: '#f472b6',
        hpBonus: 25,
      },
      {
        id: 'gummy_bear_overlord',
        name: '软糖熊霸主',
        subtitle: '弹力糖果暴君 · 彩虹冲击',
        archetype: 'beast',
        primaryColor: '#f43f5e',
        secondaryColor: '#ec4899',
        accentColor: '#67e8f9',
        projectileColor: '#fbbf24',
        hpBonus: 18,
      },
    ],
  },
  {
    id: 'sakura',
    stage: 1,
    name: '樱花狐社',
    enName: 'Sakura Kitsune Shrine',
    emoji: '◆',
    backdropStyle: 'sakura',
    legacyTheme: 'forestRuins',
    palette: {
      skyTop: '#1f1024',
      skyMid: '#3d1c3d',
      skyBot: '#692c54',
      farCol: '#2f1633',
      farHi: '#f9a8d4',
      midCol: '#4a1f45',
      midAccent: '#ef4444',
      rock: '#52344c',
      rockDark: '#2e1a2b',
      rockTop: '#f472b6',
      rockTrim: '#fbcfe8',
      sporeA: '#fbcfe8',
      sporeB: '#fda4af',
      beamRgba: 'rgba(244, 114, 182, 0.10)',
    },
    roomNamePrefix: '樱社',
    combatRoomNames: ['千本鸟居道', '落樱参拜庭', '风铃长廊', '狐火神乐台'],
    bossPool: [
      {
        id: 'crimson_sakura_kitsune',
        name: '绯樱九尾巫女',
        subtitle: '狐社灵巫 · 樱吹雪狐火',
        archetype: 'queen',
        primaryColor: '#f43f5e',
        secondaryColor: '#fff1f2',
        accentColor: '#facc15',
        projectileColor: '#fb7185',
        hpBonus: 20,
      },
      {
        id: 'windchime_blade_saint',
        name: '风铃剑圣',
        subtitle: '落樱流宗师 · 绯樱居合斩',
        archetype: 'overlord',
        primaryColor: '#be123c',
        secondaryColor: '#f8fafc',
        accentColor: '#f9a8d4',
        projectileColor: '#f472b6',
        hpBonus: 22,
      },
    ],
  },
  {
    id: 'secret_toybox',
    stage: 1,
    name: '隐藏·像素积木屋',
    enName: 'Secret: Pixel Toybox',
    emoji: '◆',
    isSecret: true,
    backdropStyle: 'toybox',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#172554',
      skyMid: '#1e3a8a',
      skyBot: '#2563eb',
      farCol: '#1d4ed8',
      farHi: '#facc15',
      midCol: '#1e40af',
      midAccent: '#ef4444',
      rock: '#eab308',
      rockDark: '#a16207',
      rockTop: '#ef4444',
      rockTrim: '#22c55e',
      sporeA: '#fde047',
      sporeB: '#38bdf8',
      beamRgba: 'rgba(250, 204, 21, 0.11)',
    },
    roomNamePrefix: '积木屋',
    combatRoomNames: ['彩砖城堡塔', '骰子跳跳台', '发条玩具廊', '秘密彩蛋盒'],
    bossPool: [
      {
        id: 'giant_teddy_mech',
        name: '巨型泰迪机甲',
        subtitle: '发条毛绒重装 · 纽扣导弹',
        archetype: 'golem',
        primaryColor: '#b45309',
        secondaryColor: '#ef4444',
        accentColor: '#facc15',
        projectileColor: '#38bdf8',
        hpBonus: 30,
      },
      {
        id: 'dice_magician',
        name: '骰子魔术师',
        subtitle: '概率戏法大师 · 六面幻弹',
        archetype: 'priest',
        primaryColor: '#f8fafc',
        secondaryColor: '#7c3aed',
        accentColor: '#ef4444',
        projectileColor: '#facc15',
        hpBonus: 22,
      },
    ],
  },

  // --------------------------------------------------------------------------
  // STAGE 2 (8 Biomes: 7 Standard + 1 Secret)
  // --------------------------------------------------------------------------
  {
    id: 'castle',
    stage: 2,
    name: '暗影骑士堡',
    enName: 'Shadowknight Citadel',
    emoji: '◆',
    backdropStyle: 'castle',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#0d0c18',
      skyMid: '#1c1930',
      skyBot: '#2e2747',
      farCol: '#18152b',
      farHi: '#4f4678',
      midCol: '#24203b',
      midAccent: '#e11d48',
      rock: '#475569',
      rockDark: '#1e293b',
      rockTop: '#94a3b8',
      rockTrim: '#f43f5e',
      sporeA: '#fda4af',
      sporeB: '#cbd5e1',
      beamRgba: 'rgba(225, 29, 72, 0.08)',
    },
    roomNamePrefix: '骑士堡',
    combatRoomNames: ['赤旗箭廊', '铠甲陈列厅', '暗影吊桥', '骑士誓约殿'],
    bossPool: [
      {
        id: 'grand_knight_captain',
        name: '大骑士长',
        subtitle: '暗影团长 · 十字裂空斩',
        archetype: 'overlord',
        primaryColor: '#475569',
        secondaryColor: '#9f1239',
        accentColor: '#facc15',
        projectileColor: '#f43f5e',
        hpBonus: 35,
      },
      {
        id: 'dark_twinblade_wolf',
        name: '暗黑双刃狼卫',
        subtitle: '御前狂狼骑士 · 幽影旋刃',
        archetype: 'beast',
        primaryColor: '#1e293b',
        secondaryColor: '#be123c',
        accentColor: '#e2e8f0',
        projectileColor: '#fb7185',
        hpBonus: 30,
      },
      {
        id: 'phantom_throne_lord',
        name: '幽灵王座领主',
        subtitle: '古堡幽魂之王 · 苍焰箭雨',
        archetype: 'priest',
        primaryColor: '#312e81',
        secondaryColor: '#0f172a',
        accentColor: '#38bdf8',
        projectileColor: '#818cf8',
        hpBonus: 28,
      },
    ],
  },
  {
    id: 'crystal',
    stage: 2,
    name: '紫晶矿窟',
    enName: 'Amethyst Crystal Cavern',
    emoji: '◆',
    backdropStyle: 'crystal',
    legacyTheme: 'crystal',
    palette: {
      skyTop: '#16092b',
      skyMid: '#2b1252',
      skyBot: '#471e7a',
      farCol: '#240f42',
      farHi: '#c084fc',
      midCol: '#36175e',
      midAccent: '#f472b6',
      rock: '#583780',
      rockDark: '#2c1847',
      rockTop: '#c084fc',
      rockTrim: '#38bdf8',
      sporeA: '#f0abfc',
      sporeB: '#67e8f9',
      beamRgba: 'rgba(192, 132, 252, 0.11)',
    },
    roomNamePrefix: '紫晶',
    combatRoomNames: ['棱镜矿脉', '晶簇悬崖', '折射光廊', '璀璨矿心'],
    bossPool: [
      {
        id: 'crystal_giant_crab',
        name: '水晶巨蟹王',
        subtitle: '矿脉甲壳霸主 · 晶刺连射',
        archetype: 'golem',
        primaryColor: '#9333ea',
        secondaryColor: '#38bdf8',
        accentColor: '#f0abfc',
        projectileColor: '#67e8f9',
        hpBonus: 35,
      },
      {
        id: 'crystal_wing_queen',
        name: '晶翼女皇',
        subtitle: '棱镜织梦圣母 · 虹光散射',
        archetype: 'queen',
        primaryColor: '#ec4899',
        secondaryColor: '#6b21a8',
        accentColor: '#38bdf8',
        projectileColor: '#f472b6',
        hpBonus: 30,
      },
    ],
  },
  {
    id: 'school',
    stage: 2,
    name: '奇幻学院·晚自习',
    enName: 'Arcane Academy: Night Study',
    emoji: '◆',
    backdropStyle: 'school',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#141a2b',
      skyMid: '#222d47',
      skyBot: '#334263',
      farCol: '#1c253b',
      farHi: '#64748b',
      midCol: '#26344a',
      midAccent: '#22c55e',
      rock: '#785a3c',
      rockDark: '#473320',
      rockTop: '#a87e51',
      rockTrim: '#fde047',
      sporeA: '#ffffff',
      sporeB: '#fef08a',
      beamRgba: 'rgba(254, 240, 138, 0.09)',
    },
    roomNamePrefix: '晚自习',
    combatRoomNames: ['高三冲刺教室', '走廊储物柜区', '黑板粉笔台', '教导主任室'],
    bossPool: [
      {
        id: 'chalk_storm_homeroom',
        name: '粉笔风暴班主任',
        subtitle: '后窗凝视者 · 精准粉笔弹',
        archetype: 'priest',
        primaryColor: '#1e3a8a',
        secondaryColor: '#f8fafc',
        accentColor: '#fde047',
        projectileColor: '#ffffff',
        hpBonus: 32,
      },
      {
        id: 'bell_mage_principal',
        name: '铃声魔导校长',
        subtitle: '拖堂时间法师 · 钟声冲击波',
        archetype: 'priest',
        primaryColor: '#581c87',
        secondaryColor: '#eab308',
        accentColor: '#38bdf8',
        projectileColor: '#facc15',
        hpBonus: 35,
      },
      {
        id: 'final_exam_golem',
        name: '期末试卷魔像',
        subtitle: '五年模拟集合体 · 红叉轰炸',
        archetype: 'golem',
        primaryColor: '#f1f5f9',
        secondaryColor: '#dc2626',
        accentColor: '#2563eb',
        projectileColor: '#ef4444',
        hpBonus: 30,
      },
    ],
  },
  {
    id: 'office',
    stage: 2,
    name: '深夜写字楼·996大厦',
    enName: 'Midnight 996 Tower',
    emoji: '◆',
    backdropStyle: 'office',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#090f1a',
      skyMid: '#111d30',
      skyBot: '#1c2f4a',
      farCol: '#0f1829',
      farHi: '#38bdf8',
      midCol: '#1c2a3e',
      midAccent: '#22d3ee',
      rock: '#475569',
      rockDark: '#1e293b',
      rockTop: '#64748b',
      rockTrim: '#38bdf8',
      sporeA: '#fef08a',
      sporeB: '#67e8f9',
      beamRgba: 'rgba(186, 230, 253, 0.08)',
    },
    roomNamePrefix: '996大厦',
    combatRoomNames: ['格子间迷宫', '茶水间咖啡站', '深夜会议室', '加班打卡层'],
    bossPool: [
      {
        id: 'caffeine_berserk_director',
        name: '咖啡因狂暴总监',
        subtitle: '美式浓缩驱动 · 需求连环轰炸',
        archetype: 'priest',
        primaryColor: '#334155',
        secondaryColor: '#78350f',
        accentColor: '#38bdf8',
        projectileColor: '#fbbf24',
        hpBonus: 34,
      },
      {
        id: 'ppt_dragon_manager',
        name: 'PPT巨龙经理',
        subtitle: '赋能闭环大妖 · 饼图光束炮',
        archetype: 'beast',
        primaryColor: '#1d4ed8',
        secondaryColor: '#0f172a',
        accentColor: '#f97316',
        projectileColor: '#38bdf8',
        hpBonus: 38,
      },
      {
        id: 'jammed_printer_mech',
        name: '暴走打印机机甲',
        subtitle: '卡纸怒火化身 · 激光墨粉弹',
        archetype: 'golem',
        primaryColor: '#cbd5e1',
        secondaryColor: '#334155',
        accentColor: '#ef4444',
        projectileColor: '#22d3ee',
        hpBonus: 32,
      },
    ],
  },
  {
    id: 'prison',
    stage: 2,
    name: '囚徒牢房',
    enName: 'Ironchain Dungeon',
    emoji: '◆',
    backdropStyle: 'prison',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#0b0e12',
      skyMid: '#181e26',
      skyBot: '#27303b',
      farCol: '#141920',
      farHi: '#475569',
      midCol: '#212933',
      midAccent: '#f97316',
      rock: '#3f4752',
      rockDark: '#1c2128',
      rockTop: '#64748b',
      rockTrim: '#fb923c',
      sporeA: '#94a3b8',
      sporeB: '#fdba74',
      beamRgba: 'rgba(148, 163, 184, 0.08)',
    },
    roomNamePrefix: '牢房',
    combatRoomNames: ['铁栏重监区', '锁链审讯廊', '幽暗地窖', '典狱长通道'],
    bossPool: [
      {
        id: 'prison_warden_beast',
        name: '牢狱看守巨兽',
        subtitle: '重甲典狱魔狼 · 裂铁战斧',
        archetype: 'beast',
        primaryColor: '#334155',
        secondaryColor: '#7f1d1d',
        accentColor: '#f97316',
        projectileColor: '#fb923c',
        hpBonus: 38,
      },
      {
        id: 'iron_chain_executioner',
        name: '铁链刽子手',
        subtitle: '漆黑锁链行刑官 · 钩锁旋风',
        archetype: 'overlord',
        primaryColor: '#1e293b',
        secondaryColor: '#475569',
        accentColor: '#ef4444',
        projectileColor: '#cbd5e1',
        hpBonus: 34,
      },
    ],
  },
  {
    id: 'pyramid',
    stage: 2,
    name: '黄金金字塔',
    enName: 'Golden Sand Pyramid',
    emoji: '◆',
    backdropStyle: 'pyramid',
    legacyTheme: 'forestRuins',
    palette: {
      skyTop: '#241407',
      skyMid: '#4f2b0d',
      skyBot: '#854d0e',
      farCol: '#3d220a',
      farHi: '#eab308',
      midCol: '#59330f',
      midAccent: '#facc15',
      rock: '#a16207',
      rockDark: '#59330a',
      rockTop: '#eab308',
      rockTrim: '#fef08a',
      sporeA: '#fef08a',
      sporeB: '#fbbf24',
      beamRgba: 'rgba(250, 204, 21, 0.12)',
    },
    roomNamePrefix: '金字塔',
    combatRoomNames: ['圣甲虫石室', '法老密道', '流沙宝库', '太阳王陵厅'],
    bossPool: [
      {
        id: 'sandstorm_pharaoh_cat',
        name: '沙暴法老猫',
        subtitle: '尼罗黄金猫神 · 圣光诅咒',
        archetype: 'rabbit',
        primaryColor: '#facc15',
        secondaryColor: '#1d4ed8',
        accentColor: '#22d3ee',
        projectileColor: '#fde047',
        hpBonus: 32,
      },
      {
        id: 'scarab_colossus',
        name: '圣甲虫巨像',
        subtitle: '太阳甲壳神像 · 烈日滚球',
        archetype: 'golem',
        primaryColor: '#ca8a04',
        secondaryColor: '#0e7490',
        accentColor: '#fef08a',
        projectileColor: '#f59e0b',
        hpBonus: 38,
      },
    ],
  },
  {
    id: 'steampunk',
    stage: 2,
    name: '蒸汽齿轮工坊',
    enName: 'Clockwork Steamworks',
    emoji: '◆',
    backdropStyle: 'steampunk',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#17100c',
      skyMid: '#2e1f16',
      skyBot: '#4a3121',
      farCol: '#241710',
      farHi: '#b45309',
      midCol: '#3b2619',
      midAccent: '#f59e0b',
      rock: '#6b4c35',
      rockDark: '#382518',
      rockTop: '#d97706',
      rockTrim: '#fcd34d',
      sporeA: '#e2e8f0',
      sporeB: '#fbbf24',
      beamRgba: 'rgba(245, 158, 11, 0.10)',
    },
    roomNamePrefix: '齿轮工坊',
    combatRoomNames: ['黄铜锅炉房', '高压活塞廊', '发条传动桥', '总控机车台'],
    bossPool: [
      {
        id: 'steam_locomotive_colossus',
        name: '蒸汽机车巨像',
        subtitle: '钢铁轰鸣列车 · 高压蒸汽炮',
        archetype: 'golem',
        primaryColor: '#92400e',
        secondaryColor: '#334155',
        accentColor: '#fbbf24',
        projectileColor: '#f97316',
        hpBonus: 42,
      },
      {
        id: 'clockwork_inventor',
        name: '齿轮发明家',
        subtitle: '发条疯狂技师 · 飞锯齿轮阵',
        archetype: 'priest',
        primaryColor: '#b45309',
        secondaryColor: '#1e293b',
        accentColor: '#38bdf8',
        projectileColor: '#facc15',
        hpBonus: 30,
      },
    ],
  },
  {
    id: 'secret_library',
    stage: 2,
    name: '隐藏·东东无限书库',
    enName: 'Secret: Infinite Library',
    emoji: '◆',
    isSecret: true,
    backdropStyle: 'library',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#140f1f',
      skyMid: '#261a3b',
      skyBot: '#3d2859',
      farCol: '#1f1530',
      farHi: '#a78bfa',
      midCol: '#302047',
      midAccent: '#facc15',
      rock: '#5b3a29',
      rockDark: '#321e14',
      rockTop: '#b45309',
      rockTrim: '#fde047',
      sporeA: '#fef08a',
      sporeB: '#c4b5fd',
      beamRgba: 'rgba(250, 204, 21, 0.11)',
    },
    roomNamePrefix: '无限书库',
    combatRoomNames: ['悬浮典籍层', '星图阅览厅', '禁书回旋梯', '东东秘藏阁'],
    bossPool: [
      {
        id: 'living_encyclopedia',
        name: '活体百科全书',
        subtitle: '全知魔导巨典 · 符文书页风暴',
        archetype: 'priest',
        primaryColor: '#6d28d9',
        secondaryColor: '#fef3c7',
        accentColor: '#facc15',
        projectileColor: '#a78bfa',
        hpBonus: 36,
      },
      {
        id: 'knowledge_guardian_owl',
        name: '知识守护鸮',
        subtitle: '千年星图书馆长 · 羽毛星弹',
        archetype: 'queen',
        primaryColor: '#4c1d95',
        secondaryColor: '#d97706',
        accentColor: '#fef08a',
        projectileColor: '#38bdf8',
        hpBonus: 34,
      },
    ],
  },

  // --------------------------------------------------------------------------
  // STAGE 3 (8 Biomes: 7 Standard + 1 Secret)
  // --------------------------------------------------------------------------
  {
    id: 'volcano',
    stage: 3,
    name: '熔岩地狱',
    enName: 'Magma Inferno',
    emoji: '◆',
    backdropStyle: 'volcano',
    legacyTheme: 'pathOfPain',
    palette: {
      skyTop: '#1c0505',
      skyMid: '#3d0c09',
      skyBot: '#6b180e',
      farCol: '#2b0907',
      farHi: '#ef4444',
      midCol: '#3f110c',
      midAccent: '#f97316',
      rock: '#452320',
      rockDark: '#24100f',
      rockTop: '#dc2626',
      rockTrim: '#fbbf24',
      sporeA: '#fb923c',
      sporeB: '#fef08a',
      beamRgba: 'rgba(249, 115, 22, 0.11)',
    },
    roomNamePrefix: '熔岩',
    combatRoomNames: ['黑曜石火桥', '岩浆瀑流窟', '焦焰炼狱场', '火山魔心殿'],
    bossPool: [
      {
        id: 'magma_balrog_emperor',
        name: '熔岩炎魔皇',
        subtitle: '地核烈焰暴君 · 业火巨斧',
        archetype: 'beast',
        primaryColor: '#b91c1c',
        secondaryColor: '#1c1917',
        accentColor: '#facc15',
        projectileColor: '#f97316',
        hpBonus: 55,
      },
      {
        id: 'volcanic_black_dragon',
        name: '火山黑龙王',
        subtitle: '焦土焚天古龙 · 龙息火雨',
        archetype: 'overlord',
        primaryColor: '#292524',
        secondaryColor: '#dc2626',
        accentColor: '#fb923c',
        projectileColor: '#ef4444',
        hpBonus: 60,
      },
      {
        id: 'molten_forge_colossus',
        name: '熔核锻造魔像',
        subtitle: '黑曜熔炉巨人 · 熔岩冲击',
        archetype: 'golem',
        primaryColor: '#44403c',
        secondaryColor: '#ea580c',
        accentColor: '#fde047',
        projectileColor: '#fb923c',
        hpBonus: 58,
      },
    ],
  },
  {
    id: 'alien',
    stage: 3,
    name: '外星母舰空间站',
    enName: 'Varkolyn Mothership',
    emoji: '◆',
    backdropStyle: 'alien',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#041214',
      skyMid: '#0a2429',
      skyBot: '#123940',
      farCol: '#091f24',
      farHi: '#10b981',
      midCol: '#133138',
      midAccent: '#34d399',
      rock: '#2b454d',
      rockDark: '#16252b',
      rockTop: '#10b981',
      rockTrim: '#6ee7b7',
      sporeA: '#34d399',
      sporeB: '#a7f3d0',
      beamRgba: 'rgba(16, 185, 129, 0.10)',
    },
    roomNamePrefix: '母舰',
    combatRoomNames: ['生态培养舱', '曲率引擎廊', '星际观测台', '主控舰桥'],
    bossPool: [
      {
        id: 'varkolyn_star_lord',
        name: '瓦克恩星际领主',
        subtitle: '星际毒能主宰 · 等离子扫射',
        archetype: 'ufo',
        primaryColor: '#059669',
        secondaryColor: '#1e293b',
        accentColor: '#a855f7',
        projectileColor: '#34d399',
        hpBonus: 55,
      },
      {
        id: 'zulan_colossus_mothership',
        name: '巨像祖兰母舰',
        subtitle: '终极浮游武装 · 激光蜂群阵',
        archetype: 'ufo',
        primaryColor: '#64748b',
        secondaryColor: '#0f172a',
        accentColor: '#f43f5e',
        projectileColor: '#38bdf8',
        hpBonus: 65,
      },
    ],
  },
  {
    id: 'cyber',
    stage: 3,
    name: '赛博霓虹都市',
    enName: 'Cyber Neon Megacity',
    emoji: '◆',
    backdropStyle: 'cyber',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#08051a',
      skyMid: '#150b33',
      skyBot: '#291152',
      farCol: '#120a2b',
      farHi: '#06b6d4',
      midCol: '#1e1142',
      midAccent: '#ec4899',
      rock: '#312e59',
      rockDark: '#181633',
      rockTop: '#06b6d4',
      rockTrim: '#f472b6',
      sporeA: '#22d3ee',
      sporeB: '#f472b6',
      beamRgba: 'rgba(6, 182, 212, 0.11)',
    },
    roomNamePrefix: '霓虹',
    combatRoomNames: ['高架霓虹街', '全息广告天台', '数据立交桥', '主机塔顶层'],
    bossPool: [
      {
        id: 'neon_hacker_wolf_emperor',
        name: '霓虹骇客狼皇',
        subtitle: '义体狼王 · 赛博脉冲刃',
        archetype: 'beast',
        primaryColor: '#1e1b4b',
        secondaryColor: '#06b6d4',
        accentColor: '#f43f5e',
        projectileColor: '#22d3ee',
        hpBonus: 56,
      },
      {
        id: 'hologram_core_overmind',
        name: '全息核心主脑',
        subtitle: '城市AI中枢 · 全屏激光网',
        archetype: 'ufo',
        primaryColor: '#ec4899',
        secondaryColor: '#1e1b4b',
        accentColor: '#22d3ee',
        projectileColor: '#f472b6',
        hpBonus: 62,
      },
      {
        id: 'drone_turret_matrix',
        name: '浮游炮台矩阵',
        subtitle: '安保重装卫星 · 离子齐射',
        archetype: 'ufo',
        primaryColor: '#3b82f6',
        secondaryColor: '#0f172a',
        accentColor: '#facc15',
        projectileColor: '#38bdf8',
        hpBonus: 54,
      },
    ],
  },
  {
    id: 'ocean',
    stage: 3,
    name: '亚特兰蒂斯深海',
    enName: 'Abyssal Atlantis',
    emoji: '◆',
    backdropStyle: 'ocean',
    legacyTheme: 'crystal',
    palette: {
      skyTop: '#041426',
      skyMid: '#072a4a',
      skyBot: '#0c456e',
      farCol: '#06213b',
      farHi: '#0ea5e9',
      midCol: '#0b3557',
      midAccent: '#2dd4bf',
      rock: '#245873',
      rockDark: '#123042',
      rockTop: '#2dd4bf',
      rockTrim: '#7dd3fc',
      sporeA: '#bae6fd',
      sporeB: '#5eead4',
      beamRgba: 'rgba(56, 189, 248, 0.11)',
    },
    roomNamePrefix: '深海',
    combatRoomNames: ['珊瑚拱门廊', '沉没神庙阶', '海渊巨柱道', '亚特兰蒂斯王庭'],
    bossPool: [
      {
        id: 'abyss_iron_shark_captain',
        name: '深渊铁鲨舰长',
        subtitle: '深海铁甲巨鲨 · 巨锚猛冲',
        archetype: 'beast',
        primaryColor: '#0369a1',
        secondaryColor: '#1e293b',
        accentColor: '#38bdf8',
        projectileColor: '#2dd4bf',
        hpBonus: 58,
      },
      {
        id: 'deep_sea_kraken_king',
        name: '沧海巨妖王',
        subtitle: '海渊触手霸主 · 漩涡水弹',
        archetype: 'treant',
        primaryColor: '#7e22ce',
        secondaryColor: '#0f766e',
        accentColor: '#67e8f9',
        projectileColor: '#38bdf8',
        hpBonus: 60,
      },
    ],
  },
  {
    id: 'astral',
    stage: 3,
    name: '星穹深渊圣殿',
    enName: 'Astral Abyss Sanctum',
    emoji: '◆',
    backdropStyle: 'astral',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#050514',
      skyMid: '#0f1030',
      skyBot: '#1e1b4b',
      farCol: '#0d0d29',
      farHi: '#818cf8',
      midCol: '#1a1845',
      midAccent: '#facc15',
      rock: '#333461',
      rockDark: '#191936',
      rockTop: '#6366f1',
      rockTrim: '#fde047',
      sporeA: '#fde047',
      sporeB: '#a5b4fc',
      beamRgba: 'rgba(129, 140, 248, 0.10)',
    },
    roomNamePrefix: '星穹',
    combatRoomNames: ['观星回廊', '星环浮桥', '银河祭仪台', '终焉守望厅'],
    bossPool: [
      {
        id: 'final_abyss_watcher',
        name: '终焉深渊守望者',
        subtitle: '星渊执剑王 · 虚空星斩',
        archetype: 'overlord',
        primaryColor: '#0f172a',
        secondaryColor: '#312e81',
        accentColor: '#38bdf8',
        projectileColor: '#a78bfa',
        hpBonus: 65,
      },
      {
        id: 'astral_dreamweaver_dragon',
        name: '星界织梦龙',
        subtitle: '银河星辉古龙 · 流星弹幕',
        archetype: 'queen',
        primaryColor: '#4338ca',
        secondaryColor: '#0f172a',
        accentColor: '#facc15',
        projectileColor: '#fde047',
        hpBonus: 60,
      },
    ],
  },
  {
    id: 'graveyard',
    stage: 3,
    name: '幽灵古墓园',
    enName: 'Phantom Cryptyard',
    emoji: '◆',
    backdropStyle: 'graveyard',
    legacyTheme: 'fungal',
    palette: {
      skyTop: '#0a0814',
      skyMid: '#19132b',
      skyBot: '#2d1c3d',
      farCol: '#151024',
      farHi: '#be123c',
      midCol: '#211b33',
      midAccent: '#2dd4bf',
      rock: '#403d52',
      rockDark: '#201e2b',
      rockTop: '#6b7280',
      rockTrim: '#2dd4bf',
      sporeA: '#5eead4',
      sporeB: '#fda4af',
      beamRgba: 'rgba(45, 212, 191, 0.08)',
    },
    roomNamePrefix: '古墓',
    combatRoomNames: ['血月墓碑径', '枯木铁栅庭', '幽魂石棺廊', '伯爵礼拜堂'],
    bossPool: [
      {
        id: 'headless_knight_king',
        name: '无头骑士王',
        subtitle: '幽火南瓜战将 · 灵焰冲锋',
        archetype: 'overlord',
        primaryColor: '#1e1b4b',
        secondaryColor: '#0f766e',
        accentColor: '#2dd4bf',
        projectileColor: '#5eead4',
        hpBonus: 58,
      },
      {
        id: 'blood_moon_count',
        name: '血月伯爵',
        subtitle: '猩红古堡贵族 · 血蝠狂潮',
        archetype: 'queen',
        primaryColor: '#881337',
        secondaryColor: '#0f172a',
        accentColor: '#f43f5e',
        projectileColor: '#fb7185',
        hpBonus: 56,
      },
    ],
  },
  {
    id: 'palace',
    stage: 3,
    name: '苍白圣殿',
    enName: 'White Pale Palace',
    emoji: '◆',
    backdropStyle: 'palace',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#161b26',
      skyMid: '#2a3345',
      skyBot: '#46536b',
      farCol: '#2e384a',
      farHi: '#f8fafc',
      midCol: '#3c485e',
      midAccent: '#e2e8f0',
      rock: '#cbd5e1',
      rockDark: '#64748b',
      rockTop: '#f8fafc',
      rockTrim: '#38bdf8',
      sporeA: '#ffffff',
      sporeB: '#bae6fd',
      beamRgba: 'rgba(248, 250, 252, 0.14)',
    },
    roomNamePrefix: '苍白',
    combatRoomNames: ['银辉廊柱厅', '白金锯齿道', '圣洁长阶', '苍白王座前'],
    bossPool: [
      {
        id: 'pale_kingsmould_commander',
        name: '苍白近卫统领',
        subtitle: '白金禁军首领 · 回旋光刃',
        archetype: 'overlord',
        primaryColor: '#e2e8f0',
        secondaryColor: '#475569',
        accentColor: '#38bdf8',
        projectileColor: '#f8fafc',
        hpBonus: 62,
      },
      {
        id: 'void_pale_sovereign',
        name: '虚空圣君',
        subtitle: '苍白至高王 · 辉光圣枪阵',
        archetype: 'overlord',
        primaryColor: '#f8fafc',
        secondaryColor: '#0f172a',
        accentColor: '#fde047',
        projectileColor: '#bae6fd',
        hpBonus: 68,
      },
    ],
  },
  {
    id: 'secret_matrix',
    stage: 3,
    name: '隐藏·0与1代码矩阵',
    enName: 'Secret: Binary Matrix',
    emoji: '◆',
    isSecret: true,
    backdropStyle: 'matrix',
    legacyTheme: 'starSanctum',
    palette: {
      skyTop: '#020a05',
      skyMid: '#051a0d',
      skyBot: '#092e17',
      farCol: '#072412',
      farHi: '#22c55e',
      midCol: '#0c381c',
      midAccent: '#4ade80',
      rock: '#14532d',
      rockDark: '#052e16',
      rockTop: '#22c55e',
      rockTrim: '#bbf7d0',
      sporeA: '#4ade80',
      sporeB: '#bbf7d0',
      beamRgba: 'rgba(34, 197, 94, 0.10)',
    },
    roomNamePrefix: '代码矩阵',
    combatRoomNames: ['二进制瀑布廊', '内存堆栈台', '异常捕获区', '内核根目录'],
    bossPool: [
      {
        id: 'ultimate_bug_behemoth',
        name: '终极BUG巨兽',
        subtitle: '空指针异常体 · 故障弹幕雨',
        archetype: 'overlord',
        primaryColor: '#052e16',
        secondaryColor: '#16a34a',
        accentColor: '#f43f5e',
        projectileColor: '#4ade80',
        hpBonus: 70,
      },
      {
        id: 'pixel_architect',
        name: '像素架构师',
        subtitle: '世界源代码守护者 · 矩阵激光',
        archetype: 'ufo',
        primaryColor: '#15803d',
        secondaryColor: '#020617',
        accentColor: '#bbf7d0',
        projectileColor: '#22c55e',
        hpBonus: 66,
      },
    ],
  },
];

// ============================================================================
// 3. Helper Functions & Deterministic Rollers
// ============================================================================
export const TOTAL_BIOME_COUNT = DUNGEON_BIOMES.length;

function seededFloat(seed: number, salt: number): number {
  let a = ((seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0) + 0x6d2b79f5;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getBiomeById(id: string): BiomeDef {
  return DUNGEON_BIOMES.find((b) => b.id === id) ?? DUNGEON_BIOMES[0];
}

export function getStageBiomes(stage: DungeonStage): BiomeDef[] {
  return DUNGEON_BIOMES.filter((b) => b.stage === stage);
}

/**
 * Rolls one biome for the given stage.
 * Secret biomes have an exciting ~16% trigger chance; remaining 84% is split evenly across standard biomes.
 */
export function rollBiomeForStage(stage: DungeonStage, seed: number): BiomeDef {
  const safeStage = (
    Number.isFinite(stage) ? Math.max(1, Math.min(3, Math.trunc(stage))) : 1
  ) as DungeonStage;
  const candidates = getStageBiomes(safeStage);
  const secrets = candidates.filter((b) => b.isSecret);
  const normals = candidates.filter((b) => !b.isSecret);

  const rollSecret = seededFloat(seed, safeStage * 97 + 13);
  if (secrets.length > 0 && rollSecret < 0.16) {
    const idx = Math.floor(seededFloat(seed, safeStage * 131 + 7) * secrets.length);
    return secrets[idx] ?? DUNGEON_BIOMES[0];
  }
  const pool = normals.length > 0 ? normals : candidates;
  const idx = Math.floor(seededFloat(seed, safeStage * 193 + 29) * pool.length);
  return pool[idx] ?? DUNGEON_BIOMES[0];
}

export function rollRunBiomes(seed?: number): Record<DungeonStage, BiomeDef> {
  const baseSeed = seed !== undefined ? seed >>> 0 : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  return {
    1: rollBiomeForStage(1, baseSeed ^ 0x13579bdf),
    2: rollBiomeForStage(2, baseSeed ^ 0x2468ace0),
    3: rollBiomeForStage(3, baseSeed ^ 0x369cf258),
  };
}

export function pickBiomeBoss(biome: BiomeDef, seed: number): BiomeBossDef {
  const pool = biome.bossPool;
  const idx = Math.floor(seededFloat(seed, 409) * pool.length);
  return pool[idx] ?? pool[0];
}

// ============================================================================
// 4. Color & Math Utilities for Pixel Backdrop / Boss Rendering
// ============================================================================
const W = 800;
const H = 450;
const INK = '#120d16';

function wrap(v: number, span: number): number {
  return ((v % span) + span) % span;
}

function parseHex(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((ch) => ch + ch).join('') : c;
  const n = parseInt(full || '444444', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(ar + (br - ar) * t);
  const g = clamp(ag + (bg - ag) * t);
  const bl = clamp(ab + (bb - ab) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

/** 4×4 Bayer ordered dithering matrix for authentic 16-bit sky & mist banding (zero shadowBlur). */
const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const PARALLAX_TILE_W = 960; // > W (800), evenly divisible by 3, 4, 5, 6, 8, 10, 12, 15, 16
const PARALLAX_PAD_TOP = 24;
const PARALLAX_PAD_BOT = 96;
const PARALLAX_LAYER_H = H + PARALLAX_PAD_TOP + PARALLAX_PAD_BOT;
const MAX_BIOME_BACKDROP_CACHE = 6;

interface BiomeBackdropCacheEntry {
  skyCanvas: HTMLCanvasElement;
  farCanvas: HTMLCanvasElement;
  midCanvas: HTMLCanvasElement;
}

const biomeBackdropCache = new Map<string, BiomeBackdropCacheEntry>();

function disposeBackdropEntry(entry: BiomeBackdropCacheEntry): void {
  entry.skyCanvas.width = 0;
  entry.skyCanvas.height = 0;
  entry.farCanvas.width = 0;
  entry.farCanvas.height = 0;
  entry.midCanvas.width = 0;
  entry.midCanvas.height = 0;
}

export function clearBiomeBackdropCache(): void {
  for (const entry of biomeBackdropCache.values()) {
    disposeBackdropEntry(entry);
  }
  biomeBackdropCache.clear();
}

/** Stamps a drawing callback seamlessly across a periodic horizontal tile of width `tileW`. */
function stampTiled(
  tileW: number,
  x: number,
  margin: number,
  drawAt: (px: number) => void
): void {
  const wx = Math.round(wrap(x, tileW));
  drawAt(wx);
  if (wx < margin) drawAt(wx + tileW);
  if (wx > tileW - margin) drawAt(wx - tileW);
}

/** Computes exact pixel-locked screen X coordinate(s) matching a baked `PARALLAX_TILE_W` layer. */
function tileScreenX(tileX: number, scrollX: number, margin = 120): number[] {
  const tw = PARALLAX_TILE_W;
  const sx = Math.round(wrap(scrollX, tw));
  const out: number[] = [];
  const x0 = Math.round(tileX) - sx;
  if (x0 >= -margin && x0 <= W + margin) out.push(x0);
  const x1 = x0 + tw;
  if (x1 >= -margin && x1 <= W + margin) out.push(x1);
  return out;
}

/** Blits a horizontally seamless offscreen parallax canvas onto the viewport without clipping or gaps. */
function blitTiledLayer(
  ctx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  scrollX: number,
  offsetY: number
): void {
  const tw = tile.width;
  const sx = Math.round(wrap(scrollX, tw));
  const x0 = -sx;
  const y0 = Math.round(offsetY);
  ctx.drawImage(tile, x0, y0);
  if (x0 + tw < W) {
    ctx.drawImage(tile, x0 + tw, y0);
  }
}

/** Draws a 2px-stepped 4×4 Bayer ordered dithering transition strip between two colors. */
function drawBayerDitherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  rows: number,
  colLower: string,
  cellSize = 2
): void {
  ctx.fillStyle = colLower;
  for (let row = 0; row < rows; row++) {
    const threshold = Math.round(((row + 1) / (rows + 1)) * 16);
    const py = yStart + row * cellSize;
    if (py < 0 || py >= H) continue;
    const bRow = BAYER_4X4[row & 3];
    for (let x = 0; x < W; x += cellSize) {
      const bx = (x / cellSize) & 3;
      if (bRow[bx] < threshold) {
        ctx.fillRect(x, py, cellSize, cellSize);
      }
    }
  }
}

/** Crisp stepped pixel glowing lantern / window / crystal pin (zero shadowBlur). */
function drawPixelGlowPin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  coreCol: string,
  haloCol: string,
  radius = 3
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  ctx.save();
  try {
    ctx.globalAlpha = 0.22;
    rect(ctx, ix - radius - 2, iy - radius - 2, (radius + 2) * 2, (radius + 2) * 2, haloCol);
    ctx.globalAlpha = 0.42;
    rect(ctx, ix - radius, iy - radius, radius * 2, radius * 2, haloCol);
    ctx.globalAlpha = 1;
    rect(ctx, ix - 1, iy - 1, 2, 2, coreCol);
  } finally {
    ctx.restore();
  }
}

function drawSteppedSky(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  style?: BiomeBackdropStyle
): void {
  const bands = 10;
  const bh = Math.ceil(H / bands);
  const bandCols: string[] = [];
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const col =
      t < 0.5
        ? lerpHex(pal.skyTop, pal.skyMid, t * 2)
        : lerpHex(pal.skyMid, pal.skyBot, (t - 0.5) * 2);
    bandCols.push(col);
    rect(ctx, 0, i * bh, W, bh + 1, col);
  }
  // 2px stepped 4×4 Bayer dithering transition rows between every sky color band
  for (let i = 0; i < bands - 1; i++) {
    const seamY = (i + 1) * bh - 4;
    drawBayerDitherBand(ctx, seamY, 4, bandCols[i + 1], 2);
  }

  // Subtle 16-bit atmospheric horizon mist band near lower sky (Bayer-dithered edge)
  const mistY = H - 104;
  const mistCol = lerpHex(pal.skyBot, pal.farHi, 0.18);
  drawBayerDitherBand(ctx, mistY, 5, mistCol, 2);
  ctx.save();
  try {
    ctx.globalAlpha = 0.22;
    rect(ctx, 0, mistY + 10, W, H - (mistY + 10), mistCol);
  } finally {
    ctx.restore();
  }

  // Static distant pixel stars / upper-sky atmosphere baked into skyCanvas (zero per-frame cost!)
  const hasStars =
    style === 'forest' ||
    style === 'snow' ||
    style === 'sakura' ||
    style === 'castle' ||
    style === 'office' ||
    style === 'pyramid' ||
    style === 'cyber' ||
    style === 'astral' ||
    style === 'graveyard' ||
    style === 'palace' ||
    style === 'candy';
  if (hasStars) {
    const starCount = style === 'astral' ? 46 : style === 'snow' || style === 'graveyard' ? 30 : 20;
    for (let s = 0; s < starCount; s++) {
      const sx = Math.round(hash2d(s, 173) * (W - 8)) + 4;
      const sy = Math.round(hash2d(s, 389) * (H * 0.52)) + 6;
      const bright = hash2d(s, 701) > 0.68;
      const col = bright ? '#ffffff' : pal.sporeA;
      ctx.save();
      try {
        ctx.globalAlpha = bright ? 0.68 : 0.36;
        rect(ctx, sx, sy, 2, 2, col);
        if (bright && s % 3 === 0) {
          ctx.globalAlpha = 0.28;
          rect(ctx, sx - 2, sy, 6, 2, pal.sporeB);
          rect(ctx, sx, sy - 2, 2, 6, pal.sporeB);
        }
      } finally {
        ctx.restore();
      }
    }
  }

  // Indoor / architectural static backdrop patterns baked into skyCanvas
  if (style === 'prison') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < H; y += 20) {
      ctx.fillRect(0, y, W, 2);
      const offset = (Math.floor(y / 20) % 2) * 20;
      for (let x = offset; x < W; x += 40) {
        ctx.fillRect(x, y, 2, 20);
      }
    }
  } else if (style === 'matrix') {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';
    for (let y = 0; y < H; y += 24) {
      ctx.fillRect(0, y, W, 1);
    }
  }
}

function drawLightBeams(ctx: CanvasRenderingContext2D, beamRgba: string, camX: number, now: number): void {
  ctx.save();
  try {
    for (let i = 0; i < 4; i++) {
      const span = W + 220;
      const rx = wrap(i * 195 + 60 - camX * 0.35, span) - 100;
      const pulse = 0.72 + 0.28 * Math.sin(now * 0.0012 + i * 1.9);
      const topW = 34 + (i % 2) * 18;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = beamRgba;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + topW, 0);
      ctx.lineTo(rx + topW - 76, H);
      ctx.lineTo(rx - 76, H);
      ctx.closePath();
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}

/** Subtle stepped pixel boss aura atmospheric pulse (zero shadowBlur). */
function drawBossAuraPulse(ctx: CanvasRenderingContext2D, auraColor: string, now: number): void {
  const pulse = 0.08 + 0.07 * Math.sin(now * 0.0045);
  ctx.save();
  try {
    ctx.fillStyle = auraColor;
    // Stepped corner & top vignette atmospheric bands
    ctx.globalAlpha = pulse * 0.85;
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 18, W, 18);
    ctx.globalAlpha = pulse * 0.45;
    ctx.fillRect(0, 14, W, 14);
    ctx.fillRect(0, H - 34, W, 16);
    ctx.fillRect(0, 0, 18, H);
    ctx.fillRect(W - 18, 0, 18, H);
  } finally {
    ctx.restore();
  }
}

/** Tiny crisp 3×5 pixel glyph for '0' and '1' in Matrix backdrop */
function drawBinaryGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, bit: 0 | 1, col: string): void {
  if (bit === 0) {
    rect(ctx, x, y, 3, 1, col);
    rect(ctx, x, y + 4, 3, 1, col);
    rect(ctx, x, y + 1, 1, 3, col);
    rect(ctx, x + 2, y + 1, 1, 3, col);
  } else {
    rect(ctx, x + 1, y, 1, 5, col);
    rect(ctx, x, y + 1, 1, 1, col);
    rect(ctx, x, y + 4, 3, 1, col);
  }
}

// ============================================================================
// 4B. Pure Integer Pixel Art Helpers for Parallax Backdrops (Zero shadowBlur)
// ============================================================================

/** Crisp stepped pixel disc rendered via integer horizontal scanlines. */
function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string,
  step = 2
): void {
  if (r <= 0) return;
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const s = Math.max(1, Math.round(step));
  const r2 = r * r;
  ctx.fillStyle = col;
  for (let dy = -r; dy < r; dy += s) {
    const sampleY = dy + s * 0.5;
    const rem = r2 - sampleY * sampleY;
    if (rem <= 0) continue;
    const hw = Math.max(s, Math.round(Math.sqrt(rem) / s) * s);
    ctx.fillRect(ix - hw, Math.round(iy + dy), hw * 2, s);
  }
}

/** Crisp stepped pixel ellipse (optionally clipped to upper dome). */
function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: string,
  step = 2,
  upperHalfOnly = false
): void {
  if (rx <= 0 || ry <= 0) return;
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const s = Math.max(1, Math.round(step));
  const maxY = upperHalfOnly ? 0 : ry;
  ctx.fillStyle = col;
  for (let dy = -ry; dy < maxY; dy += s) {
    const ny = (dy + s * 0.5) / ry;
    const rem = 1 - ny * ny;
    if (rem <= 0) continue;
    const hw = Math.max(s, Math.round((rx * Math.sqrt(rem)) / s) * s);
    ctx.fillRect(ix - hw, Math.round(iy + dy), hw * 2, s);
  }
}

/** Crisp stepped hollow pixel ring between innerR and outerR. */
function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  col: string,
  step = 2
): void {
  if (outerR <= 0) return;
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const s = Math.max(1, Math.round(step));
  const o2 = outerR * outerR;
  const i2 = innerR * innerR;
  ctx.fillStyle = col;
  for (let dy = -outerR; dy < outerR; dy += s) {
    const sampleY = dy + s * 0.5;
    const oRem = o2 - sampleY * sampleY;
    if (oRem <= 0) continue;
    const ow = Math.max(s, Math.round(Math.sqrt(oRem) / s) * s);
    const iRem = i2 - sampleY * sampleY;
    if (iRem <= 0) {
      ctx.fillRect(ix - ow, Math.round(iy + dy), ow * 2, s);
    } else {
      const iw = Math.round(Math.sqrt(iRem) / s) * s;
      const segW = Math.max(s, ow - iw);
      ctx.fillRect(ix - ow, Math.round(iy + dy), segW, s);
      ctx.fillRect(ix + iw, Math.round(iy + dy), segW, s);
    }
  }
}

/** Luminous stepped pixel moon/sun disc with glowing rim shading & optional craters. */
function drawPixelCelestialDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  haloCol: string,
  outerCol: string,
  coreCol: string,
  rimCol: string,
  craterCol?: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  // Subtle stepped halo
  ctx.save();
  try {
    ctx.globalAlpha = 0.16;
    drawPixelDisc(ctx, ix, iy, r + 8, haloCol, 2);
    ctx.globalAlpha = 0.24;
    drawPixelDisc(ctx, ix, iy, r + 4, haloCol, 2);
  } finally {
    ctx.restore();
  }

  // Main disc + shaded inner crescent body
  drawPixelDisc(ctx, ix, iy, r, outerCol, 2);
  drawPixelDisc(ctx, ix - Math.round(r * 0.08), iy - Math.round(r * 0.08), Math.round(r * 0.84), coreCol, 2);

  // Upper-left bright crescent highlight clipped cleanly to the disc
  const r2 = (r - 2) * (r - 2);
  const innerOffsetX = Math.round(r * 0.28);
  const innerOffsetY = Math.round(r * 0.22);
  const ir2 = (r - 3) * (r - 3);
  ctx.fillStyle = rimCol;
  for (let dy = -(r - 2); dy < r - 2; dy += 2) {
    const sy = dy + 1;
    const oRem = r2 - sy * sy;
    if (oRem <= 0) continue;
    const ow = Math.round(Math.sqrt(oRem) / 2) * 2;
    const leftEdge = -ow;
    const shiftY = sy - innerOffsetY;
    const iRem = ir2 - shiftY * shiftY;
    const cutLeft = iRem > 0 ? Math.round((innerOffsetX - Math.sqrt(iRem)) / 2) * 2 : ow;
    const w = Math.min(ow * 2, cutLeft - leftEdge);
    if (w >= 2) {
      ctx.fillRect(ix + leftEdge, iy + dy, w, 2);
    }
  }

  // Optional pixel craters for moons
  if (craterCol) {
    drawPixelDisc(ctx, ix + Math.round(r * 0.26), iy - Math.round(r * 0.18), Math.max(3, Math.round(r * 0.17)), craterCol, 2);
    drawPixelDisc(ctx, ix - Math.round(r * 0.22), iy + Math.round(r * 0.28), Math.max(2, Math.round(r * 0.13)), craterCol, 2);
    drawPixelDisc(ctx, ix + Math.round(r * 0.12), iy + Math.round(r * 0.34), Math.max(2, Math.round(r * 0.09)), craterCol, 2);
  }
}

/** Ragged serrated conifer pine tree with drooping boughs and optional snowcaps. */
function drawPixelNotchedTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  height: number,
  baseCol: string,
  hiCol: string,
  snowCol?: string
): void {
  const ix = Math.round(cx);
  const topY = Math.round(baseY - height);
  // Tapered trunk
  rect(ctx, ix - 3, topY + Math.round(height * 0.35), 6, Math.round(height * 0.65) + 42, baseCol);
  rect(ctx, ix - 5, baseY - 12, 10, 50, baseCol);

  // Sharp pixel needle spire at apex
  rect(ctx, ix - 1, topY - 4, 2, 6, snowCol ?? hiCol);
  rect(ctx, ix - 3, topY + 2, 6, 4, baseCol);

  // 6 serrated overlapping conifer bough tiers
  const tiers = 6;
  const tierStep = Math.max(10, Math.round((height - 14) / tiers));
  for (let t = 0; t < tiers; t++) {
    const ty = topY + 5 + t * tierStep;
    const maxW = 7 + t * 5;
    // Stepped sloping bough body
    for (let row = 0; row < 4; row++) {
      const rw = Math.round((maxW * (row + 1.5)) / 4.5);
      const ry = ty + row * 3;
      rect(ctx, ix - rw, ry, rw * 2, 3, baseCol);
      // Sunlit upper-left bough highlight
      if (row <= 1 && rw > 4) {
        rect(ctx, ix - rw + 2, ry, Math.max(2, rw - 2), 2, hiCol);
      }
    }
    // Serrated overhanging needle tips at bottom edge of bough
    const tipY = ty + 11;
    rect(ctx, ix - maxW - 1, tipY, 4, 3, baseCol);
    rect(ctx, ix - Math.round(maxW * 0.52), tipY + 1, 4, 3, baseCol);
    rect(ctx, ix - 2, tipY + 1, 4, 3, baseCol);
    rect(ctx, ix + Math.round(maxW * 0.52) - 4, tipY + 1, 4, 3, baseCol);
    rect(ctx, ix + maxW - 3, tipY, 4, 3, baseCol);

    // Optional scalloped snowdrifts clinging to upper bough edges
    if (snowCol) {
      const sw = Math.max(4, maxW - 2);
      rect(ctx, ix - Math.round(sw * 0.65), ty, Math.round(sw * 1.3), 2, snowCol);
      rect(ctx, ix - sw + 1, ty + 2, Math.round(sw * 0.7), 2, snowCol);
      rect(ctx, ix + 2, ty + 2, Math.round(sw * 0.7), 2, snowCol);
      rect(ctx, ix - sw - 1, ty + 5, 4, 2, snowCol);
      rect(ctx, ix + sw - 3, ty + 5, 4, 2, snowCol);
    }
  }
}

/** Layered multi-cluster organic pixel foliage/blossom canopy. */
function drawPixelCanopy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleX: number,
  scaleY: number,
  darkCol: string,
  midCol: string,
  hiCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  // Lower shadow foliage lobes
  drawPixelEllipse(ctx, ix - Math.round(24 * scaleX), iy + Math.round(8 * scaleY), Math.round(24 * scaleX), Math.round(14 * scaleY), darkCol, 2);
  drawPixelEllipse(ctx, ix + Math.round(24 * scaleX), iy + Math.round(8 * scaleY), Math.round(24 * scaleX), Math.round(14 * scaleY), darkCol, 2);
  drawPixelEllipse(ctx, ix, iy + Math.round(10 * scaleY), Math.round(32 * scaleX), Math.round(15 * scaleY), darkCol, 2);

  // Mid rounded foliage cloud clusters
  drawPixelEllipse(ctx, ix - Math.round(26 * scaleX), iy + Math.round(2 * scaleY), Math.round(22 * scaleX), Math.round(15 * scaleY), midCol, 2);
  drawPixelEllipse(ctx, ix + Math.round(26 * scaleX), iy + Math.round(2 * scaleY), Math.round(22 * scaleX), Math.round(15 * scaleY), midCol, 2);
  drawPixelEllipse(ctx, ix - Math.round(10 * scaleX), iy - Math.round(8 * scaleY), Math.round(24 * scaleX), Math.round(16 * scaleY), midCol, 2);
  drawPixelEllipse(ctx, ix + Math.round(12 * scaleX), iy - Math.round(6 * scaleY), Math.round(22 * scaleX), Math.round(15 * scaleY), midCol, 2);

  // Sunlit crown blossom / leaf tufts
  drawPixelEllipse(ctx, ix - Math.round(12 * scaleX), iy - Math.round(12 * scaleY), Math.round(16 * scaleX), Math.round(9 * scaleY), hiCol, 2);
  drawPixelEllipse(ctx, ix + Math.round(10 * scaleX), iy - Math.round(10 * scaleY), Math.round(13 * scaleX), Math.round(8 * scaleY), hiCol, 2);
  drawPixelEllipse(ctx, ix - Math.round(28 * scaleX), iy - Math.round(2 * scaleY), Math.round(10 * scaleX), Math.round(6 * scaleY), hiCol, 2);

  // Crisp pixel leaf/petal speckles along silhouette edge
  rect(ctx, ix - Math.round(44 * scaleX), iy + Math.round(6 * scaleY), 4, 2, midCol);
  rect(ctx, ix + Math.round(40 * scaleX), iy + Math.round(4 * scaleY), 4, 2, midCol);
  rect(ctx, ix - Math.round(20 * scaleX), iy + Math.round(20 * scaleY), 4, 2, darkCol);
  rect(ctx, ix + Math.round(16 * scaleX), iy + Math.round(18 * scaleY), 4, 2, darkCol);
  rect(ctx, ix - Math.round(4 * scaleX), iy - Math.round(20 * scaleY), 4, 2, hiCol);
}

/** Helper to draw a stepped pixel diagonal branch segment. */
function drawPixelLimb(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickStart: number,
  thickEnd: number,
  col: string
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(4, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  ctx.fillStyle = col;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = Math.round(x0 + dx * t);
    const py = Math.round(y0 + dy * t);
    const th = Math.max(2, Math.round(thickStart + (thickEnd - thickStart) * t));
    ctx.fillRect(px - (th >> 1), py - (th >> 1), th, th);
  }
}

/** Crooked forked gnarled dead tree (replaces flat T-cross silhouettes). */
function drawPixelGnarledTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  mainCol: string,
  hiCol: string,
  seed: number
): void {
  const ix = Math.round(cx);
  const lean = seed % 2 === 0 ? 1 : -1;
  const midY = Math.round((topY + bottomY) * 0.52);

  // Flared gnarled roots
  drawPixelLimb(ctx, ix, bottomY - 26, ix - 20, bottomY + 6, 7, 3, mainCol);
  drawPixelLimb(ctx, ix, bottomY - 24, ix + 18, bottomY + 6, 7, 3, mainCol);
  // Crooked tapered trunk
  drawPixelLimb(ctx, ix, bottomY + 4, ix + lean * 5, midY, 12, 8, mainCol);
  drawPixelLimb(ctx, ix + lean * 5, midY, ix - lean * 4, topY + 20, 8, 5, mainCol);
  // Subtle bark rim light
  drawPixelLimb(ctx, ix - 3, bottomY - 8, ix + lean * 5 - 3, midY + 4, 2, 2, hiCol);

  // Left crooked forked bough + upward hooked twigs
  const lForkX = ix - 16 - (seed % 3) * 4;
  const lForkY = topY + 34 + (seed % 2) * 10;
  drawPixelLimb(ctx, ix + lean * 3, midY - 12, lForkX, lForkY, 6, 3, mainCol);
  drawPixelLimb(ctx, lForkX, lForkY, lForkX - 14, lForkY - 14, 3, 2, mainCol);
  drawPixelLimb(ctx, lForkX, lForkY, lForkX - 6, lForkY - 20, 3, 2, mainCol);
  drawPixelLimb(ctx, lForkX - 8, lForkY + 2, lForkX - 18, lForkY + 6, 2, 2, hiCol);

  // Right crooked forked bough + upward hooked twigs
  const rForkX = ix + 18 + (seed % 2) * 5;
  const rForkY = topY + 26 + ((seed + 1) % 3) * 8;
  drawPixelLimb(ctx, ix - lean * 2, topY + 44, rForkX, rForkY, 5, 3, mainCol);
  drawPixelLimb(ctx, rForkX, rForkY, rForkX + 14, rForkY - 16, 3, 2, mainCol);
  drawPixelLimb(ctx, rForkX, rForkY, rForkX + 4, rForkY - 22, 3, 2, mainCol);

  // Crown crooked split
  drawPixelLimb(ctx, ix - lean * 4, topY + 22, ix - lean * 12, topY + 2, 4, 2, mainCol);
  drawPixelLimb(ctx, ix - lean * 4, topY + 22, ix + lean * 10, topY + 6, 4, 2, mainCol);
}

/** Sharp faceted beveled hexagonal crystal spire (upward or downward stalactite). */
function drawPixelCrystalSpire(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  bodyCol: string,
  lightCol: string,
  darkCol: string,
  pointingDown = false
): void {
  const ix = Math.round(cx);
  const iy = Math.round(baseY);
  const halfW = Math.max(4, Math.round(w / 2));
  const tipH = Math.max(10, Math.round(h * 0.34));
  const shaftH = Math.max(8, h - tipH);

  if (!pointingDown) {
    const shaftTop = iy - shaftH;
    // Prism shaft with 3-plane beveled facets (left lit, center body, right dark)
    rect(ctx, ix - halfW, shaftTop, halfW * 2, shaftH + 8, bodyCol);
    rect(ctx, ix - halfW, shaftTop, Math.max(3, Math.round(halfW * 0.65)), shaftH + 8, lightCol);
    rect(ctx, ix + Math.round(halfW * 0.35), shaftTop, Math.max(3, Math.round(halfW * 0.65)), shaftH + 8, darkCol);
    // Pointed beveled crystal tip
    for (let dy = 0; dy < tipH; dy += 2) {
      const t = dy / tipH; // 0 at apex, 1 at shaft shoulder
      const rw = Math.max(1, Math.round(halfW * t));
      const py = shaftTop - tipH + dy;
      rect(ctx, ix - rw, py, rw * 2, 2, bodyCol);
      if (rw >= 3) {
        rect(ctx, ix - rw, py, Math.max(2, Math.round(rw * 0.7)), 2, lightCol);
        rect(ctx, ix + Math.round(rw * 0.35), py, Math.max(2, Math.round(rw * 0.65)), 2, darkCol);
      }
    }
    // Crisp specular ridge glint
    rect(ctx, ix - 2, shaftTop - Math.round(tipH * 0.6), 2, Math.round(h * 0.55), '#ffffff');
  } else {
    const shaftBot = iy + shaftH;
    // Stalactite shaft hanging from baseY downward
    rect(ctx, ix - halfW, iy, halfW * 2, shaftH, bodyCol);
    rect(ctx, ix - halfW, iy, Math.max(3, Math.round(halfW * 0.65)), shaftH, lightCol);
    rect(ctx, ix + Math.round(halfW * 0.35), iy, Math.max(3, Math.round(halfW * 0.65)), shaftH, darkCol);
    // Pointed downward crystal apex
    for (let dy = 0; dy < tipH; dy += 2) {
      const t = 1 - dy / tipH;
      const rw = Math.max(1, Math.round(halfW * t));
      const py = shaftBot + dy;
      rect(ctx, ix - rw, py, rw * 2, 2, bodyCol);
      if (rw >= 3) {
        rect(ctx, ix - rw, py, Math.max(2, Math.round(rw * 0.7)), 2, lightCol);
        rect(ctx, ix + Math.round(rw * 0.35), py, Math.max(2, Math.round(rw * 0.65)), 2, darkCol);
      }
    }
    rect(ctx, ix - 2, iy + 6, 2, Math.round(h * 0.5), '#ffffff');
  }
}

/** Authentic toothed circular pixel gear with spokes & hub cutout (pure integer fillRect, zero rotate blur). */
function drawPixelGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  teeth: number,
  angle: number,
  col: string,
  hiCol: string,
  holeCol: string,
  hubCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const toothSize = r >= 26 ? 6 : 4;
  // Crisp toothed outer cogs snapped to 2px grid
  for (let t = 0; t < teeth; t++) {
    const a = angle + (t * Math.PI * 2) / teeth;
    const tx = ix + Math.round((Math.cos(a) * (r + 2)) / 2) * 2;
    const ty = iy + Math.round((Math.sin(a) * (r + 2)) / 2) * 2;
    rect(ctx, tx - (toothSize >> 1), ty - (toothSize >> 1), toothSize, toothSize, col);
    rect(ctx, tx - (toothSize >> 1), ty - (toothSize >> 1), toothSize, 2, hiCol);
  }
  // Outer circular gear rim + metallic bevel ring
  drawPixelDisc(ctx, ix, iy, r, col, 2);
  drawPixelRing(ctx, ix, iy, r - 2, r - 4, hiCol, 2);
  // Hollow circular interior cutout
  const innerR = Math.max(6, r - 8);
  drawPixelDisc(ctx, ix, iy, innerR, holeCol, 2);
  // 4 rotating stepped pixel spokes
  for (let s = 0; s < 4; s++) {
    const a = angle + (s * Math.PI) / 2;
    const sx = ix + Math.round(Math.cos(a) * (innerR + 1));
    const sy = iy + Math.round(Math.sin(a) * (innerR + 1));
    drawPixelLimb(ctx, ix, iy, sx, sy, 4, 4, col);
  }
  // Central brass hub + axle bore
  drawPixelDisc(ctx, ix, iy, Math.max(5, Math.round(r * 0.28)), hubCol, 2);
  drawPixelDisc(ctx, ix, iy, 3, holeCol, 2);
}

/** Authentic toothed circular pixel saw blade with angled teeth & glowing hub cutout. */
function drawPixelSawBlade(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  teeth: number,
  angle: number,
  bladeCol: string,
  edgeCol: string,
  hubCol: string,
  holeCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  // Directional angled saw teeth around perimeter (pure integer pixel blocks)
  for (let t = 0; t < teeth; t++) {
    const a = angle + (t * Math.PI * 2) / teeth;
    const tipA = a + 0.18;
    const bx = ix + Math.round(Math.cos(a) * (r - 1));
    const by = iy + Math.round(Math.sin(a) * (r - 1));
    const tx = ix + Math.round(Math.cos(tipA) * (r + 6));
    const ty = iy + Math.round(Math.sin(tipA) * (r + 6));
    drawPixelLimb(ctx, bx, by, tx, ty, 5, 2, edgeCol);
  }
  // Circular steel disc + bright bevel outer rim
  drawPixelDisc(ctx, ix, iy, r, bladeCol, 2);
  drawPixelRing(ctx, ix, iy, r, r - 2, edgeCol, 2);
  // 4 rotating cooling vent cutouts punched into the saw disc
  for (let v = 0; v < 4; v++) {
    const a = angle + (v * Math.PI) / 2 + Math.PI / 4;
    const vx = ix + Math.round(Math.cos(a) * Math.round(r * 0.56));
    const vy = iy + Math.round(Math.sin(a) * Math.round(r * 0.56));
    drawPixelDisc(ctx, vx, vy, 3, holeCol, 2);
  }
  // Ornate central hub & glowing core cutout
  drawPixelDisc(ctx, ix, iy, Math.max(6, Math.round(r * 0.38)), hubCol, 2);
  drawPixelDisc(ctx, ix, iy, Math.max(3, Math.round(r * 0.18)), holeCol, 2);
}

/** Domed bioluminescent pixel mushroom with curved stalk, underside gills & glowing spots. */
function drawPixelMushroom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  capY: number,
  bottomY: number,
  capRx: number,
  capRy: number,
  stemCol: string,
  gillCol: string,
  capCol: string,
  capHiCol: string,
  spotCol?: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(capY);
  const stemW = Math.max(8, Math.round(capRx * 0.34));
  // Tapered stalk with flared base
  rect(ctx, ix - (stemW >> 1), iy + 2, stemW, Math.max(10, bottomY - iy + 24), stemCol);
  rect(ctx, ix - (stemW >> 1) - 3, bottomY - 12, stemW + 6, 36, stemCol);
  rect(ctx, ix - (stemW >> 1) + 2, iy + 6, 3, Math.max(6, bottomY - iy), capHiCol);

  // Underside gill rim
  drawPixelEllipse(ctx, ix, iy + 3, capRx - 2, Math.max(4, Math.round(capRy * 0.3)), gillCol, 2);
  // Domed cap upper hemisphere
  drawPixelEllipse(ctx, ix, iy + 2, capRx, capRy, capCol, 2, true);
  // Sunlit crown dome highlight
  drawPixelEllipse(ctx, ix - Math.round(capRx * 0.1), iy - Math.round(capRy * 0.2), Math.round(capRx * 0.72), Math.round(capRy * 0.62), capHiCol, 2, true);

  // Rounded glowing spots on cap
  if (spotCol) {
    drawPixelDisc(ctx, ix - Math.round(capRx * 0.44), iy - Math.round(capRy * 0.28), Math.max(3, Math.round(capRx * 0.13)), spotCol, 2);
    drawPixelDisc(ctx, ix + Math.round(capRx * 0.32), iy - Math.round(capRy * 0.44), Math.max(3, Math.round(capRx * 0.15)), spotCol, 2);
    drawPixelDisc(ctx, ix - Math.round(capRx * 0.04), iy - Math.round(capRy * 0.64), Math.max(2, Math.round(capRx * 0.1)), spotCol, 2);
    drawPixelDisc(ctx, ix + Math.round(capRx * 0.56), iy - Math.round(capRy * 0.14), Math.max(2, Math.round(capRx * 0.09)), spotCol, 2);
  }
}

/** Pointed Gothic arched stained-glass lancet window with rose tracery. */
function drawPixelGothicWindow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  frameCol: string,
  glassDarkCol: string,
  glassCol: string,
  glassHiCol: string,
  traceryCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(topY);
  const halfW = Math.round(w / 2);
  const archH = Math.round(w * 0.75);
  const bodyH = Math.max(16, h - archH);

  // Outer stone Gothic pointed arch frame + glass fill via scanlines
  for (let dy = 0; dy < archH; dy += 2) {
    const t = dy / archH; // 0 at pointed apex, 1 at springline
    // Pointed ogive curve: sqrt-accelerated taper
    const hw = Math.max(2, Math.round(halfW * Math.pow(t, 0.65)));
    rect(ctx, ix - hw - 3, iy + dy, (hw + 3) * 2, 2, frameCol);
    if (hw >= 3) {
      rect(ctx, ix - hw + 1, iy + dy, (hw - 1) * 2, 2, glassDarkCol);
    }
    if (hw >= 6) {
      rect(ctx, ix - hw + 4, iy + dy, (hw - 4) * 2, 2, glassCol);
    }
  }
  // Pointed stone finial tip
  rect(ctx, ix - 1, iy - 4, 2, 5, frameCol);

  // Rectangular lower lancet body
  const bodyY = iy + archH;
  rect(ctx, ix - halfW - 3, bodyY, (halfW + 3) * 2, bodyH + 4, frameCol);
  rect(ctx, ix - halfW + 1, bodyY, (halfW - 1) * 2, bodyH, glassDarkCol);
  rect(ctx, ix - halfW + 4, bodyY, (halfW - 4) * 2, bodyH - 2, glassCol);

  // Luminous upper rose medallion + diamond stained-glass panes
  const roseY = iy + Math.round(archH * 0.62);
  drawPixelDisc(ctx, ix, roseY, Math.max(4, Math.round(halfW * 0.42)), glassHiCol, 2);
  drawPixelRing(ctx, ix, roseY, Math.max(5, Math.round(halfW * 0.48)), Math.max(3, Math.round(halfW * 0.3)), traceryCol, 2);
  // Glowing stained-glass accents in lower lancets
  rect(ctx, ix - Math.round(halfW * 0.6), bodyY + 8, 4, Math.round(bodyH * 0.45), glassHiCol);
  rect(ctx, ix + Math.round(halfW * 0.6) - 4, bodyY + 8, 4, Math.round(bodyH * 0.45), glassHiCol);

  // Gothic vertical central mullion & transom bar
  rect(ctx, ix - 2, iy + Math.round(archH * 0.85), 4, bodyH + Math.round(archH * 0.15) + 2, traceryCol);
  rect(ctx, ix - halfW, bodyY + Math.round(bodyH * 0.42), halfW * 2, 3, traceryCol);
  rect(ctx, ix - halfW - 4, bodyY + bodyH + 2, (halfW + 4) * 2, 4, frameCol);
}

/** Crisp stepped circular ringed planet (back ring -> shaded sphere -> front ring). */
function drawPixelRingedPlanet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  darkCol: string,
  bodyCol: string,
  hiCol: string,
  ringBackCol: string,
  ringFrontCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const ringRx = Math.round(r * 1.95);
  const ringRy = Math.max(5, Math.round(r * 0.36));

  // Back half of tilted ring behind planet
  for (let x = -ringRx; x <= ringRx; x += 2) {
    const nx = x / ringRx;
    const rem = 1 - nx * nx;
    if (rem <= 0) continue;
    const yOff = -Math.round(Math.sqrt(rem) * ringRy) + Math.round(x * 0.16);
    rect(ctx, ix + x, iy + yOff - 1, 2, 3, ringBackCol);
  }

  // Shaded circular planet disc + atmospheric cloud bands
  drawPixelDisc(ctx, ix, iy, r, darkCol, 2);
  drawPixelDisc(ctx, ix - Math.round(r * 0.1), iy - Math.round(r * 0.1), Math.round(r * 0.84), bodyCol, 2);
  drawPixelEllipse(ctx, ix - Math.round(r * 0.22), iy - Math.round(r * 0.28), Math.round(r * 0.48), Math.round(r * 0.26), hiCol, 2);
  // Subtle equatorial cloud streak
  rect(ctx, ix - Math.round(r * 0.65), iy - 4, Math.round(r * 1.1), 2, hiCol);

  // Front half of tilted ring wrapping across planet equator
  for (let x = -ringRx; x <= ringRx; x += 2) {
    const nx = x / ringRx;
    const rem = 1 - nx * nx;
    if (rem <= 0) continue;
    const yOff = Math.round(Math.sqrt(rem) * ringRy) + Math.round(x * 0.16);
    rect(ctx, ix + x, iy + yOff - 1, 2, 4, ringFrontCol);
    rect(ctx, ix + x, iy + yOff + 2, 2, 2, ringBackCol);
  }
}

/** Circular celestial astrolabe ring with 4-point star sparkle core. */
function drawPixelStarRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  ringCol: string,
  starCol: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  drawPixelRing(ctx, ix, iy, r, Math.max(4, r - 3), ringCol, 2);
  // Cardinal astrolabe nodes
  rect(ctx, ix - 2, iy - r - 2, 4, 4, starCol);
  rect(ctx, ix - 2, iy + r - 2, 4, 4, starCol);
  rect(ctx, ix - r - 2, iy - 2, 4, 4, starCol);
  rect(ctx, ix + r - 2, iy - 2, 4, 4, starCol);
  // 4-point pixel diamond star core
  rect(ctx, ix - 1, iy - 7, 2, 14, starCol);
  rect(ctx, ix - 7, iy - 1, 14, 2, starCol);
  rect(ctx, ix - 3, iy - 3, 6, 6, ringCol);
  rect(ctx, ix - 1, iy - 1, 2, 2, '#ffffff');
}

// ============================================================================
// 5. Offscreen Multi-Layer Parallax Cache + Rich 24-Theme Backdrop Renderer
// ============================================================================

/** Bakes static Far Silhouette Layer (0.22x parallax) once per biome onto a seamless 960px tile. */
function bakeFarLayer(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  style: BiomeBackdropStyle
): void {
  const TW = PARALLAX_TILE_W;
  const BOT = H + PARALLAX_PAD_BOT;

  switch (style) {
    case 'forest': {
      // Far misty serrated conifer ridges + rim highlights + glowing woodland firefly lanterns
      for (let i = 0; i < 15; i++) {
        const h = 92 + Math.floor(hash2d(i, 11) * 76);
        const baseY = H - 24;
        stampTiled(TW, i * 64 + 24, 60, (sx) => {
          drawPixelNotchedTree(ctx, sx, baseY, h, pal.farCol, pal.farHi);
          // Crisp 1px apex rim highlight & distant glowing lantern nestled in foliage
          rect(ctx, sx - 1, baseY - h - 4, 2, 4, pal.midAccent);
          if (i % 3 === 1) {
            drawPixelGlowPin(ctx, sx + 8, baseY - Math.round(h * 0.45), '#fef08a', pal.sporeA, 2);
          }
        });
      }
      break;
    }

    case 'temple': {
      // Far stepped ziggurat silhouettes with gold top rims & glowing sanctuary torches
      for (let i = 0; i < 4; i++) {
        stampTiled(TW, i * 240 + 120, 90, (zx) => {
          for (let step = 0; step < 5; step++) {
            const sw = 128 - step * 20;
            const sy = H - 36 - step * 24;
            rect(ctx, zx - (sw >> 1), sy, sw, 26, pal.farCol);
            // 1px sunlit sandstone rim + carved trim line
            rect(ctx, zx - (sw >> 1), sy, sw, 2, pal.farHi);
            rect(ctx, zx - (sw >> 1) + 4, sy + 2, sw - 8, 1, pal.midAccent);
            // Recessed sanctuary doorway with glowing torch pin
            rect(ctx, zx - 7, sy + 6, 14, 20, pal.skyMid);
            if (step === 0 || step === 4) {
              drawPixelGlowPin(ctx, zx, sy + 14, '#fef08a', '#f59e0b', 3);
            }
          }
          // Stepped summit altar spire
          rect(ctx, zx - 10, H - 164, 20, 8, pal.farCol);
          rect(ctx, zx - 10, H - 164, 20, 2, pal.rockTrim);
        });
      }
      break;
    }

    case 'snow': {
      // Far snowy alpine peaks with crisp sunlit/shadowed ridges & distant glowing mountain watchtowers
      for (let i = 0; i < 6; i++) {
        const mh = 118 + (i % 3) * 32;
        stampTiled(TW, i * 160 + 70, 110, (mx) => {
          for (let step = 0; step < 15; step++) {
            const sw = 8 + step * 13;
            const sy = H - mh + step * 9;
            rect(ctx, mx - (sw >> 1), sy, sw, 10, pal.farCol);
            if (step < 5) {
              rect(ctx, mx - (sw >> 1), sy, Math.round(sw * 0.58), 10, '#e0f2fe');
              rect(ctx, mx, sy, Math.round(sw * 0.42), 10, '#bae6fd');
              rect(ctx, mx - (sw >> 1), sy, Math.round(sw * 0.55), 1, '#ffffff');
            } else {
              rect(ctx, mx - (sw >> 1), sy, Math.round(sw * 0.35), 4, pal.farHi);
            }
          }
          // Warm glowing alpine watchtower window on alternating foothill ridges
          if (i % 2 === 0) {
            const wx = mx + 26;
            const wy = H - 56;
            rect(ctx, wx - 6, wy - 14, 12, 22, pal.farCol);
            rect(ctx, wx - 8, wy - 16, 16, 3, '#e0f2fe');
            drawPixelGlowPin(ctx, wx, wy - 6, '#fef08a', '#f59e0b', 2);
          }
        });
      }
      break;
    }

    case 'fungal': {
      // Far colossal domed bioluminescent mushrooms with glowing rim caps & mycelium veins
      for (let i = 0; i < 8; i++) {
        const h = 112 + (i % 3) * 34;
        const capRx = 30 + (i % 2) * 12;
        const capRy = 18 + (i % 2) * 6;
        const spotCol = i % 2 === 0 ? pal.sporeA : pal.sporeB;
        stampTiled(TW, i * 120 + 50, 65, (mx) => {
          drawPixelMushroom(
            ctx,
            mx,
            H - h,
            BOT,
            capRx,
            capRy,
            pal.farCol,
            pal.skyBot,
            pal.farCol,
            pal.farHi,
            spotCol
          );
          // Crisp bioluminescent mycelium veins climbing stalk
          rect(ctx, mx - 2, H - h + 18, 2, 28, pal.midAccent);
          drawPixelGlowPin(ctx, mx - Math.round(capRx * 0.3), H - h - Math.round(capRy * 0.45), '#ffffff', spotCol, 2);
        });
      }
      break;
    }

    case 'swamp': {
      // Far crooked forked dead cypress trees + eerie will-o'-wisp pixel lanterns
      for (let i = 0; i < 10; i++) {
        const topY = 62 + (i % 3) * 18;
        stampTiled(TW, i * 96 + 44, 60, (tx) => {
          drawPixelGnarledTree(ctx, tx, topY, H + 12, pal.farCol, pal.farHi, i);
          if (i % 2 === 0) {
            drawPixelGlowPin(ctx, tx + (i % 4 === 0 ? 16 : -16), topY + 46, '#ecfccb', pal.midAccent, 3);
          }
        });
      }
      break;
    }

    case 'candy': {
      // Far pastel frosting hills + crisp circular swirl lollipops (upgraded from boxy octagons!)
      for (let i = 0; i < 6; i++) {
        const ly = 132 + (i % 2) * 32;
        const popCol = i % 3 === 0 ? '#f472b6' : i % 3 === 1 ? '#38bdf8' : '#fde047';
        const hiCol = i % 3 === 0 ? '#fbcfe8' : i % 3 === 1 ? '#bae6fd' : '#fef9c3';
        stampTiled(TW, i * 160 + 70, 80, (lx) => {
          // Soft frosting hill dome behind lollipop
          drawPixelEllipse(ctx, lx + 40, H + 10, 68, 56, pal.farCol, 2, true);
          drawPixelEllipse(ctx, lx + 36, H + 10, 56, 48, pal.farHi, 2, true);
          // Lollipop stick + crisp circular candy head + glossy rim & spiral
          rect(ctx, lx - 2, ly, 4, BOT - ly, '#fce7f3');
          drawPixelDisc(ctx, lx, ly - 4, 24, popCol, 2);
          drawPixelRing(ctx, lx, ly - 4, 24, 22, hiCol, 2);
          drawPixelRing(ctx, lx, ly - 4, 15, 11, '#ffffff', 2);
          drawPixelDisc(ctx, lx, ly - 4, 5, '#ffffff', 2);
          rect(ctx, lx - 14, ly - 18, 6, 3, '#ffffff');
        });
      }
      break;
    }

    case 'sakura': {
      // Far tiered pagoda silhouettes with upturned rim eaves & glowing warm paper-lantern windows
      for (let i = 0; i < 3; i++) {
        stampTiled(TW, i * 320 + 130, 80, (px) => {
          for (let t = 0; t < 4; t++) {
            const rw = 76 - t * 12;
            const ry = H - 56 - t * 34;
            rect(ctx, px - (rw >> 1), ry, rw, 8, pal.farCol);
            rect(ctx, px - (rw >> 1) - 6, ry - 4, 8, 6, pal.farCol);
            rect(ctx, px + (rw >> 1) - 2, ry - 4, 8, 6, pal.farCol);
            // Crisp moonlight pink eave rim highlight
            rect(ctx, px - (rw >> 1) - 5, ry - 4, 6, 1, '#fda4af');
            rect(ctx, px + (rw >> 1) - 1, ry - 4, 6, 1, '#fda4af');
            rect(ctx, px - (rw >> 1), ry, rw, 1, pal.farHi);
            rect(ctx, px - ((rw - 18) >> 1), ry + 8, rw - 18, 26, pal.farCol);
            // Warm glowing paper lantern window
            rect(ctx, px - 4, ry + 14, 8, 10, '#fda4af');
            drawPixelGlowPin(ctx, px, ry + 19, '#fef08a', '#fb7185', 2);
          }
          // Pagoda finial spire
          rect(ctx, px - 2, H - 56 - 4 * 34 - 16, 4, 18, pal.farCol);
          rect(ctx, px - 1, H - 56 - 4 * 34 - 18, 2, 4, '#fda4af');
        });
      }
      break;
    }

    case 'toybox': {
      // Playroom checkered wall + stacked colorful LEGO towers with specular stud rim highlights
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 20; c++) {
          if ((r + c) % 2 === 0) {
            ctx.fillRect(c * 48, r * 48, 48, 48);
          }
        }
      }
      const brickCols = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f97316'];
      for (let i = 0; i < 8; i++) {
        const stacks = 3 + (i % 4);
        stampTiled(TW, i * 120 + 54, 60, (bx) => {
          for (let s = 0; s < stacks; s++) {
            const col = brickCols[(i + s) % brickCols.length];
            const by = H - 34 - s * 32;
            bevelRect(ctx, bx - 24, by, 48, 30, col, '#172554');
            // Glossy 1px top highlight + LEGO studs
            rect(ctx, bx - 22, by + 1, 44, 2, 'rgba(255,255,255,0.35)');
            rect(ctx, bx - 18, by - 5, 10, 5, col);
            rect(ctx, bx + 8, by - 5, 10, 5, col);
            rect(ctx, bx - 17, by - 5, 8, 1, '#ffffff');
            rect(ctx, bx + 9, by - 5, 8, 1, '#ffffff');
            if (s === stacks - 1) {
              // Tiny glowing toy-castle window sticker
              rect(ctx, bx - 4, by + 9, 8, 12, '#fef08a');
              rect(ctx, bx - 2, by + 11, 4, 8, '#ffffff');
            }
          }
        });
      }
      break;
    }

    case 'castle': {
      // Far gothic castle spires, pointed turrets, silver moonlight rims & glowing lancet windows
      for (let i = 0; i < 8; i++) {
        const h = 130 + (i % 3) * 44;
        stampTiled(TW, i * 120 + 50, 60, (cx) => {
          rect(ctx, cx - 26, H - h, 52, h + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, cx - 26, H - h, 2, h + PARALLAX_PAD_BOT, pal.farHi);
          if (i % 2 === 0) {
            for (let s = 0; s < 14; s++) {
              const tw = 2 + s * 4;
              rect(ctx, cx - (tw >> 1), H - h - 28 + s * 2, tw, 2, pal.farCol);
              rect(ctx, cx - (tw >> 1), H - h - 28 + s * 2, 2, 2, pal.farHi);
            }
            rect(ctx, cx - 1, H - h - 34, 2, 8, '#cbd5e1');
          } else {
            for (let b = 0; b < 4; b++) {
              rect(ctx, cx - 26 + b * 14, H - h - 10, 8, 10, pal.farCol);
              rect(ctx, cx - 26 + b * 14, H - h - 10, 8, 2, pal.farHi);
            }
          }
          // Glowing pointed tower lancet window + soft stepped amber halo
          rect(ctx, cx - 4, H - h + 24, 8, 18, '#fbbf24');
          rect(ctx, cx - 2, H - h + 20, 4, 4, '#fef08a');
          drawPixelGlowPin(ctx, cx, H - h + 32, '#ffffff', '#fbbf24', 4);
        });
      }
      break;
    }

    case 'crystal': {
      // Far massive faceted crystal spires with specular edges & glowing crystal base pins
      for (let i = 0; i < 10; i++) {
        const h = 104 + (i % 3) * 44;
        const w = 24 + (i % 2) * 8;
        stampTiled(TW, i * 96 + 44, 60, (cx) => {
          drawPixelCrystalSpire(ctx, cx, H + 28, w, h, pal.farCol, pal.farHi, pal.skyBot, false);
          drawPixelGlowPin(
            ctx,
            cx - 2,
            H - Math.round(h * 0.55),
            '#ffffff',
            i % 2 === 0 ? pal.sporeA : pal.sporeB,
            3
          );
        });
      }
      break;
    }

    case 'school': {
      // Classroom wall seams + glowing evening classroom windows with moon, blinds & crisp sill highlights
      for (let x = 0; x < TW; x += 32) {
        rect(ctx, x, -PARALLAX_PAD_TOP, 1, PARALLAX_LAYER_H, 'rgba(255,255,255,0.04)');
      }
      for (let i = 0; i < 5; i++) {
        stampTiled(TW, i * 192 + 50, 96, (wx) => {
          const wy = 46;
          bevelRect(ctx, wx, wy, 74, 96, '#475569', '#0f172a');
          rect(ctx, wx, wy, 74, 2, '#94a3b8');
          rect(ctx, wx + 4, wy + 4, 66, 88, '#1e3a8a');
          rect(ctx, wx + 4, wy + 52, 66, 40, '#3b5ba5');
          if (i % 2 === 0) {
            drawPixelDisc(ctx, wx + 52, wy + 20, 6, '#fef08a', 2);
            rect(ctx, wx + 18, wy + 16, 2, 2, '#ffffff');
            rect(ctx, wx + 28, wy + 28, 2, 2, '#e0f2fe');
          }
          rect(ctx, wx + 35, wy + 4, 4, 88, '#334155');
          rect(ctx, wx + 4, wy + 44, 66, 4, '#334155');
          for (let b = 0; b < 4; b++) {
            rect(ctx, wx + 4, wy + 6 + b * 6, 66, 2, 'rgba(226,232,240,0.45)');
          }
          // Glowing sunset sill rim
          rect(ctx, wx - 2, wy + 94, 78, 3, '#cbd5e1');
        });
      }
      break;
    }

    case 'office': {
      // Far towering midnight city skyline silhouettes with rooftop aviation beacons & lit windows
      for (let i = 0; i < 12; i++) {
        const bw = 46 + (i % 3) * 14;
        const bh = 120 + Math.floor(hash2d(i, 71) * 130);
        const by = H - bh;
        stampTiled(TW, i * 80 + 16, 80, (bx) => {
          rect(ctx, bx, by, bw, bh + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, bx, by, bw, 2, '#475569');
          rect(ctx, bx, by, 2, bh, '#334155');
          // Rooftop spire & glowing red aviation beacon on tall skyscrapers
          if (bh > 180) {
            rect(ctx, bx + (bw >> 1) - 1, by - 16, 2, 16, '#475569');
            drawPixelGlowPin(ctx, bx + (bw >> 1), by - 16, '#fecaca', '#ef4444', 2);
          }
          for (let wy = by + 10; wy < H - 30; wy += 14) {
            for (let wx = bx + 6; wx < bx + bw - 8; wx += 10) {
              const h = hash2d((wx - bx) + i * 17, wy);
              if (h > 0.42) {
                const winCol = h > 0.8 ? '#fef08a' : h > 0.62 ? '#38bdf8' : '#94a3b8';
                rect(ctx, wx, wy, 5, 6, winCol);
              }
            }
          }
        });
      }
      break;
    }

    case 'prison': {
      // Far high barred cellar windows with cold moonlight rims & iron bars
      for (let i = 0; i < 4; i++) {
        stampTiled(TW, i * 240 + 100, 60, (wx) => {
          rect(ctx, wx - 24, 40, 48, 56, '#1e293b');
          rect(ctx, wx - 22, 42, 44, 52, '#334155');
          rect(ctx, wx - 18, 46, 36, 44, '#64748b');
          rect(ctx, wx - 18, 46, 36, 4, '#cbd5e1');
          for (let b = -12; b <= 12; b += 8) {
            rect(ctx, wx + b, 44, 3, 48, '#0f172a');
          }
          rect(ctx, wx - 24, 92, 48, 3, '#475569');
        });
      }
      break;
    }

    case 'pyramid': {
      // Far colossal Great Pyramids with sunlit gold left rim & glowing turquoise scarab shrine niches
      for (let i = 0; i < 4; i++) {
        stampTiled(TW, i * 240 + 120, 140, (px) => {
          const tiers = 16;
          for (let t = 0; t < tiers; t++) {
            const w = 10 + t * 16;
            const py = 108 + t * 14;
            rect(ctx, px - (w >> 1), py, w, 15, pal.farCol);
            rect(ctx, px - (w >> 1), py, w >> 1, 15, pal.farHi);
            rect(ctx, px - (w >> 1), py, 3, 15, '#f59e0b');
          }
          // Glowing pyramid entrance sanctuary pin
          drawPixelGlowPin(ctx, px, 290, '#67e8f9', '#06b6d4', 3);
        });
      }
      break;
    }

    case 'steampunk': {
      // Far smokestacks & rounded brass boiler domes with specular rims & glowing orange furnace sight-glasses
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 70, 70, (sx) => {
          rect(ctx, sx - 28, 152, 56, BOT - 152, pal.farCol);
          drawPixelEllipse(ctx, sx, 152, 28, 18, pal.farCol, 2, true);
          // Specular brass dome rim
          rect(ctx, sx - 20, 142, 12, 3, pal.farHi);
          rect(ctx, sx - 28, 152, 56, 2, pal.farHi);
          rect(ctx, sx + 12, 58, 14, 96, pal.farCol);
          rect(ctx, sx + 10, 56, 18, 4, pal.farHi);
          // Glowing orange furnace porthole
          drawPixelDisc(ctx, sx - 6, 198, 7, '#7c2d12', 2);
          drawPixelGlowPin(ctx, sx - 6, 198, '#fef08a', '#f97316', 3);
        });
      }
      break;
    }

    case 'library': {
      // Far towering infinite mahogany bookshelves with gilded book glints & arched cornice rims
      const spineCols = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#e11d48'];
      for (let i = 0; i < 8; i++) {
        stampTiled(TW, i * 120 + 18, 96, (bx) => {
          rect(ctx, bx, -PARALLAX_PAD_TOP, 88, PARALLAX_LAYER_H, pal.farCol);
          rect(ctx, bx, -PARALLAX_PAD_TOP, 3, PARALLAX_LAYER_H, pal.farHi);
          rect(ctx, bx + 85, -PARALLAX_PAD_TOP, 3, PARALLAX_LAYER_H, '#1e1008');
          for (let shelf = 0; shelf < 10; shelf++) {
            const sy = 16 + shelf * 44;
            rect(ctx, bx + 4, sy + 28, 80, 5, '#4a2c17');
            rect(ctx, bx + 4, sy + 28, 80, 1, pal.farHi);
            for (let bk = 0; bk < 8; bk++) {
              const bh = 16 + Math.floor(hash2d(i * 11 + bk, shelf) * 11);
              const col = spineCols[(i + shelf + bk) % spineCols.length];
              rect(ctx, bx + 6 + bk * 9, sy + 28 - bh, 7, bh, col);
              // Tiny gilded gold-foil spine accent
              if ((i + bk + shelf) % 3 === 0) {
                rect(ctx, bx + 7 + bk * 9, sy + 28 - bh + 3, 5, 2, '#fde047');
              }
            }
          }
        });
      }
      break;
    }

    case 'volcano': {
      // Far volcanic caldera peaks with incandescent orange rim-glow & magma fissures
      for (let i = 0; i < 5; i++) {
        stampTiled(TW, i * 192 + 96, 120, (vx) => {
          for (let t = 0; t < 11; t++) {
            const w = 36 + t * 18;
            const py = 118 + t * 18;
            rect(ctx, vx - (w >> 1), py, w, 19, pal.farCol);
            // Hot rim highlight along upper slopes
            if (t < 6) {
              rect(ctx, vx - (w >> 1), py, 4, 4, '#ea580c');
              rect(ctx, vx + (w >> 1) - 4, py, 4, 4, '#ea580c');
            }
          }
          // Glowing magma fissures running down volcano face
          rect(ctx, vx - 6, 124, 3, 38, '#f97316');
          rect(ctx, vx - 4, 162, 3, 44, '#ea580c');
          rect(ctx, vx + 8, 132, 2, 32, '#f97316');
          rect(ctx, vx - 18, 116, 36, 6, '#f97316');
          rect(ctx, vx - 10, 114, 20, 4, '#fde047');
          drawPixelGlowPin(ctx, vx, 114, '#ffffff', '#f97316', 5);
        });
      }
      break;
    }

    case 'alien': {
      // Far deep-space observation portholes with crisp circular ringed planets & glowing bulkhead conduits
      for (let i = 0; i < 4; i++) {
        stampTiled(TW, i * 240 + 110, 80, (px) => {
          const py = 74;
          bevelRect(ctx, px - 44, py - 34, 88, 68, '#1e3a42', '#041214');
          rect(ctx, px - 42, py - 34, 84, 2, '#2dd4bf');
          rect(ctx, px - 38, py - 28, 76, 56, '#020617');
          for (let s = 0; s < 10; s++) {
            const sx = px - 34 + Math.floor(hash2d(i, s * 3) * 68);
            const sy = py - 24 + Math.floor(hash2d(s * 7, i) * 48);
            rect(ctx, sx, sy, 2, 2, s % 2 === 0 ? '#a7f3d0' : '#ffffff');
          }
          if (i % 2 === 1) {
            drawPixelRingedPlanet(ctx, px, py, 10, '#065f46', '#10b981', '#6ee7b7', '#2dd4bf', '#a7f3d0');
          }
          // Bulkhead diagnostic LED conduit below porthole
          rect(ctx, px - 36, py + 44, 72, 4, '#0f2930');
          drawPixelGlowPin(ctx, px - 22, py + 46, '#6ee7b7', '#10b981', 2);
          drawPixelGlowPin(ctx, px + 22, py + 46, '#fde047', '#f59e0b', 2);
        });
      }
      break;
    }

    case 'cyber': {
      // Far megacity skyline towers with cyan/magenta neon rims, antennas & glowing pixel window grids
      for (let i = 0; i < 12; i++) {
        const tw = 46 + (i % 3) * 14;
        const th = 140 + Math.floor(hash2d(i, 33) * 140);
        const ty = H - th;
        const rim = i % 3 === 0 ? '#06b6d4' : i % 3 === 1 ? '#ec4899' : '#facc15';
        stampTiled(TW, i * 80 + 12, 80, (tx) => {
          rect(ctx, tx, ty, tw, th + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, tx, ty, tw, 3, rim);
          rect(ctx, tx + tw - 2, ty, 2, th, rim);
          // Neon antenna mast
          rect(ctx, tx + (tw >> 1) - 1, ty - 18, 2, 18, '#334155');
          drawPixelGlowPin(ctx, tx + (tw >> 1), ty - 18, '#ffffff', rim, 2);
          // Cyberpunk lit pixel windows
          for (let wy = ty + 14; wy < H - 30; wy += 16) {
            for (let wx = tx + 6; wx < tx + tw - 8; wx += 10) {
              const h = hash2d(i * 19 + (wx - tx), wy);
              if (h > 0.56) {
                rect(ctx, wx, wy, 4, 4, h > 0.82 ? rim : '#38bdf8');
              }
            }
          }
        });
      }
      break;
    }

    case 'ocean': {
      // Far sunken fluted marble Atlantis arches, branching coral fans & glowing pearl sea-anemones
      for (let i = 0; i < 6; i++) {
        const topY = 104 + (i % 2) * 14;
        stampTiled(TW, i * 160 + 50, 96, (ax) => {
          rect(ctx, ax - 10, topY + 10, 18, BOT - topY, pal.farCol);
          rect(ctx, ax - 8, topY + 10, 3, BOT - topY, pal.farHi);
          rect(ctx, ax + 34, topY + 18, 18, BOT - topY, pal.farCol);
          rect(ctx, ax + 36, topY + 18, 3, BOT - topY, pal.farHi);
          rect(ctx, ax - 14, topY + 4, 70, 8, pal.farCol);
          rect(ctx, ax - 12, topY + 2, 66, 3, pal.farHi);
          rect(ctx, ax - 12, topY + 1, 66, 1, '#bae6fd');
          drawPixelEllipse(ctx, ax + 21, topY + 26, 14, 12, pal.skyMid, 2, true);
          // Branching far coral fan + glowing pearl lantern
          drawPixelLimb(ctx, ax + 72, H - 24, ax + 64, H - 56, 5, 2, pal.farHi);
          drawPixelLimb(ctx, ax + 72, H - 24, ax + 82, H - 50, 5, 2, pal.farHi);
          drawPixelGlowPin(ctx, ax + 21, topY + 34, '#e0f2fe', '#38bdf8', 3);
        });
      }
      break;
    }

    case 'astral': {
      // Subtle golden constellation lines & distant floating celestial obelisks
      for (let i = 0; i < 6; i++) {
        const x1 = i * 160 + 40;
        const y1 = 70 + (i % 3) * 32;
        const x2 = x1 + 92;
        const y2 = 54 + ((i + 1) % 3) * 36;
        stampTiled(TW, x1, 110, (px) => {
          ctx.save();
          try {
            ctx.globalAlpha = 0.24;
            drawPixelLimb(ctx, px, y1, px + (x2 - x1), y2, 1, 1, '#a5b4fc');
          } finally {
            ctx.restore();
          }
          drawPixelGlowPin(ctx, px, y1, '#ffffff', '#fde047', 2);
          // Far slender observatory spire
          const sh = 110 + (i % 2) * 38;
          rect(ctx, px + 30, H - sh, 16, sh + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, px + 30, H - sh, 2, sh, pal.farHi);
          rect(ctx, px + 36, H - sh - 12, 4, 12, pal.farHi);
        });
      }
      break;
    }

    case 'graveyard': {
      // Far gothic mausoleums with moonlit gables, glowing crypt windows & crooked dead trees
      for (let i = 0; i < 8; i++) {
        stampTiled(TW, i * 120 + 50, 65, (tx) => {
          if (i % 2 === 0) {
            drawPixelGnarledTree(ctx, tx, 102, H + 12, pal.farCol, pal.farHi, i + 3);
          } else {
            rect(ctx, tx - 22, 164, 44, BOT - 164, pal.farCol);
            rect(ctx, tx - 22, 164, 2, BOT - 164, pal.farHi);
            for (let g = 0; g < 11; g++) {
              const gw = 4 + g * 4;
              rect(ctx, tx - (gw >> 1), 142 + g * 2, gw, 2, pal.farCol);
              rect(ctx, tx - (gw >> 1), 142 + g * 2, 2, 2, pal.farHi);
            }
            rect(ctx, tx - 2, 124, 4, 20, pal.farCol);
            rect(ctx, tx - 8, 130, 16, 4, pal.farCol);
            // Eerie teal glowing crypt window
            drawPixelGlowPin(ctx, tx, 196, '#ccfbf1', '#2dd4bf', 3);
          }
        });
      }
      break;
    }

    case 'palace': {
      // Far towering pale-ivory cathedral spires with needle finials & luminous lancet cutouts
      for (let i = 0; i < 8; i++) {
        const h = 150 + (i % 3) * 44;
        stampTiled(TW, i * 120 + 52, 60, (sx) => {
          rect(ctx, sx - 18, H - h, 36, h + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, sx - 18, H - h, 2, h, '#f8fafc');
          for (let st = 0; st < 16; st++) {
            const sw = 2 + st * 2;
            rect(ctx, sx - (sw >> 1), H - h - 46 + st * 3, sw, 3, st < 5 ? '#f8fafc' : pal.farCol);
          }
          drawPixelGothicWindow(ctx, sx, H - h + 16, 14, 46, pal.farCol, '#cbd5e1', '#e2e8f0', '#ffffff', pal.farCol);
          drawPixelGlowPin(ctx, sx, H - h + 30, '#ffffff', '#bae6fd', 3);
        });
      }
      break;
    }

    case 'matrix': {
      // Terminal vertical perspective grid + far glowing emerald server-rack monoliths
      ctx.fillStyle = 'rgba(34, 197, 94, 0.09)';
      for (let x = 0; x < TW; x += 32) {
        ctx.fillRect(x, -PARALLAX_PAD_TOP, 1, PARALLAX_LAYER_H);
      }
      for (let i = 0; i < 10; i++) {
        const mh = 140 + (i % 3) * 48;
        stampTiled(TW, i * 96 + 24, 60, (mx) => {
          rect(ctx, mx, H - mh, 38, mh + PARALLAX_PAD_BOT, pal.farCol);
          rect(ctx, mx, H - mh, 38, 2, '#22c55e');
          rect(ctx, mx, H - mh, 2, mh, '#15803d');
          // Status LED server blade rows
          for (let row = 0; row < 6; row++) {
            const ry = H - mh + 14 + row * 20;
            rect(ctx, mx + 6, ry, 18, 2, '#14532d');
            if ((i + row) % 2 === 0) {
              drawPixelGlowPin(ctx, mx + 30, ry + 1, '#dcfce7', '#4ade80', 2);
            }
          }
        });
      }
      break;
    }
  }
}

/** Bakes static Mid Architectural / Foliage Layer (0.5x parallax) once per biome onto a seamless 960px tile. */
function bakeMidLayer(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  style: BiomeBackdropStyle
): void {
  const TW = PARALLAX_TILE_W;
  const BOT = H + PARALLAX_PAD_BOT;

  switch (style) {
    case 'forest': {
      // Mid ancient oak trunks with layered multi-cluster canopies & mossy stone arches
      for (let i = 0; i < 6; i++) {
        const archY = 122 + (i % 2) * 26;
        stampTiled(TW, i * 160 + 70, 96, (mx) => {
          if (i % 2 === 0) {
            rect(ctx, mx - 13, 46, 26, BOT - 46, pal.midCol);
            rect(ctx, mx - 11, 46, 4, BOT - 46, pal.farHi);
            drawPixelLimb(ctx, mx - 10, H - 52, mx - 28, H - 14, 8, 4, pal.midCol);
            drawPixelLimb(ctx, mx + 10, H - 52, mx + 26, H - 14, 8, 4, pal.midCol);
            drawPixelLimb(ctx, mx - 6, 62, mx - 28, 38, 7, 4, pal.midCol);
            drawPixelLimb(ctx, mx + 6, 58, mx + 26, 36, 7, 4, pal.midCol);
            drawPixelCanopy(ctx, mx, 32, 1.25, 1.15, pal.farCol, pal.midCol, pal.farHi);
            // Tiny glowing forest lantern suspended on oak branch
            drawPixelGlowPin(ctx, mx + 18, 78, '#fef08a', pal.midAccent, 3);
          } else {
            rect(ctx, mx - 34, archY, 12, BOT - archY, pal.rockDark);
            rect(ctx, mx + 22, archY, 12, BOT - archY, pal.rockDark);
            rect(ctx, mx - 32, archY, 3, BOT - archY, pal.rock);
            for (let dy = 0; dy < 16; dy += 2) {
              const span = Math.round(38 - dy * 0.6);
              rect(ctx, mx - span, archY - 16 + dy, span * 2, 2, dy < 4 ? pal.rockTop : pal.rock);
            }
            drawPixelEllipse(ctx, mx, archY + 8, 20, 14, pal.skyMid, 2, true);
            rect(ctx, mx - 30, archY - 12, 10, 6, pal.midAccent);
            rect(ctx, mx + 14, archY - 14, 12, 5, pal.midAccent);
            rect(ctx, mx - 28, archY - 6, 4, 8, pal.midAccent);
            // Glowing moss rune carved on keystone
            drawPixelGlowPin(ctx, mx, archY - 8, '#bbf7d0', pal.midAccent, 2);
          }
        });
      }
      break;
    }

    case 'temple': {
      // Mid carved sandstone pillars with turquoise/gold hieroglyphs & circular golden sun-disc medallions
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 50, 96, (px) => {
          rect(ctx, px - 14, 24, 28, BOT - 24, pal.midCol);
          rect(ctx, px - 12, 24, 3, BOT - 24, pal.farHi);
          rect(ctx, px - 18, 20, 36, 12, pal.rock);
          rect(ctx, px - 16, 20, 32, 3, pal.rockTrim);
          for (let row = 0; row < 6; row++) {
            const gy = 56 + row * 42;
            rect(ctx, px - 8, gy, 16, 2, pal.farHi);
            rect(ctx, px - 6 + (row % 2) * 4, gy + 5, 6, 6, pal.midAccent);
            rect(ctx, px + 2 - (row % 2) * 4, gy + 7, 4, 4, pal.rockTrim);
          }
          if (i % 2 === 0) {
            const sx = px + 76;
            const sy = 96;
            for (let ray = 0; ray < 8; ray++) {
              const a = (ray * Math.PI) / 4;
              const rx = sx + Math.round(Math.cos(a) * 20);
              const ry = sy + Math.round(Math.sin(a) * 20);
              drawPixelLimb(ctx, sx, sy, rx, ry, 4, 2, pal.rockTrim);
            }
            drawPixelDisc(ctx, sx, sy, 16, pal.midCol, 2);
            drawPixelRing(ctx, sx, sy, 14, 10, pal.midAccent, 2);
            drawPixelDisc(ctx, sx, sy, 8, pal.rockTrim, 2);
            drawPixelGlowPin(ctx, sx, sy, '#ffffff', '#fef08a', 3);
          }
        });
      }
      break;
    }

    case 'snow': {
      // Mid serrated snow-capped conifer silhouettes with frosted rim tips
      for (let i = 0; i < 10; i++) {
        const th = 76 + (i % 3) * 26;
        stampTiled(TW, i * 96 + 44, 60, (tx) => {
          drawPixelNotchedTree(ctx, tx, H - 14, th, pal.midCol, pal.farHi, '#e0f2fe');
          if (i % 3 === 0) {
            drawPixelGlowPin(ctx, tx, H - 14 - th - 4, '#ffffff', '#bae6fd', 2);
          }
        });
      }
      break;
    }

    case 'fungal': {
      // Mid luminous domed spotted mushrooms
      for (let i = 0; i < 6; i++) {
        const glow = i % 2 === 0 ? pal.sporeA : pal.sporeB;
        const my = 158 + (i % 3) * 26;
        stampTiled(TW, i * 160 + 60, 70, (mx) => {
          drawPixelMushroom(ctx, mx, my, BOT, 36, 24, pal.midCol, pal.farCol, pal.midCol, pal.rockTop, glow);
          drawPixelGlowPin(ctx, mx + 10, my - 10, '#ffffff', glow, 3);
        });
      }
      break;
    }

    case 'swamp': {
      // Mid gnarled willow trunks, arched mangrove roots & eerie glowing hollow eyes
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 60, 80, (mx) => {
          rect(ctx, mx - 11, -PARALLAX_PAD_TOP, 22, PARALLAX_LAYER_H, pal.midCol);
          rect(ctx, mx - 9, -PARALLAX_PAD_TOP, 3, PARALLAX_LAYER_H, pal.farHi);
          drawPixelLimb(ctx, mx - 6, H - 72, mx - 34, H - 18, 9, 4, pal.midCol);
          drawPixelLimb(ctx, mx + 6, H - 68, mx + 34, H - 18, 9, 4, pal.midCol);
          drawPixelLimb(ctx, mx - 4, H - 50, mx - 20, H - 12, 6, 3, pal.farCol);
          drawPixelLimb(ctx, mx + 4, H - 48, mx + 22, H - 12, 6, 3, pal.farCol);
          if (i % 2 === 1) {
            // Tiny glowing firefly eyes peeking out of trunk knot
            rect(ctx, mx - 5, 198, 10, 12, '#07120c');
            rect(ctx, mx - 3, 202, 2, 2, '#bef264');
            rect(ctx, mx + 1, 202, 2, 2, '#bef264');
          }
        });
      }
      break;
    }

    case 'candy': {
      // Mid striped candy-cane columns with frosted rim icing & pastel gumdrop lights
      for (let i = 0; i < 5; i++) {
        stampTiled(TW, i * 192 + 80, 70, (cx) => {
          rect(ctx, cx - 10, 36, 20, BOT - 36, '#fff1f2');
          for (let s = 0; s < 18; s++) {
            const sy = 40 + s * 22;
            rect(ctx, cx - 10, sy, 20, 8, i % 2 === 0 ? '#f43f5e' : '#38bdf8');
          }
          // Specular vertical glaze highlight
          rect(ctx, cx - 7, 36, 3, BOT - 36, 'rgba(255,255,255,0.55)');
          rect(ctx, cx - 10, 22, 34, 14, '#fff1f2');
          rect(ctx, cx - 10, 22, 34, 2, '#ffffff');
          rect(ctx, cx + 14, 28, 12, 22, '#f43f5e');
          drawPixelGlowPin(ctx, cx + 20, 52, '#ffffff', '#fef08a', 3);
        });
      }
      break;
    }

    case 'sakura': {
      // Mid dark crimson torii gates with hanging lanterns & layered cherry-blossom trees
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 80, 96, (gx) => {
          if (i % 2 === 0) {
            rect(ctx, gx - 34, 128, 10, BOT - 128, '#9f1239');
            rect(ctx, gx + 24, 128, 10, BOT - 128, '#9f1239');
            rect(ctx, gx - 32, 128, 2, BOT - 128, '#fb7185');
            rect(ctx, gx - 48, 120, 96, 10, '#be123c');
            rect(ctx, gx - 54, 114, 108, 6, '#1f1024');
            rect(ctx, gx - 54, 113, 108, 1, '#fda4af');
            rect(ctx, gx - 58, 110, 10, 6, '#1f1024');
            rect(ctx, gx + 48, 110, 10, 6, '#1f1024');
            rect(ctx, gx - 38, 146, 76, 8, '#9f1239');
            rect(ctx, gx - 5, 130, 10, 18, '#facc15');
            // Hanging red shrine lanterns under crossbeam
            drawPixelGlowPin(ctx, gx - 20, 158, '#fef08a', '#fb7185', 3);
            drawPixelGlowPin(ctx, gx + 20, 158, '#fef08a', '#fb7185', 3);
          } else {
            drawPixelLimb(ctx, gx - 2, BOT, gx + 4, 152, 14, 9, '#2e1a2b');
            drawPixelLimb(ctx, gx + 4, 156, gx - 24, 116, 7, 4, '#2e1a2b');
            drawPixelLimb(ctx, gx + 4, 152, gx + 26, 114, 7, 4, '#2e1a2b');
            drawPixelCanopy(ctx, gx, 106, 1.18, 1.05, '#be185d', '#f472b6', '#fce7f3');
          }
        });
      }
      break;
    }

    case 'toybox': {
      // Mid static wooden toy shelf rails & pastel bunting pennants (bobbing dice animate live on top!)
      rect(ctx, 0, 254, TW, 8, '#92400e');
      rect(ctx, 0, 254, TW, 2, '#f59e0b');
      const flagCols = ['#ef4444', '#facc15', '#38bdf8', '#4ade80', '#f472b6'];
      for (let f = 0; f < 16; f++) {
        const fx = f * 60 + 20;
        const col = flagCols[f % flagCols.length];
        rect(ctx, fx, 14, 16, 4, col);
        rect(ctx, fx + 3, 18, 10, 4, col);
        rect(ctx, fx + 6, 22, 4, 4, col);
      }
      break;
    }

    case 'castle': {
      // Mid stone colonnade + pointed Gothic arched stained-glass windows + sconce brackets (banners wave live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 40, 110, (px) => {
          rect(ctx, px - 14, -PARALLAX_PAD_TOP, 28, PARALLAX_LAYER_H, pal.midCol);
          rect(ctx, px - 12, -PARALLAX_PAD_TOP, 3, PARALLAX_LAYER_H, pal.farHi);
          // Stone capital ring & glowing torch sconce
          rect(ctx, px - 18, 76, 36, 8, pal.rock);
          rect(ctx, px - 18, 76, 36, 2, pal.farHi);
          drawPixelGlowPin(ctx, px + 18, 144, '#fef08a', '#f97316', 4);
          // Pointed Gothic arched stained-glass window between columns
          const wx = px + 80;
          drawPixelGothicWindow(
            ctx,
            wx,
            52,
            32,
            82,
            '#1e1b4b',
            '#881337',
            '#be123c',
            '#fda4af',
            '#0f172a'
          );
        });
      }
      break;
    }

    case 'crystal': {
      // Mid glittering faceted amethyst & cyan ceiling stalactites + floor crystal clusters
      for (let i = 0; i < 8; i++) {
        const colA = i % 2 === 0 ? '#a855f7' : '#ec4899';
        const colHi = i % 2 === 0 ? '#e9d5ff' : '#fbcfe8';
        const colDark = i % 2 === 0 ? '#6b21a8' : '#9d174d';
        stampTiled(TW, i * 120 + 48, 80, (cx) => {
          drawPixelCrystalSpire(ctx, cx, -PARALLAX_PAD_TOP, 22, 62 + PARALLAX_PAD_TOP + (i % 3) * 18, colA, colHi, colDark, true);
          drawPixelCrystalSpire(ctx, cx - 14, -PARALLAX_PAD_TOP, 12, 34 + PARALLAX_PAD_TOP + (i % 2) * 14, '#06b6d4', '#cffafe', '#155e75', true);
          const baseY = H + 26;
          drawPixelCrystalSpire(ctx, cx + 38, baseY, 24, 114 + (i % 2) * 26, colA, colHi, colDark, false);
          drawPixelCrystalSpire(ctx, cx + 20, baseY, 16, 78 + (i % 3) * 14, '#38bdf8', '#e0f2fe', '#0369a1', false);
          drawPixelCrystalSpire(ctx, cx + 54, baseY, 14, 62, colA, colHi, colDark, false);
          drawPixelGlowPin(ctx, cx + 38, baseY - 96, '#ffffff', colHi, 3);
        });
      }
      break;
    }

    case 'school': {
      // Classroom tiled wainscoting + green chalkboards + wall clocks + steel hallway lockers
      rect(ctx, 0, 232, TW, BOT - 232, '#2a374f');
      rect(ctx, 0, 228, TW, 6, '#92673d');
      rect(ctx, 0, 228, TW, 2, '#d97706');
      for (let i = 0; i < 4; i++) {
        stampTiled(TW, i * 240 + 36, 140, (bx) => {
          if (i % 2 === 0) {
            const by = 92;
            bevelRect(ctx, bx, by, 128, 72, '#925c33', '#1c1917');
            rect(ctx, bx + 5, by + 5, 118, 60, '#14532d');
            rect(ctx, bx + 7, by + 7, 114, 56, '#166534');
            rect(ctx, bx + 14, by + 16, 38, 2, '#f8fafc');
            rect(ctx, bx + 14, by + 23, 52, 2, '#e2e8f0');
            rect(ctx, bx + 14, by + 30, 30, 2, '#fef08a');
            rect(ctx, bx + 74, by + 16, 36, 2, '#f8fafc');
            rect(ctx, bx + 74, by + 24, 24, 2, '#fda4af');
            rect(ctx, bx + 80, by + 36, 20, 2, '#67e8f9');
            rect(ctx, bx + 80, by + 36, 2, 16, '#67e8f9');
            rect(ctx, bx + 82, by + 50, 18, 2, '#67e8f9');
            rect(ctx, bx + 2, by + 68, 124, 5, '#b45309');
            rect(ctx, bx + 18, by + 65, 10, 3, '#ffffff');
            rect(ctx, bx + 34, by + 65, 14, 4, '#f59e0b');
            // Round classroom clock above chalkboard
            drawPixelDisc(ctx, bx + 64, by - 18, 11, '#f8fafc', 2);
            drawPixelDisc(ctx, bx + 64, by - 18, 8, '#e2e8f0', 2);
            rect(ctx, bx + 63, by - 23, 2, 6, '#0f172a');
            rect(ctx, bx + 63, by - 18, 6, 2, '#ef4444');
          } else {
            const ly = 112;
            for (let l = 0; l < 3; l++) {
              const lx = bx + l * 30;
              bevelRect(ctx, lx, ly, 28, 124, '#475569', '#0f172a');
              rect(ctx, lx + 2, ly + 1, 24, 2, '#94a3b8');
              rect(ctx, lx + 6, ly + 10, 16, 2, '#1e293b');
              rect(ctx, lx + 6, ly + 15, 16, 2, '#1e293b');
              rect(ctx, lx + 6, ly + 20, 16, 2, '#1e293b');
              rect(ctx, lx + 20, ly + 56, 3, 10, '#cbd5e1');
              rect(ctx, lx + 9, ly + 30, 10, 4, '#fef08a');
            }
          }
        });
      }
      break;
    }

    case 'office': {
      // Mid cubicle dividers, desks, glowing computer monitors & ceiling fluorescent fixtures
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 20, 130, (cx) => {
          // Ceiling fixture housing (tube flickers live)
          rect(ctx, cx + 20, 16, 78, 8, '#334155');
          const cy = 178;
          bevelRect(ctx, cx, cy, 118, 92, '#334155', '#0f172a');
          rect(ctx, cx + 2, cy + 2, 114, 6, '#64748b');
          rect(ctx, cx + 2, cy + 2, 114, 1, '#94a3b8');
          rect(ctx, cx + 6, cy + 54, 106, 8, '#94a3b8');
          bevelRect(ctx, cx + 22, cy + 22, 36, 26, '#0f172a', '#020617');
          const screenCol = i % 2 === 0 ? '#0ea5e9' : '#10b981';
          rect(ctx, cx + 25, cy + 25, 30, 20, screenCol);
          rect(ctx, cx + 28, cy + 29, 18, 2, '#e0f2fe');
          rect(ctx, cx + 28, cy + 34, 22, 2, '#bae6fd');
          rect(ctx, cx + 28, cy + 39, 14, 2, '#fef08a');
          rect(ctx, cx + 37, cy + 48, 6, 6, '#475569');
          drawPixelGlowPin(ctx, cx + 40, cy + 34, '#e0f2fe', screenCol, 5);
          rect(ctx, cx + 74, cy + 44, 8, 10, '#f8fafc');
          rect(ctx, cx + 82, cy + 46, 3, 5, '#f8fafc');
          rect(ctx, cx + 74, cy + 16, 9, 9, '#fde047');
          rect(ctx, cx + 86, cy + 20, 9, 9, '#f472b6');
          rect(ctx, cx + 98, cy + 15, 9, 9, '#67e8f9');
        });
      }
      break;
    }

    case 'prison': {
      // Mid stone pillars, iron cell-bar archways & glowing wall braziers (chains sway live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 40, 110, (cx) => {
          rect(ctx, cx - 12, -PARALLAX_PAD_TOP, 24, PARALLAX_LAYER_H, pal.midCol);
          rect(ctx, cx - 10, -PARALLAX_PAD_TOP, 3, PARALLAX_LAYER_H, pal.farHi);
          // Glowing wall torch brazier on pillar
          rect(ctx, cx + 10, 156, 8, 4, '#1e293b');
          drawPixelGlowPin(ctx, cx + 14, 150, '#fef08a', '#f97316', 4);
          // Iron cell-bar archway
          const gx = cx + 76;
          rect(ctx, gx - 34, 118, 68, 10, '#1e293b');
          rect(ctx, gx - 34, 118, 68, 2, '#475569');
          for (let b = -28; b <= 28; b += 11) {
            rect(ctx, gx + b, 124, 4, BOT - 124, '#334155');
            rect(ctx, gx + b, 124, 1, BOT - 124, '#64748b');
          }
        });
      }
      break;
    }

    case 'pyramid': {
      // Mid sandstone hieroglyph pillars with lapis lazuli trims & glowing golden braziers
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 70, 60, (cx) => {
          rect(ctx, cx - 16, 20, 32, BOT - 20, pal.midCol);
          rect(ctx, cx - 14, 20, 4, BOT - 20, pal.farHi);
          rect(ctx, cx - 22, 16, 44, 14, '#ca8a04');
          rect(ctx, cx - 22, 16, 44, 2, '#fef08a');
          rect(ctx, cx - 20, 30, 40, 4, '#2563eb');
          for (let r = 0; r < 5; r++) {
            const ry = 54 + r * 46;
            rect(ctx, cx - 10, ry, 20, 3, '#facc15');
            rect(ctx, cx - 6, ry + 7, 12, 8, '#eab308');
            rect(ctx, cx - 2, ry + 9, 4, 4, '#22d3ee');
          }
          if (i % 2 === 0) {
            drawPixelGlowPin(ctx, cx, 108, '#ffffff', '#22d3ee', 3);
          }
        });
      }
      break;
    }

    case 'steampunk': {
      // Mid riveted copper pipes, flange rings & pressure gauges (rotating pixel gears render live on top!)
      for (let i = 0; i < 6; i++) {
        const gy = 112 + (i % 2) * 76;
        stampTiled(TW, i * 160 + 80, 90, (gx) => {
          rect(ctx, gx - 80, gy - 6, 160, 12, '#78350f');
          rect(ctx, gx - 80, gy - 4, 160, 3, '#d97706');
          rect(ctx, gx - 80, gy - 5, 160, 1, '#fde68a');
          rect(ctx, gx - 50, gy - 8, 6, 16, '#92400e');
          rect(ctx, gx + 44, gy - 8, 6, 16, '#92400e');
          // Brass pressure gauge dial on alternating pipes
          if (i % 2 === 0) {
            drawPixelDisc(ctx, gx + 62, gy - 14, 7, '#b45309', 2);
            drawPixelDisc(ctx, gx + 62, gy - 14, 5, '#fef3c7', 2);
            rect(ctx, gx + 62, gy - 17, 2, 4, '#dc2626');
          }
        });
      }
      break;
    }

    case 'library': {
      // Mid warm hanging golden reading lanterns & arched gothic wooden gallery ribs (spellbooks bob live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 100, 60, (lx) => {
          rect(ctx, lx, -PARALLAX_PAD_TOP, 2, 62 + PARALLAX_PAD_TOP, '#d97706');
          rect(ctx, lx - 6, 62, 14, 16, '#facc15');
          rect(ctx, lx - 8, 60, 18, 3, '#92400e');
          rect(ctx, lx - 3, 66, 8, 8, '#ffffff');
          drawPixelGlowPin(ctx, lx + 1, 70, '#ffffff', '#facc15', 6);
        });
      }
      break;
    }

    case 'volcano': {
      // Mid obsidian pillars flanking molten lava waterfalls with glowing fissure rims (molten streaks flow live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 80, 60, (lx) => {
          rect(ctx, lx - 36, -PARALLAX_PAD_TOP, 22, PARALLAX_LAYER_H, '#1c1010');
          rect(ctx, lx + 14, -PARALLAX_PAD_TOP, 22, PARALLAX_LAYER_H, '#1c1010');
          // Incandescent magma reflection rim on inner obsidian walls
          rect(ctx, lx - 16, -PARALLAX_PAD_TOP, 2, PARALLAX_LAYER_H, '#ea580c');
          rect(ctx, lx + 14, -PARALLAX_PAD_TOP, 2, PARALLAX_LAYER_H, '#ea580c');
          // Lava waterfall base core
          rect(ctx, lx - 14, -PARALLAX_PAD_TOP, 28, PARALLAX_LAYER_H, '#dc2626');
          rect(ctx, lx - 8, -PARALLAX_PAD_TOP, 16, PARALLAX_LAYER_H, '#f97316');
        });
      }
      break;
    }

    case 'alien': {
      // Mid metallic UFO hull ribs & glowing emerald stasis pod housings (floating alien + radar animate live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 40, 100, (ux) => {
          rect(ctx, ux - 10, -PARALLAX_PAD_TOP, 20, PARALLAX_LAYER_H, '#163138');
          rect(ctx, ux - 8, -PARALLAX_PAD_TOP, 4, PARALLAX_LAYER_H, '#2dd4bf');
          const sx = ux + 60;
          const sy = 136;
          bevelRect(ctx, sx - 20, sy - 14, 40, 12, '#334155', '#041214');
          bevelRect(ctx, sx - 20, sy + 76, 40, 14, '#334155', '#041214');
          rect(ctx, sx - 16, sy - 2, 32, 78, '#065f46');
          rect(ctx, sx - 12, sy + 2, 24, 70, '#10b981');
          rect(ctx, sx - 10, sy + 4, 3, 64, '#6ee7b7');
        });
      }
      break;
    }

    case 'cyber': {
      // Mid skybridge girder + neon billboard frames (blinking neon bars & rain animate live!)
      rect(ctx, 0, 218, TW, 12, '#1e1b4b');
      rect(ctx, 0, 218, TW, 2, '#f472b6');
      rect(ctx, 0, 222, TW, 3, '#22d3ee');
      for (let i = 0; i < 6; i++) {
        const by = 56 + (i % 3) * 38;
        const neon = i % 3 === 0 ? '#22d3ee' : i % 3 === 1 ? '#f472b6' : '#fde047';
        stampTiled(TW, i * 160 + 48, 80, (bx) => {
          bevelRect(ctx, bx, by, 58, 36, '#0f172a', neon);
          rect(ctx, bx + 28, by + 36, 4, 218 - (by + 36), '#1e293b');
        });
      }
      break;
    }

    case 'ocean': {
      // Mid sunken seabed coral shelves & glowing pearl clusters (swaying kelp & bubbles animate live!)
      for (let i = 0; i < 8; i++) {
        stampTiled(TW, i * 120 + 40, 70, (ox) => {
          drawPixelEllipse(ctx, ox, H + 12, 54, 26, pal.midCol, 2, true);
          drawPixelEllipse(ctx, ox - 8, H + 10, 38, 16, pal.farHi, 2, true);
          if (i % 2 === 0) {
            drawPixelGlowPin(ctx, ox + 12, H - 14, '#ffffff', '#5eead4', 3);
          }
        });
      }
      break;
    }

    case 'astral': {
      // Mid celestial observatory pillars & stained-glass lancets (floating star rings bob live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 40, 80, (ox) => {
          rect(ctx, ox - 12, 56, 24, BOT - 56, pal.midCol);
          rect(ctx, ox - 10, 56, 3, BOT - 56, pal.farHi);
          rect(ctx, ox - 16, 52, 32, 6, pal.farHi);
          rect(ctx, ox - 16, 52, 32, 2, '#e0e7ff');
          drawPixelGothicWindow(ctx, ox, 76, 12, 54, pal.midCol, '#312e81', '#6366f1', '#c7d2fe', pal.midCol);
        });
      }
      break;
    }

    case 'graveyard': {
      // Mid wrought-iron spear-tipped fence & rounded-arch glowing-cross tombstones
      for (let f = 0; f < 40; f++) {
        const fx = f * 24 + 6;
        rect(ctx, fx, 232, 3, 120, '#181526');
        rect(ctx, fx - 1, 228, 5, 4, '#475569');
        rect(ctx, fx, 224, 3, 4, '#94a3b8');
      }
      rect(ctx, 0, 246, TW, 4, '#181526');
      for (let i = 0; i < 6; i++) {
        const gy = 216 + (i % 2) * 14;
        stampTiled(TW, i * 160 + 64, 50, (gx) => {
          drawPixelEllipse(ctx, gx, gy + 4, 16, 10, '#475569', 2, true);
          rect(ctx, gx - 12, gy - 4, 24, 2, '#94a3b8');
          bevelRect(ctx, gx - 16, gy + 2, 32, 46, '#475569', '#0f172a');
          rect(ctx, gx - 2, gy + 8, 4, 18, '#2dd4bf');
          rect(ctx, gx - 8, gy + 13, 16, 4, '#2dd4bf');
          drawPixelGlowPin(ctx, gx, gy + 15, '#ccfbf1', '#2dd4bf', 3);
        });
      }
      break;
    }

    case 'palace': {
      // Mid white-gold filigree columns with crown moldings & luminous soul-totem niches (saw blades spin live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 40, 60, (px) => {
          rect(ctx, px - 12, -PARALLAX_PAD_TOP, 24, PARALLAX_LAYER_H, '#64748b');
          rect(ctx, px - 8, -PARALLAX_PAD_TOP, 16, PARALLAX_LAYER_H, '#cbd5e1');
          rect(ctx, px - 2, -PARALLAX_PAD_TOP, 4, PARALLAX_LAYER_H, '#ffffff');
          // Filigree crown band & pale glowing soul emblem
          rect(ctx, px - 16, 86, 32, 6, '#e2e8f0');
          rect(ctx, px - 16, 86, 32, 2, '#ffffff');
          drawPixelGlowPin(ctx, px, 148, '#ffffff', '#38bdf8', 3);
        });
      }
      break;
    }

    case 'matrix': {
      // Mid translucent terminal bus lines & glowing node junctions (code rain & cubes animate live!)
      for (let i = 0; i < 6; i++) {
        stampTiled(TW, i * 160 + 60, 40, (mx) => {
          rect(ctx, mx, -PARALLAX_PAD_TOP, 2, PARALLAX_LAYER_H, 'rgba(34, 197, 94, 0.16)');
          drawPixelGlowPin(ctx, mx + 1, 88 + (i % 3) * 64, '#dcfce7', '#22c55e', 2);
        });
      }
      break;
    }
  }
}

/** Bounded LRU (max 6 biomes) offscreen multi-layer parallax cache keyed by `${biome.id}:${W}x${H}`. */
function getOrBakeBiomeBackdrop(biome: BiomeDef): BiomeBackdropCacheEntry | null {
  if (typeof document === 'undefined') return null;
  const key = `${biome.id}:${W}x${H}`;
  const cached = biomeBackdropCache.get(key);
  if (cached) {
    // Promote to most-recently-used
    biomeBackdropCache.delete(key);
    biomeBackdropCache.set(key, cached);
    return cached;
  }

  // Enforce strict bounded LRU capacity
  while (biomeBackdropCache.size >= MAX_BIOME_BACKDROP_CACHE) {
    const oldestKey = biomeBackdropCache.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = biomeBackdropCache.get(oldestKey);
    if (evicted) disposeBackdropEntry(evicted);
    biomeBackdropCache.delete(oldestKey);
  }

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = W;
  skyCanvas.height = H;
  const skyCtx = skyCanvas.getContext('2d');
  if (!skyCtx) {
    skyCanvas.width = 0;
    skyCanvas.height = 0;
    return null;
  }
  skyCtx.imageSmoothingEnabled = false;
  drawSteppedSky(skyCtx, biome.palette, biome.backdropStyle);

  const farCanvas = document.createElement('canvas');
  farCanvas.width = PARALLAX_TILE_W;
  farCanvas.height = PARALLAX_LAYER_H;
  const farCtx = farCanvas.getContext('2d');
  if (!farCtx) {
    skyCanvas.width = 0;
    skyCanvas.height = 0;
    farCanvas.width = 0;
    farCanvas.height = 0;
    return null;
  }
  farCtx.imageSmoothingEnabled = false;
  farCtx.save();
  try {
    farCtx.translate(0, PARALLAX_PAD_TOP);
    bakeFarLayer(farCtx, biome.palette, biome.backdropStyle);
  } finally {
    farCtx.restore();
  }

  const midCanvas = document.createElement('canvas');
  midCanvas.width = PARALLAX_TILE_W;
  midCanvas.height = PARALLAX_LAYER_H;
  const midCtx = midCanvas.getContext('2d');
  if (!midCtx) {
    skyCanvas.width = 0;
    skyCanvas.height = 0;
    farCanvas.width = 0;
    farCanvas.height = 0;
    midCanvas.width = 0;
    midCanvas.height = 0;
    return null;
  }
  midCtx.imageSmoothingEnabled = false;
  midCtx.save();
  try {
    midCtx.translate(0, PARALLAX_PAD_TOP);
    bakeMidLayer(midCtx, biome.palette, biome.backdropStyle);
  } finally {
    midCtx.restore();
  }

  const entry: BiomeBackdropCacheEntry = { skyCanvas, farCanvas, midCanvas };
  biomeBackdropCache.set(key, entry);
  return entry;
}

export function drawBiomeParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  biome: BiomeDef,
  camX: number,
  camY: number,
  now: number,
  bossAuraColor?: string
): void {
  const pal = biome.palette;
  const style = biome.backdropStyle;
  const farX = camX * 0.22;
  const farY = Math.round(camY * 0.06);
  const midX = camX * 0.5;
  const midY = Math.round(camY * 0.14);
  const clampedFarY = Math.max(-PARALLAX_PAD_TOP, Math.min(PARALLAX_PAD_BOT - 4, farY));
  const clampedMidY = Math.max(-PARALLAX_PAD_TOP, Math.min(PARALLAX_PAD_BOT - 4, midY));

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 0. Optional Studio 1280×720 Dark-Value HD Biome Parallax Backdrop (preserves combat readability!)
    const hdBiomeId = DUNGEON_BIOME_HD_IDS[style];
    const hdPanW = Math.round(W * 1.14);
    const hdPanH = Math.round(H * 1.1);
    const maxPanX = hdPanW - W;
    const maxPanY = hdPanH - H;
    const panX = Math.max(0, Math.min(maxPanX, Math.round(maxPanX * 0.5 + (camX - 180) * 0.08)));
    const panY = Math.max(0, Math.min(maxPanY, Math.round(maxPanY * 0.5 + (camY - 90) * 0.05)));
    let drewHdBiome = false;
    ctx.save();
    try {
      ctx.translate(-panX, -panY);
      drewHdBiome = drawHdInstanceBackdrop(ctx, hdBiomeId, hdPanW, hdPanH, {
        darkenAlpha: 0.16,
      });
    } finally {
      ctx.restore();
    }

    if (drewHdBiome) {
      // Keep live diagonal volumetric light shafts, Boss aura pulse & 60 FPS ambient particles!
      if (
        style === 'forest' ||
        style === 'temple' ||
        style === 'fungal' ||
        style === 'crystal' ||
        style === 'school' ||
        style === 'prison' ||
        style === 'pyramid' ||
        style === 'library' ||
        style === 'ocean' ||
        style === 'astral' ||
        style === 'palace'
      ) {
        drawLightBeams(ctx, pal.beamRgba, camX, now);
      }
      if (bossAuraColor) {
        drawBossAuraPulse(ctx, bossAuraColor, now);
      }
      const hdMoteCount = style === 'snow' || style === 'sakura' ? 28 : 18;
      for (let i = 0; i < hdMoteCount; i++) {
        const bx = hash2d(i, 311) * (W + 64);
        const by = hash2d(i, 619) * (H + 64);
        let dx = now * 0.012 * (i % 2 === 0 ? 1 : -0.7);
        let dy = Math.sin(now * 0.002 + i * 1.9) * 12;
        if (style === 'snow') {
          dx = Math.sin(now * 0.0015 + i) * 18 - now * 0.012;
          dy = now * 0.032;
        } else if (style === 'sakura') {
          dx = -now * 0.026 + Math.sin(now * 0.002 + i) * 14;
          dy = now * 0.022;
        } else if (style === 'volcano' || style === 'steampunk') {
          dy = -now * 0.035;
        } else if (style === 'ocean') {
          dy = -now * 0.028;
        }
        const mx = Math.round(wrap(bx + dx - camX * 0.72, W + 32) - 16);
        const my = Math.round(wrap(by + dy - camY * 0.5, H + 32) - 16);
        const col = i % 2 === 0 ? pal.sporeA : pal.sporeB;
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(now * 0.004 + i * 1.3);
        rect(ctx, mx, my, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2, col);
      }
      ctx.globalAlpha = 1;
      return;
    }

  const cached = getOrBakeBiomeBackdrop(biome);

  // 1. Cached Sky + 4×4 Bayer Dithering + Horizon Mist + Static Stars (1 drawImage!)
  if (cached) {
    ctx.drawImage(cached.skyCanvas, 0, 0);
  } else {
    drawSteppedSky(ctx, pal, style);
  }

  // 2. Live Sky-Layer Celestial Bodies & Atmospheric Ribbons (slow parallax)
  switch (style) {
    case 'snow': {
      ctx.save();
      try {
        for (let band = 0; band < 3; band++) {
          const col = band === 0 ? '#34d399' : band === 1 ? '#38bdf8' : '#a78bfa';
          ctx.fillStyle = col;
          for (let x = 0; x < W; x += 8) {
            const wave = Math.sin(x * 0.015 + now * 0.001 + band * 1.8) * 18;
            const ay = 36 + band * 20 + wave;
            ctx.globalAlpha = 0.14 + 0.08 * Math.sin(x * 0.03 - now * 0.002 + band);
            ctx.fillRect(x, Math.round(ay), 8, 22);
          }
        }
      } finally {
        ctx.restore();
      }
      break;
    }
    case 'sakura': {
      const moonX = Math.round(wrap(460 - farX * 0.25, W + 120) - 60);
      drawPixelCelestialDisc(ctx, moonX, 66, 34, '#fda4af', '#fecdd3', '#fff1f2', '#ffffff', '#fda4af');
      break;
    }
    case 'castle': {
      const mx = Math.round(wrap(510 - farX * 0.2, W + 100) - 50);
      drawPixelCelestialDisc(ctx, mx, 58, 26, '#94a3b8', '#cbd5e1', '#e2e8f0', '#ffffff', '#94a3b8');
      break;
    }
    case 'pyramid': {
      const sunX = Math.round(wrap(320 - farX * 0.15, W + 120) - 60);
      drawPixelCelestialDisc(ctx, sunX, 64, 29, '#f97316', '#f59e0b', '#fde047', '#fef9c3');
      break;
    }
    case 'ocean': {
      for (let c = 0; c < 12; c++) {
        const cx = Math.round(wrap(c * 64 + Math.sin(now * 0.001 + c) * 14 - farX, W + 64) - 32);
        rect(ctx, cx, 8 + (c % 3) * 8, 36, 4, 'rgba(186, 230, 253, 0.22)');
      }
      break;
    }
    case 'astral': {
      for (let s = 0; s < 28; s++) {
        const sx = Math.round(wrap(hash2d(s, 17) * W - farX * 0.3, W));
        const sy = Math.round(hash2d(s, 53) * (H - 60));
        const tw = Math.sin(now * 0.004 + s * 2.1) > 0.25;
        const col = s % 3 === 0 ? '#fde047' : '#e0e7ff';
        if (tw && s % 3 === 0) {
          rect(ctx, sx - 2, sy, 5, 1, col);
          rect(ctx, sx, sy - 2, 1, 5, col);
        } else if (tw) {
          rect(ctx, sx, sy, 2, 2, col);
        }
      }
      const px = Math.round(wrap(460 - farX * 0.2, W + 160) - 80);
      drawPixelRingedPlanet(ctx, px, 76, 30, '#312e81', '#4338ca', '#818cf8', '#a5b4fc', '#facc15');
      break;
    }
    case 'graveyard': {
      const mx = Math.round(wrap(480 - farX * 0.18, W + 140) - 70);
      drawPixelCelestialDisc(ctx, mx, 68, 34, '#be123c', '#9f1239', '#e11d48', '#fda4af', '#881337');
      break;
    }
  }

  // 3. Cached Far Silhouette Layer (1–2 drawImage calls!)
  if (cached) {
    blitTiledLayer(ctx, cached.farCanvas, farX, -PARALLAX_PAD_TOP - clampedFarY);
  }

  // 4. Live Far-Attached Animations & Volumetric Diagonal Light Shafts
  if (
    style === 'forest' ||
    style === 'temple' ||
    style === 'fungal' ||
    style === 'crystal' ||
    style === 'school' ||
    style === 'prison' ||
    style === 'pyramid' ||
    style === 'library' ||
    style === 'ocean' ||
    style === 'astral' ||
    style === 'palace'
  ) {
    drawLightBeams(ctx, pal.beamRgba, camX, now);
  }

  if (style === 'swamp') {
    for (let i = 0; i < 10; i++) {
      const topY = 62 + (i % 3) * 18 - clampedFarY;
      const sway = Math.round(Math.sin(now * 0.0016 + i) * 2);
      for (const tx of tileScreenX(i * 96 + 44, farX, 60)) {
        rect(ctx, tx - 18 + sway, topY + 38, 2, 24, pal.farHi);
        rect(ctx, tx + 16 - sway, topY + 32, 2, 20, pal.farHi);
      }
    }
  } else if (style === 'steampunk') {
    for (let i = 0; i < 6; i++) {
      const p = (now * 0.001 + i * 0.4) % 1;
      for (const sx of tileScreenX(i * 160 + 70, farX, 70)) {
        ctx.save();
        try {
          ctx.globalAlpha = (1 - p) * 0.28;
          drawPixelDisc(
            ctx,
            sx + 18 + Math.round(p * 18),
            46 - Math.round(p * 34) - clampedFarY,
            Math.round(6 + p * 6),
            '#e2e8f0',
            2
          );
        } finally {
          ctx.restore();
        }
      }
    }
  }

  // 5. Cached Mid Architectural / Foliage Layer (1–2 drawImage calls!)
  if (cached) {
    blitTiledLayer(ctx, cached.midCanvas, midX, -PARALLAX_PAD_TOP - clampedMidY);
  }

  // 6. Live Mid-Layer Dynamic Elements (pixel-locked to cached housings at 60 FPS!)
  const midScrollX = Math.round(wrap(midX, PARALLAX_TILE_W));
  const stepTick = now >> 8;
  switch (style) {
    case 'forest': {
      for (let i = 0; i < 6; i += 2) {
        const flicker = (stepTick + i) & 1;
        for (const mx of tileScreenX(i * 160 + 70, midX, 80)) {
          for (let v = 0; v < 3; v++) {
            const sway = Math.round(Math.sin(now * 0.002 + i + v) * 2);
            const vx = mx - 26 + v * 24 + sway;
            const vLen = 34 + v * 12;
            rect(ctx, vx, 44 - clampedMidY, 2, vLen, pal.midAccent);
            rect(ctx, vx - 2, 44 + Math.round(vLen * 0.5) - clampedMidY, 6, 2, pal.farHi);
            rect(ctx, vx - 1, 44 + vLen - clampedMidY, 4, 4, pal.midAccent);
          }
          // Gentle 2-step woodland oak lantern flicker pixel
          rect(ctx, mx + 17 + flicker, 76 - clampedMidY - flicker, 2, 2, flicker === 0 ? '#fef08a' : '#ffffff');
        }
      }
      break;
    }

    case 'temple': {
      // Crisp 2-step solar glint on carved sun-disc medallions & sanctuary hieroglyph sparkles
      for (let i = 0; i < 6; i += 2) {
        const phase = (stepTick + (i >> 1)) & 3;
        const x0 = i * 160 + 126 - midScrollX;
        for (let pass = 0; pass < 2; pass++) {
          const sx = x0 + pass * PARALLAX_TILE_W;
          if (sx < -40 || sx > W + 40) continue;
          const sy = 96 - clampedMidY;
          if ((phase & 1) === 0) {
            rect(ctx, sx - 3, sy, 7, 1, '#fef9c3');
            rect(ctx, sx, sy - 3, 1, 7, '#fef9c3');
          } else {
            rect(ctx, sx - 1, sy - 1, 3, 3, '#fde047');
            rect(ctx, sx, sy, 1, 1, '#ffffff');
          }
          // Subtle 2-step gold rim catchlight pixel on adjacent pillar capital
          rect(ctx, sx - 90 + (phase & 1) * 4, 21 - clampedMidY, 4, 1, '#fef08a');
        }
      }
      break;
    }

    case 'snow': {
      // Crisp 2-step frost-star pixel glints atop snow-capped mid conifer tips
      for (let i = 0; i < 10; i += 3) {
        const th = 76 + (i % 3) * 26;
        const glint = (stepTick + i) & 1;
        const x0 = i * 96 + 44 - midScrollX;
        const ty = H - 14 - th - 4 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const tx = x0 + pass * PARALLAX_TILE_W;
          if (tx < -24 || tx > W + 24) continue;
          if (glint === 0) {
            rect(ctx, tx - 2, ty, 5, 1, '#ffffff');
            rect(ctx, tx, ty - 2, 1, 5, '#ffffff');
          } else {
            rect(ctx, tx - 1, ty - 1, 3, 3, '#bae6fd');
          }
        }
      }
      break;
    }

    case 'candy': {
      // Gentle 2-step sugar-glaze sparkle pixels on candy-cane hooks & gumdrop tips
      for (let i = 0; i < 5; i++) {
        const glint = (stepTick + i) & 1;
        const x0 = i * 192 + 100 - midScrollX;
        const gy = 52 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const gx = x0 + pass * PARALLAX_TILE_W;
          if (gx < -32 || gx > W + 32) continue;
          rect(ctx, gx - 1, gy - 1 - glint, 2, 2, glint === 0 ? '#ffffff' : '#fef08a');
          rect(ctx, gx - 27, 46 + ((i + glint) & 1) * 18 - clampedMidY, 2, 4, '#ffffff');
        }
      }
      break;
    }

    case 'sakura': {
      // Gentle 2-step warm flame flicker inside hanging shrine lanterns under torii crossbeams
      for (let i = 0; i < 6; i += 2) {
        const flicker = (stepTick + (i >> 1)) & 1;
        const x0 = i * 160 + 80 - midScrollX;
        const ly = 158 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const gx = x0 + pass * PARALLAX_TILE_W;
          if (gx < -48 || gx > W + 48) continue;
          rect(ctx, gx - 21, ly - 1 - flicker, 2, 3, flicker === 0 ? '#fef08a' : '#ffffff');
          rect(ctx, gx + 19, ly - 2 + flicker, 2, 3, flicker === 1 ? '#fef08a' : '#ffffff');
          // Subtle 1px golden crest glint on torii plaque
          if (flicker === 0) {
            rect(ctx, gx - 2, 134 - clampedMidY, 4, 1, '#fef9c3');
          }
        }
      }
      break;
    }

    case 'crystal': {
      // Crisp 2-step alternating crystal spire facet glint crosses
      for (let i = 0; i < 8; i++) {
        const phase = (stepTick + i) & 3;
        if ((phase & 1) !== 0) continue;
        const x0 = i * 120 + 86 - midScrollX;
        const cy = H - 70 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const cx = x0 + pass * PARALLAX_TILE_W;
          if (cx < -32 || cx > W + 32) continue;
          const ox = phase === 0 ? 0 : -18;
          const oy = phase === 0 ? 0 : 28;
          rect(ctx, cx + ox - 2, cy + oy, 5, 1, '#ffffff');
          rect(ctx, cx + ox, cy + oy - 2, 1, 5, '#ffffff');
          rect(ctx, cx + ox - 1, cy + oy - 1, 3, 3, i % 2 === 0 ? '#f0abfc' : '#67e8f9');
          rect(ctx, cx + ox, cy + oy, 1, 1, '#ffffff');
        }
      }
      break;
    }

    case 'school': {
      // Subtle 2-step ticking classroom clock second hand & evening chalkboard glint
      for (let i = 0; i < 4; i += 2) {
        const tick = (stepTick + i) & 1;
        const x0 = i * 240 + 100 - midScrollX;
        const clockY = 74 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const cx = x0 + pass * PARALLAX_TILE_W;
          if (cx < -48 || cx > W + 48) continue;
          rect(ctx, cx - 1, clockY - 1, 2, 2, '#0f172a');
          rect(ctx, cx + (tick === 0 ? 2 : -4), clockY + (tick === 0 ? -3 : 2), 2, 2, '#ef4444');
        }
      }
      break;
    }

    case 'pyramid': {
      // Subtle 2-step arcane turquoise scarab-gem glint on sandstone hieroglyph pillars
      for (let i = 0; i < 6; i += 2) {
        const glint = (stepTick + (i >> 1)) & 1;
        const x0 = i * 160 + 70 - midScrollX;
        const gy = 108 - clampedMidY;
        for (let pass = 0; pass < 2; pass++) {
          const cx = x0 + pass * PARALLAX_TILE_W;
          if (cx < -32 || cx > W + 32) continue;
          if (glint === 0) {
            rect(ctx, cx - 2, gy, 5, 1, '#e0f2fe');
            rect(ctx, cx, gy - 2, 1, 5, '#e0f2fe');
          } else {
            rect(ctx, cx - 1, gy - 1, 2, 2, '#67e8f9');
          }
          rect(ctx, cx - 18 + glint * 6, 17 - clampedMidY, 4, 1, '#fef9c3');
        }
      }
      break;
    }

    case 'graveyard': {
      // Gentle 2-step ghostly teal wisp pixel rising softly above tombstone rune crosses
      for (let i = 0; i < 6; i++) {
        const flicker = (stepTick + i) & 1;
        const gy = 216 + (i % 2) * 14 - clampedMidY;
        const x0 = i * 160 + 64 - midScrollX;
        for (let pass = 0; pass < 2; pass++) {
          const gx = x0 + pass * PARALLAX_TILE_W;
          if (gx < -24 || gx > W + 24) continue;
          rect(ctx, gx - 1, gy + 14 - flicker, 2, 2, flicker === 0 ? '#ffffff' : '#5eead4');
          rect(ctx, gx - 2 + flicker * 3, gy + 4 - flicker * 2, 2, 2, '#2dd4bf');
        }
      }
      break;
    }

    case 'fungal': {
      for (let i = 0; i < 6; i++) {
        const glow = i % 2 === 0 ? pal.sporeA : pal.sporeB;
        const len = 48 + (i % 3) * 24;
        const sway = Math.round(Math.sin(now * 0.002 + i) * 2);
        for (const mx of tileScreenX(i * 160 + 60, midX, 90)) {
          const tx = mx + 54;
          rect(ctx, tx, 0, 2, len, pal.midCol);
          drawPixelDisc(ctx, tx + 1 + sway, len + 3, 4, glow, 2);
          rect(ctx, tx + sway, len + 1, 2, 2, '#ffffff');
        }
      }
      break;
    }

    case 'swamp': {
      for (let i = 0; i < 6; i++) {
        for (const mx of tileScreenX(i * 160 + 60, midX, 110)) {
          for (let m = 0; m < 4; m++) {
            const sway = Math.round(Math.sin(now * 0.0018 + i + m) * 2);
            const mLen = 42 + ((i + m) % 3) * 24;
            rect(ctx, mx + 14 + m * 16 + sway, 0, 3, mLen, pal.farHi);
            rect(ctx, mx + 15 + m * 16 + sway, mLen, 2, 8, pal.midAccent);
          }
        }
      }
      ctx.fillStyle = 'rgba(132, 204, 22, 0.14)';
      ctx.fillRect(0, H - 56, W, 56);
      for (let b = 0; b < 8; b++) {
        const bx = Math.round(wrap(b * 92 - midX * 0.8, W + 40) - 20);
        const phase = (now * 0.0015 + b * 0.7) % 1;
        const r = Math.round(2 + phase * 4);
        const by = H - 20 - Math.round(phase * 18);
        drawPixelDisc(ctx, bx, by, r, pal.midAccent, 2);
        rect(ctx, bx - Math.max(1, r - 2), by - Math.max(1, r - 2), 2, 2, '#ecfccb');
      }
      break;
    }

    case 'toybox': {
      for (let i = 0; i < 5; i++) {
        const bob = Math.round(Math.sin(now * 0.002 + i * 1.4) * 6);
        const dy = 74 + (i % 3) * 44 + bob - clampedMidY;
        for (const dx of tileScreenX(i * 192 + 96, midX, 60)) {
          bevelRect(ctx, dx - 18, dy - 18, 36, 36, '#f8fafc', '#1e293b');
          rect(ctx, dx - 10, dy - 10, 5, 5, '#ef4444');
          rect(ctx, dx + 5, dy - 10, 5, 5, '#ef4444');
          rect(ctx, dx - 2, dy - 2, 5, 5, '#1e293b');
          rect(ctx, dx - 10, dy + 5, 5, 5, '#ef4444');
          rect(ctx, dx + 5, dy + 5, 5, 5, '#ef4444');
        }
      }
      break;
    }

    case 'castle': {
      for (let i = 0; i < 6; i++) {
        const sway = Math.round(Math.sin(now * 0.003 + i) * 2);
        const flicker = (stepTick + i) & 1;
        for (const px of tileScreenX(i * 160 + 40, midX, 60)) {
          rect(ctx, px - 9, 92 - clampedMidY, 18, 44, '#9f1239');
          rect(ctx, px - 9 + sway, 136 - clampedMidY, 6, 12, '#be123c');
          rect(ctx, px + 3 + sway, 136 - clampedMidY, 6, 12, '#be123c');
          rect(ctx, px - 2, 104 - clampedMidY, 4, 20, '#facc15');
          // Gentle 2-step wall torch sconce flame flicker pixel
          rect(ctx, px + 17, 141 - clampedMidY - flicker, 2, 3 + flicker, '#f97316');
          rect(ctx, px + 17 + flicker, 142 - clampedMidY - flicker, 1, 2, '#fef08a');
        }
      }
      break;
    }

    case 'office': {
      for (let i = 0; i < 6; i++) {
        const flicker = Math.sin(now * 0.02 + i * 9) > -0.92 ? '#e0f2fe' : '#64748b';
        for (const cx of tileScreenX(i * 160 + 20, midX, 110)) {
          const lx = cx + 20;
          rect(ctx, lx + 4, 20 - clampedMidY, 70, 4, flicker);
          ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
          ctx.fillRect(lx - 10, 24 - clampedMidY, 98, 120);
        }
      }
      break;
    }

    case 'prison': {
      for (let i = 0; i < 6; i++) {
        const sway = Math.round(Math.sin(now * 0.002 + i) * 2);
        const flicker = (stepTick + i) & 1;
        for (const cx of tileScreenX(i * 160 + 40, midX, 60)) {
          for (let link = 0; link < 10; link++) {
            rect(ctx, cx + 22 + sway, link * 10, 4, 7, link % 2 === 0 ? '#64748b' : '#334155');
          }
          // Gentle 2-step cell-pillar wall torch flame flicker pixel
          rect(ctx, cx + 13, 147 - clampedMidY - flicker, 2, 3 + flicker, '#f97316');
          rect(ctx, cx + 13 + flicker, 148 - clampedMidY - flicker, 1, 2, '#fef08a');
        }
      }
      break;
    }

    case 'steampunk': {
      for (let i = 0; i < 6; i++) {
        const gy = 112 + (i % 2) * 76 - clampedMidY;
        const r = i % 2 === 0 ? 30 : 22;
        const teeth = i % 2 === 0 ? 10 : 8;
        const angle = now * 0.0008 * (i % 2 === 0 ? 1 : -1.35) + i;
        const gearCol = i % 2 === 0 ? '#b45309' : '#d97706';
        const gearHi = i % 2 === 0 ? '#f59e0b' : '#fde68a';
        for (const gx of tileScreenX(i * 160 + 80, midX, 60)) {
          drawPixelGear(ctx, gx, gy, r, teeth, angle, gearCol, gearHi, pal.skyMid, '#fcd34d');
        }
      }
      break;
    }

    case 'library': {
      for (let i = 0; i < 6; i++) {
        const bob = Math.round(Math.sin(now * 0.0024 + i * 1.7) * 7);
        const fy = 98 + (i % 3) * 44 + bob - clampedMidY;
        for (const fx of tileScreenX(i * 160 + 36, midX, 60)) {
          rect(ctx, fx - 16, fy - 6, 15, 14, '#fef3c7');
          rect(ctx, fx + 1, fy - 6, 15, 14, '#fde68a');
          rect(ctx, fx - 18, fy + 6, 36, 4, '#7c3aed');
          rect(ctx, fx - 12, fy - 2, 9, 2, '#92400e');
          rect(ctx, fx + 4, fy - 2, 9, 2, '#92400e');
        }
      }
      break;
    }

    case 'volcano': {
      const flow = Math.floor(now * 0.08) % 32;
      for (let i = 0; i < 6; i++) {
        for (const lx of tileScreenX(i * 160 + 80, midX, 50)) {
          for (let y = -32; y < H; y += 32) {
            rect(ctx, lx - 5, y + flow, 5, 16, '#fde047');
            rect(ctx, lx + 2, ((y + flow + 16) % (H + 32)) - 16, 4, 12, '#fef08a');
          }
        }
      }
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(0, H - 44, W, 44);
      break;
    }

    case 'alien': {
      for (let i = 0; i < 6; i++) {
        const floatY = Math.round(Math.sin(now * 0.003 + i) * 4);
        const pulse = 0.25 + 0.25 * Math.sin(now * 0.005 + i);
        const sy = 136 - clampedMidY;
        for (const ux of tileScreenX(i * 160 + 40, midX, 110)) {
          const sx = ux + 60;
          rect(ctx, sx - 7, sy + 18 + floatY, 14, 16, '#022c22');
          rect(ctx, sx - 4, sy + 24 + floatY, 3, 3, '#fde047');
          rect(ctx, sx + 1, sy + 24 + floatY, 3, 3, '#fde047');
          rect(ctx, sx - 5, sy + 36 + floatY, 10, 20, '#022c22');
          ctx.fillStyle = `rgba(52, 211, 153, ${pulse})`;
          ctx.fillRect(sx - 24, sy - 58, 48, 32);
          rect(ctx, sx - 24, sy - 42, 48, 1, '#6ee7b7');
          rect(ctx, sx, sy - 58, 1, 32, '#6ee7b7');
        }
      }
      break;
    }

    case 'cyber': {
      for (let i = 0; i < 6; i++) {
        const by = 56 + (i % 3) * 38 - clampedMidY;
        const neon = i % 3 === 0 ? '#22d3ee' : i % 3 === 1 ? '#f472b6' : '#fde047';
        const blink = Math.floor(now / 350 + i) % 2 === 0;
        for (const bx of tileScreenX(i * 160 + 48, midX, 80)) {
          rect(ctx, bx + 6, by + 8, 28, 4, neon);
          rect(ctx, bx + 6, by + 16, 42, 3, blink ? '#ffffff' : neon);
          rect(ctx, bx + 6, by + 23, 22, 4, i % 2 === 0 ? '#f472b6' : '#22d3ee');
        }
      }
      ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
      for (let r = 0; r < 24; r++) {
        const rx = Math.round(wrap(r * 31 + now * 0.06 - midX * 0.5, W));
        const ry = Math.round(wrap(r * 47 + now * 0.28, H));
        ctx.fillRect(rx, ry, 1, 12);
      }
      break;
    }

    case 'ocean': {
      for (let i = 0; i < 10; i++) {
        const segs = 10 + (i % 4) * 3;
        for (const kx of tileScreenX(i * 96 + 32, midX, 60)) {
          for (let s = 0; s < segs; s++) {
            const sway = Math.round(Math.sin(now * 0.0022 + i + s * 0.45) * 4);
            const ky = H - s * 11 - Math.round(clampedMidY * 0.5);
            rect(ctx, kx + sway, ky, 4, 12, '#115e59');
            const side = s % 2 === 0 ? -1 : 1;
            rect(ctx, kx + sway + (side < 0 ? -6 : 4), ky + 2, 6, 4, '#0d9488');
            rect(ctx, kx + sway + (side < 0 ? -8 : 6), ky + 4, 4, 3, '#2dd4bf');
          }
          const phase = (now * 0.0005 + i * 0.37) % 1;
          const bx = kx + 26 + Math.round(Math.sin(now * 0.003 + i) * 5);
          const by = Math.round(H - phase * (H - 30));
          drawPixelRing(ctx, bx, by, 4, 2, 'rgba(186, 230, 253, 0.55)', 2);
          rect(ctx, bx - 2, by - 2, 2, 2, '#e0f2fe');
        }
      }
      break;
    }

    case 'astral': {
      for (let i = 0; i < 6; i++) {
        const bob = Math.round(Math.sin(now * 0.002 + i) * 5);
        const ry = 104 + bob - clampedMidY;
        for (const ox of tileScreenX(i * 160 + 40, midX, 110)) {
          drawPixelStarRing(ctx, ox + 76, ry, 16, '#facc15', '#fef08a');
        }
      }
      break;
    }

    case 'palace': {
      for (let i = 0; i < 6; i++) {
        const sy = 122 + (i % 2) * 34 - clampedMidY;
        const sawAngle = now * 0.0022 * (i % 2 === 0 ? 1 : -1) + i * 0.7;
        for (const px of tileScreenX(i * 160 + 40, midX, 110)) {
          drawPixelSawBlade(ctx, px + 78, sy, 20, 10, sawAngle, '#e2e8f0', '#ffffff', '#38bdf8', pal.skyMid);
        }
      }
      break;
    }

    case 'matrix': {
      const cols = 28;
      for (let c = 0; c < cols; c++) {
        const cx = Math.round(wrap(c * 28 - midX * 0.65, W + 28) - 14);
        const speed = 0.045 + (c % 4) * 0.018;
        const headY = wrap(hash2d(c, 91) * H + now * speed, H + 120) - 40;
        const len = 7 + (c % 5) * 2;
        for (let k = 0; k < len; k++) {
          const gy = Math.round(headY - k * 10);
          if (gy < -8 || gy > H) continue;
          const bit: 0 | 1 = ((Math.floor(now / 180) + c * 3 + k * 7) & 1) === 0 ? 0 : 1;
          const col =
            k === 0
              ? '#dcfce7'
              : k < 3
                ? '#4ade80'
                : k < 6
                  ? '#16a34a'
                  : '#14532d';
          drawBinaryGlyph(ctx, cx, gy, bit, col);
        }
      }
      for (let i = 0; i < 5; i++) {
        const wy = 96 + (i % 2) * 68 + Math.round(Math.sin(now * 0.002 + i) * 6) - clampedMidY;
        for (const wx of tileScreenX(i * 192 + 64, midX, 80)) {
          const bx = Math.round(wx);
          const by = Math.round(wy);
          ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
          ctx.fillRect(bx, by, 36, 1);
          ctx.fillRect(bx, by + 35, 36, 1);
          ctx.fillRect(bx, by + 1, 1, 34);
          ctx.fillRect(bx + 35, by + 1, 1, 34);
          ctx.fillRect(bx + 10, by - 10, 36, 1);
          ctx.fillRect(bx + 10, by + 25, 36, 1);
          ctx.fillRect(bx + 10, by - 9, 1, 34);
          ctx.fillRect(bx + 45, by - 9, 1, 34);
        }
      }
      break;
    }
  }

  // 7. Subtle Stepped Boss Aura Atmospheric Pulse (zero shadowBlur!)
  if (bossAuraColor) {
    drawBossAuraPulse(ctx, bossAuraColor, now);
  }

  // --------------------------------------------------------------------------
  // 8. Ambient Floating Themed Particles / Motes (0.72x Depth, Live 60 FPS)
  // --------------------------------------------------------------------------
  const moteCount = style === 'snow' || style === 'sakura' ? 28 : 18;
  for (let i = 0; i < moteCount; i++) {
    const bx = hash2d(i, 311) * (W + 64);
    const by = hash2d(i, 619) * (H + 64);
    let dx = now * 0.012 * (i % 2 === 0 ? 1 : -0.7);
    let dy = Math.sin(now * 0.002 + i * 1.9) * 12;

    if (style === 'snow') {
      dx = Math.sin(now * 0.0015 + i) * 18 - now * 0.012;
      dy = now * 0.032;
    } else if (style === 'sakura') {
      dx = -now * 0.026 + Math.sin(now * 0.002 + i) * 14;
      dy = now * 0.022;
    } else if (style === 'volcano' || style === 'steampunk') {
      dy = -now * 0.035;
    } else if (style === 'ocean') {
      dy = -now * 0.028;
    } else if (style === 'school' || style === 'office') {
      dx = Math.sin(now * 0.0016 + i * 2.1) * 16 + now * 0.008;
      dy = now * 0.012;
    }

    const mx = Math.round(wrap(bx + dx - camX * 0.72, W + 32) - 16);
    const my = Math.round(wrap(by + dy - camY * 0.5, H + 32) - 16);
    const col = i % 2 === 0 ? pal.sporeA : pal.sporeB;
    const alpha = 0.45 + 0.45 * Math.sin(now * 0.004 + i * 1.3);

    ctx.globalAlpha = alpha;
    if (style === 'school' || style === 'office') {
      rect(ctx, mx, my, 5, 4, col);
      rect(ctx, mx + 1, my + 1, 3, 1, '#64748b');
    } else if (style === 'sakura') {
      rect(ctx, mx, my, 3, 2, col);
      rect(ctx, mx + 1, my + 1, 2, 2, '#fff1f2');
    } else if (style === 'ocean') {
      rect(ctx, mx, my, 4, 4, col);
      rect(ctx, mx + 1, my + 1, 2, 2, '#ffffff');
    } else if (style === 'candy' || style === 'toybox') {
      rect(ctx, mx, my - 1, 1, 3, col);
      rect(ctx, mx - 1, my, 3, 1, col);
    } else {
      const sz = i % 3 === 0 ? 3 : 2;
      rect(ctx, mx, my, sz, sz, col);
    }
  }

  ctx.globalAlpha = 1;
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 6. Rich Outlined Pixel Boss Renderer (All 8 BossVisualArchetypes, ~44×60)
// ============================================================================
export function drawBiomeBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: -1 | 1,
  boss: BiomeBossDef,
  state: string,
  hurtFlash: boolean,
  now: number,
  enraged = false
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const f = facing;
  const isTel = state === 'telegraph';
  const isAtk = state === 'attack' || state === 'orbCast';
  const flash = hurtFlash;

  const pCol = flash ? '#ffffff' : boss.primaryColor;
  const sCol = flash ? '#ffffff' : boss.secondaryColor;
  const aCol = flash ? '#ffffff' : boss.accentColor;
  const projCol = isTel && Math.floor(now / 55) % 2 === 0 ? '#ffffff' : boss.projectileColor;

  const bob = Math.round(Math.sin(now / 150) * 2);
  const telShake = isTel ? Math.round(Math.sin(now / 26) * 2) : 0;
  const bx = rx + telShake;

  ctx.save();
  try {
    // Subtle boss ground shadow & telegraph warning aura
    ctx.fillStyle = isTel ? 'rgba(244, 63, 94, 0.28)' : 'rgba(5, 8, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(rx, ry - 1, isTel ? 28 : 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Modular HD 4-State Boss Sprite (0=Idle, 1=Telegraph, 2=Attack, 3=Phase-2 Enraged!)
    const bossFrame: 0 | 1 | 2 | 3 = isTel ? 1 : isAtk ? 2 : enraged ? 3 : 0;
    if (drawModularBoss(ctx, boss.id, bx, ry, 58, bossFrame, f, flash, bob)) {
      return;
    }

  switch (boss.archetype) {
    // ------------------------------------------------------------------------
    // 1. RABBIT: Easter Bunny King / Pharaoh Cat (~44×62)
    // ------------------------------------------------------------------------
    case 'rabbit': {
      const isCat = boss.id.includes('pharaoh') || boss.id.includes('cat');
      const hop = state === 'jump' ? -5 : Math.abs(Math.round(Math.sin(now / 160) * 2));
      const by = ry - hop;

      // Orbiting easter eggs or golden hieroglyph orbs
      for (let i = 0; i < 3; i++) {
        const ang = now * 0.0032 + (i * Math.PI * 2) / 3;
        const ox = Math.round(bx + Math.cos(ang) * 28);
        const oy = Math.round(by - 28 + Math.sin(ang) * 11);
        const orbCol = i === 0 ? aCol : i === 1 ? sCol : projCol;
        bevelRect(ctx, ox - 4, oy - 5, 8, 10, orbCol, INK);
        rect(ctx, ox - 2, oy - 1, 4, 2, '#ffffff');
      }

      // Feet / boots
      bevelRect(ctx, bx - 14, by - 9, 10, 9, sCol, INK);
      bevelRect(ctx, bx + 4, by - 9, 10, 9, sCol, INK);

      // Fluffy cape + royal tunic torso
      bevelRect(ctx, bx - 18, by - 34, 36, 26, sCol, INK);
      bevelRect(ctx, bx - 13, by - 32, 26, 24, pCol, INK);
      rect(ctx, bx - 5, by - 26, 10, 10, aCol);
      rect(ctx, bx - 2, by - 23, 4, 4, '#ffffff');

      // Round expressive head
      bevelRect(ctx, bx - 13, by - 49, 26, 17, pCol, INK);

      if (isCat) {
        // Pharaoh Nemes headdress stripes & pointed cat ears!
        bevelRect(ctx, bx - 17, by - 48, 6, 18, sCol, INK);
        bevelRect(ctx, bx + 11, by - 48, 6, 18, sCol, INK);
        rect(ctx, bx - 16, by - 44, 4, 3, aCol);
        rect(ctx, bx + 12, by - 44, 4, 3, aCol);
        bevelRect(ctx, bx - 12, by - 58, 8, 11, pCol, INK);
        bevelRect(ctx, bx + 4, by - 58, 8, 11, pCol, INK);
        rect(ctx, bx - 10, by - 55, 4, 5, aCol);
        rect(ctx, bx + 6, by - 55, 4, 5, aCol);
      } else {
        // Giant perky bunny ears + tiny golden king crown!
        const earTwitch = Math.round(Math.sin(now / 190) * 2);
        bevelRect(ctx, bx - 11, by - 67 + earTwitch, 8, 20, pCol, INK);
        rect(ctx, bx - 9, by - 64 + earTwitch, 4, 14, sCol);
        bevelRect(ctx, bx + 3, by - 67 - earTwitch, 8, 20, pCol, INK);
        rect(ctx, bx + 5, by - 64 - earTwitch, 4, 14, sCol);
        // Crown between ears
        bevelRect(ctx, bx - 6, by - 55, 12, 6, aCol, INK);
        rect(ctx, bx - 2, by - 58, 4, 4, projCol);
      }

      // Fierce glowing eyes + cute nose
      const eyeC = isTel ? '#ef4444' : projCol;
      rect(ctx, bx - 8, by - 43, 5, 4, INK);
      rect(ctx, bx + 3, by - 43, 5, 4, INK);
      rect(ctx, bx - 7 + (f > 0 ? 1 : 0), by - 42, 3, 2, eyeC);
      rect(ctx, bx + 4 + (f > 0 ? 1 : 0), by - 42, 3, 2, eyeC);
      rect(ctx, bx - 2, by - 37, 4, 2, '#fb7185');

      // Scepter / Giant Egg-Staff
      const wx = bx + f * 20;
      rect(ctx, wx - 2, by - 46, 4, 38, aCol);
      bevelRect(ctx, wx - 6, by - 54, 12, 12, projCol, INK);
      rect(ctx, wx - 2, by - 50, 4, 4, '#ffffff');
      break;
    }

    // ------------------------------------------------------------------------
    // 2. TREANT: Ancient Tree Spirit / Toxic Giant Shroom / Kraken (~46×62)
    // ------------------------------------------------------------------------
    case 'treant': {
      const isShroom = boss.id.includes('shroom');
      const isKraken = boss.id.includes('kraken');
      const armLift = isTel ? -10 : isAtk ? 5 : Math.round(Math.sin(now / 220) * 3);

      // Thick gnarled roots / tentacles
      bevelRect(ctx, bx - 18, ry - 12, 11, 12, pCol, INK);
      bevelRect(ctx, bx - 5, ry - 10, 10, 10, pCol, INK);
      bevelRect(ctx, bx + 7, ry - 12, 11, 12, pCol, INK);

      // Massive bark / stalk trunk
      bevelRect(ctx, bx - 16, ry - 44 + bob, 32, 34, pCol, INK);
      // Glowing rune heart in chest
      rect(ctx, bx - 7, ry - 28 + bob, 14, 12, INK);
      rect(ctx, bx - 5, ry - 26 + bob, 10, 8, isTel ? '#ffffff' : aCol);
      rect(ctx, bx - 2, ry - 24 + bob, 4, 4, projCol);

      if (isShroom) {
        // Colossal spotted poison mushroom cap!
        bevelRect(ctx, bx - 26, ry - 60 + bob, 52, 20, pCol, INK);
        bevelRect(ctx, bx - 20, ry - 66 + bob, 40, 10, sCol, INK);
        rect(ctx, bx - 16, ry - 56 + bob, 7, 6, aCol);
        rect(ctx, bx + 6, ry - 58 + bob, 8, 6, aCol);
        rect(ctx, bx - 3, ry - 49 + bob, 6, 4, projCol);
      } else if (isKraken) {
        // Bulbous abyssal kraken dome + crown crest
        bevelRect(ctx, bx - 18, ry - 62 + bob, 36, 22, pCol, INK);
        rect(ctx, bx - 10, ry - 66 + bob, 20, 6, aCol);
        rect(ctx, bx - 14, ry - 54 + bob, 6, 6, projCol);
        rect(ctx, bx + 8, ry - 54 + bob, 6, 6, projCol);
      } else {
        // Broad leafy ancient canopy & twisted antlers
        bevelRect(ctx, bx - 24, ry - 60 + bob, 48, 20, sCol, INK);
        bevelRect(ctx, bx - 16, ry - 66 + bob, 32, 10, sCol, INK);
        rect(ctx, bx - 18, ry - 56 + bob, 8, 5, aCol);
        rect(ctx, bx + 8, ry - 58 + bob, 9, 5, aCol);
      }

      // Hollow glowing ancient eyes
      rect(ctx, bx - 9, ry - 39 + bob, 6, 5, INK);
      rect(ctx, bx + 3, ry - 39 + bob, 6, 5, INK);
      rect(ctx, bx - 7, ry - 38 + bob, 3, 3, isTel ? '#f43f5e' : aCol);
      rect(ctx, bx + 4, ry - 38 + bob, 3, 3, isTel ? '#f43f5e' : aCol);

      // Heavy swinging branch / tentacle arms
      bevelRect(ctx, bx - 26, ry - 36 + bob + armLift, 11, 22, pCol, INK);
      rect(ctx, bx - 24, ry - 20 + bob + armLift, 7, 5, aCol);
      bevelRect(ctx, bx + 15, ry - 36 + bob - armLift, 11, 22, pCol, INK);
      rect(ctx, bx + 17, ry - 20 + bob - armLift, 7, 5, aCol);
      break;
    }

    // ------------------------------------------------------------------------
    // 3. GOLEM: Stone / Cake / Steam Train / Crystal Crab / Exam / Teddy (~48×60)
    // ------------------------------------------------------------------------
    case 'golem': {
      const isCake = boss.id.includes('cake');
      const isTrain = boss.id.includes('steam') || boss.id.includes('locomotive');
      const armRaise = isTel ? -12 : isAtk ? 6 : Math.round(Math.sin(now / 210) * 3);

      // Heavy armored stomping legs
      bevelRect(ctx, bx - 15, ry - 14, 11, 14, sCol, INK);
      bevelRect(ctx, bx + 4, ry - 14, 11, 14, sCol, INK);

      // Massive blocky torso
      bevelRect(ctx, bx - 18, ry - 44 + bob, 36, 32, pCol, INK);
      // Shoulder pauldrons
      bevelRect(ctx, bx - 24, ry - 44 + bob, 10, 14, sCol, INK);
      bevelRect(ctx, bx + 14, ry - 44 + bob, 10, 14, sCol, INK);

      // Glowing reactor / furnace / rune chest core
      bevelRect(ctx, bx - 8, ry - 34 + bob, 16, 14, INK, INK);
      rect(ctx, bx - 6, ry - 32 + bob, 12, 10, isTel ? '#ffffff' : aCol);
      rect(ctx, bx - 3, ry - 29 + bob, 6, 4, projCol);

      // Head / Topper
      bevelRect(ctx, bx - 12, ry - 57 + bob, 24, 15, pCol, INK);
      if (isCake) {
        // Frosting drip & lit birthday candle on head!
        rect(ctx, bx - 13, ry - 57 + bob, 26, 5, sCol);
        rect(ctx, bx - 2, ry - 66 + bob, 4, 9, '#fef08a');
        rect(ctx, bx - 2, ry - 70 + bob, 4, 4, '#f97316');
      } else if (isTrain) {
        // Brass locomotive smokestack & headlamp!
        bevelRect(ctx, bx - 5, ry - 68 + bob, 10, 12, sCol, INK);
        rect(ctx, bx - 7, ry - 70 + bob, 14, 4, aCol);
        rect(ctx, bx - 4, ry - 52 + bob, 8, 6, '#fef08a');
      } else {
        // Glowing visor eye strip
        rect(ctx, bx - 8, ry - 52 + bob, 16, 5, INK);
        rect(ctx, bx - 6, ry - 51 + bob, 12, 3, isTel ? '#f43f5e' : aCol);
      }

      // Giant hovering / slamming fists
      const fistOrbit = Math.round(Math.sin(now / 260) * 2);
      bevelRect(ctx, bx - 29 + fistOrbit, ry - 30 + bob + armRaise, 12, 16, pCol, INK);
      rect(ctx, bx - 27 + fistOrbit, ry - 26 + bob + armRaise, 8, 4, aCol);
      bevelRect(ctx, bx + 17 - fistOrbit, ry - 30 + bob + armRaise, 12, 16, pCol, INK);
      rect(ctx, bx + 19 - fistOrbit, ry - 26 + bob + armRaise, 8, 4, aCol);
      break;
    }

    // ------------------------------------------------------------------------
    // 4. PRIEST: Sun Priest / Homeroom Teacher / Director / Encyclopedia (~42×60)
    // ------------------------------------------------------------------------
    case 'priest': {
      const floatY = Math.round(Math.sin(now / 190) * 3);
      const by = ry + floatY;
      const isOffice = boss.id.includes('director') || boss.id.includes('caffeine');
      const isSchool = boss.id.includes('homeroom') || boss.id.includes('principal');

      // Rotating arcane halo / sun disc / clock ring behind head
      ctx.save();
      try {
        ctx.translate(bx, by - 46);
        ctx.rotate(now * 0.0018);
        ctx.strokeStyle = isTel ? '#ffffff' : aCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, isTel ? 19 : 15, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          rect(ctx, Math.cos(a) * 15 - 2, Math.sin(a) * 15 - 2, 4, 4, projCol);
        }
      } finally {
        ctx.restore();
      }

      // Layered flowing scholar / priest robe or tailored suit coat
      bevelRect(ctx, bx - 15, by - 36, 30, 34, pCol, INK);
      rect(ctx, bx - 6, by - 34, 12, 30, sCol);
      rect(ctx, bx - 2, by - 32, 4, 26, aCol);

      // Head + hood / academic hat / glasses
      bevelRect(ctx, bx - 11, by - 52, 22, 17, '#f8fafc', INK);
      if (isSchool || isOffice) {
        // Stern rectangular glasses + sleek hair/hat
        rect(ctx, bx - 12, by - 56, 24, 6, pCol);
        rect(ctx, bx - 9, by - 46, 7, 4, INK);
        rect(ctx, bx + 2, by - 46, 7, 4, INK);
        rect(ctx, bx - 8, by - 45, 5, 2, isTel ? '#ef4444' : aCol);
        rect(ctx, bx + 3, by - 45, 5, 2, isTel ? '#ef4444' : aCol);
      } else {
        // Arcane hood & glowing twin runes
        bevelRect(ctx, bx - 13, by - 56, 26, 9, pCol, INK);
        rect(ctx, bx - 7, by - 46, 5, 3, isTel ? '#ef4444' : aCol);
        rect(ctx, bx + 2, by - 46, 5, 3, isTel ? '#ef4444' : aCol);
      }

      // Floating tome / coffee cup / orb in front hand
      const hx = bx + f * 19;
      const hy = by - 28 + Math.round(Math.sin(now / 140) * 3);
      if (isOffice) {
        // Steaming giant coffee mug!
        bevelRect(ctx, hx - 5, hy - 6, 10, 12, '#f8fafc', INK);
        rect(ctx, hx - 3, hy - 4, 6, 4, '#78350f');
        rect(ctx, hx - 2, hy - 11, 2, 4, '#e2e8f0');
        rect(ctx, hx + 2, hy - 13, 2, 5, '#e2e8f0');
      } else {
        // Floating glowing grimoire / sun orb
        bevelRect(ctx, hx - 7, hy - 6, 14, 12, aCol, INK);
        rect(ctx, hx - 4, hy - 3, 8, 6, projCol);
      }

      // Staff / chalk pointer in opposite hand
      const sx = bx - f * 18;
      rect(ctx, sx - 1, by - 50, 3, 44, aCol);
      rect(ctx, sx - 4, by - 55, 9, 7, projCol);
      break;
    }

    // ------------------------------------------------------------------------
    // 5. BEAST: Wolf King / Yeti / Magma Demon / Iron Shark / Warden (~48×62)
    // ------------------------------------------------------------------------
    case 'beast': {
      const atkShift = isAtk ? f * 6 : 0;
      const cx = bx + atkShift;

      // Flowing warlord cape
      bevelRect(ctx, cx - 20, ry - 36, 40, 28, sCol, INK);
      // Heavy boots
      bevelRect(ctx, cx - 14, ry - 12, 10, 12, '#1e293b', INK);
      bevelRect(ctx, cx + 4, ry - 12, 10, 12, '#1e293b', INK);

      // Broad armored torso + glowing beast rune core
      bevelRect(ctx, cx - 17, ry - 38 + bob, 34, 28, pCol, INK);
      rect(ctx, cx - 6, ry - 30 + bob, 12, 10, isTel ? '#ffffff' : aCol);
      rect(ctx, cx - 3, ry - 27 + bob, 6, 4, projCol);

      // Beast head + pointed ears + dramatic curved horns
      bevelRect(ctx, cx - 13, ry - 53 + bob, 26, 17, pCol, INK);
      bevelRect(ctx, cx - 14, ry - 61 + bob, 6, 10, sCol, INK);
      bevelRect(ctx, cx + 8, ry - 61 + bob, 6, 10, sCol, INK);
      // Curved warlord horns
      rect(ctx, cx - 20, ry - 64 + bob, 7, 4, aCol);
      rect(ctx, cx - 21, ry - 69 + bob, 4, 6, '#ffffff');
      rect(ctx, cx + 13, ry - 64 + bob, 7, 4, aCol);
      rect(ctx, cx + 17, ry - 69 + bob, 4, 6, '#ffffff');

      // Fierce glowing eyes + white fangs
      const eyeC = isTel ? '#f43f5e' : aCol;
      rect(ctx, cx - 8, ry - 48 + bob, 5, 3, eyeC);
      rect(ctx, cx + 3, ry - 48 + bob, 5, 3, eyeC);
      rect(ctx, cx - 5, ry - 40 + bob, 3, 3, '#ffffff');
      rect(ctx, cx + 2, ry - 40 + bob, 3, 3, '#ffffff');

      // Massive beveled Greataxe / War-cleaver
      const ax = cx + f * 23;
      const axeSwing = isTel ? -8 : isAtk ? 8 : 0;
      rect(ctx, ax - 2, ry - 54 + axeSwing, 4, 46, '#78350f');
      bevelRect(ctx, ax - 10, ry - 54 + axeSwing, 20, 16, isTel ? '#ffffff' : projCol, INK);
      rect(ctx, ax - 7, ry - 51 + axeSwing, 14, 4, '#ffffff');
      break;
    }

    // ------------------------------------------------------------------------
    // 6. QUEEN: Crystal Queen / Sakura Kitsune / Spore Queen / Vampire (~54×62)
    // ------------------------------------------------------------------------
    case 'queen': {
      const floatY = Math.round(Math.sin(now / 150) * 3);
      const by = ry + floatY;
      const wingFlap = Math.round(Math.sin(now / 95) * 6);

      // Animated multi-layered translucent glowing wings / nine-tail aura!
      ctx.save();
      try {
        ctx.globalAlpha = 0.8;
        bevelRect(ctx, bx - 44, by - 50 + wingFlap, 28, 18, pCol, INK);
        bevelRect(ctx, bx + 16, by - 50 + wingFlap, 28, 18, pCol, INK);
        bevelRect(ctx, bx - 36, by - 34 - Math.round(wingFlap * 0.5), 22, 14, aCol, INK);
        bevelRect(ctx, bx + 14, by - 34 - Math.round(wingFlap * 0.5), 22, 14, aCol, INK);
        rect(ctx, bx - 38, by - 45 + wingFlap, 14, 4, projCol);
        rect(ctx, bx + 24, by - 45 + wingFlap, 14, 4, projCol);
      } finally {
        ctx.restore();
      }

      // Royal flowing gown
      bevelRect(ctx, bx - 16, by - 37, 32, 35, sCol, INK);
      rect(ctx, bx - 6, by - 35, 12, 30, pCol);
      rect(ctx, bx - 2, by - 33, 4, 26, aCol);

      // Pale royal visage + glowing eyes
      bevelRect(ctx, bx - 11, by - 51, 22, 15, '#fdf4ff', INK);
      rect(ctx, bx - 7, by - 46, 4, 3, isTel ? '#ef4444' : pCol);
      rect(ctx, bx + 3, by - 46, 4, 3, isTel ? '#ef4444' : pCol);

      // Ornate multi-prong crown
      bevelRect(ctx, bx - 11, by - 58, 22, 7, aCol, INK);
      rect(ctx, bx - 9, by - 63, 3, 5, aCol);
      rect(ctx, bx - 2, by - 65, 4, 7, projCol);
      rect(ctx, bx + 6, by - 63, 3, 5, aCol);

      // Royal Prism Scepter Staff
      const sx = bx + f * 21;
      rect(ctx, sx - 1, by - 50, 3, 44, aCol);
      bevelRect(ctx, sx - 6, by - 60, 13, 12, isTel ? '#ffffff' : projCol, INK);
      rect(ctx, sx - 2, by - 56, 5, 4, '#ffffff');
      break;
    }

    // ------------------------------------------------------------------------
    // 7. UFO: Zulan Mothership / Varkolyn / Cyber Overmind / Architect (~52×58)
    // ------------------------------------------------------------------------
    case 'ufo': {
      const hover = Math.round(Math.sin(now / 130) * 4);
      const cy = ry - 32 + hover;

      // Tractor-beam glow beneath saucer
      ctx.save();
      try {
        ctx.fillStyle = isTel ? 'rgba(244, 63, 94, 0.25)' : 'rgba(56, 189, 248, 0.20)';
        ctx.beginPath();
        ctx.moveTo(bx - 12, cy + 12);
        ctx.lineTo(bx + 12, cy + 12);
        ctx.lineTo(bx + 24, ry - 2);
        ctx.lineTo(bx - 24, ry - 2);
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }

      // 3 Orbiting floating laser turrets / drones!
      for (let i = 0; i < 3; i++) {
        const ang = now * 0.0038 + (i * Math.PI * 2) / 3;
        const dx = Math.round(bx + Math.cos(ang) * 32);
        const dy = Math.round(cy + Math.sin(ang) * 16);
        bevelRect(ctx, dx - 5, dy - 5, 10, 10, sCol, INK);
        rect(ctx, dx - 2, dy - 2, 4, 4, projCol);
      }

      // Main armored saucer hull
      bevelRect(ctx, bx - 24, cy - 4, 48, 14, pCol, INK);
      bevelRect(ctx, bx - 18, cy + 8, 36, 8, sCol, INK);

      // Blinking rim lights around hull
      for (let l = -18; l <= 18; l += 9) {
        const lit = (Math.floor(now / 120) + Math.abs(l)) % 2 === 0;
        rect(ctx, bx + l - 2, cy + 1, 4, 4, lit ? aCol : projCol);
      }

      // Translucent upper cockpit dome + glowing alien/AI eye inside
      bevelRect(ctx, bx - 14, cy - 20, 28, 17, '#0f172a', INK);
      rect(ctx, bx - 11, cy - 17, 22, 12, aCol);
      rect(ctx, bx - 8, cy - 15, 16, 8, sCol);
      // Glowing core eye
      rect(ctx, bx - 4 + f * 2, cy - 13, 8, 5, isTel ? '#ffffff' : projCol);
      rect(ctx, bx - 1 + f * 2, cy - 12, 3, 3, '#ffffff');
      break;
    }

    // ------------------------------------------------------------------------
    // 8. OVERLORD: Abyss Watcher / Pale Sovereign / Black Dragon / BUG (~48×66)
    // ------------------------------------------------------------------------
    case 'overlord': {
      const floatY = Math.round(Math.sin(now / 170) * 2);
      const by = ry + floatY;
      const isBug = boss.id.includes('bug');
      const glitchX = isBug && Math.floor(now / 90) % 4 === 0 ? 2 : 0;

      // Flowing jagged sovereign cloak
      bevelRect(ctx, bx - 20 + glitchX, by - 38, 40, 35, pCol, INK);
      rect(ctx, bx - 18, by - 9, 8, 8, sCol);
      rect(ctx, bx - 4, by - 7, 8, 7, sCol);
      rect(ctx, bx + 10, by - 9, 8, 8, sCol);

      // Glowing sovereign rib-plate / core sigils
      rect(ctx, bx - 8, by - 30, 16, 3, aCol);
      rect(ctx, bx - 6, by - 24, 12, 3, aCol);
      rect(ctx, bx - 4, by - 18, 8, 3, projCol);

      // Dramatic pale/dark horned mask & sweeping upward horns!
      bevelRect(ctx, bx - 13 - glitchX, by - 54, 26, 18, '#f8fafc', INK);
      bevelRect(ctx, bx - 16, by - 66, 6, 14, '#e2e8f0', INK);
      rect(ctx, bx - 19, by - 70, 5, 6, aCol);
      bevelRect(ctx, bx + 10, by - 66, 6, 14, '#e2e8f0', INK);
      rect(ctx, bx + 14, by - 70, 5, 6, aCol);

      // Hollow sovereign eyes with intense glowing pupils
      rect(ctx, bx - 8, by - 48, 5, 6, INK);
      rect(ctx, bx + 3, by - 48, 5, 6, INK);
      rect(ctx, bx - 6, by - 46, 2, 3, isTel ? '#f43f5e' : aCol);
      rect(ctx, bx + 4, by - 46, 2, 3, isTel ? '#f43f5e' : aCol);

      // Towering Enchanted Greatsword / Glitch-Blade
      const sx = bx + f * 23;
      const bladeSwing = isTel ? -6 : isAtk ? 8 : 0;
      const bladeCol = isTel && Math.floor(now / 45) % 2 === 0 ? '#ffffff' : projCol;
      bevelRect(ctx, sx - 3, by - 60 + bladeSwing, 6, 38, bladeCol, INK);
      rect(ctx, sx - 1, by - 56 + bladeSwing, 2, 30, '#ffffff');
      rect(ctx, sx - 8, by - 24 + bladeSwing, 16, 4, aCol);
      rect(ctx, sx - 2, by - 20 + bladeSwing, 4, 9, sCol);
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}
