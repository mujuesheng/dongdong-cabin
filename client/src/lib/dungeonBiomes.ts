import { rect, bevelRect, hash2d } from './pixelRenderer';
import { drawModularBoss } from './modularHdSprites';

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
    emoji: '🌲',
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
        name: '🐰 彩蛋兔王',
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
        name: '🌳 狂暴古树精',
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
        name: '🐺 森林狼王',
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
    emoji: '🏛️',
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
        name: '🗿 远古石巨人',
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
        name: '🧙‍♂️ 太阳大祭司',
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
    emoji: '❄️',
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
        name: '⛄ 暴雪雪人王',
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
        name: '🦊 霜尾雪狐大将',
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
        name: '🧊 冰晶哨兵巨像',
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
    emoji: '🍄',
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
        name: '🍄 剧毒巨菌王',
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
        name: '🦋 幽光孢子后',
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
    emoji: '🌿',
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
        name: '🐸 沼泽巨蛙王',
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
        name: '🐊 鳄甲统领',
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
    emoji: '🍬',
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
        name: '🍰 奶油蛋糕魔像',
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
        name: '🐻 软糖熊霸主',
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
    emoji: '🌸',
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
        name: '🦊 绯樱九尾巫女',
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
        name: '🎐 风铃剑圣',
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
    emoji: '✨',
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
        name: '🧸 巨型泰迪机甲',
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
        name: '🎲 骰子魔术师',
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
    emoji: '🏰',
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
        name: '⚔️ 大骑士长',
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
        name: '🛡️ 暗黑双刃狼卫',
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
        name: '👑 幽灵王座领主',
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
    emoji: '💎',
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
        name: '🦀 水晶巨蟹王',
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
        name: '🦋 晶翼女皇',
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
    emoji: '🏫',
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
        name: '📚 粉笔风暴班主任',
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
        name: '⏰ 铃声魔导校长',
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
        name: '📝 期末试卷魔像',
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
    emoji: '🏢',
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
        name: '☕ 咖啡因狂暴总监',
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
        name: '📊 PPT巨龙经理',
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
        name: '🖨️ 暴走打印机机甲',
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
    emoji: '⛓️',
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
        name: '🪓 牢狱看守巨兽',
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
        name: '⛓️ 铁链刽子手',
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
    emoji: '🏜️',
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
        name: '🐱 沙暴法老猫',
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
        name: '🪲 圣甲虫巨像',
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
    emoji: '⚙️',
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
        name: '🚂 蒸汽机车巨像',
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
        name: '🔧 齿轮发明家',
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
    emoji: '✨',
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
        name: '📖 活体百科全书',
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
        name: '🦉 知识守护鸮',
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
    emoji: '🌋',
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
        name: '🔥 熔岩炎魔皇',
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
        name: '🐉 火山黑龙王',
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
        name: '🌋 熔核锻造魔像',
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
    emoji: '🛸',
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
        name: '👽 瓦克恩星际领主',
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
        name: '🛸 巨像祖兰母舰',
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
    emoji: '🌃',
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
        name: '🤖 霓虹骇客狼皇',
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
        name: '⚡ 全息核心主脑',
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
        name: '🛰️ 浮游炮台矩阵',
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
    emoji: '🌊',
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
        name: '🦈 深渊铁鲨舰长',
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
        name: '🐙 沧海巨妖王',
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
    emoji: '🌌',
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
        name: '👑 终焉深渊守望者',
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
        name: '🌠 星界织梦龙',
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
    emoji: '🪦',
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
        name: '👻 无头骑士王',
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
        name: '🦇 血月伯爵',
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
    emoji: '⚪',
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
        name: '⚔️ 苍白近卫统领',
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
        name: '👑 虚空圣君',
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
    emoji: '✨',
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
        name: '💻 终极BUG巨兽',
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
        name: '👾 像素架构师',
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
  const candidates = getStageBiomes(stage);
  const secrets = candidates.filter((b) => b.isSecret);
  const normals = candidates.filter((b) => !b.isSecret);

  const rollSecret = seededFloat(seed, stage * 97 + 13);
  if (secrets.length > 0 && rollSecret < 0.16) {
    const idx = Math.floor(seededFloat(seed, stage * 131 + 7) * secrets.length);
    return secrets[idx];
  }
  const pool = normals.length > 0 ? normals : candidates;
  const idx = Math.floor(seededFloat(seed, stage * 193 + 29) * pool.length);
  return pool[idx];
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

function drawSteppedSky(ctx: CanvasRenderingContext2D, pal: BiomePalette): void {
  const bands = 14;
  const bh = Math.ceil(H / bands);
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const col = t < 0.5 ? lerpHex(pal.skyTop, pal.skyMid, t * 2) : lerpHex(pal.skyMid, pal.skyBot, (t - 0.5) * 2);
    rect(ctx, 0, i * bh, W, bh + 1, col);
  }
}

