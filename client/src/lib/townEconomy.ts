/**
 * Unified persistent Town Wallet, Codex & Collection system for 《东东的小屋》.
 *
 * Persists town progression metadata in `localStorage` under `dongdong_town_meta_v1`
 * and synchronizes Honey Coins (蜜罐币) directly with `loadLyingFlatSave()` /
 * `saveLyingFlatSave()` from `./lyingFlatTypes` so Fishing, Farming, Hot Spring,
 * Night Market Gachapon, and Lying Flat all share ONE unified coin balance.
 */

import { EDITION } from './editionConfig';
import { loadLyingFlatSave, saveLyingFlatSave } from './lyingFlatTypes';
import { getPetBondBonus } from './petBonding';
import { recordDailyLoopPillar } from './townGameplayLoop';

// ---------------------------------------------------------------------------
// 1. Rarity Tiers & Metadata
// ---------------------------------------------------------------------------

export type RarityTier = 'common' | 'rare' | 'epic' | 'legendary';

export interface TownRarityMeta {
  readonly tier: RarityTier;
  readonly label: string;
  readonly color: string;
  readonly bgColor: string;
  readonly borderColor: string;
  readonly textColor: string;
  readonly gachaWeight: number;
  readonly fishWeight: number;
}

export const TOWN_RARITY_META: Readonly<Record<RarityTier, TownRarityMeta>> = {
  common: {
    tier: 'common',
    label: '普通',
    color: '#94a3b8',
    bgColor: '#1e293b',
    borderColor: '#64748b',
    textColor: '#e2e8f0',
    gachaWeight: 52,
    fishWeight: 54,
  },
  rare: {
    tier: 'rare',
    label: '稀有',
    color: '#38bdf8',
    bgColor: '#0c2d48',
    borderColor: '#0284c7',
    textColor: '#bae6fd',
    gachaWeight: 30,
    fishWeight: 29,
  },
  epic: {
    tier: 'epic',
    label: '史诗',
    color: '#c084fc',
    bgColor: '#2e1065',
    borderColor: '#9333ea',
    textColor: '#e9d5ff',
    gachaWeight: 14,
    fishWeight: 13,
  },
  legendary: {
    tier: 'legendary',
    label: '传说',
    color: '#fbbf24',
    bgColor: '#451a03',
    borderColor: '#f59e0b',
    textColor: '#fef08a',
    gachaWeight: 4,
    fishWeight: 4,
  },
};

// ---------------------------------------------------------------------------
// 2. Fish Species Codex (16 Pixel Species)
// ---------------------------------------------------------------------------

export interface FishSpeciesDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  /** Catching mini-game difficulty from 1 (gentle) to 5 (legendary thrash). */
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly coins: number;
  readonly desc: string;
  readonly bodyColor: string;
  readonly finColor: string;
}

export const FISH_SPECIES: readonly FishSpeciesDef[] = [
  // Common (5)
  {
    id: 'brook_crucian',
    name: '小溪鲫鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 6,
    desc: '清澈溪流里最常见的银灰小鱼，悠闲地在水草间吐泡泡。',
    bodyColor: '#94a3b8',
    finColor: '#cbd5e1',
  },
  {
    id: 'sakura_tetra',
    name: '樱花灯鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 8,
    desc: '体侧泛着樱花粉微光的小灯鱼，成群游过像漂浮的花瓣。',
    bodyColor: '#f9a8d4',
    finColor: '#fbcfe8',
  },
  {
    id: 'moss_loach',
    name: '青苔泥鳅',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 7,
    desc: '滑溜溜的小家伙，喜欢钻进湖底石缝里午睡。',
    bodyColor: '#65a30d',
    finColor: '#bef264',
  },
  {
    id: 'honey_minnow',
    name: '蜜糖小鲤',
    emoji: '◆',
    rarity: 'common',
    difficulty: 2,
    coins: 9,
    desc: '圆滚滚的淡金色小鱼，据说喜欢偷吃掉进水里的饼干渣。',
    bodyColor: '#fbbf24',
    finColor: '#fef08a',
  },
  {
    id: 'silver_dace',
    name: '银纹溪鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 2,
    coins: 10,
    desc: '游速轻快的流线型小鱼，阳光下会闪出细碎的银光。',
    bodyColor: '#7dd3fc',
    finColor: '#e0f2fe',
  },

  // Rare (5)
  {
    id: 'stardew_koi',
    name: '绒溪锦鲤',
    emoji: '◆',
    rarity: 'rare',
    difficulty: 2,
    coins: 18,
    desc: '红白斑纹如云霞般绚烂的吉祥锦鲤，带来满满好运。',
    bodyColor: '#f97316',
    finColor: '#fff7ed',
  },
  {
    id: 'blue_moon_puffer',
    name: '蓝月河豚',
    emoji: '◆',
    rarity: 'rare',
    difficulty: 3,
    coins: 22,
    desc: '一受惊就会鼓成蔚蓝色圆球，像浮在水面的小月亮。',
    bodyColor: '#38bdf8',
    finColor: '#0284c7',
  },
  {
    id: 'emerald_bass',
    name: '翡翠鲈鱼',
    emoji: '◆',
    rarity: 'rare',
    difficulty: 3,
    coins: 20,
    desc: '鳞片宛若打磨过的绿翡翠，咬钩后力道十足。',
    bodyColor: '#10b981',
    finColor: '#6ee7b7',
  },
  {
    id: 'coral_clownfish',
    name: '珊瑚小丑鱼',
    emoji: '◆',
    rarity: 'rare',
    difficulty: 2,
    coins: 19,
    desc: '活泼爱玩的橘白条纹鱼，总喜欢绕着鱼漂打转。',
    bodyColor: '#fb923c',
    finColor: '#ffffff',
  },
  {
    id: 'amber_trout',
    name: '琥珀山鳟',
    emoji: '◆',
    rarity: 'rare',
    difficulty: 3,
    coins: 24,
    desc: '只在清凉山泉出水口出没的琥珀色鳟鱼，肉质鲜甜。',
    bodyColor: '#d97706',
    finColor: '#fde68a',
  },

  // Epic (4)
  {
    id: 'rainbow_angelfish',
    name: '彩虹神仙鱼',
    emoji: '◆',
    rarity: 'epic',
    difficulty: 4,
    coins: 42,
    desc: '优雅宽大的鱼鳍折射出七彩光谱，宛如水下翩跹的精灵。',
    bodyColor: '#ec4899',
    finColor: '#38bdf8',
  },
  {
    id: 'moonlight_jelly',
    name: '月光水母',
    emoji: '◆',
    rarity: 'epic',
    difficulty: 4,
    coins: 46,
    desc: '半透明伞盖随波律动，在夜色湖面散发出柔蓝磷光。',
    bodyColor: '#818cf8',
    finColor: '#e0e7ff',
  },
  {
    id: 'golden_arowana',
    name: '黄金龙鱼',
    emoji: '◆',
    rarity: 'epic',
    difficulty: 4,
    coins: 55,
    desc: '身披熔金般闪耀鳞甲的霸气巨鱼，跃出水面时气势非凡。',
    bodyColor: '#eab308',
    finColor: '#fef08a',
  },
  {
    id: 'crimson_sakura_eel',
    name: '绯红樱花鳗',
    emoji: '◆',
    rarity: 'epic',
    difficulty: 4,
    coins: 48,
    desc: '修长柔软的绯色灵鳗，游动时尾鳍宛如飘落的夜樱丝带。',
    bodyColor: '#e11d48',
    finColor: '#fda4af',
  },

  // Legendary (2)
  {
    id: 'abyssal_star_eel',
    name: '深渊星鳗',
    emoji: '◆',
    rarity: 'legendary',
    difficulty: 5,
    coins: 110,
    desc: '深蓝幽邃的身躯缀满闪烁星尘，传说能吞吐湖底秘境的星光。',
    bodyColor: '#312e81',
    finColor: '#67e8f9',
  },
  {
    id: 'starry_kun_hatchling',
    name: '传说·星穹鲲幼崽',
    emoji: '◆',
    rarity: 'legendary',
    difficulty: 5,
    coins: 150,
    desc: '北冥星海误入小镇湖泊的迷你神鲲，振鳍时洒落漫天金辉。',
    bodyColor: '#7c3aed',
    finColor: '#fde047',
  },
] as const;

// ---------------------------------------------------------------------------
// 3. Night Market Gachapon Collectibles (16 Plushies & Souvenirs)
// ---------------------------------------------------------------------------

export interface GachaItemDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  readonly desc: string;
  readonly flavor: string;
}

export const GACHA_ITEMS: readonly GachaItemDef[] = [
  // Common (5)
  {
    id: 'sakura_onsen_duck',
    name: '樱花温泉小鸭',
    emoji: '◆',
    rarity: 'common',
    desc: '头顶樱花瓣的圆滚滚泡澡小黄鸭，捏一下会发出啾啾声。',
    flavor: '“水温刚刚好，再泡五分钟！”',
  },
  {
    id: 'uji_matcha_cat_mug',
    name: '宇治抹茶猫杯',
    emoji: '◆',
    rarity: 'common',
    desc: '猫耳造型的手绘陶器茶杯，盛热茶时猫胡须会慢慢变色。',
    flavor: '“苦尽甘来，适合配一块红豆鲷鱼烧。”',
  },
  {
    id: 'furry_taiyaki_charm',
    name: '福瑞鲷鱼烧挂坠',
    emoji: '◆',
    rarity: 'common',
    desc: '夜市摊同款迷你软胶挂饰，甚至带着淡淡的焦糖奶香。',
    flavor: '“从尾巴开始吃还是从头开始吃呢？”',
  },
  {
    id: 'forest_ticket_bookmark',
    name: '森林站车票书签',
    emoji: '◆',
    rarity: 'common',
    desc: `印着蒸汽小火车剪影的复刻硬纸票，背面写着${EDITION.isPureGame ? '福瑞森林站' : '东东森林站'}。`,
    flavor: '“下一站，永不迷路的童话小镇。”',
  },
  {
    id: 'pixel_carrot_plush',
    name: '像素胡萝卜抱枕',
    emoji: '◆',
    rarity: 'common',
    desc: '农场特产毛绒小挂件，绿色绒叶蓬松得像刚拔出泥土。',
    flavor: '“小兔子看到它眼睛会发光！”',
  },

  // Rare (5)
  {
    id: 'corgi_instructor_doll',
    name: '柯基教官公仔',
    emoji: '◆',
    rarity: 'rare',
    desc: '戴着小哨子与训练帽的短腿柯基公仔，表情严肃却很软萌。',
    flavor: '“全体都有！立正、摇尾巴、向右看齐！”',
  },
  {
    id: 'dongdong_fox_figure',
    name: '东东小狐狸手办',
    emoji: '◆',
    rarity: 'rare',
    desc: `${EDITION.isPureGame ? '绒谷小屋' : '东东小屋'}限定涂装手办，毛绒大尾巴自带底座防滑垫。`,
    flavor: `“欢迎常来${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}做客呀！”`,
  },
  {
    id: 'dream_hunter_chibi_charm',
    name: '猛鬼猎梦者Q版挂件',
    emoji: '◆',
    rarity: 'rare',
    desc: '三头身萌化版猎梦者挂件，凶巴巴的小爪子其实软绵绵的。',
    flavor: '“今晚十点准时敲门……记得多升级几级铁门！”',
  },
  {
    id: 'ramen_fox_apron_cat',
    name: '蓝熊猫拉面馆招财猫',
    emoji: '◆',
    rarity: 'rare',
    desc: '系着红白围裙、端着豚骨拉面的招财小猫，右手会轻轻摆动。',
    flavor: '“老板！加一份溏心蛋和双倍笋干！”',
  },
  {
    id: 'starlight_bunny_lamp',
    name: '绒兔小夜灯',
    emoji: '◆',
    rarity: 'rare',
    desc: '抱着弯月的柔光小夜灯，晚上摆在床头安心又温暖。',
    flavor: '“愿你今晚做个甜丝丝的像素梦。”',
  },

  // Epic (4)
  {
    id: 'terraria_stardust_dragon',
    name: '云霄龙玩偶',
    emoji: '◆',
    rarity: 'epic',
    desc: '内置可弯曲骨架的湛蓝星尘龙长条玩偶，可缠绕在显示器上。',
    flavor: '“召唤栏位 +1，守护你的每一场像素冒险！”',
  },
  {
    id: 'golden_pixel_trophy',
    name: '黄金像素奖杯',
    emoji: '◆',
    rarity: 'epic',
    desc: '8-bit 方块质感电镀金杯，底座刻着“小镇全能达人”。',
    flavor: '“种田、钓鱼、泡汤、电玩，我全都要！”',
  },
  {
    id: 'mini_neon_arcade_model',
    name: '迷你霓虹街机模型',
    emoji: '◆',
    rarity: 'epic',
    desc: '夜市电玩亭按 1:12 还原的发光模型，摇杆竟然真的能掰动。',
    flavor: '“再来一币！这次绝对一命通关！”',
  },
  {
    id: 'moon_shiba_wizard',
    name: '月影柴犬巫师偶',
    emoji: '◆',
    rarity: 'epic',
    desc: '戴着星月尖顶帽的柴犬大法师，法杖顶端嵌着夜光树脂珠。',
    flavor: '“汪呜——赐予你今日欧气满满的祝福！”',
  },

  // Legendary (2)
  {
    id: 'celestial_cat_snowglobe',
    name: '传说·星穹神猫水晶球',
    emoji: '◆',
    rarity: 'legendary',
    desc: '摇晃后会飘起金紫星沙的绝版水晶球，球内沉睡着星穹神猫。',
    flavor: '“据说凝视它十秒，下一发扭蛋也会听见星光的回响。”',
  },
  {
    id: 'eternal_dongdong_crown',
    name: '传说·永恒东东金皇冠',
    emoji: '◆',
    rarity: 'legendary',
    desc: '镶嵌七彩像素宝石的迷你镇长皇冠，扭蛋机里的头号隐藏款！',
    flavor: `“恭喜！你已成为${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}认证的闪耀荣誉镇长！”`,
  },
] as const;

// ---------------------------------------------------------------------------
// 4. Pixel Farm Plantable Crops (6 Crops)
// ---------------------------------------------------------------------------

export interface FarmCropDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly seedCost: number;
  readonly sellCoins: number;
  readonly growthSteps: number;
  readonly color: string;
}

export const FARM_CROPS: readonly FarmCropDef[] = [
  {
    id: 'sweet_strawberry',
    name: '甜草莓',
    emoji: '◆',
    seedCost: 4,
    sellCoins: 11,
    growthSteps: 2,
    color: '#f43f5e',
  },
  {
    id: 'sunflower',
    name: '向日葵',
    emoji: '◆',
    seedCost: 6,
    sellCoins: 16,
    growthSteps: 3,
    color: '#facc15',
  },
  {
    id: 'crunchy_carrot',
    name: '胡萝卜',
    emoji: '◆',
    seedCost: 3,
    sellCoins: 9,
    growthSteps: 2,
    color: '#f97316',
  },
  {
    id: 'golden_pumpkin',
    name: '金南瓜',
    emoji: '◆',
    seedCost: 12,
    sellCoins: 32,
    growthSteps: 4,
    color: '#ea580c',
  },
  {
    id: 'moon_blueberry',
    name: '月光蓝莓',
    emoji: '◆',
    seedCost: 10,
    sellCoins: 26,
    growthSteps: 3,
    color: '#6366f1',
  },
  {
    id: 'rainbow_radish',
    name: '彩虹萝卜',
    emoji: '◆',
    seedCost: 18,
    sellCoins: 48,
    growthSteps: 4,
    color: '#ec4899',
  },
] as const;

// ---------------------------------------------------------------------------
// 5. Hot Spring Observatory Constellations (12 Furry / Whimsical Constellations)
// ---------------------------------------------------------------------------

export interface StarConstellationDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  readonly rewardCoins: number;
  readonly desc: string;
  /** Normalized 0..1 star positions for observatory mini-map rendering. */
  readonly stars: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  /** Index pairs connecting stars into the constellation figure. */
  readonly edges: ReadonlyArray<readonly [number, number]>;
}