function drawLightBeams(ctx: CanvasRenderingContext2D, beamRgba: string, camX: number, now: number): void {
  ctx.save();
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
  ctx.restore();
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
  ctx.globalAlpha = 0.16;
  drawPixelDisc(ctx, ix, iy, r + 8, haloCol, 2);
  ctx.globalAlpha = 0.24;
  drawPixelDisc(ctx, ix, iy, r + 4, haloCol, 2);
  ctx.restore();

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
// 5. Rich 24-Theme Parallax Backdrop Renderer (640×360)
// ============================================================================
export function drawBiomeParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  biome: BiomeDef,
  camX: number,
  camY: number,
  now: number
): void {
  const pal = biome.palette;
  const style = biome.backdropStyle;
  const farX = camX * 0.22;
  const farY = Math.round(camY * 0.06);
  const midX = camX * 0.5;
  const midY = Math.round(camY * 0.14);

  ctx.save();
  drawSteppedSky(ctx, pal);

  switch (style) {
    // ------------------------------------------------------------------------
    // 1. FOREST: Layered serrated conifers + mossy stone arches + lush giant oaks
    // ------------------------------------------------------------------------
    case 'forest': {
      // Far misty serrated conifer ridges (0.22x)
      for (let i = 0; i < 14; i++) {
        const sx = Math.round(wrap(i * 64 - farX, W + 96) - 48);
        const h = 92 + Math.floor(hash2d(i, 11) * 74);
        const baseY = H - 28 - farY;
        drawPixelNotchedTree(ctx, sx, baseY, h, pal.farCol, pal.farHi);
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid ancient oak trunks with layered multi-cluster canopies & mossy arches (0.5x)
      for (let i = 0; i < 6; i++) {
        const mx = Math.round(wrap(i * 150 - midX, W + 180) - 90);
        const archY = 122 + (i % 2) * 26 - midY;
        if (i % 2 === 0) {
          // Ancient oak trunk with flared roots & bark highlight
          rect(ctx, mx - 13, 46 - midY, 26, H, pal.midCol);
          rect(ctx, mx - 11, 46 - midY, 4, H, pal.farHi);
          drawPixelLimb(ctx, mx - 10, H - 52 - midY, mx - 28, H - 14 - midY, 8, 4, pal.midCol);
          drawPixelLimb(ctx, mx + 10, H - 52 - midY, mx + 26, H - 14 - midY, 8, 4, pal.midCol);
          // Branch forks leading into lush multi-cluster canopy
          drawPixelLimb(ctx, mx - 6, 62 - midY, mx - 28, 38 - midY * 0.4, 7, 4, pal.midCol);
          drawPixelLimb(ctx, mx + 6, 58 - midY, mx + 26, 36 - midY * 0.4, 7, 4, pal.midCol);
          drawPixelCanopy(ctx, mx, Math.round(32 - midY * 0.35), 1.25, 1.15, pal.farCol, pal.midCol, pal.farHi);
          // Swaying hanging vines with leaf tufts
          for (let v = 0; v < 3; v++) {
            const sway = Math.round(Math.sin(now * 0.002 + i + v) * 2);
            const vx = mx - 26 + v * 24 + sway;
            const vLen = 34 + v * 12;
            rect(ctx, vx, 44, 2, vLen, pal.midAccent);
            rect(ctx, vx - 2, 44 + Math.round(vLen * 0.5), 6, 2, pal.farHi);
            rect(ctx, vx - 1, 44 + vLen, 4, 4, pal.midAccent);
          }
        } else {
          // Ruined mossy stone arch with curved keystone opening
          rect(ctx, mx - 34, archY, 12, H - archY, pal.rockDark);
          rect(ctx, mx + 22, archY, 12, H - archY, pal.rockDark);
          rect(ctx, mx - 32, archY, 3, H - archY, pal.rock);
          for (let dy = 0; dy < 16; dy += 2) {
            const span = Math.round(38 - dy * 0.6);
            rect(ctx, mx - span, archY - 16 + dy, span * 2, 2, dy < 4 ? pal.rockTop : pal.rock);
          }
          // Carved arched inner cutout & draped moss tufts
          drawPixelEllipse(ctx, mx, archY + 8, 20, 14, pal.skyMid, 2, true);
          rect(ctx, mx - 30, archY - 12, 10, 6, pal.midAccent);
          rect(ctx, mx + 14, archY - 14, 12, 5, pal.midAccent);
          rect(ctx, mx - 28, archY - 6, 4, 8, pal.midAccent);
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 2. TEMPLE: Stepped ziggurats + carved hieroglyph sandstone pillars + sun discs
    // ------------------------------------------------------------------------
    case 'temple': {
      // Far stepped ziggurat temple silhouettes with recessed sanctuaries
      for (let i = 0; i < 4; i++) {
        const zx = Math.round(wrap(i * 210 - farX, W + 220) - 110);
        for (let step = 0; step < 5; step++) {
          const sw = 122 - step * 20;
          const sy = H - 40 - step * 24 - farY;
          rect(ctx, zx - (sw >> 1), sy, sw, 26, pal.farCol);
          rect(ctx, zx - (sw >> 1), sy, sw, 2, pal.farHi);
          rect(ctx, zx - 7, sy + 6, 14, 20, pal.skyMid);
        }
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid carved sandstone pillars with circular golden sun-disc reliefs
      for (let i = 0; i < 6; i++) {
        const px = Math.round(wrap(i * 138 - midX, W + 160) - 80);
        rect(ctx, px - 14, 24 - midY, 28, H, pal.midCol);
        rect(ctx, px - 12, 24 - midY, 3, H, pal.farHi);
        rect(ctx, px - 18, 20 - midY, 36, 12, pal.rock);
        rect(ctx, px - 16, 20 - midY, 32, 3, pal.rockTrim);
        // Hieroglyph bands
        for (let row = 0; row < 6; row++) {
          const gy = 56 + row * 42 - midY;
          rect(ctx, px - 8, gy, 16, 2, pal.farHi);
          rect(ctx, px - 6 + (row % 2) * 4, gy + 5, 6, 6, pal.midAccent);
          rect(ctx, px + 2 - (row % 2) * 4, gy + 7, 4, 4, pal.rockTrim);
        }
        // Circular carved golden sun-disc medallion with 8 radiating rays
        if (i % 2 === 0) {
          const sx = px + 68;
          const sy = 96 - midY;
          for (let ray = 0; ray < 8; ray++) {
            const a = (ray * Math.PI) / 4;
            const rx = sx + Math.round(Math.cos(a) * 20);
            const ry = sy + Math.round(Math.sin(a) * 20);
            drawPixelLimb(ctx, sx, sy, rx, ry, 4, 2, pal.rockTrim);
          }
          drawPixelDisc(ctx, sx, sy, 16, pal.midCol, 2);
          drawPixelRing(ctx, sx, sy, 14, 10, pal.midAccent, 2);
          drawPixelDisc(ctx, sx, sy, 8, pal.rockTrim, 2);
          drawPixelDisc(ctx, sx - 2, sy - 2, 3, '#fef08a', 2);
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 3. SNOW: Shimmering aurora ribbons + snowy alpine peaks + serrated frosty pines
    // ------------------------------------------------------------------------
    case 'snow': {
      // Shimmering aurora borealis ribbons in upper sky
      ctx.save();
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
      ctx.restore();

      // Far snowy jagged mountain peaks with crisp sunlit/shadowed ridges (0.22x)
      for (let i = 0; i < 6; i++) {
        const mx = Math.round(wrap(i * 150 - farX, W + 180) - 90);
        const mh = 115 + (i % 3) * 32;
        for (let step = 0; step < 14; step++) {
          const sw = 8 + step * 13;
          const sy = H - mh - farY + step * 9;
          rect(ctx, mx - (sw >> 1), sy, sw, 10, pal.farCol);
          if (step < 5) {
            rect(ctx, mx - (sw >> 1), sy, Math.round(sw * 0.58), 10, '#e0f2fe');
            rect(ctx, mx, sy, Math.round(sw * 0.42), 10, '#bae6fd');
          } else {
            rect(ctx, mx - (sw >> 1), sy, Math.round(sw * 0.35), 4, pal.farHi);
          }
        }
      }
      // Mid serrated snow-capped conifer silhouettes (0.5x)
      for (let i = 0; i < 10; i++) {
        const tx = Math.round(wrap(i * 88 - midX, W + 110) - 55);
        const th = 76 + (i % 3) * 26;
        const baseY = H - 18 - midY;
        drawPixelNotchedTree(ctx, tx, baseY, th, pal.midCol, pal.farHi, '#e0f2fe');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 4. FUNGAL: Giant domed bioluminescent spotted mushrooms + glowing mycelium
    // ------------------------------------------------------------------------
    case 'fungal': {
      // Far colossal domed glowing mushroom silhouettes (0.22x)
      for (let i = 0; i < 7; i++) {
        const mx = Math.round(wrap(i * 124 - farX, W + 140) - 70);
        const h = 112 + (i % 3) * 34;
        const capRx = 30 + (i % 2) * 12;
        const capRy = 18 + (i % 2) * 6;
        drawPixelMushroom(
          ctx,
          mx,
          H - h - farY,
          H + 20,
          capRx,
          capRy,
          pal.farCol,
          pal.skyBot,
          pal.farCol,
          pal.farHi
        );
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid luminous domed spotted mushrooms & hanging spore bulbs (0.5x)
      for (let i = 0; i < 6; i++) {
        const mx = Math.round(wrap(i * 145 - midX, W + 170) - 85);
        const glow = i % 2 === 0 ? pal.sporeA : pal.sporeB;
        const my = 158 + (i % 3) * 26 - midY;
        drawPixelMushroom(
          ctx,
          mx,
          my,
          H + 20,
          36,
          24,
          pal.midCol,
          pal.farCol,
          pal.midCol,
          pal.rockTop,
          glow
        );
        // Hanging ceiling mycelium tendrils with round glowing spore bulb
        const tx = mx + 54;
        const len = 48 + (i % 3) * 24;
        const sway = Math.round(Math.sin(now * 0.002 + i) * 2);
        rect(ctx, tx, 0, 2, len, pal.midCol);
        drawPixelDisc(ctx, tx + 1 + sway, len + 3, 4, glow, 2);
        rect(ctx, tx + sway, len + 1, 2, 2, '#ffffff');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 5. SWAMP: Crooked gnarled cypress trunks + tangled roots + glowing bog fog
    // ------------------------------------------------------------------------
    case 'swamp': {
      // Far crooked forked dead cypress trees in swamp haze (0.22x)
      for (let i = 0; i < 9; i++) {
        const tx = Math.round(wrap(i * 96 - farX, W + 120) - 60);
        const topY = 62 + (i % 3) * 18 - farY;
        drawPixelGnarledTree(ctx, tx, topY, H - 16 - farY, pal.farCol, pal.farHi, i);
        // Draped moss strands from forked limbs
        const sway = Math.round(Math.sin(now * 0.0016 + i) * 2);
        rect(ctx, tx - 18 + sway, topY + 38, 2, 24, pal.farHi);
        rect(ctx, tx + 16 - sway, topY + 32, 2, 20, pal.farHi);
      }
      // Mid gnarled willow trunks, arched mangrove roots & hanging moss curtains
      for (let i = 0; i < 6; i++) {
        const mx = Math.round(wrap(i * 140 - midX, W + 160) - 80);
        rect(ctx, mx - 11, 0, 22, H, pal.midCol);
        rect(ctx, mx - 9, 0, 3, H, pal.farHi);
        // Arched sprawling mangrove roots at bottom
        drawPixelLimb(ctx, mx - 6, H - 72 - midY, mx - 34, H - 18 - midY, 9, 4, pal.midCol);
        drawPixelLimb(ctx, mx + 6, H - 68 - midY, mx + 34, H - 18 - midY, 9, 4, pal.midCol);
        drawPixelLimb(ctx, mx - 4, H - 50 - midY, mx - 20, H - 12 - midY, 6, 3, pal.farCol);
        drawPixelLimb(ctx, mx + 4, H - 48 - midY, mx + 22, H - 12 - midY, 6, 3, pal.farCol);
        // Hanging moss curtains
        for (let m = 0; m < 4; m++) {
          const sway = Math.round(Math.sin(now * 0.0018 + i + m) * 2);
          const mLen = 42 + ((i + m) % 3) * 24;
          rect(ctx, mx + 14 + m * 16 + sway, 0, 3, mLen, pal.farHi);
          rect(ctx, mx + 15 + m * 16 + sway, mLen, 2, 8, pal.midAccent);
        }
      }
      // Low glowing toxic bog mist band + crisp circular bubbles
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

    // ------------------------------------------------------------------------
    // 6. CANDY: Frosting hills + giant lollipops + striped candy-cane columns
    // ------------------------------------------------------------------------
    case 'candy': {
      // Far pastel frosting hills & giant swirl lollipops (0.22x)
      for (let i = 0; i < 6; i++) {
        const lx = Math.round(wrap(i * 138 - farX, W + 160) - 80);
        const ly = 132 + (i % 2) * 32 - farY;
        const popCol = i % 3 === 0 ? '#f472b6' : i % 3 === 1 ? '#38bdf8' : '#fde047';
        // Lollipop stick
        rect(ctx, lx - 2, ly, 4, H - ly, '#fce7f3');
        // Big candy circle (pixelated octagon)
        rect(ctx, lx - 20, ly - 24, 40, 40, popCol);
        rect(ctx, lx - 14, ly - 28, 28, 48, popCol);
        rect(ctx, lx - 24, ly - 18, 48, 28, popCol);
        // Inner white spiral accent
        rect(ctx, lx - 12, ly - 14, 24, 5, '#ffffff');
        rect(ctx, lx - 8, ly - 4, 18, 5, '#ffffff');
        rect(ctx, lx - 4, ly + 5, 10, 4, '#ffffff');
      }
      // Mid striped candy-cane columns & waffle arches (0.5x)
      for (let i = 0; i < 5; i++) {
        const cx = Math.round(wrap(i * 168 - midX, W + 180) - 90);
        rect(ctx, cx - 10, 36 - midY, 20, H, '#fff1f2');
        for (let s = 0; s < 16; s++) {
          const sy = 40 + s * 22 - midY;
          rect(ctx, cx - 10, sy, 20, 8, i % 2 === 0 ? '#f43f5e' : '#38bdf8');
        }
        // Candy-cane curved top hook
        rect(ctx, cx - 10, 22 - midY, 34, 14, '#fff1f2');
        rect(ctx, cx + 14, 28 - midY, 12, 22, '#f43f5e');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 7. SAKURA: Glowing harvest moon + pagoda + crimson torii gates + blossoms
    // ------------------------------------------------------------------------
    case 'sakura': {
      // Giant luminous pale harvest moon (crisp stepped pixel disc + rim + craters)
      const moonX = Math.round(wrap(460 - farX * 0.25, W + 120) - 60);
      drawPixelCelestialDisc(ctx, moonX, 66, 34, '#fda4af', '#fecdd3', '#fff1f2', '#ffffff', '#fda4af');

      // Far tiered pagoda silhouette (0.22x)
      for (let i = 0; i < 3; i++) {
        const px = Math.round(wrap(i * 270 + 80 - farX, W + 240) - 120);
        for (let t = 0; t < 4; t++) {
          const rw = 74 - t * 12;
          const ry = H - 56 - t * 34 - farY;
          rect(ctx, px - (rw >> 1), ry, rw, 8, pal.farCol);
          rect(ctx, px - (rw >> 1) - 6, ry - 4, 8, 6, pal.farCol);
          rect(ctx, px + (rw >> 1) - 2, ry - 4, 8, 6, pal.farCol);
          rect(ctx, px - ((rw - 18) >> 1), ry + 8, rw - 18, 26, pal.farCol);
          rect(ctx, px - 4, ry + 14, 8, 10, '#fda4af');
        }
        // Pagoda finial spire
        rect(ctx, px - 2, H - 56 - 4 * 34 - 16 - farY, 4, 18, pal.farCol);
      }
      // Mid dark crimson torii gates & layered multi-cluster cherry-blossom trees (0.5x)
      for (let i = 0; i < 5; i++) {
        const gx = Math.round(wrap(i * 172 - midX, W + 200) - 100);
        if (i % 2 === 0) {
          // Torii gate with upturned kasagi eaves
          rect(ctx, gx - 34, 128 - midY, 10, H, '#9f1239');
          rect(ctx, gx + 24, 128 - midY, 10, H, '#9f1239');
          rect(ctx, gx - 48, 120 - midY, 96, 10, '#be123c');
          rect(ctx, gx - 54, 114 - midY, 108, 6, '#1f1024');
          rect(ctx, gx - 58, 110 - midY, 10, 6, '#1f1024');
          rect(ctx, gx + 48, 110 - midY, 10, 6, '#1f1024');
          rect(ctx, gx - 38, 146 - midY, 76, 8, '#9f1239');
          rect(ctx, gx - 5, 130 - midY, 10, 18, '#facc15');
        } else {
          // Crooked trunk + layered multi-cluster sakura blossom canopy
          drawPixelLimb(ctx, gx - 2, H - midY, gx + 4, 152 - midY, 14, 9, '#2e1a2b');
          drawPixelLimb(ctx, gx + 4, 156 - midY, gx - 24, 116 - midY, 7, 4, '#2e1a2b');
          drawPixelLimb(ctx, gx + 4, 152 - midY, gx + 26, 114 - midY, 7, 4, '#2e1a2b');
          drawPixelCanopy(ctx, gx, 106 - midY, 1.18, 1.05, '#be185d', '#f472b6', '#fce7f3');
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 8. TOYBOX (Secret): Giant studded pixel LEGO towers + floating dice & blocks
    // ------------------------------------------------------------------------
    case 'toybox': {
      // Playroom checkered wall pattern in background
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 18; c++) {
          if ((r + c) % 2 === 0) {
            const cx = Math.round(wrap(c * 44 - farX * 0.5, W + 44) - 22);
            ctx.fillRect(cx, r * 44, 44, 44);
          }
        }
      }
      // Far stacked colorful LEGO block towers (0.22x)
      const brickCols = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f97316'];
      for (let i = 0; i < 8; i++) {
        const bx = Math.round(wrap(i * 102 - farX, W + 120) - 60);
        const stacks = 3 + (i % 4);
        for (let s = 0; s < stacks; s++) {
          const col = brickCols[(i + s) % brickCols.length];
          const by = H - 36 - s * 32 - farY;
          bevelRect(ctx, bx - 24, by, 48, 30, col, '#172554');
          // LEGO studs on top
          rect(ctx, bx - 18, by - 5, 10, 5, col);
          rect(ctx, bx + 8, by - 5, 10, 5, col);
        }
      }
      // Mid floating giant pixel dice & toy blocks (0.5x)
      for (let i = 0; i < 5; i++) {
        const dx = Math.round(wrap(i * 165 + 40 - midX, W + 180) - 90);
        const bob = Math.round(Math.sin(now * 0.002 + i * 1.4) * 6);
        const dy = 74 + (i % 3) * 44 + bob - midY;
        bevelRect(ctx, dx - 18, dy - 18, 36, 36, '#f8fafc', '#1e293b');
        // Dice pips
        rect(ctx, dx - 10, dy - 10, 5, 5, '#ef4444');
        rect(ctx, dx + 5, dy - 10, 5, 5, '#ef4444');
        rect(ctx, dx - 2, dy - 2, 5, 5, '#1e293b');
        rect(ctx, dx - 10, dy + 5, 5, 5, '#ef4444');
        rect(ctx, dx + 5, dy + 5, 5, 5, '#ef4444');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 9. CASTLE: Moonlit cathedral spires + Gothic arched stained glass + banners
    // ------------------------------------------------------------------------
    case 'castle': {
      // Crisp stepped pale castle moon with subtle crescent rim & craters
      const mx = Math.round(wrap(510 - farX * 0.2, W + 100) - 50);
      drawPixelCelestialDisc(ctx, mx, 58, 26, '#94a3b8', '#cbd5e1', '#e2e8f0', '#ffffff', '#94a3b8');

      // Far gothic castle spires, pointed turrets & battlements (0.22x)
      for (let i = 0; i < 7; i++) {
        const cx = Math.round(wrap(i * 120 - farX, W + 140) - 70);
        const h = 130 + (i % 3) * 44;
        rect(ctx, cx - 26, H - h - farY, 52, h + 40, pal.farCol);
        if (i % 2 === 0) {
          // Pointed gothic turret roof
          for (let s = 0; s < 14; s++) {
            const tw = 2 + s * 4;
            rect(ctx, cx - (tw >> 1), H - h - 28 + s * 2 - farY, tw, 2, pal.farCol);
          }
        } else {
          // Battlements
          for (let b = 0; b < 4; b++) {
            rect(ctx, cx - 26 + b * 14, H - h - 10 - farY, 8, 10, pal.farCol);
          }
        }
        // Lit pointed tower lancet window
        rect(ctx, cx - 4, H - h + 24 - farY, 8, 18, '#fbbf24');
        rect(ctx, cx - 2, H - h + 20 - farY, 4, 4, '#fef08a');
      }
      // Mid stone colonnade + pointed Gothic arched stained-glass windows + banners (0.5x)
      for (let i = 0; i < 6; i++) {
        const px = Math.round(wrap(i * 142 - midX, W + 160) - 80);
        rect(ctx, px - 14, 0, 28, H, pal.midCol);
        rect(ctx, px - 12, 0, 3, H, pal.farHi);
        // Pointed Gothic arched stained-glass window between columns
        const wx = px + 70;
        drawPixelGothicWindow(
          ctx,
          wx,
          52 - midY,
          32,
          82,
          '#1e1b4b',
          '#881337',
          '#be123c',
          '#fda4af',
          '#0f172a'
        );
        // Fluttering swallowtail crimson banner
        const sway = Math.round(Math.sin(now * 0.003 + i) * 2);
        rect(ctx, px - 9, 92 - midY, 18, 44, '#9f1239');
        rect(ctx, px - 9 + sway, 136 - midY, 6, 12, '#be123c');
        rect(ctx, px + 3 + sway, 136 - midY, 6, 12, '#be123c');
        rect(ctx, px - 2, 104 - midY, 4, 20, '#facc15');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 10. CRYSTAL: Sharp faceted beveled amethyst & cyan quartz prisms + rays
    // ------------------------------------------------------------------------
    case 'crystal': {
      // Far massive faceted crystal spires (0.22x)
      for (let i = 0; i < 9; i++) {
        const cx = Math.round(wrap(i * 92 - farX, W + 120) - 60);
        const h = 104 + (i % 3) * 44;
        const w = 24 + (i % 2) * 8;
        drawPixelCrystalSpire(ctx, cx, H + 12 - farY, w, h, pal.farCol, pal.farHi, pal.skyBot, false);
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid glittering faceted amethyst & cyan crystal clusters (0.5x)
      for (let i = 0; i < 7; i++) {
        const cx = Math.round(wrap(i * 124 - midX, W + 150) - 75);
        const colA = i % 2 === 0 ? '#a855f7' : '#ec4899';
        const colHi = i % 2 === 0 ? '#e9d5ff' : '#fbcfe8';
        const colDark = i % 2 === 0 ? '#6b21a8' : '#9d174d';
        // Ceiling faceted crystal stalactite cluster
        drawPixelCrystalSpire(ctx, cx, 0, 22, 62 + (i % 3) * 18, colA, colHi, colDark, true);
        drawPixelCrystalSpire(ctx, cx - 14, 0, 12, 34 + (i % 2) * 14, '#06b6d4', '#cffafe', '#155e75', true);
        // Floor faceted crystal cluster
        const baseY = H + 20 - midY;
        drawPixelCrystalSpire(ctx, cx + 38, baseY, 24, 114 + (i % 2) * 26, colA, colHi, colDark, false);
        drawPixelCrystalSpire(ctx, cx + 20, baseY, 16, 78 + (i % 3) * 14, '#38bdf8', '#e0f2fe', '#0369a1', false);
        drawPixelCrystalSpire(ctx, cx + 54, baseY, 14, 62, colA, colHi, colDark, false);
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 11. SCHOOL: Evening classroom windows + green chalkboards + lockers + clock!
    // ------------------------------------------------------------------------
    case 'school': {
      // Classroom tiled wall wainscoting
      rect(ctx, 0, 232 - midY * 0.4, W, 140, '#2a374f');
      rect(ctx, 0, 228 - midY * 0.4, W, 6, '#92673d');
      // Subtle vertical wall tile seams
      for (let x = 0; x < W; x += 32) {
        const sx = Math.round(wrap(x - farX, W));
        rect(ctx, sx, 0, 1, H, 'rgba(255,255,255,0.04)');
      }

      // Far glowing evening classroom windows with moon & blinds (0.22x)
      for (let i = 0; i < 5; i++) {
        const wx = Math.round(wrap(i * 162 + 30 - farX, W + 180) - 90);
        const wy = 46 - farY;
        // Window frame
        bevelRect(ctx, wx, wy, 74, 96, '#475569', '#0f172a');
        // Evening sky outside window
        rect(ctx, wx + 4, wy + 4, 66, 88, '#1e3a8a');
        rect(ctx, wx + 4, wy + 52, 66, 40, '#3b5ba5');
        // Tiny moon / evening star in window
        if (i % 2 === 0) {
          rect(ctx, wx + 48, wy + 14, 10, 10, '#fef08a');
        }
        // Window mullions & Venetian blinds
        rect(ctx, wx + 35, wy + 4, 4, 88, '#334155');
        rect(ctx, wx + 4, wy + 44, 66, 4, '#334155');
        for (let b = 0; b < 4; b++) {
          rect(ctx, wx + 4, wy + 6 + b * 6, 66, 2, 'rgba(226,232,240,0.45)');
        }
      }

      drawLightBeams(ctx, pal.beamRgba, camX, now);

      // Mid green chalkboards with chalk scribbles + tall steel lockers + wall clock (0.5x)
      for (let i = 0; i < 4; i++) {
        const bx = Math.round(wrap(i * 215 - midX, W + 240) - 120);
        if (i % 2 === 0) {
          // Green Chalkboard with wooden frame & chalk tray!
          const by = 92 - midY;
          bevelRect(ctx, bx, by, 128, 72, '#925c33', '#1c1917');
          rect(ctx, bx + 5, by + 5, 118, 60, '#14532d');
          rect(ctx, bx + 7, by + 7, 114, 56, '#166534');
          // Chalk scribble math/notes lines
          rect(ctx, bx + 14, by + 16, 38, 2, '#f8fafc');
          rect(ctx, bx + 14, by + 23, 52, 2, '#e2e8f0');
          rect(ctx, bx + 14, by + 30, 30, 2, '#fef08a');
          rect(ctx, bx + 74, by + 16, 36, 2, '#f8fafc');
          rect(ctx, bx + 74, by + 24, 24, 2, '#fda4af');
          // Tiny chalk triangle diagram
          rect(ctx, bx + 80, by + 36, 20, 2, '#67e8f9');
          rect(ctx, bx + 80, by + 36, 2, 16, '#67e8f9');
          rect(ctx, bx + 82, by + 50, 18, 2, '#67e8f9');
          // Wooden chalk ledge + chalk sticks & eraser
          rect(ctx, bx + 2, by + 68, 124, 5, '#b45309');
          rect(ctx, bx + 18, by + 65, 10, 3, '#ffffff');
          rect(ctx, bx + 34, by + 65, 14, 4, '#f59e0b');
          // Round classroom clock above chalkboard
          rect(ctx, bx + 54, by - 28, 20, 20, '#f8fafc');
          rect(ctx, bx + 56, by - 26, 16, 16, '#e2e8f0');
          rect(ctx, bx + 63, by - 23, 2, 6, '#0f172a');
          rect(ctx, bx + 63, by - 18, 6, 2, '#ef4444');
        } else {
          // Row of tall hallway steel lockers
          const ly = 112 - midY;
          for (let l = 0; l < 3; l++) {
            const lx = bx + l * 30;
            bevelRect(ctx, lx, ly, 28, 124, '#475569', '#0f172a');
            // Locker air vents
            rect(ctx, lx + 6, ly + 10, 16, 2, '#1e293b');
            rect(ctx, lx + 6, ly + 15, 16, 2, '#1e293b');
            rect(ctx, lx + 6, ly + 20, 16, 2, '#1e293b');
            // Handle & nameplate
            rect(ctx, lx + 20, ly + 56, 3, 10, '#cbd5e1');
            rect(ctx, lx + 9, ly + 30, 10, 4, '#fef08a');
          }
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 12. OFFICE: Midnight city skyline + fluorescent lights + cubicles + monitors!
    // ------------------------------------------------------------------------
    case 'office': {
      // Far towering midnight city skyline silhouettes with lit windows (0.22x)
      for (let i = 0; i < 12; i++) {
        const bx = Math.round(wrap(i * 68 - farX, W + 96) - 48);
        const bw = 42 + (i % 3) * 14;
        const bh = 120 + Math.floor(hash2d(i, 71) * 130);
        const by = H - bh - farY;
        rect(ctx, bx, by, bw, bh + 40, pal.farCol);
        rect(ctx, bx + 2, by, bw - 4, 2, '#334155');
        // Grid of glowing midnight office windows
        for (let wy = by + 10; wy < H - 40; wy += 14) {
          for (let wx = bx + 6; wx < bx + bw - 8; wx += 10) {
            const h = hash2d(wx + i * 7, wy);
            if (h > 0.42) {
              const winCol = h > 0.8 ? '#fef08a' : h > 0.62 ? '#38bdf8' : '#94a3b8';
              rect(ctx, wx, wy, 5, 6, winCol);
            }
          }
        }
      }

      // Ceiling fluorescent light bars (0.5x)
      for (let i = 0; i < 5; i++) {
        const lx = Math.round(wrap(i * 155 - midX, W + 170) - 85);
        rect(ctx, lx, 16, 78, 8, '#334155');
        const flicker = Math.sin(now * 0.02 + i * 9) > -0.92 ? '#e0f2fe' : '#64748b';
        rect(ctx, lx + 4, 20, 70, 4, flicker);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
        ctx.fillRect(lx - 10, 24, 98, 120);
      }

      // Mid cubicle dividers, desks & glowing computer monitor screens (0.5x)
      for (let i = 0; i < 5; i++) {
        const cx = Math.round(wrap(i * 160 - midX, W + 180) - 90);
        const cy = 178 - midY;
        // Cubicle partition wall
        bevelRect(ctx, cx, cy, 118, 92, '#334155', '#0f172a');
        rect(ctx, cx + 2, cy + 2, 114, 6, '#64748b');
        // Desk surface
        rect(ctx, cx + 6, cy + 54, 106, 8, '#94a3b8');
        // Glowing computer monitor
        bevelRect(ctx, cx + 22, cy + 22, 36, 26, '#0f172a', '#020617');
        const screenCol = i % 2 === 0 ? '#0ea5e9' : '#10b981';
        rect(ctx, cx + 25, cy + 25, 30, 20, screenCol);
        // Tiny code / spreadsheet lines on monitor
        rect(ctx, cx + 28, cy + 29, 18, 2, '#e0f2fe');
        rect(ctx, cx + 28, cy + 34, 22, 2, '#bae6fd');
        rect(ctx, cx + 28, cy + 39, 14, 2, '#fef08a');
        rect(ctx, cx + 37, cy + 48, 6, 6, '#475569');
        // Coffee mug + sticky notes pinned to cubicle
        rect(ctx, cx + 74, cy + 44, 8, 10, '#f8fafc');
        rect(ctx, cx + 82, cy + 46, 3, 5, '#f8fafc');
        rect(ctx, cx + 74, cy + 16, 9, 9, '#fde047');
        rect(ctx, cx + 86, cy + 20, 9, 9, '#f472b6');
        rect(ctx, cx + 98, cy + 15, 9, 9, '#67e8f9');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 13. PRISON: Heavy dungeon brick + barred moonlight windows + cell grates & chains
    // ------------------------------------------------------------------------
    case 'prison': {
      // Brick wall seams
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < H; y += 20) {
        ctx.fillRect(0, y, W, 2);
      }
      // Far high barred cellar windows with cold moonlight (0.22x)
      for (let i = 0; i < 4; i++) {
        const wx = Math.round(wrap(i * 190 + 40 - farX, W + 200) - 100);
        rect(ctx, wx - 22, 42 - farY, 44, 52, '#334155');
        rect(ctx, wx - 18, 46 - farY, 36, 44, '#64748b');
        // Iron window bars
        for (let b = -12; b <= 12; b += 8) {
          rect(ctx, wx + b, 44 - farY, 3, 48, '#0f172a');
        }
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid iron prison cell doors & hanging chains (0.5x)
      for (let i = 0; i < 5; i++) {
        const cx = Math.round(wrap(i * 165 - midX, W + 190) - 95);
        // Stone pillar
        rect(ctx, cx - 12, 0, 24, H, pal.midCol);
        // Iron cell-bar archway
        const gx = cx + 68;
        rect(ctx, gx - 34, 118 - midY, 68, 10, '#1e293b');
        for (let b = -28; b <= 28; b += 11) {
          rect(ctx, gx + b, 124 - midY, 4, H - 120, '#334155');
        }
        // Hanging chain from ceiling
        const sway = Math.round(Math.sin(now * 0.002 + i) * 2);
        for (let link = 0; link < 10; link++) {
          rect(ctx, cx + 22 + sway, link * 10, 4, 7, link % 2 === 0 ? '#64748b' : '#334155');
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 14. PYRAMID: Great pyramids at golden dusk + carved pharaoh columns + sun disc
    // ------------------------------------------------------------------------
    case 'pyramid': {
      // Blazing stepped circular golden desert sun with radiant corona
      const sunX = Math.round(wrap(320 - farX * 0.15, W + 120) - 60);
      drawPixelCelestialDisc(ctx, sunX, 64, 29, '#f97316', '#f59e0b', '#fde047', '#fef9c3');

      // Far colossal Great Pyramid silhouettes (0.22x)
      for (let i = 0; i < 4; i++) {
        const px = Math.round(wrap(i * 220 - farX, W + 240) - 120);
        const tiers = 15;
        for (let t = 0; t < tiers; t++) {
          const w = 10 + t * 16;
          const py = 108 + t * 14 - farY;
          rect(ctx, px - (w >> 1), py, w, 15, pal.farCol);
          rect(ctx, px - (w >> 1), py, w >> 1, 15, pal.farHi);
        }
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid sandstone hieroglyph pillars & golden sun-eye reliefs (0.5x)
      for (let i = 0; i < 5; i++) {
        const cx = Math.round(wrap(i * 158 - midX, W + 180) - 90);
        rect(ctx, cx - 16, 20 - midY, 32, H, pal.midCol);
        rect(ctx, cx - 14, 20 - midY, 4, H, pal.farHi);
        rect(ctx, cx - 22, 16 - midY, 44, 14, '#ca8a04');
        rect(ctx, cx - 20, 30 - midY, 40, 4, '#2563eb');
        // Golden hieroglyph carvings
        for (let r = 0; r < 5; r++) {
          const ry = 54 + r * 46 - midY;
          rect(ctx, cx - 10, ry, 20, 3, '#facc15');
          rect(ctx, cx - 6, ry + 7, 12, 8, '#eab308');
          rect(ctx, cx - 2, ry + 9, 4, 4, '#22d3ee');
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 15. STEAMPUNK: Domed brass boilers + authentic toothed pixel gears + steam pipes
    // ------------------------------------------------------------------------
    case 'steampunk': {
      // Far smokestacks & rounded brass boiler domes (0.22x)
      for (let i = 0; i < 6; i++) {
        const sx = Math.round(wrap(i * 135 - farX, W + 160) - 80);
        rect(ctx, sx - 28, 152 - farY, 56, H, pal.farCol);
        drawPixelEllipse(ctx, sx, 152 - farY, 28, 18, pal.farCol, 2, true);
        rect(ctx, sx - 20, 146 - farY, 8, 4, pal.farHi);
        rect(ctx, sx + 12, 58 - farY, 14, 96, pal.farCol);
        rect(ctx, sx + 10, 56 - farY, 18, 4, pal.farHi);
        // Rising circular pixel steam puff
        const p = (now * 0.001 + i * 0.4) % 1;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.28;
        drawPixelDisc(ctx, sx + 18 + Math.round(p * 18), 46 - Math.round(p * 34) - farY, Math.round(6 + p * 6), '#e2e8f0', 2);
        ctx.restore();
      }

      // Mid interlocking toothed pixel brass gears & riveted copper pipes (0.5x)
      for (let i = 0; i < 6; i++) {
        const gx = Math.round(wrap(i * 140 - midX, W + 180) - 90);
        const gy = 112 + (i % 2) * 76 - midY;
        const r = i % 2 === 0 ? 30 : 22;
        const teeth = i % 2 === 0 ? 10 : 8;
        const angle = now * 0.0008 * (i % 2 === 0 ? 1 : -1.35) + i;

        // Horizontal riveted copper pipe behind gears
        rect(ctx, gx - 70, gy - 6, 140, 12, '#78350f');
        rect(ctx, gx - 70, gy - 4, 140, 3, '#d97706');
        rect(ctx, gx - 48, gy - 8, 6, 16, '#92400e');
        rect(ctx, gx + 42, gy - 8, 6, 16, '#92400e');

        // Authentic toothed circular pixel gear (zero ctx.rotate smear!)
        const gearCol = i % 2 === 0 ? '#b45309' : '#d97706';
        const gearHi = i % 2 === 0 ? '#f59e0b' : '#fde68a';
        drawPixelGear(ctx, gx, gy, r, teeth, angle, gearCol, gearHi, pal.skyMid, '#fcd34d');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 16. LIBRARY (Secret): Infinite mahogany bookshelves + floating spellbooks + lamps
    // ------------------------------------------------------------------------
    case 'library': {
      // Far towering infinite bookshelves (0.22x)
      const spineCols = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#e11d48'];
      for (let i = 0; i < 8; i++) {
        const bx = Math.round(wrap(i * 102 - farX, W + 120) - 60);
        rect(ctx, bx, 0, 84, H, pal.farCol);
        for (let shelf = 0; shelf < 8; shelf++) {
          const sy = 20 + shelf * 44 - (farY % 44);
          rect(ctx, bx + 4, sy + 28, 76, 5, '#4a2c17');
          for (let bk = 0; bk < 8; bk++) {
            const bh = 16 + Math.floor(hash2d(i * 11 + bk, shelf) * 11);
            const col = spineCols[(i + shelf + bk) % spineCols.length];
            rect(ctx, bx + 6 + bk * 9, sy + 28 - bh, 7, bh, col);
          }
        }
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid floating glowing open spellbooks & warm hanging reading lamps (0.5x)
      for (let i = 0; i < 5; i++) {
        const fx = Math.round(wrap(i * 158 + 30 - midX, W + 180) - 90);
        const bob = Math.round(Math.sin(now * 0.0024 + i * 1.7) * 7);
        const fy = 98 + (i % 3) * 44 + bob - midY;
        // Floating glowing open book
        rect(ctx, fx - 16, fy - 6, 15, 14, '#fef3c7');
        rect(ctx, fx + 1, fy - 6, 15, 14, '#fde68a');
        rect(ctx, fx - 18, fy + 6, 36, 4, '#7c3aed');
        rect(ctx, fx - 12, fy - 2, 9, 2, '#92400e');
        rect(ctx, fx + 4, fy - 2, 9, 2, '#92400e');
        // Golden hanging lantern
        const lx = fx + 64;
        rect(ctx, lx, 0, 2, 62, '#d97706');
        rect(ctx, lx - 6, 62, 14, 16, '#facc15');
        rect(ctx, lx - 3, 66, 8, 8, '#ffffff');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 17. VOLCANO: Obsidian caldera arches + animated molten lava waterfalls!
    // ------------------------------------------------------------------------
    case 'volcano': {
      // Far volcanic caldera peaks with glowing crater rim (0.22x)
      for (let i = 0; i < 5; i++) {
        const vx = Math.round(wrap(i * 170 - farX, W + 200) - 100);
        for (let t = 0; t < 10; t++) {
          const w = 36 + t * 16;
          rect(ctx, vx - w / 2, 118 + t * 18 - farY, w, 19, pal.farCol);
        }
        rect(ctx, vx - 18, 116 - farY, 36, 6, '#f97316');
        rect(ctx, vx - 10, 114 - farY, 20, 4, '#fde047');
      }
      // Mid obsidian arches + animated cascading molten lava waterfalls (0.5x)
      for (let i = 0; i < 5; i++) {
        const lx = Math.round(wrap(i * 168 - midX, W + 190) - 95);
        // Obsidian pillars flanking waterfall
        rect(ctx, lx - 36, 0, 22, H, '#1c1010');
        rect(ctx, lx + 14, 0, 22, H, '#1c1010');
        // Lava waterfall core
        rect(ctx, lx - 14, 0, 28, H, '#dc2626');
        rect(ctx, lx - 8, 0, 16, H, '#f97316');
        // Animated flowing molten streaks
        const flow = Math.floor(now * 0.08) % 32;
        for (let y = -32; y < H; y += 32) {
          rect(ctx, lx - 5, y + flow, 5, 16, '#fde047');
          rect(ctx, lx + 2, ((y + flow + 16) % (H + 32)) - 16, 4, 12, '#fef08a');
        }
      }
      // Glowing magma floor mist
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(0, H - 44, W, 44);
      break;
    }

    // ------------------------------------------------------------------------
    // 18. ALIEN: Starfield portholes + curved UFO hull ribs + emerald stasis pods + radar!
    // ------------------------------------------------------------------------
    case 'alien': {
      // Far deep-space observation portholes with twinkling stars & ringed planet (0.22x)
      for (let i = 0; i < 4; i++) {
        const px = Math.round(wrap(i * 195 + 50 - farX, W + 210) - 105);
        const py = 74 - farY;
        bevelRect(ctx, px - 44, py - 34, 88, 68, '#1e3a42', '#041214');
        rect(ctx, px - 38, py - 28, 76, 56, '#020617');
        // Tiny stars inside porthole
        for (let s = 0; s < 8; s++) {
          const sx = px - 34 + Math.floor(hash2d(i, s * 3) * 68);
          const sy = py - 24 + Math.floor(hash2d(s * 7, i) * 48);
          rect(ctx, sx, sy, 2, 2, s % 2 === 0 ? '#a7f3d0' : '#ffffff');
        }
        // Ringed alien planet in odd portholes
        if (i % 2 === 1) {
          rect(ctx, px - 10, py - 10, 20, 20, '#10b981');
          rect(ctx, px - 22, py - 2, 44, 4, '#6ee7b7');
        }
      }

      // Mid metallic UFO hull ribs + glowing emerald stasis pods + holographic radar (0.5x)
      for (let i = 0; i < 5; i++) {
        const ux = Math.round(wrap(i * 165 - midX, W + 190) - 95);
        // Curved metallic UFO rib
        rect(ctx, ux - 10, 0, 20, H, '#163138');
        rect(ctx, ux - 8, 0, 4, H, '#2dd4bf');
        // Glowing emerald alien stasis pod
        const sx = ux + 54;
        const sy = 136 - midY;
        bevelRect(ctx, sx - 20, sy - 14, 40, 12, '#334155', '#041214');
        bevelRect(ctx, sx - 20, sy + 76, 40, 14, '#334155', '#041214');
        rect(ctx, sx - 16, sy - 2, 32, 78, '#065f46');
        rect(ctx, sx - 12, sy + 2, 24, 70, '#10b981');
        // Floating alien silhouette inside stasis tube
        const floatY = Math.round(Math.sin(now * 0.003 + i) * 4);
        rect(ctx, sx - 7, sy + 18 + floatY, 14, 16, '#022c22');
        rect(ctx, sx - 4, sy + 24 + floatY, 3, 3, '#fde047');
        rect(ctx, sx + 1, sy + 24 + floatY, 3, 3, '#fde047');
        rect(ctx, sx - 5, sy + 36 + floatY, 10, 20, '#022c22');
        // Pulsing holographic radar grid above pod
        const pulse = 0.25 + 0.25 * Math.sin(now * 0.005 + i);
        ctx.fillStyle = `rgba(52, 211, 153, ${pulse})`;
        ctx.fillRect(sx - 24, sy - 58, 48, 32);
        rect(ctx, sx - 24, sy - 42, 48, 1, '#6ee7b7');
        rect(ctx, sx, sy - 58, 1, 32, '#6ee7b7');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 19. CYBER: Megatowers + glowing neon pixel billboards + light-rain streaks!
    // ------------------------------------------------------------------------
    case 'cyber': {
      // Far megacity skyline towers with cyan/magenta neon rims (0.22x)
      for (let i = 0; i < 11; i++) {
        const tx = Math.round(wrap(i * 72 - farX, W + 100) - 50);
        const tw = 44 + (i % 3) * 14;
        const th = 140 + Math.floor(hash2d(i, 33) * 140);
        const ty = H - th - farY;
        rect(ctx, tx, ty, tw, th + 40, pal.farCol);
        const rim = i % 3 === 0 ? '#06b6d4' : i % 3 === 1 ? '#ec4899' : '#facc15';
        rect(ctx, tx, ty, tw, 3, rim);
        rect(ctx, tx + tw - 2, ty, 2, th, rim);
      }
      // Mid glowing neon pixel billboards & skybridge (0.5x)
      rect(ctx, 0, 218 - midY, W, 12, '#1e1b4b');
      rect(ctx, 0, 222 - midY, W, 3, '#22d3ee');
      for (let i = 0; i < 6; i++) {
        const bx = Math.round(wrap(i * 136 - midX, W + 160) - 80);
        const by = 56 + (i % 3) * 38 - midY;
        const neon = i % 3 === 0 ? '#22d3ee' : i % 3 === 1 ? '#f472b6' : '#fde047';
        bevelRect(ctx, bx, by, 58, 36, '#0f172a', neon);
        // Blinking neon pixel bars inside billboard
        const blink = Math.floor(now / 350 + i) % 2 === 0;
        rect(ctx, bx + 6, by + 8, 28, 4, neon);
        rect(ctx, bx + 6, by + 16, 42, 3, blink ? '#ffffff' : neon);
        rect(ctx, bx + 6, by + 23, 22, 4, i % 2 === 0 ? '#f472b6' : '#22d3ee');
      }
      // Diagonal neon light-rain streaks
      ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
      for (let r = 0; r < 24; r++) {
        const rx = Math.round(wrap(r * 31 + now * 0.06 - midX * 0.5, W));
        const ry = Math.round(wrap(r * 47 + now * 0.28, H));
        ctx.fillRect(rx, ry, 1, 12);
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 20. OCEAN: Sunlit water caustics + arched Atlantis ruins + leafy kelp + bubbles
    // ------------------------------------------------------------------------
    case 'ocean': {
      // Shimmering sunlit water caustics near top
      for (let c = 0; c < 12; c++) {
        const cx = Math.round(wrap(c * 64 + Math.sin(now * 0.001 + c) * 14 - farX, W + 64) - 32);
        rect(ctx, cx, 8 + (c % 3) * 8, 36, 4, 'rgba(186, 230, 253, 0.22)');
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Far sunken fluted marble Atlantis arches & branching coral silhouettes (0.22x)
      for (let i = 0; i < 6; i++) {
        const ax = Math.round(wrap(i * 138 - farX, W + 160) - 80);
        const topY = 104 + (i % 2) * 14 - farY;
        // Fluted twin columns with Ionic capitals
        rect(ctx, ax - 10, topY + 10, 18, H, pal.farCol);
        rect(ctx, ax - 8, topY + 10, 3, H, pal.farHi);
        rect(ctx, ax + 34, topY + 18, 18, H, pal.farCol);
        rect(ctx, ax + 36, topY + 18, 3, H, pal.farHi);
        // Stepped marble pediment & arched bridge
        rect(ctx, ax - 14, topY + 4, 70, 8, pal.farCol);
        rect(ctx, ax - 12, topY + 2, 66, 3, pal.farHi);
        drawPixelEllipse(ctx, ax + 21, topY + 26, 14, 12, pal.skyMid, 2, true);
        // Branching far coral fan
        drawPixelLimb(ctx, ax + 68, H - 24 - farY, ax + 60, H - 56 - farY, 5, 2, pal.farHi);
        drawPixelLimb(ctx, ax + 68, H - 24 - farY, ax + 78, H - 50 - farY, 5, 2, pal.farHi);
      }
      // Mid swaying leafy kelp fronds & rising pixel bubbles (0.5x)
      for (let i = 0; i < 10; i++) {
        const kx = Math.round(wrap(i * 82 - midX, W + 100) - 50);
        const segs = 10 + (i % 4) * 3;
        for (let s = 0; s < segs; s++) {
          const sway = Math.round(Math.sin(now * 0.0022 + i + s * 0.45) * 4);
          const ky = H - s * 11 - Math.round(midY * 0.5);
          rect(ctx, kx + sway, ky, 4, 12, '#115e59');
          // Alternating leafy kelp blades budding from stem
          const side = s % 2 === 0 ? -1 : 1;
          rect(ctx, kx + sway + (side < 0 ? -6 : 4), ky + 2, 6, 4, '#0d9488');
          rect(ctx, kx + sway + (side < 0 ? -8 : 6), ky + 4, 4, 3, '#2dd4bf');
        }
        // Rising circular bubbles
        const phase = (now * 0.0005 + i * 0.37) % 1;
        const bx = kx + 26 + Math.round(Math.sin(now * 0.003 + i) * 5);
        const by = Math.round(H - phase * (H - 30));
        drawPixelRing(ctx, bx, by, 4, 2, 'rgba(186, 230, 253, 0.55)', 2);
        rect(ctx, bx - 2, by - 2, 2, 2, '#e0f2fe');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 21. ASTRAL: Twinkling constellations + ringed pixel planet + circular star rings
    // ------------------------------------------------------------------------
    case 'astral': {
      // Twinkling starfield & 4-point celestial sparkles
      for (let s = 0; s < 42; s++) {
        const sx = Math.round(wrap(hash2d(s, 17) * W - farX * 0.3, W));
        const sy = Math.round(hash2d(s, 53) * (H - 60));
        const tw = Math.sin(now * 0.004 + s * 2.1) > 0.25;
        const col = s % 3 === 0 ? '#fde047' : '#e0e7ff';
        if (tw && s % 4 === 0) {
          rect(ctx, sx - 2, sy, 5, 1, col);
          rect(ctx, sx, sy - 2, 1, 5, col);
        } else {
          rect(ctx, sx, sy, tw ? 2 : 1, tw ? 2 : 1, col);
        }
      }
      // Giant crisp circular celestial ringed planet
      const px = Math.round(wrap(460 - farX * 0.2, W + 160) - 80);
      drawPixelRingedPlanet(ctx, px, 76, 30, '#312e81', '#4338ca', '#818cf8', '#a5b4fc', '#facc15');

      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid celestial observatory pillars & floating circular golden astrolabe rings (0.5x)
      for (let i = 0; i < 5; i++) {
        const ox = Math.round(wrap(i * 164 - midX, W + 190) - 95);
        rect(ctx, ox - 12, 56 - midY, 24, H, pal.midCol);
        rect(ctx, ox - 10, 56 - midY, 3, H, pal.farHi);
        drawPixelGothicWindow(ctx, ox, 76 - midY, 12, 54, pal.midCol, '#312e81', '#6366f1', '#c7d2fe', pal.midCol);
        // Floating circular golden astrolabe star ring
        const bob = Math.round(Math.sin(now * 0.002 + i) * 5);
        const rx = ox + 72;
        const ry = 104 + bob - midY;
        drawPixelStarRing(ctx, rx, ry, 16, '#facc15', '#fef08a');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 22. GRAVEYARD: Blood-tinted pixel moon + crooked gnarled trees + tombstones
    // ------------------------------------------------------------------------
    case 'graveyard': {
      // Giant eerie blood-tinted circular pixel moon with dark craters
      const mx = Math.round(wrap(480 - farX * 0.18, W + 140) - 70);
      drawPixelCelestialDisc(ctx, mx, 68, 34, '#be123c', '#9f1239', '#e11d48', '#fda4af', '#881337');

      // Far gothic mausoleums & crooked forked gnarled dead trees (0.22x)
      for (let i = 0; i < 7; i++) {
        const tx = Math.round(wrap(i * 116 - farX, W + 140) - 70);
        if (i % 2 === 0) {
          drawPixelGnarledTree(ctx, tx, 102 - farY, H - 10 - farY, pal.farCol, pal.farHi, i + 3);
        } else {
          // Pointed gable gothic mausoleum
          rect(ctx, tx - 22, 164 - farY, 44, H, pal.farCol);
          for (let g = 0; g < 11; g++) {
            const gw = 4 + g * 4;
            rect(ctx, tx - (gw >> 1), 142 + g * 2 - farY, gw, 2, pal.farCol);
          }
          rect(ctx, tx - 2, 124 - farY, 4, 20, pal.farCol);
          rect(ctx, tx - 8, 130 - farY, 16, 4, pal.farCol);
        }
      }
      // Mid wrought-iron spear-tipped fence & rounded-arch pixel tombstones (0.5x)
      for (let f = 0; f < 32; f++) {
        const fx = Math.round(wrap(f * 24 - midX, W + 24) - 12);
        rect(ctx, fx, 232 - midY, 3, 96, '#181526');
        rect(ctx, fx - 1, 228 - midY, 5, 4, '#475569');
        rect(ctx, fx, 224 - midY, 3, 4, '#64748b');
      }
      rect(ctx, 0, 246 - midY, W, 4, '#181526');
      for (let i = 0; i < 6; i++) {
        const gx = Math.round(wrap(i * 134 + 32 - midX, W + 150) - 75);
        const gy = 216 + (i % 2) * 14 - midY;
        drawPixelEllipse(ctx, gx, gy + 4, 16, 10, '#475569', 2, true);
        bevelRect(ctx, gx - 16, gy + 2, 32, 46, '#475569', '#0f172a');
        rect(ctx, gx - 2, gy + 8, 4, 18, '#2dd4bf');
        rect(ctx, gx - 8, gy + 13, 16, 4, '#2dd4bf');
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 23. PALACE: Radiant pale cathedral spires + filigree arches + toothed pale saws
    // ------------------------------------------------------------------------
    case 'palace': {
      // Far towering pale-ivory cathedral spires with pointed needle finials (0.22x)
      for (let i = 0; i < 7; i++) {
        const sx = Math.round(wrap(i * 114 - farX, W + 130) - 65);
        const h = 150 + (i % 3) * 44;
        rect(ctx, sx - 18, H - h - farY, 36, h + 40, pal.farCol);
        // Tapered stepped needle spire roof
        for (let st = 0; st < 16; st++) {
          const sw = 2 + st * 2;
          rect(ctx, sx - (sw >> 1), H - h - 46 + st * 3 - farY, sw, 3, st < 5 ? '#f8fafc' : pal.farCol);
        }
        // Arched pale cathedral lancet cutout
        drawPixelGothicWindow(ctx, sx, H - h + 16 - farY, 14, 46, pal.farCol, '#cbd5e1', '#e2e8f0', '#ffffff', pal.farCol);
      }
      drawLightBeams(ctx, pal.beamRgba, camX, now);
      // Mid white-gold filigree columns & authentic toothed circular pale saw blades (0.5x)
      for (let i = 0; i < 5; i++) {
        const px = Math.round(wrap(i * 156 - midX, W + 180) - 90);
        rect(ctx, px - 12, 0, 24, H, '#64748b');
        rect(ctx, px - 8, 0, 16, H, '#cbd5e1');
        rect(ctx, px - 2, 0, 4, H, '#ffffff');
        // Authentic toothed circular pixel saw blade with hub cutout (zero ctx.rotate blur!)
        const sx = px + 76;
        const sy = 122 + (i % 2) * 34 - midY;
        const sawAngle = now * 0.0022 * (i % 2 === 0 ? 1 : -1) + i * 0.7;
        drawPixelSawBlade(ctx, sx, sy, 20, 10, sawAngle, '#e2e8f0', '#ffffff', '#38bdf8', pal.skyMid);
      }
      break;
    }

    // ------------------------------------------------------------------------
    // 24. MATRIX (Secret): Terminal grid + cascading green 0/1 digital code columns!
    // ------------------------------------------------------------------------
    case 'matrix': {
      // Subtle terminal perspective grid
      ctx.fillStyle = 'rgba(34, 197, 94, 0.09)';
      for (let x = 0; x < W; x += 32) {
        const gx = Math.round(wrap(x - farX, W));
        ctx.fillRect(gx, 0, 1, H);
      }
      for (let y = 0; y < H; y += 24) {
        ctx.fillRect(0, y, W, 1);
      }
      // Mid cascading green digital 0/1 code rain columns (0.5x)
      const cols = 28;
      for (let c = 0; c < cols; c++) {
        const cx = Math.round(wrap(c * 26 - midX * 0.65, W + 26) - 13);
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
      // Subtle floating wireframe data cube silhouettes
      for (let i = 0; i < 4; i++) {
        const wx = Math.round(wrap(i * 190 + 40 - midX, W + 200) - 100);
        const wy = 96 + (i % 2) * 68 + Math.round(Math.sin(now * 0.002 + i) * 6) - midY;
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx, wy, 36, 36);
        ctx.strokeRect(wx + 10, wy - 10, 36, 36);
      }
      break;
    }
  }

  // --------------------------------------------------------------------------
  // Ambient Floating Themed Particles / Motes (0.75x Depth)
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
      // Tiny fluttering paper / sticky notes
      rect(ctx, mx, my, 5, 4, col);
      rect(ctx, mx + 1, my + 1, 3, 1, '#64748b');
    } else if (style === 'sakura') {
      // Pink sakura petal
      rect(ctx, mx, my, 3, 2, col);
      rect(ctx, mx + 1, my + 1, 2, 2, '#fff1f2');
    } else if (style === 'ocean') {
      // Translucent pixel air bubble
      rect(ctx, mx, my, 4, 4, col);
      rect(ctx, mx + 1, my + 1, 2, 2, '#ffffff');
    } else if (style === 'candy' || style === 'toybox') {
      // Colorful twinkling star sparkle
      rect(ctx, mx, my - 1, 1, 3, col);
      rect(ctx, mx - 1, my, 3, 1, col);
    } else {
      const sz = i % 3 === 0 ? 3 : 2;
      rect(ctx, mx, my, sz, sz, col);
    }
  }

  ctx.globalAlpha = 1;
  ctx.restore();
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

  // Subtle boss ground shadow & telegraph warning aura
  ctx.fillStyle = isTel ? 'rgba(244, 63, 94, 0.28)' : 'rgba(5, 8, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(rx, ry - 1, isTel ? 28 : 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Modular HD 4-State Boss Sprite (0=Idle, 1=Telegraph, 2=Attack, 3=Phase-2 Enraged!)
  const bossFrame: 0 | 1 | 2 | 3 = isTel ? 1 : isAtk ? 2 : enraged ? 3 : 0;
  if (drawModularBoss(ctx, boss.id, bx, ry, 58, bossFrame, f, flash, bob)) {
    ctx.restore();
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
      ctx.restore();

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
      ctx.globalAlpha = 0.8;
      bevelRect(ctx, bx - 44, by - 50 + wingFlap, 28, 18, pCol, INK);
      bevelRect(ctx, bx + 16, by - 50 + wingFlap, 28, 18, pCol, INK);
      bevelRect(ctx, bx - 36, by - 34 - Math.round(wingFlap * 0.5), 22, 14, aCol, INK);
      bevelRect(ctx, bx + 14, by - 34 - Math.round(wingFlap * 0.5), 22, 14, aCol, INK);
      rect(ctx, bx - 38, by - 45 + wingFlap, 14, 4, projCol);
      rect(ctx, bx + 24, by - 45 + wingFlap, 14, 4, projCol);
      ctx.restore();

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
      ctx.fillStyle = isTel ? 'rgba(244, 63, 94, 0.25)' : 'rgba(56, 189, 248, 0.20)';
      ctx.beginPath();
      ctx.moveTo(bx - 12, cy + 12);
      ctx.lineTo(bx + 12, cy + 12);
      ctx.lineTo(bx + 24, ry - 2);
      ctx.lineTo(bx - 24, ry - 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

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

  ctx.restore();
}