export const STAR_CONSTELLATIONS: readonly StarConstellationDef[] = [
  {
    id: 'little_fox',
    name: '小狐座',
    emoji: '◆',
    rarity: 'common',
    rewardCoins: 10,
    desc: '勾勒出竖起双耳与蓬松长尾的灵动小狐，最常出现在初夜东北天际。',
    stars: [
      { x: 0.22, y: 0.32 },
      { x: 0.34, y: 0.44 },
      { x: 0.48, y: 0.30 },
      { x: 0.56, y: 0.54 },
      { x: 0.78, y: 0.46 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4],
    ],
  },
  {
    id: 'sleepy_cat',
    name: '呼噜猫座',
    emoji: '◆',
    rarity: 'common',
    rewardCoins: 10,
    desc: '蜷成一团打盹的星群，据说在温泉边看着它会让人倍感放松。',
    stars: [
      { x: 0.26, y: 0.48 },
      { x: 0.38, y: 0.32 },
      { x: 0.54, y: 0.34 },
      { x: 0.68, y: 0.48 },
      { x: 0.52, y: 0.66 },
      { x: 0.34, y: 0.64 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
    ],
  },
  {
    id: 'corgi_loaf',
    name: '吐司柯基座',
    emoji: '◆',
    rarity: 'common',
    rewardCoins: 10,
    desc: '方方正正的短腿星列，像极了一只飘在银河上的蓬松小面包。',
    stars: [
      { x: 0.24, y: 0.40 },
      { x: 0.44, y: 0.38 },
      { x: 0.66, y: 0.40 },
      { x: 0.68, y: 0.60 },
      { x: 0.26, y: 0.60 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  },
  {
    id: 'mochi_bunny',
    name: '月饼兔座',
    emoji: '◆',
    rarity: 'common',
    rewardCoins: 12,
    desc: '两颗亮星组成高高竖起的长耳朵，守护着山谷里香甜的桂花风。',
    stars: [
      { x: 0.38, y: 0.20 },
      { x: 0.48, y: 0.22 },
      { x: 0.42, y: 0.44 },
      { x: 0.56, y: 0.56 },
      { x: 0.36, y: 0.66 },
    ],
    edges: [
      [0, 2],
      [1, 2],
      [2, 3],
      [2, 4],
      [3, 4],
    ],
  },
  {
    id: 'shiba_tail',
    name: '卷尾柴犬座',
    emoji: '◆',
    rarity: 'rare',
    rewardCoins: 16,
    desc: '尾部四颗金星首尾相接卷成圆环，象征忠实与温暖的陪伴。',
    stars: [
      { x: 0.24, y: 0.52 },
      { x: 0.44, y: 0.48 },
      { x: 0.62, y: 0.36 },
      { x: 0.74, y: 0.48 },
      { x: 0.64, y: 0.62 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  {
    id: 'honey_bear',
    name: '蜜罐熊座',
    emoji: '◆',
    rarity: 'rare',
    rewardCoins: 16,
    desc: '由七颗暖黄恒星组成的圆耳大熊，掌心仿佛捧着一罐发光蜂蜜。',
    stars: [
      { x: 0.30, y: 0.28 },
      { x: 0.54, y: 0.28 },
      { x: 0.42, y: 0.42 },
      { x: 0.28, y: 0.62 },
      { x: 0.58, y: 0.62 },
      { x: 0.42, y: 0.72 },
    ],
    edges: [
      [0, 2],
      [1, 2],
      [2, 3],
      [2, 4],
      [3, 5],
      [4, 5],
    ],
  },
  {
    id: 'sakura_duck',
    name: '汤泉鸭座',
    emoji: '◆',
    rarity: 'rare',
    rewardCoins: 18,
    desc: '像一只在星河里优雅划水的小鸭，每当温泉水汽升腾时格外明亮。',
    stars: [
      { x: 0.24, y: 0.42 },
      { x: 0.36, y: 0.34 },
      { x: 0.48, y: 0.46 },
      { x: 0.72, y: 0.48 },
      { x: 0.56, y: 0.64 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 2],
    ],
  },
  {
    id: 'ramen_bowl',
    name: '深夜拉面座',
    emoji: '◆',
    rarity: 'rare',
    rewardCoins: 18,
    desc: '半圆碗沿上方飘起三颗蜿蜒热气星，看久了会忍不住想去逛夜市。',
    stars: [
      { x: 0.24, y: 0.50 },
      { x: 0.74, y: 0.50 },
      { x: 0.60, y: 0.68 },
      { x: 0.38, y: 0.68 },
      { x: 0.48, y: 0.32 },
      { x: 0.54, y: 0.18 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
    ],
  },
  {
    id: 'silver_wolf',
    name: '霜月银狼座',
    emoji: '◆',
    rarity: 'epic',
    rewardCoins: 28,
    desc: '仰首望月的飒爽银狼轮廓，蓝白色主星在寒夜山巅熠熠生辉。',
    stars: [
      { x: 0.22, y: 0.62 },
      { x: 0.36, y: 0.44 },
      { x: 0.46, y: 0.22 },
      { x: 0.58, y: 0.34 },
      { x: 0.72, y: 0.56 },
      { x: 0.48, y: 0.60 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 1],
    ],
  },
  {
    id: 'steam_train',
    name: '银河列车座',
    emoji: '◆',
    rarity: 'epic',
    rewardCoins: 30,
    desc: '一列横跨苍穹的星光快车，传说终点通往记忆里最温柔的夏天。',
    stars: [
      { x: 0.16, y: 0.54 },
      { x: 0.34, y: 0.52 },
      { x: 0.54, y: 0.48 },
      { x: 0.74, y: 0.44 },
      { x: 0.70, y: 0.28 },
      { x: 0.84, y: 0.20 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ],
  },
  {
    id: 'stardust_dragon',
    name: '星尘天龙座',
    emoji: '◆',
    rarity: 'legendary',
    rewardCoins: 45,
    desc: '盘踞银河之巅的青金色长龙星带，观测到它意味着一整周的好运！',
    stars: [
      { x: 0.16, y: 0.64 },
      { x: 0.30, y: 0.46 },
      { x: 0.46, y: 0.56 },
      { x: 0.60, y: 0.34 },
      { x: 0.76, y: 0.42 },
      { x: 0.84, y: 0.22 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ],
  },
  {
    id: 'dongdong_crown',
    name: '东东星冠座',
    emoji: '◆',
    rarity: 'legendary',
    rewardCoins: 50,
    desc: '仅在最澄澈的夜空浮现的五芒金冠，宛如小镇天空加冕的星之徽章。',
    stars: [
      { x: 0.22, y: 0.62 },
      { x: 0.26, y: 0.34 },
      { x: 0.40, y: 0.48 },
      { x: 0.50, y: 0.22 },
      { x: 0.60, y: 0.48 },
      { x: 0.74, y: 0.34 },
      { x: 0.78, y: 0.62 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 0],
    ],
  },
] as const;

// ---------------------------------------------------------------------------
// 6. Persistent Town Meta State & Storage Helpers
// ---------------------------------------------------------------------------

export const TOWN_META_STORAGE_KEY = 'dongdong_town_meta_v1';

export const GACHA_PITY_EPIC_THRESHOLD = 15;
export const GACHA_PITY_LEGENDARY_THRESHOLD = 40;

export const GACHA_DUPLICATE_REFUND_COINS: Readonly<Record<RarityTier, number>> = {
  common: 3,
  rare: 5,
  epic: 8,
  legendary: 12,
};

export interface TownMetaState {
  caughtFish: Record<string, number>;
  /** Personal best caught length in cm (rounded to 1 decimal place) per fish species ID. */
  fishRecordSizes?: Record<string, number>;
  /** Count of Crown Giant catches per fish species ID. */
  fishCrownCounts?: Record<string, number>;
  /** Claimed fishing species-collection milestone tier IDs. */
  claimedFishingMilestones?: string[];
  gachaOwned: Record<string, number>;
  /** Claimed gachapon themed collection set IDs. */
  claimedGachaSets?: string[];
  discoveredStars: string[];
  farmHarvests: number;
  hotSpringSoaks: number;
  gachaSpins: number;
  lastGachaSpinDate?: string;
  dailyGachaSpins?: number;
  gachaPityEpic: number;
  gachaPityLegendary: number;
}

export type TownMeta = TownMetaState;

export const DEFAULT_TOWN_META: Readonly<TownMetaState> = {
  caughtFish: {},
  fishRecordSizes: {},
  fishCrownCounts: {},
  claimedFishingMilestones: [],
  gachaOwned: {},
  claimedGachaSets: [],
  discoveredStars: [],
  farmHarvests: 0,
  hotSpringSoaks: 0,
  gachaSpins: 0,
  lastGachaSpinDate: '',
  dailyGachaSpins: 0,
  gachaPityEpic: 0,
  gachaPityLegendary: 0,
};

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
}

const VALID_FISH_ID_SET = new Set<string>(FISH_SPECIES.map((f) => f.id));
const VALID_GACHA_ID_SET = new Set<string>(GACHA_ITEMS.map((g) => g.id));
const VALID_STAR_ID_SET = new Set<string>(STAR_CONSTELLATIONS.map((s) => s.id));

function sanitizeCountMap(
  value: unknown,
  validKeySet?: ReadonlySet<string>
): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (
      typeof k !== 'string' ||
      !k ||
      k === '__proto__' ||
      k === 'constructor' ||
      k === 'prototype'
    ) {
      continue;
    }
    if (validKeySet && !validKeySet.has(k)) continue;
    const count = toSafeNonNegInt(v, 0);
    if (count > 0) result[k] = count;
  }
  return result;
}

function sanitizeSizeMap(
  value: unknown,
  validKeySet?: ReadonlySet<string>
): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (
      typeof k !== 'string' ||
      !k ||
      k === '__proto__' ||
      k === 'constructor' ||
      k === 'prototype'
    ) {
      continue;
    }
    if (validKeySet && !validKeySet.has(k)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    const clamped = Math.min(10000, v);
    const rounded = Math.round(clamped * 10) / 10;
    if (Number.isFinite(rounded) && rounded > 0) result[k] = rounded;
  }
  return result;
}

function sanitizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry && !seen.has(entry)) {
      seen.add(entry);
      out.push(entry);
    }
  }
  return out;
}

let cachedFishingMilestoneIdSet: ReadonlySet<string> | null = null;
function getValidFishingMilestoneIdSet(): ReadonlySet<string> {
  if (!cachedFishingMilestoneIdSet) {
    cachedFishingMilestoneIdSet = new Set(FISHING_COLLECTION_MILESTONES.map((m) => m.id));
  }
  return cachedFishingMilestoneIdSet;
}

let cachedGachaSetIdSet: ReadonlySet<string> | null = null;
function getValidGachaSetIdSet(): ReadonlySet<string> {
  if (!cachedGachaSetIdSet) {
    cachedGachaSetIdSet = new Set(GACHA_COLLECTION_SETS.map((s) => s.id));
  }
  return cachedGachaSetIdSet;
}

export function loadTownMeta(): TownMetaState {
  const createEmpty = (): TownMetaState => ({
    caughtFish: {},
    fishRecordSizes: {},
    fishCrownCounts: {},
    claimedFishingMilestones: [],
    gachaOwned: {},
    claimedGachaSets: [],
    discoveredStars: [],
    farmHarvests: 0,
    hotSpringSoaks: 0,
    gachaSpins: 0,
    lastGachaSpinDate: '',
    dailyGachaSpins: 0,
    gachaPityEpic: 0,
    gachaPityLegendary: 0,
  });
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createEmpty();
    }
    const raw = window.localStorage.getItem(TOWN_META_STORAGE_KEY);
    if (!raw) {
      return createEmpty();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return createEmpty();
    }
    const obj = parsed as Record<string, unknown>;
    const validFishingMilestoneIds = getValidFishingMilestoneIdSet();
    const validGachaSetIds = getValidGachaSetIdSet();
    return {
      caughtFish: sanitizeCountMap(obj.caughtFish, VALID_FISH_ID_SET),
      fishRecordSizes: sanitizeSizeMap(obj.fishRecordSizes, VALID_FISH_ID_SET),
      fishCrownCounts: sanitizeCountMap(obj.fishCrownCounts, VALID_FISH_ID_SET),
      claimedFishingMilestones: sanitizeStringList(obj.claimedFishingMilestones).filter((id) =>
        validFishingMilestoneIds.has(id)
      ),
      gachaOwned: sanitizeCountMap(obj.gachaOwned, VALID_GACHA_ID_SET),
      claimedGachaSets: sanitizeStringList(obj.claimedGachaSets).filter((id) =>
        validGachaSetIds.has(id)
      ),
      discoveredStars: sanitizeStringList(obj.discoveredStars).filter((id) =>
        VALID_STAR_ID_SET.has(id)
      ),
      farmHarvests: toSafeNonNegInt(obj.farmHarvests, 0),
      hotSpringSoaks: toSafeNonNegInt(obj.hotSpringSoaks, 0),
      gachaSpins: toSafeNonNegInt(obj.gachaSpins, 0),
      lastGachaSpinDate: isValidCalendarDateKey(obj.lastGachaSpinDate) ? obj.lastGachaSpinDate : '',
      dailyGachaSpins: toSafeNonNegInt(obj.dailyGachaSpins, 0),
      gachaPityEpic: Math.min(GACHA_PITY_EPIC_THRESHOLD, toSafeNonNegInt(obj.gachaPityEpic, 0)),
      gachaPityLegendary: Math.min(
        GACHA_PITY_LEGENDARY_THRESHOLD,
        toSafeNonNegInt(obj.gachaPityLegendary, 0)
      ),
    };
  } catch {
    return createEmpty();
  }
}

export function saveTownMeta(meta: TownMetaState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const validFishingMilestoneIds = getValidFishingMilestoneIdSet();
    const validGachaSetIds = getValidGachaSetIdSet();
    const sanitized: TownMetaState = {
      caughtFish: sanitizeCountMap(meta.caughtFish, VALID_FISH_ID_SET),
      fishRecordSizes: sanitizeSizeMap(meta.fishRecordSizes, VALID_FISH_ID_SET),
      fishCrownCounts: sanitizeCountMap(meta.fishCrownCounts, VALID_FISH_ID_SET),
      claimedFishingMilestones: sanitizeStringList(meta.claimedFishingMilestones).filter((id) =>
        validFishingMilestoneIds.has(id)
      ),
      gachaOwned: sanitizeCountMap(meta.gachaOwned, VALID_GACHA_ID_SET),
      claimedGachaSets: sanitizeStringList(meta.claimedGachaSets).filter((id) =>
        validGachaSetIds.has(id)
      ),
      discoveredStars: sanitizeStringList(meta.discoveredStars).filter((id) =>
        VALID_STAR_ID_SET.has(id)
      ),
      farmHarvests: toSafeNonNegInt(meta.farmHarvests, 0),
      hotSpringSoaks: toSafeNonNegInt(meta.hotSpringSoaks, 0),
      gachaSpins: toSafeNonNegInt(meta.gachaSpins, 0),
      lastGachaSpinDate: isValidCalendarDateKey(meta.lastGachaSpinDate) ? meta.lastGachaSpinDate : '',
      dailyGachaSpins: toSafeNonNegInt(meta.dailyGachaSpins, 0),
      gachaPityEpic: Math.min(GACHA_PITY_EPIC_THRESHOLD, toSafeNonNegInt(meta.gachaPityEpic, 0)),
      gachaPityLegendary: Math.min(
        GACHA_PITY_LEGENDARY_THRESHOLD,
        toSafeNonNegInt(meta.gachaPityLegendary, 0)
      ),
    };
    window.localStorage.setItem(TOWN_META_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 7. Unified Honey Coin Wallet Helpers (Synced with Lying Flat Save)
// ---------------------------------------------------------------------------

const activeArcadeCoinScopes = new Set<string>();

/**
 * Sets whether positive Honey Coin payouts are currently scoped inside an active
 * arcade mini-game modal, applying 脆脆鲨 bond & 霓虹游艺拱门 multipliers automatically.
 * Supports optional `scopeKey` so independent modals (Arcade Hub, CS Quiz, Gaokao Academy)
 * never stomp on each other's scope state.
 */
export function setActiveArcadeCoinScope(active: boolean, scopeKey = 'default'): void {
  if (active) {
    activeArcadeCoinScopes.add(scopeKey);
  } else {
    activeArcadeCoinScopes.delete(scopeKey);
  }
}

const FRIEND_ALIAS_MAP_DIRECT: Readonly<Record<string, string>> = {
  dongdong: 'dongdong',
  npc_dongdong: 'dongdong',
  town_dongdong: 'dongdong',
  player_dongdong: 'dongdong',
  cabin_dongdong: 'dongdong',
  patron_dongdong: 'dongdong',

  cuicuisha: 'cuicuisha',
  npc_cuicuisha: 'cuicuisha',
  town_cuicuisha: 'cuicuisha',
  player_cuicuisha: 'cuicuisha',
  cabin_cuicuisha: 'cuicuisha',
  patron_cuicuisha: 'cuicuisha',

  mingsu: 'mingsu',
  npc_mingsu: 'mingsu',
  town_mingsu: 'mingsu',
  player_mingsu: 'mingsu',
  cabin_mingsu: 'mingsu',
  patron_mingsu: 'mingsu',

  xiaoyu: 'xiaoyu',
  npc_xiaoyu: 'xiaoyu',
  town_xiaoyu: 'xiaoyu',
  player_xiaoyu: 'xiaoyu',
  outer_xiaoyu: 'xiaoyu',
  cabin_xiaoyu: 'xiaoyu',
  patron_xiaoyu: 'xiaoyu',

  ramian: 'ramian',
  npc_ramian: 'ramian',
  patron_ramian: 'ramian',
  town_ramian_bluepanda: 'ramian',
  town_ramian: 'ramian',
  player_ramian: 'ramian',
  'ramian-blue-panda': 'ramian',

  rf_cui: 'rf_cui',
  npc_rf_cui: 'rf_cui',
  patron_rf_cui: 'rf_cui',
  town_rf_cuimingzhe: 'rf_cui',
  town_rf_cui: 'rf_cui',
  player_rf_cui: 'rf_cui',
  rf_cuimingzhe: 'rf_cui',
  'rf-cui': 'rf_cui',

  lingxun: 'lingxun',
  npc_lingxun: 'lingxun',
  town_lingxun: 'lingxun',
  player_lingxun: 'lingxun',
  cabin_lingxun: 'lingxun',
  patron_lingxun: 'lingxun',
  '0x': 'lingxun',
};

function resolveFriendAliasDirect(rawId: string): string {
  const normalized = rawId.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(FRIEND_ALIAS_MAP_DIRECT, normalized)
    ? FRIEND_ALIAS_MAP_DIRECT[normalized]
    : normalized;
}

function readFriendBondXpDirect(friendId: string): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem('dongdong_friend_bonding_v1');
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, { xp?: unknown }> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    const targetCanonical = resolveFriendAliasDirect(friendId);
    let maxXp = 0;
    for (const [key, entry] of Object.entries(parsed)) {
      if (resolveFriendAliasDirect(key) !== targetCanonical) continue;
      const xp = entry?.xp;
      if (typeof xp === 'number' && Number.isFinite(xp)) {
        const cleanXp = Math.max(0, Math.floor(xp));
        if (cleanXp > maxXp) maxXp = cleanXp;
      }
    }
    return maxXp;
  } catch {
    return 0;
  }
}

function hasBuiltProsperityProjectDirect(projectId: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem('furry_town_gameplay_loop_v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { builtProjects?: unknown } | null;
    return Boolean(parsed && Array.isArray(parsed.builtProjects) && parsed.builtProjects.includes(projectId));
  } catch {
    return false;
  }
}

export function isValidCalendarDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

const isValidDateKey = isValidCalendarDateKey;

function getLocalDateKeyDirect(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readTodayDailyFortuneBlessingIdDirect(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem('furry_town_gameplay_loop_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      dailyFortuneBlessing?: { date?: unknown; blessingId?: unknown } | null;
    } | null;
    const rec = parsed?.dailyFortuneBlessing;
    if (
      rec &&
      typeof rec === 'object' &&
      isValidDateKey(rec.date) &&
      rec.date >= getLocalDateKeyDirect() &&
      typeof rec.blessingId === 'string'
    ) {
      return rec.blessingId;
    }
    return null;
  } catch {
    return null;
  }
}

function getArcadeCoinMultiplierDirect(): number {
  const xp = readFriendBondXpDirect('cuicuisha');
  const friendMult = xp >= 260 ? 1.2 : xp >= 80 ? 1.1 : 1;
  const archMult = hasBuiltProsperityProjectDirect('arcade_neon_arch') ? 1.15 : 1;
  const fortuneMult = readTodayDailyFortuneBlessingIdDirect() === 'arcade_luck' ? 1.15 : 1;
  return friendMult * archMult * fortuneMult;
}

/**
 * Read-only effective Honey Coin multiplier for active Arcade mini-games
 * (combines 脆脆鲨 friend perk, Neon Arch landmark, and daily `arcade_luck` fortune).
 */
export function getArcadeCoinMultiplier(): number {
  return getArcadeCoinMultiplierDirect();
}

function getFishingRarityBoostDirect(): number {
  const xp = readFriendBondXpDirect('lingxun');
  const friendBoost = xp >= 260 ? 0.35 : xp >= 80 ? 0.15 : 0;
  const fountainBoost = hasBuiltProsperityProjectDirect('golden_fountain') ? 0.1 : 0;
  const fortuneBoost = readTodayDailyFortuneBlessingIdDirect() === 'fishing_tide' ? 0.15 : 0;
  let petLuck = 0;
  try {
    petLuck = Math.max(0, getPetBondBonus().bonusPercent / 100);
  } catch {
    petLuck = 0;
  }
  return friendBoost + fountainBoost + fortuneBoost + petLuck;
}

/**
 * Reads the unified Honey Coin (蜜罐币) balance shared across all town activities.
 */
export function getTownHoneyCoins(): number {
  return loadLyingFlatSave().honeyCoins;
}

export interface AddTownHoneyCoinsOptions {
  skipArcadeMultiplier?: boolean;
  forceArcadeMultiplier?: boolean;
}

/**
 * Safely adds or subtracts Honey Coins (clamped at >= 0) and persists via `saveLyingFlatSave`.
 * Reports `{ ok, coins, appliedDelta }` so callers can abort or roll back if `localStorage` write fails,
 * and display the true wallet delta after arcade multipliers or clamping.
 * Only dispatches `dongdong:coins-changed` when persistence succeeds.
 */
export function tryAddTownHoneyCoins(
  delta: number,
  opts?: AddTownHoneyCoinsOptions
): { ok: boolean; coins: number; appliedDelta: number } {
  const save = loadLyingFlatSave();
  const prevCoins = save.honeyCoins;
  let safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const shouldApplyArcadeMult =
    safeDelta > 0 &&
    !opts?.skipArcadeMultiplier &&
    (Boolean(opts?.forceArcadeMultiplier) || activeArcadeCoinScopes.size > 0);
  if (shouldApplyArcadeMult) {
    const mult = getArcadeCoinMultiplierDirect();
    if (mult > 1) {
      safeDelta = Math.round(safeDelta * mult);
    }
  }
  const nextCoins = Math.max(0, Math.min(999_999_999, prevCoins + safeDelta));
  const persisted = saveLyingFlatSave({
    ...save,
    honeyCoins: nextCoins,
  });
  if (!persisted) {
    return { ok: false, coins: prevCoins, appliedDelta: 0 };
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dongdong:coins-changed', { detail: nextCoins }));
  }
  return { ok: true, coins: nextCoins, appliedDelta: nextCoins - prevCoins };
}

/**
 * Safely adds or subtracts Honey Coins (clamped at >= 0) and persists via `saveLyingFlatSave`.
 * Returns the updated Honey Coin balance.
 */
export function addTownHoneyCoins(
  delta: number,
  opts?: AddTownHoneyCoinsOptions
): number {
  return tryAddTownHoneyCoins(delta, opts).coins;
}

/**
 * Sets the unified Honey Coin (蜜罐币) balance directly to an exact non-negative integer.
 */
export function setTownHoneyCoins(amount: number): number {
  const save = loadLyingFlatSave();
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return save.honeyCoins;
  }
  const nextCoins = Math.max(0, Math.min(999_999_999, Math.trunc(amount)));
  const persisted = saveLyingFlatSave({
    ...save,
    honeyCoins: nextCoins,
  });
  if (!persisted) {
    return save.honeyCoins;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dongdong:coins-changed', { detail: nextCoins }));
  }
  return nextCoins;
}

// ---------------------------------------------------------------------------
// 8. Lookups & Activity Recording Helpers
// ---------------------------------------------------------------------------

export function getFishSpeciesById(fishId: string): FishSpeciesDef | undefined {
  return FISH_SPECIES.find((f) => f.id === fishId);
}

export function getGachaItemById(itemId: string): GachaItemDef | undefined {
  return GACHA_ITEMS.find((g) => g.id === itemId);
}

export function getFarmCropById(cropId: string): FarmCropDef | undefined {
  return FARM_CROPS.find((c) => c.id === cropId);
}

export function getStarConstellationById(starId: string): StarConstellationDef | undefined {
  return STAR_CONSTELLATIONS.find((s) => s.id === starId);
}

function rollWeightedRarity(mode: 'gacha' | 'fish'): RarityTier {
  const tiers: readonly RarityTier[] = ['common', 'rare', 'epic', 'legendary'];
  const totalWeight = tiers.reduce(
    (sum, t) => sum + (mode === 'gacha' ? TOWN_RARITY_META[t].gachaWeight : TOWN_RARITY_META[t].fishWeight),
    0
  );
  let r = Math.random() * totalWeight;
  for (const t of tiers) {
    const w = mode === 'gacha' ? TOWN_RARITY_META[t].gachaWeight : TOWN_RARITY_META[t].fishWeight;
    r -= w;
    if (r <= 0) return t;
  }
  return 'common';
}

function rollBoostedFishRarity(boost: number): RarityTier {
  const safeBoost = Math.max(0, boost);
  const weights: ReadonlyArray<{ tier: RarityTier; weight: number }> = [
    { tier: 'common', weight: TOWN_RARITY_META.common.fishWeight },
    { tier: 'rare', weight: TOWN_RARITY_META.rare.fishWeight * (1 + safeBoost) },
    { tier: 'epic', weight: TOWN_RARITY_META.epic.fishWeight * (1 + safeBoost * 1.5) },
    { tier: 'legendary', weight: TOWN_RARITY_META.legendary.fishWeight * (1 + safeBoost * 2) },
  ];
  const totalWeight = weights.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of weights) {
    r -= entry.weight;
    if (r <= 0) return entry.tier;
  }
  return 'common';
}

export type FishingTideId =
  | 'starlight_spring_tide'
  | 'koi_leap_tide'
  | 'glaze_clear_tide'
  | 'abyssal_secret_tide';

export interface DailyFishingForecast {
  readonly dateStr: string;
  readonly tideId: FishingTideId;
  readonly title: string;
  readonly featuredSpeciesId: string;
  readonly featuredSpecies: FishSpeciesDef;
  readonly rareBiteBoost: number;
  readonly giantSizeBoost: number;
  readonly description: string;
}

interface FishingTidePreset {
  readonly id: FishingTideId;
  readonly title: string;
  readonly description: string;
  readonly featuredPoolIds: readonly string[];
}

const FISHING_TIDE_PRESETS: readonly FishingTidePreset[] = [
  {
    id: 'starlight_spring_tide',
    title: '星辉大潮日',
    description: '星辉落入绒溪水面，大体型鱼群结伴巡游，稀有咬钩与皇冠巨物率双双攀升。',
    featuredPoolIds: ['starry_kun_hatchling', 'moonlight_jelly', 'blue_moon_puffer', 'silver_dace'],
  },
  {
    id: 'koi_leap_tide',
    title: '锦鲤跃门汛',
    description: '暖流自瀑布上游涌来，锦鲤与金鳞鱼种频频跃水，正是刷新个人体长纪录的好时机。',
    featuredPoolIds: ['stardew_koi', 'golden_arowana', 'honey_minnow', 'coral_clownfish'],
  },
  {
    id: 'glaze_clear_tide',
    title: '琉璃清波日',
    description: '湖水澄澈如琉璃，光影透至池底水草，七彩灵鱼与山泉珍鳞纷纷靠近浅滩觅食。',
    featuredPoolIds: ['rainbow_angelfish', 'emerald_bass', 'amber_trout', 'sakura_tetra'],
  },
  {
    id: 'abyssal_secret_tide',
    title: '深渊秘鱼汛',
    description: '湖底秘泉暗涌翻腾，平日隐匿深处的罕见巨影浮向中层水域，极易钓起皇冠级珍品。',
    featuredPoolIds: ['abyssal_star_eel', 'crimson_sakura_eel', 'brook_crucian', 'moss_loach'],
  },
] as const;

function hashDateKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic daily fishing tide forecast keyed by local `YYYY-MM-DD`.
 * Selects one of 4 vivid tide forecasts, a featured fish species from `FISH_SPECIES`,
 * rare-bite boost (+0.18), giant-size boost (+0.12), and crisp flavor text.
 */
export function getDailyFishingForecast(dateStr?: string): DailyFishingForecast {
  const key =
    typeof dateStr === 'string' && isValidCalendarDateKey(dateStr.trim())
      ? dateStr.trim()
      : getEconomyLocalDateStr();
  const tideHash = hashDateKey(`tide:${key}`);
  const preset = FISHING_TIDE_PRESETS[tideHash % FISHING_TIDE_PRESETS.length];
  const speciesHash = hashDateKey(`species:${key}`);
  const poolId = preset.featuredPoolIds[speciesHash % preset.featuredPoolIds.length];
  const featuredSpecies =
    getFishSpeciesById(poolId) ?? FISH_SPECIES[speciesHash % FISH_SPECIES.length];

  return {
    dateStr: key,
    tideId: preset.id,
    title: preset.title,
    featuredSpeciesId: featuredSpecies.id,
    featuredSpecies,
    rareBiteBoost: 0.18,
    giantSizeBoost: 0.12,
    description: preset.description,
  };
}

export interface FishSizeRoll {
  readonly sizeCm: number;
  readonly isCrownGiant: boolean;
  readonly crownThresholdCm: number;
  readonly baseMinCm: number;
  readonly baseMaxCm: number;
}

const FISH_SIZE_RANGES: Readonly<Record<RarityTier, { readonly min: number; readonly max: number }>> = {
  common: { min: 14, max: 38 },
  rare: { min: 28, max: 64 },
  epic: { min: 45, max: 95 },
  legendary: { min: 75, max: 148 },
};

function getFishSizeBounds(speciesId: string): {
  baseMinCm: number;
  baseMaxCm: number;
  crownThresholdCm: number;
} {
  const species = getFishSpeciesById(speciesId);
  const tier: RarityTier = species?.rarity ?? 'common';
  const range = FISH_SIZE_RANGES[tier];
  const crownThresholdCm = Math.round((range.min + (range.max - range.min) * 0.85) * 10) / 10;
  return {
    baseMinCm: range.min,
    baseMaxCm: range.max,
    crownThresholdCm,
  };
}

/**
 * Rolls a caught fish length in `cm` (rounded to 1 decimal place) scaled by species rarity.
 * Top ~15% (or ~27% when daily `+12%` `tideBoost` is active) qualifies as a Crown Giant.
 */
export function rollFishSizeCm(
  speciesId: string,
  tideBoost: boolean | number = false
): FishSizeRoll {
  const { baseMinCm, baseMaxCm, crownThresholdCm } = getFishSizeBounds(speciesId);
  const crownChance =
    0.15 +
    (typeof tideBoost === 'number'
      ? Math.max(0, tideBoost)
      : tideBoost
        ? 0.12
        : 0);
  const rollCrown = Math.random() < crownChance;

  let rawCm: number;
  if (rollCrown) {
    rawCm = crownThresholdCm + Math.random() * (baseMaxCm - crownThresholdCm);
  } else {
    const normalMax = Math.max(baseMinCm, crownThresholdCm - 0.1);
    rawCm = baseMinCm + Math.random() * (normalMax - baseMinCm);
  }

  const sizeCm = Math.min(baseMaxCm, Math.max(baseMinCm, Math.round(rawCm * 10) / 10));
  const isCrownGiant = sizeCm >= crownThresholdCm;

  return {
    sizeCm,
    isCrownGiant,
    crownThresholdCm,
    baseMinCm,
    baseMaxCm,
  };
}

/**
 * Rolls a random pixel fish species weighted by rarity tier (boosted by
 * daily fishing tide forecast, 凌巽 bond perk & 庭院星辉喷泉 when unlocked).
 */
export function rollRandomFishSpecies(useDailyTide = true): FishSpeciesDef {
  const forecast = useDailyTide ? getDailyFishingForecast() : null;
  if (forecast && Math.random() < 0.16) {
    return forecast.featuredSpecies;
  }
  const boost = getFishingRarityBoostDirect() + (forecast ? forecast.rareBiteBoost : 0);
  const rarity = boost > 0 ? rollBoostedFishRarity(boost) : rollWeightedRarity('fish');
  const pool = FISH_SPECIES.filter((f) => f.rarity === rarity);
  const targetPool = pool.length > 0 ? pool : FISH_SPECIES;
  return targetPool[Math.floor(Math.random() * targetPool.length)];
}

export interface RecordFishCatchOptions {
  bonusCoins?: number;
  sizeCm?: number;
  isCrownGiant?: boolean;
  tideBoost?: boolean | number;
}

function cloneTownMeta(meta: TownMetaState): TownMetaState {
  return {
    ...meta,
    caughtFish: { ...meta.caughtFish },
    fishRecordSizes: { ...(meta.fishRecordSizes ?? {}) },
    fishCrownCounts: { ...(meta.fishCrownCounts ?? {}) },
    claimedFishingMilestones: [...(meta.claimedFishingMilestones ?? [])],
    gachaOwned: { ...meta.gachaOwned },
    claimedGachaSets: [...(meta.claimedGachaSets ?? [])],
    discoveredStars: [...meta.discoveredStars],
  };
}

/**
 * Counts unique caught fish species intersecting the canonical `FISH_SPECIES` codex with count > 0.
 */
export function getCanonicalUniqueFishCount(meta?: TownMetaState): number {
  const resolved = meta ?? loadTownMeta();
  let count = 0;
  for (const species of FISH_SPECIES) {
    if ((resolved.caughtFish[species.id] ?? 0) > 0) {
      count += 1;
    }
  }
  return count;
}

/**
 * Counts unique owned gachapon collectibles intersecting the canonical `GACHA_ITEMS` codex with count > 0.
 */
export function getCanonicalUniqueGachaCount(meta?: TownMetaState): number {
  const resolved = meta ?? loadTownMeta();
  let count = 0;
  for (const item of GACHA_ITEMS) {
    if ((resolved.gachaOwned[item.id] ?? 0) > 0) {
      count += 1;
    }
  }
  return count;
}

export interface FishCatchResult {
  ok?: boolean;
  meta: TownMetaState;
  species?: FishSpeciesDef;
  isNew: boolean;
  coinsEarned: number;
  coinsTotal: number;
  freshFishAdded: number;
  sizeCm: number;
  isCrownGiant: boolean;
  isNewRecord: boolean;
  bestSizeCm: number;
  crownBonusCoins: number;
}

function addFreshFishStockDirect(qty: number): number {
  const safeQty =
    typeof qty === 'number' && Number.isFinite(qty) ? Math.max(0, Math.floor(qty)) : 0;
  if (safeQty <= 0 || typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem('furry_town_gameplay_loop_v1');
    let parsed: unknown = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = {};
      }
    }
    const base: Record<string, unknown> = {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        base[k] = v;
      }
    }
    const cur =
      typeof base.freshFishStock === 'number' && Number.isFinite(base.freshFishStock)
        ? Math.max(0, Math.floor(base.freshFishStock))
        : 0;
    const next = Math.min(999, cur + safeQty);
    base.freshFishStock = next;
    storage.setItem('furry_town_gameplay_loop_v1', JSON.stringify(base));
    window.dispatchEvent(new CustomEvent('furrytown:gameplay-loop-changed'));
    return Math.max(0, next - cur);
  } catch {
    return 0;
  }
}

/**
 * Records a caught fish in the Town Codex, tracks personal best length and Crown Giant count,
 * stocks Fresh Fish for the Pixel Kitchen, and grants Honey Coin rewards (+25% bonus on Crown Giants).
 * Backward-compatible with both `recordFishCatch(speciesId)` and legacy `recordFishCatch(speciesId, bonusCoins)`.
 */
export function recordFishCatch(
  speciesId: string,
  opts?: number | RecordFishCatchOptions
): FishCatchResult {
  const meta = loadTownMeta();
  const prevMeta = cloneTownMeta(meta);
  const species = getFishSpeciesById(speciesId);
  if (!species) {
    return {
      ok: false,
      meta: prevMeta,
      species: undefined,
      isNew: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      freshFishAdded: 0,
      sizeCm: 0,
      isCrownGiant: false,
      isNewRecord: false,
      bestSizeCm: 0,
      crownBonusCoins: 0,
    };
  }
  const prevCount = meta.caughtFish[speciesId] ?? 0;
  const isNew = prevCount === 0;

  const parsedOpts: RecordFishCatchOptions =
    typeof opts === 'number' ? { bonusCoins: opts } : opts ?? {};

  const rolledSize =
    typeof parsedOpts.sizeCm === 'number' && Number.isFinite(parsedOpts.sizeCm) && parsedOpts.sizeCm > 0
      ? null
      : rollFishSizeCm(speciesId, parsedOpts.tideBoost ?? false);

  const bounds = getFishSizeBounds(speciesId);
  const sizeCm = rolledSize
    ? rolledSize.sizeCm
    : Math.round(Math.min(10000, Math.max(0.1, parsedOpts.sizeCm as number)) * 10) / 10;
  const isCrownGiant =
    typeof parsedOpts.isCrownGiant === 'boolean'
      ? parsedOpts.isCrownGiant
      : rolledSize
        ? rolledSize.isCrownGiant
        : sizeCm >= bounds.crownThresholdCm;

  const prevRecordSizes = meta.fishRecordSizes ?? {};
  const prevBest = prevRecordSizes[speciesId] ?? 0;
  const isNewRecord = sizeCm > prevBest;
  const bestSizeCm = isNewRecord ? sizeCm : prevBest;

  const prevCrownCounts = meta.fishCrownCounts ?? {};
  const prevCrowns = prevCrownCounts[speciesId] ?? 0;

  meta.caughtFish = {
    ...meta.caughtFish,
    [speciesId]: prevCount + 1,
  };
  meta.fishRecordSizes = {
    ...prevRecordSizes,
    [speciesId]: bestSizeCm,
  };
  if (isCrownGiant) {
    meta.fishCrownCounts = {
      ...prevCrownCounts,
      [speciesId]: prevCrowns + 1,
    };
  } else {
    meta.fishCrownCounts = { ...prevCrownCounts };
  }
  if (!saveTownMeta(meta)) {
    return {
      ok: false,
      meta: prevMeta,
      species,
      isNew: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      freshFishAdded: 0,
      sizeCm,
      isCrownGiant,
      isNewRecord: false,
      bestSizeCm: prevBest,
      crownBonusCoins: 0,
    };
  }

  const baseCoins = species?.coins ?? 0;
  const crownBonusCoins =
    isCrownGiant && baseCoins > 0 ? Math.max(1, Math.round(baseCoins * 0.25)) : 0;
  const safeBonus =
    typeof parsedOpts.bonusCoins === 'number' && Number.isFinite(parsedOpts.bonusCoins)
      ? Math.max(0, Math.floor(parsedOpts.bonusCoins))
      : 0;
  const rawCoinsEarned = baseCoins + crownBonusCoins + safeBonus;

  let coinsEarned = 0;
  let coinsTotal = getTownHoneyCoins();
  if (rawCoinsEarned > 0) {
    const credit = tryAddTownHoneyCoins(rawCoinsEarned, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      saveTownMeta(prevMeta);
      return {
        ok: false,
        meta: prevMeta,
        species,
        isNew: false,
        coinsEarned: 0,
        coinsTotal: credit.coins,
        freshFishAdded: 0,
        sizeCm,
        isCrownGiant,
        isNewRecord: false,
        bestSizeCm: prevBest,
        crownBonusCoins: 0,
      };
    }
    coinsEarned = credit.appliedDelta;
    coinsTotal = credit.coins;
  }

  const freshFishQty =
    species?.rarity === 'legendary' || species?.rarity === 'epic' ? 2 : 1;
  const freshFishAdded = addFreshFishStockDirect(freshFishQty);
  try {
    recordDailyLoopPillar('fishing');
  } catch {
    // ignore storage/loop errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore post-write event dispatch errors
    }
  }

  return {
    ok: true,
    meta,
    species,
    isNew,
    coinsEarned,
    coinsTotal,
    freshFishAdded,
    sizeCm,
    isCrownGiant,
    isNewRecord,
    bestSizeCm,
    crownBonusCoins,
  };
}

export interface GachaSpinResult {
  ok: boolean;
  item?: GachaItemDef;
  isNew?: boolean;
  coinsLeft: number;
  duplicateRefundCoins: number;
  pityTriggered?: 'epic' | 'legendary' | null;
  gachaPityEpic: number;
  gachaPityLegendary: number;
}

/**
 * Spends Honey Coins to spin the Night Market Gachapon machine, awards a weighted
 * collectible plushie/souvenir with Epic (15) / Legendary (40) unowned pity counters
 * and automatic duplicate Honey Coin refunds, updates the collection codex, and returns the outcome.
 */
export function spinGachapon(cost = 15): GachaSpinResult {
  const safeCost =
    typeof cost === 'number' && Number.isFinite(cost) && Math.floor(cost) > 0
      ? Math.floor(cost)
      : 15;
  const currentCoins = getTownHoneyCoins();
  const meta = loadTownMeta();
  if (currentCoins < safeCost) {
    return {
      ok: false,
      coinsLeft: currentCoins,
      duplicateRefundCoins: 0,
      pityTriggered: null,
      gachaPityEpic: meta.gachaPityEpic,
      gachaPityLegendary: meta.gachaPityLegendary,
    };
  }

  const prevPityEpic = meta.gachaPityEpic;
  const prevPityLegendary = meta.gachaPityLegendary;
  let nextPityEpic = prevPityEpic + 1;
  let nextPityLegendary = prevPityLegendary + 1;
  let pityTriggered: 'epic' | 'legendary' | null = null;
  let item: GachaItemDef;

  const unownedLegendaries = GACHA_ITEMS.filter(
    (g) => g.rarity === 'legendary' && (meta.gachaOwned[g.id] ?? 0) === 0
  );
  const unownedEpicPlus = GACHA_ITEMS.filter(
    (g) =>
      (g.rarity === 'epic' || g.rarity === 'legendary') &&
      (meta.gachaOwned[g.id] ?? 0) === 0
  );

  if (nextPityLegendary >= GACHA_PITY_LEGENDARY_THRESHOLD && unownedLegendaries.length > 0) {
    item = unownedLegendaries[Math.floor(Math.random() * unownedLegendaries.length)];
    pityTriggered = 'legendary';
    nextPityLegendary = 0;
    nextPityEpic = 0;
  } else if (nextPityEpic >= GACHA_PITY_EPIC_THRESHOLD && unownedEpicPlus.length > 0) {
    item = unownedEpicPlus[Math.floor(Math.random() * unownedEpicPlus.length)];
    pityTriggered = 'epic';
    nextPityEpic = 0;
    if (item.rarity === 'legendary') {
      nextPityLegendary = 0;
    }
  } else {
    const rarity = rollWeightedRarity('gacha');
    const pool = GACHA_ITEMS.filter((g) => g.rarity === rarity);
    const targetPool = pool.length > 0 ? pool : GACHA_ITEMS;
    item = targetPool[Math.floor(Math.random() * targetPool.length)];
    if (item.rarity === 'legendary') {
      nextPityLegendary = 0;
      nextPityEpic = 0;
    } else if (item.rarity === 'epic') {
      nextPityEpic = 0;
    }
  }

  // Clamp pity counters at threshold if all items of that tier are already collected
  nextPityEpic = Math.min(nextPityEpic, GACHA_PITY_EPIC_THRESHOLD);
  nextPityLegendary = Math.min(nextPityLegendary, GACHA_PITY_LEGENDARY_THRESHOLD);

  const prevCount = meta.gachaOwned[item.id] ?? 0;
  const isNew = prevCount === 0;
  const duplicateRefundCoins =
    safeCost > 0 && !isNew ? GACHA_DUPLICATE_REFUND_COINS[item.rarity] : 0;

  const prevMetaSnapshot: TownMetaState = {
    ...meta,
    caughtFish: { ...meta.caughtFish },
    fishRecordSizes: { ...(meta.fishRecordSizes ?? {}) },
    fishCrownCounts: { ...(meta.fishCrownCounts ?? {}) },
    claimedFishingMilestones: [...(meta.claimedFishingMilestones ?? [])],
    gachaOwned: { ...meta.gachaOwned },
    claimedGachaSets: [...(meta.claimedGachaSets ?? [])],
    discoveredStars: [...meta.discoveredStars],
  };

  const todayGachaDate = getEconomyLocalDateStr();
  meta.gachaOwned = {
    ...meta.gachaOwned,
    [item.id]: prevCount + 1,
  };
  meta.gachaSpins += 1;
  meta.dailyGachaSpins =
    (meta.lastGachaSpinDate === todayGachaDate ? (meta.dailyGachaSpins ?? 0) : 0) + 1;
  meta.lastGachaSpinDate = todayGachaDate;
  meta.gachaPityEpic = nextPityEpic;
  meta.gachaPityLegendary = nextPityLegendary;
  if (!saveTownMeta(meta)) {
    return {
      ok: false,
      coinsLeft: currentCoins,
      duplicateRefundCoins: 0,
      pityTriggered: null,
      gachaPityEpic: prevPityEpic,
      gachaPityLegendary: prevPityLegendary,
    };
  }

  let coinsLeft = currentCoins;
  const netCoinDelta = duplicateRefundCoins - safeCost;
  if (netCoinDelta !== 0) {
    const coinRes = tryAddTownHoneyCoins(netCoinDelta, {
      skipArcadeMultiplier: true,
    });
    if (!coinRes.ok) {
      saveTownMeta(prevMetaSnapshot);
      return {
        ok: false,
        coinsLeft: coinRes.coins,
        duplicateRefundCoins: 0,
        pityTriggered: null,
        gachaPityEpic: prevPityEpic,
        gachaPityLegendary: prevPityLegendary,
      };
    }
    coinsLeft = coinRes.coins;
  }
  const awardedDuplicateRefund = duplicateRefundCoins;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('dongdong:achievement-check'));
  }

  return {
    ok: true,
    item,
    isNew,
    coinsLeft,
    duplicateRefundCoins: awardedDuplicateRefund,
    pityTriggered,
    gachaPityEpic: nextPityEpic,
    gachaPityLegendary: nextPityLegendary,
  };
}

export interface StarDiscoveryResult {
  ok?: boolean;
  meta: TownMetaState;
  constellation?: StarConstellationDef;
  isNew: boolean;
  coinsEarned: number;
  coinsTotal: number;
}

/**
 * Records a discovered constellation from the Hot Spring Observatory telescope.
 * Grants the constellation's Honey Coin bonus on first discovery.
 */
export function recordStarDiscovery(starId: string): StarDiscoveryResult {
  const meta = loadTownMeta();
  const constellation = getStarConstellationById(starId);
  if (!constellation) {
    return {
      ok: false,
      meta,
      constellation: undefined,
      isNew: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }
  const isNew = !meta.discoveredStars.includes(starId);

  if (!isNew) {
    if (constellation) {
      try {
        recordDailyLoopPillar('explore');
      } catch {
        // ignore storage/loop errors
      }
    }
    return {
      ok: true,
      meta,
      constellation,
      isNew: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  const nextMeta: TownMetaState = {
    ...meta,
    discoveredStars: [...meta.discoveredStars, starId],
  };
  if (!saveTownMeta(nextMeta)) {
    return {
      ok: false,
      meta,
      constellation,
      isNew: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  const baseCoins = constellation?.rewardCoins ?? 10;
  let coinsEarned = 0;
  let coinsTotal = getTownHoneyCoins();
  if (baseCoins > 0) {
    const credit = tryAddTownHoneyCoins(baseCoins, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      saveTownMeta(meta);
      return {
        ok: false,
        meta,
        constellation,
        isNew: false,
        coinsEarned: 0,
        coinsTotal: credit.coins,
      };
    }
    coinsEarned = credit.appliedDelta;
    coinsTotal = credit.coins;
  }
  try {
    recordDailyLoopPillar('explore');
  } catch {
    // ignore storage/loop errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore post-write event dispatch errors
    }
  }

  return {
    ok: true,
    meta: nextMeta,
    constellation,
    isNew: true,
    coinsEarned,
    coinsTotal,
  };
}

export type DailyCozyActivityId =
  | 'hotspring_soak'
  | 'sunroom_tea'
  | 'onsen_scrub'
  | 'landmark_fountain_wish'
  | 'landmark_gazebo_tea'
  | 'landmark_arcade_trophy'
  | 'k404_lounge_drink'
  | 'rf_bard_heal'
  | 'aurora_cocoa'
  | 'barn_milk'
  | 'windmill_grind'
  | 'seaside_latte'
  | 'fortress_soup'
  | 'market_ramen'
  | 'coral_coconut'
  | 'maple_taiyaki'
  | 'observatory_wish'
  | 'cuicuisha_cuddle'
  | 'dongdong_cuddle'
  | 'story_school_checkin'
  | 'story_zhaosheng_checkin'
  | 'story_fortress_checkin';

export interface DailyActivityRewardResult {
  ok?: boolean;
  granted: boolean;
  coinsEarned: number;
  usedToday: number;
  dailyLimit: number;
  remainingToday: number;
  coinsTotal: number;
}

const VALID_DAILY_COZY_ACTIVITY_ID_MAP: Readonly<Record<DailyCozyActivityId, true>> = {
  hotspring_soak: true,
  sunroom_tea: true,
  onsen_scrub: true,
  landmark_fountain_wish: true,
  landmark_gazebo_tea: true,
  landmark_arcade_trophy: true,
  k404_lounge_drink: true,
  rf_bard_heal: true,
  aurora_cocoa: true,
  barn_milk: true,
  windmill_grind: true,
  seaside_latte: true,
  fortress_soup: true,
  market_ramen: true,
  coral_coconut: true,
  maple_taiyaki: true,
  observatory_wish: true,
  cuicuisha_cuddle: true,
  dongdong_cuddle: true,
  story_school_checkin: true,
  story_zhaosheng_checkin: true,
  story_fortress_checkin: true,
};

const VALID_DAILY_COZY_ACTIVITY_IDS: ReadonlySet<string> = new Set<string>(
  Object.keys(VALID_DAILY_COZY_ACTIVITY_ID_MAP)
);

const DAILY_ACTIVITY_REWARDS_KEY = 'dongdong_daily_activity_rewards_v1';

function getEconomyLocalDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Read-only check for whether a daily cozy activity has already been claimed
 * at least `dailyLimit` times today (default 1) without mutating localStorage.
 */
export function hasClaimedDailyActivityToday(
  activityId: DailyCozyActivityId,
  dailyLimit = 1
): boolean {
  if (typeof activityId !== 'string' || !VALID_DAILY_COZY_ACTIVITY_IDS.has(activityId)) {
    return false;
  }
  const today = getEconomyLocalDateStr();
  const safeLimit = Number.isFinite(dailyLimit) ? Math.max(1, Math.floor(dailyLimit)) : 1;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(DAILY_ACTIVITY_REWARDS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { date?: unknown; counts?: Record<string, number> };
    if (
      !isValidDateKey(parsed?.date) ||
      parsed.date < today ||
      !parsed.counts ||
      typeof parsed.counts !== 'object' ||
      Array.isArray(parsed.counts)
    ) {
      return false;
    }
    const rawCount = Object.prototype.hasOwnProperty.call(parsed.counts, activityId)
      ? parsed.counts[activityId]
      : 0;
    return toSafeNonNegInt(rawCount, 0) >= safeLimit;
  } catch {
    return false;
  }
}

/**
 * Balanced daily reward cap for cozy town activities (onsen, sunroom tea,
 * onsen scrub CG): ONLY the first `dailyLimit` (default 2)
 * sessions per day award Honey Coins, while all further sessions remain freely playable!
 */
export function claimDailyActivityReward(
  activityId: DailyCozyActivityId,
  rewardCoins: number,
  dailyLimit = 2
): DailyActivityRewardResult {
  const safeLimit = Number.isFinite(dailyLimit) ? Math.max(1, Math.floor(dailyLimit)) : 2;
  if (typeof activityId !== 'string' || !VALID_DAILY_COZY_ACTIVITY_IDS.has(activityId)) {
    return {
      ok: false,
      granted: false,
      coinsEarned: 0,
      usedToday: 0,
      dailyLimit: safeLimit,
      remainingToday: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }
  const today = getEconomyLocalDateStr();
  const baseCoins = Number.isFinite(rewardCoins) ? Math.max(0, Math.floor(rewardCoins)) : 0;
  const hasFountain = hasBuiltProsperityProjectDirect('golden_fountain');
  const safeCoins =
    baseCoins > 0 && hasFountain ? Math.max(baseCoins + 1, Math.round(baseCoins * 1.1)) : baseCoins;

  let counts: Record<string, number> = {};
  let persistedDate = today;
  let prevRaw: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      prevRaw = window.localStorage.getItem(DAILY_ACTIVITY_REWARDS_KEY);
      if (prevRaw) {
        const parsed = JSON.parse(prevRaw) as { date?: unknown; counts?: Record<string, number> };
        if (isValidDateKey(parsed?.date) && parsed.date >= today) {
          persistedDate = parsed.date > today ? parsed.date : today;
          if (
            parsed.counts &&
            typeof parsed.counts === 'object' &&
            !Array.isArray(parsed.counts)
          ) {
            const cleanCounts: Record<string, number> = {};
            for (const key of Object.keys(parsed.counts)) {
              if (!VALID_DAILY_COZY_ACTIVITY_IDS.has(key)) continue;
              const c = toSafeNonNegInt(parsed.counts[key], 0);
              if (c > 0) cleanCounts[key] = c;
            }
            counts = cleanCounts;
          }
        }
      }
    }
  } catch {
    counts = {};
    persistedDate = today;
  }

  const prevCount = Object.prototype.hasOwnProperty.call(counts, activityId)
    ? toSafeNonNegInt(counts[activityId], 0)
    : 0;
  if (prevCount >= safeLimit) {
    return {
      ok: false,
      granted: false,
      coinsEarned: 0,
      usedToday: prevCount,
      dailyLimit: safeLimit,
      remainingToday: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  const nextCount = prevCount + 1;
  counts[activityId] = nextCount;
  let persisted = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        DAILY_ACTIVITY_REWARDS_KEY,
        JSON.stringify({ date: persistedDate, counts })
      );
      persisted = true;
    }
  } catch {
    persisted = false;
  }

  if (!persisted) {
    return {
      ok: false,
      granted: false,
      coinsEarned: 0,
      usedToday: prevCount,
      dailyLimit: safeLimit,
      remainingToday: Math.max(0, safeLimit - prevCount),
      coinsTotal: getTownHoneyCoins(),
    };
  }

  if (safeCoins > 0) {
    const credit = tryAddTownHoneyCoins(safeCoins, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          if (prevRaw === null) {
            window.localStorage.removeItem(DAILY_ACTIVITY_REWARDS_KEY);
          } else {
            window.localStorage.setItem(DAILY_ACTIVITY_REWARDS_KEY, prevRaw);
          }
        }
      } catch {
        // best-effort rollback
      }
      return {
        ok: false,
        granted: false,
        coinsEarned: 0,
        usedToday: prevCount,
        dailyLimit: safeLimit,
        remainingToday: Math.max(0, safeLimit - prevCount),
        coinsTotal: credit.coins,
      };
    }
    return {
      ok: true,
      granted: true,
      coinsEarned: credit.appliedDelta,
      usedToday: nextCount,
      dailyLimit: safeLimit,
      remainingToday: Math.max(0, safeLimit - nextCount),
      coinsTotal: credit.coins,
    };
  }

  return {
    ok: true,
    granted: false,
    coinsEarned: 0,
    usedToday: nextCount,
    dailyLimit: safeLimit,
    remainingToday: Math.max(0, safeLimit - nextCount),
    coinsTotal: getTownHoneyCoins(),
  };
}

export interface HotSpringSoakResult {
  ok?: boolean;
  meta: TownMetaState;
  coinsEarned: number;
  coinsTotal: number;
  usedToday: number;
  dailyLimit: number;
}

/**
 * Records a relaxing Hot Spring soak session. Only the first 2 soaks each day
 * award Honey Coins; subsequent soaks remain freely enjoyable with 0 coin reward.
 */
export function recordHotSpringSoak(rewardCoins = 8): HotSpringSoakResult {
  const meta = loadTownMeta();
  const prevMeta = cloneTownMeta(meta);
  meta.hotSpringSoaks += 1;
  if (!saveTownMeta(meta)) {
    return {
      ok: false,
      meta: prevMeta,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      usedToday: 0,
      dailyLimit: 2,
    };
  }

  const reward = claimDailyActivityReward('hotspring_soak', rewardCoins, 2);
  const rewardWriteFailed = reward.ok === false && reward.remainingToday > 0;
  if (rewardWriteFailed) {
    saveTownMeta(prevMeta);
    return {
      ok: false,
      meta: prevMeta,
      coinsEarned: 0,
      coinsTotal: reward.coinsTotal,
      usedToday: reward.usedToday,
      dailyLimit: reward.dailyLimit,
    };
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore post-write event dispatch errors
    }
  }
  return {
    ok: true,
    meta,
    coinsEarned: reward.coinsEarned,
    coinsTotal: reward.coinsTotal,
    usedToday: reward.usedToday,
    dailyLimit: reward.dailyLimit,
  };
}

export interface FarmHarvestResult {
  ok?: boolean;
  meta: TownMetaState;
  crop?: FarmCropDef;
  coinsEarned: number;
  coinsTotal: number;
}

/**
 * Records a Pixel Farm crop harvest and adds the corresponding Honey Coin proceeds.
 */
export function recordFarmHarvest(
  cropId?: string,
  bonusCoins = 0,
  opts?: { skipArcadeMultiplier?: boolean }
): FarmHarvestResult {
  const meta = loadTownMeta();
  const prevMeta = cloneTownMeta(meta);
  const crop = cropId ? getFarmCropById(cropId) : undefined;
  if (cropId !== undefined && !crop) {
    return {
      ok: false,
      meta: prevMeta,
      crop: undefined,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }
  meta.farmHarvests += 1;
  if (!saveTownMeta(meta)) {
    return {
      ok: false,
      meta: prevMeta,
      crop,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  const safeBonus = Number.isFinite(bonusCoins) ? Math.max(0, Math.floor(bonusCoins)) : 0;
  const rawCoinsEarned = (crop?.sellCoins ?? 0) + safeBonus;
  if (rawCoinsEarned > 0) {
    const credit = tryAddTownHoneyCoins(rawCoinsEarned, {
      skipArcadeMultiplier: true,
      ...opts,
    });
    if (!credit.ok) {
      saveTownMeta(prevMeta);
      return {
        ok: false,
        meta: prevMeta,
        crop,
        coinsEarned: 0,
        coinsTotal: credit.coins,
      };
    }
    return {
      ok: true,
      meta,
      crop,
      coinsEarned: credit.appliedDelta,
      coinsTotal: credit.coins,
    };
  }

  return {
    ok: true,
    meta,
    crop,
    coinsEarned: 0,
    coinsTotal: getTownHoneyCoins(),
  };
}

// ---------------------------------------------------------------------------
// 9. Fishing Collection Milestones & Gachapon Themed Collection Sets
// ---------------------------------------------------------------------------

export interface FishingMilestoneDef {
  readonly id: string;
  readonly targetCount: number;
  readonly rewardCoins: number;
  readonly badgeTitle: string;
  readonly desc: string;
}

export const FISHING_COLLECTION_MILESTONES: readonly FishingMilestoneDef[] = [
  {
    id: 'fish_milestone_4',
    targetCount: Math.min(4, FISH_SPECIES.length),
    rewardCoins: 30,
    badgeTitle: '溪畔见习钓手',
    desc: '累计解锁 4 种绒溪鱼类图鉴',
  },
  {
    id: 'fish_milestone_8',
    targetCount: Math.min(8, FISH_SPECIES.length),
    rewardCoins: 60,
    badgeTitle: '清波赏鳞达人',
    desc: '累计解锁 8 种绒溪鱼类图鉴',
  },
  {
    id: 'fish_milestone_12',
    targetCount: Math.min(12, FISH_SPECIES.length),
    rewardCoins: 100,
    badgeTitle: '绒溪秘境钓师',
    desc: '累计解锁 12 种绒溪鱼类图鉴',
  },
  {
    id: 'fish_milestone_16',
    targetCount: Math.min(16, FISH_SPECIES.length),
    rewardCoins: 180,
    badgeTitle: '星穹全图鉴宗师',
    desc: '集齐全部绒溪鱼类图鉴',
  },
] as const;

export interface FishingMilestoneStatusEntry {
  readonly milestone: FishingMilestoneDef;
  readonly currentCount: number;
  readonly targetCount: number;
  readonly unlocked: boolean;
  readonly claimed: boolean;
  readonly claimable: boolean;
}

export interface FishingMilestoneStatusSummary {
  readonly caughtUniqueCount: number;
  readonly totalSpeciesCount: number;
  readonly milestones: readonly FishingMilestoneStatusEntry[];
  readonly claimableCount: number;
  readonly nextClaimable: FishingMilestoneStatusEntry | null;
  readonly nextMilestone: FishingMilestoneStatusEntry | null;
  readonly highestUnlockedTitle: string | null;
}

export interface ClaimMilestoneRewardResult {
  readonly ok: boolean;
  readonly reward: number;
  readonly coinsTotal: number;
  readonly meta: TownMetaState;
  readonly reason?: string;
}

/**
 * Evaluates unique caught fish species progress against all 4 Fishing Collection Milestones.
 */
export function getFishingMilestoneStatus(
  metaOverride?: TownMetaState
): FishingMilestoneStatusSummary {
  const meta = metaOverride ?? loadTownMeta();
  const caughtUniqueCount = FISH_SPECIES.filter(
    (f) => (meta.caughtFish[f.id] ?? 0) > 0
  ).length;
  const claimedSet = new Set(meta.claimedFishingMilestones ?? []);

  const milestones: FishingMilestoneStatusEntry[] = FISHING_COLLECTION_MILESTONES.map(
    (milestone) => {
      const unlocked = caughtUniqueCount >= milestone.targetCount;
      const claimed = claimedSet.has(milestone.id);
      return {
        milestone,
        currentCount: Math.min(caughtUniqueCount, milestone.targetCount),
        targetCount: milestone.targetCount,
        unlocked,
        claimed,
        claimable: unlocked && !claimed,
      };
    }
  );

  const claimableList = milestones.filter((m) => m.claimable);
  const nextClaimable = claimableList[0] ?? null;
  const nextMilestone =
    milestones.find((m) => !m.claimed) ??
    milestones[milestones.length - 1] ??
    null;

  let highestUnlockedTitle: string | null = null;
  for (const entry of milestones) {
    if (entry.unlocked) {
      highestUnlockedTitle = entry.milestone.badgeTitle;
    }
  }

  return {
    caughtUniqueCount,
    totalSpeciesCount: FISH_SPECIES.length,
    milestones,
    claimableCount: claimableList.length,
    nextClaimable,
    nextMilestone,
    highestUnlockedTitle,
  };
}

/**
 * Idempotently claims a completed Fishing Collection Milestone Honey Coin reward once.
 */
export function claimFishingMilestoneReward(
  tierId: string
): ClaimMilestoneRewardResult {
  const meta = loadTownMeta();
  const milestone = FISHING_COLLECTION_MILESTONES.find((m) => m.id === tierId);
  if (!milestone) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '未找到对应的鱼种图鉴里程碑档位',
    };
  }

  const prevClaimed = meta.claimedFishingMilestones ?? [];
  if (prevClaimed.includes(tierId)) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '该档位里程碑奖励已领取',
    };
  }

  const caughtUniqueCount = FISH_SPECIES.filter(
    (f) => (meta.caughtFish[f.id] ?? 0) > 0
  ).length;
  if (caughtUniqueCount < milestone.targetCount) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: `还需解锁 ${milestone.targetCount - caughtUniqueCount} 种新鱼`,
    };
  }

  const nextMeta: TownMetaState = {
    ...meta,
    claimedFishingMilestones: [...prevClaimed, tierId],
  };
  if (!saveTownMeta(nextMeta)) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '存档写入失败，请稍后重试',
    };
  }
  const credit = tryAddTownHoneyCoins(milestone.rewardCoins, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveTownMeta(meta);
    return {
      ok: false,
      reward: 0,
      coinsTotal: credit.coins,
      meta,
      reason: '钱包存档写入失败，请稍后重试',
    };
  }

  return {
    ok: true,
    reward: credit.appliedDelta,
    coinsTotal: credit.coins,
    meta: nextMeta,
  };
}

export interface GachaCollectionSetDef {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly itemIds: readonly string[];
  readonly rewardCoins: number;
  readonly accentColor: string;
}

export const GACHA_COLLECTION_SETS: readonly GachaCollectionSetDef[] = [
  {
    id: 'cozy_stroll_set',
    title: '温泉茶点手账组',
    subtitle: '泡汤小鸭、抹茶猫杯、鲷鱼烧与森林车票',
    itemIds: [
      'sakura_onsen_duck',
      'uji_matcha_cat_mug',
      'furry_taiyaki_charm',
      'forest_ticket_bookmark',
    ],
    rewardCoins: 40,
    accentColor: '#38bdf8',
  },
  {
    id: 'furry_pals_set',
    title: '小镇萌友守护团',
    subtitle: '胡萝卜抱枕、柯基教官、东东小狐狸与绒兔灯',
    itemIds: [
      'pixel_carrot_plush',
      'corgi_instructor_doll',
      'dongdong_fox_figure',
      'starlight_bunny_lamp',
    ],
    rewardCoins: 65,
    accentColor: '#f59e0b',
  },
  {
    id: 'night_arcade_set',
    title: '夜市电玩霓虹组',
    subtitle: '猎梦者挂件、拉面招财猫、霓虹街机与黄金奖杯',
    itemIds: [
      'dream_hunter_chibi_charm',
      'ramen_fox_apron_cat',
      'mini_neon_arcade_model',
      'golden_pixel_trophy',
    ],
    rewardCoins: 90,
    accentColor: '#c084fc',
  },
  {
    id: 'celestial_legend_set',
    title: '星穹传说典藏组',
    subtitle: '云霄龙、月影柴犬、星穹神猫与永恒东东金皇冠',
    itemIds: [
      'terraria_stardust_dragon',
      'moon_shiba_wizard',
      'celestial_cat_snowglobe',
      'eternal_dongdong_crown',
    ],
    rewardCoins: 120,
    accentColor: '#fbbf24',
  },
] as const;

export interface GachaCollectionSetStatusEntry {
  readonly set: GachaCollectionSetDef;
  readonly items: readonly GachaItemDef[];
  readonly ownedCount: number;
  readonly totalCount: number;
  readonly completed: boolean;
  readonly claimed: boolean;
  readonly claimable: boolean;
}

export interface GachaCollectionSetStatusSummary {
  readonly sets: readonly GachaCollectionSetStatusEntry[];
  readonly completedCount: number;
  readonly claimedCount: number;
  readonly claimableCount: number;
  readonly totalSets: number;
}

/**
 * Evaluates ownership & claim status for all curated Gachapon Themed Collection Sets.
 */
export function getGachaCollectionSetStatus(
  metaOverride?: TownMetaState
): GachaCollectionSetStatusSummary {
  const meta = metaOverride ?? loadTownMeta();
  const claimedSet = new Set(meta.claimedGachaSets ?? []);

  const sets: GachaCollectionSetStatusEntry[] = GACHA_COLLECTION_SETS.map((set) => {
    const items = set.itemIds
      .map((id) => getGachaItemById(id))
      .filter((item): item is GachaItemDef => item !== undefined);
    const ownedCount = items.filter((item) => (meta.gachaOwned[item.id] ?? 0) > 0).length;
    const totalCount = items.length;
    const completed = totalCount > 0 && ownedCount >= totalCount;
    const claimed = claimedSet.has(set.id);
    return {
      set,
      items,
      ownedCount,
      totalCount,
      completed,
      claimed,
      claimable: completed && !claimed,
    };
  });

  return {
    sets,
    completedCount: sets.filter((s) => s.completed).length,
    claimedCount: sets.filter((s) => s.claimed).length,
    claimableCount: sets.filter((s) => s.claimable).length,
    totalSets: sets.length,
  };
}

/**
 * Idempotently claims a completed Gachapon Themed Collection Set Honey Coin bonus once.
 */
export function claimGachaCollectionSetBonus(
  setId: string
): ClaimMilestoneRewardResult {
  const meta = loadTownMeta();
  const targetSet = GACHA_COLLECTION_SETS.find((s) => s.id === setId);
  if (!targetSet) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '未找到对应的手办主题图鉴套装',
    };
  }

  const prevClaimed = meta.claimedGachaSets ?? [];
  if (prevClaimed.includes(setId)) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '该手办套装奖励已领取',
    };
  }

  const missingCount = targetSet.itemIds.filter(
    (id) => (meta.gachaOwned[id] ?? 0) <= 0
  ).length;
  if (missingCount > 0) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: `还差 ${missingCount} 件手办即可集齐套装`,
    };
  }

  const nextMeta: TownMetaState = {
    ...meta,
    claimedGachaSets: [...prevClaimed, setId],
  };
  if (!saveTownMeta(nextMeta)) {
    return {
      ok: false,
      reward: 0,
      coinsTotal: getTownHoneyCoins(),
      meta,
      reason: '存档写入失败，请稍后重试',
    };
  }
  const credit = tryAddTownHoneyCoins(targetSet.rewardCoins, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveTownMeta(meta);
    return {
      ok: false,
      reward: 0,
      coinsTotal: credit.coins,
      meta,
      reason: '钱包存档写入失败，请稍后重试',
    };
  }

  return {
    ok: true,
    reward: credit.appliedDelta,
    coinsTotal: credit.coins,
    meta: nextMeta,
  };
}
