export type CharacterSpecies =
  | 'human'
  | 'fox'
  | 'cat'
  | 'bunny'
  | 'wolf'
  | 'bear'
  | 'panda'
  | 'dragon'
  | 'deer'
  | 'snowleopard'
  | 'dragonwolf'
  | 'tiger'
  | 'owl'
  | 'corgi'
  | 'panther'
  | 'shiba'
  | 'raccoon'
  | 'otter'
  | 'ramian'
  | 'rf_cui';
export type SpeciesType = CharacterSpecies;
export type HairStyle = 'short' | 'ahoge' | 'twintails' | 'curly' | 'bob';
export type OutfitStyle = 'none' | 'hoodie' | 'overalls' | 'cloak' | 'plaid' | 'sweater' | 'cyber';
export type AccessoryType =
  | 'none'
  | 'glasses'
  | 'crown'
  | 'bow'
  | 'headphones'
  | 'wizardHat'
  | 'flower'
  | 'goggles'
  | 'scarf'
  | 'wings'
  | 'catphones';

export interface CharacterConfig {
  nickname: string;
  mode: 'procedural' | 'imageSprite';
  species: CharacterSpecies;
  hairStyle: HairStyle;
  hairColor: string; // Also primary fur color for furry species
  skinColor: string; // Also inner ear / muzzle color for furry species
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
  customSpriteDataUrl?: string | null;
}

export type PetSpecies =
  | 'cat'
  | 'shiba'
  | 'bunny'
  | 'fox'
  | 'duck'
  | 'dragon'
  | 'panda'
  | 'penguin';
export type PetOutfit =
  | 'none'
  | 'scarf'
  | 'bowtie'
  | 'crown'
  | 'hat'
  | 'shades'
  | 'backpack'
  | 'tophat'
  | 'wings';

export interface PetConfig {
  name: string;
  species: PetSpecies;
  furColor: string;
  accentColor: string;
  outfit: PetOutfit;
}

export interface CharacterPreset {
  id: string;
  label: string;
  emoji: string;
  tagline: string;
  species: CharacterSpecies;
  hairStyle: HairStyle;
  hairColor: string;
  skinColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
}

const CHAR_STORAGE_KEY = 'dongdong_cabin_character_v1';
const PET_STORAGE_KEY = 'dongdong_cabin_pet_v1';
const EXPLORE_STORAGE_KEY = 'dongdong_cabin_explore_v1';

export const SPECIES_OPTIONS: { id: CharacterSpecies; label: string; emoji: string; isFurry: boolean }[] = [
  { id: 'fox', label: '小狐狸(福瑞)', emoji: '🦊', isFurry: true },
  { id: 'cat', label: '小猫(福瑞)', emoji: '🐱', isFurry: true },
  { id: 'bunny', label: '小兔(福瑞)', emoji: '🐰', isFurry: true },
  { id: 'wolf', label: '极光雪狼(福瑞)', emoji: '🐺', isFurry: true },
  { id: 'bear', label: '小熊(福瑞)', emoji: '🐻', isFurry: true },
  { id: 'panda', label: '竹林熊猫(福瑞)', emoji: '🐼', isFurry: true },
  { id: 'dragon', label: '星辰小龙(福瑞)', emoji: '🐉', isFurry: true },
  { id: 'deer', label: '樱花小鹿(福瑞)', emoji: '🦌', isFurry: true },
  { id: 'snowleopard', label: '霜雪豹(福瑞)', emoji: '🐆', isFurry: true },
  { id: 'dragonwolf', label: '极光龙狼(福瑞)', emoji: '🐲', isFurry: true },
  { id: 'tiger', label: '斑纹老虎(福瑞)', emoji: '🐯', isFurry: true },
  { id: 'owl', label: '星夜猫头鹰(福瑞)', emoji: '🦉', isFurry: true },
  { id: 'corgi', label: '暖阳柯基(福瑞)', emoji: '🐕', isFurry: true },
  { id: 'panther', label: '夜影黑豹(福瑞)', emoji: '🐈‍⬛', isFurry: true },
  { id: 'shiba', label: '元气柴犬(福瑞)', emoji: '🐶', isFurry: true },
  { id: 'raccoon', label: '机灵浣熊(福瑞)', emoji: '🦝', isFurry: true },
  { id: 'otter', label: '河畔水獭(福瑞)', emoji: '🦦', isFurry: true },
  { id: 'ramian', label: '蓝熊猫·拉面', emoji: '🍜', isFurry: true },
  { id: 'rf_cui', label: '蓝白狼·RF崔铭哲', emoji: '🔮', isFurry: true },
];

export const OUTFIT_OPTIONS: { id: OutfitStyle; label: string }[] = [
  { id: 'none', label: '♨️ 温泉浴巾' },
  { id: 'hoodie', label: '连帽卫衣' },
  { id: 'overalls', label: '农场背带裤' },
  { id: 'cloak', label: '绒尾魔法斗篷' },
  { id: 'plaid', label: '格子衬衫' },
  { id: 'sweater', label: '学院毛衣' },
  { id: 'cyber', label: '像素机甲装' },
];

export const ACCESSORY_OPTIONS: { id: AccessoryType; label: string; emoji: string }[] = [
  { id: 'none', label: '无配饰', emoji: '✨' },
  { id: 'glasses', label: '像素眼镜', emoji: '👓' },
  { id: 'crown', label: '小皇冠', emoji: '👑' },
  { id: 'bow', label: '蝴蝶结', emoji: '🎀' },
  { id: 'headphones', label: '头戴耳机', emoji: '🎧' },
  { id: 'wizardHat', label: '魔法尖帽', emoji: '🧙' },
  { id: 'flower', label: '头顶小花', emoji: '🌼' },
  { id: 'goggles', label: '赛博护目镜', emoji: '🕶️' },
  { id: 'scarf', label: '针织红围巾', emoji: '🧣' },
  { id: 'wings', label: '像素天使翼', emoji: '🪽' },
  { id: 'catphones', label: '霓虹猫耳麦', emoji: '🎧' },
];

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'dongdong-fox',
    label: '东东赤狐经典',
    emoji: '🦊',
    tagline: '元气赤狐 · 暖冬红围巾',
    species: 'fox',
    hairStyle: 'short',
    hairColor: '#ea580c',
    skinColor: '#fff7ed',
    outfitStyle: 'hoodie',
    outfitColor: '#f59e0b',
    pantsColor: '#334155',
    accessory: 'scarf',
  },
  {
    id: 'sakura-miko-cat',
    label: '樱花巫女猫',
    emoji: '🌸',
    tagline: '雪白猫娘 · 樱粉斗篷',
    species: 'cat',
    hairStyle: 'twintails',
    hairColor: '#f8fafc',
    skinColor: '#fbcfe8',
    outfitStyle: 'cloak',
    outfitColor: '#ec4899',
    pantsColor: '#e11d48',
    accessory: 'bow',
  },
  {
    id: 'cyber-neon-wolf',
    label: '赛博霓虹狼',
    emoji: '⚡',
    tagline: '极光雪狼 · 赛博护目镜',
    species: 'wolf',
    hairStyle: 'short',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'cyber',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'goggles',
  },
  {
    id: 'kungfu-bamboo-panda',
    label: '功夫竹林熊',
    emoji: '🐼',
    tagline: '竹林国宝 · 霓虹猫耳麦',
    species: 'panda',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: '#10b981',
    pantsColor: '#334155',
    accessory: 'catphones',
  },
  {
    id: 'starlight-dragon-knight',
    label: '星穹龙骑士',
    emoji: '🐉',
    tagline: '星辰小龙 · 像素天使翼',
    species: 'dragon',
    hairStyle: 'short',
    hairColor: '#8b5cf6',
    skinColor: '#fef08a',
    outfitStyle: 'cloak',
    outfitColor: '#3b82f6',
    pantsColor: '#334155',
    accessory: 'wings',
  },
  {
    id: 'forest-sakura-deer',
    label: '森林樱花鹿',
    emoji: '🦌',
    tagline: '樱花小鹿 · 森林田园风',
    species: 'deer',
    hairStyle: 'bob',
    hairColor: '#b45309',
    skinColor: '#fed7aa',
    outfitStyle: 'overalls',
    outfitColor: '#f97316',
    pantsColor: '#14b8a6',
    accessory: 'flower',
  },
  {
    id: 'ramian-blue-panda',
    label: '蓝熊猫·拉面',
    emoji: '🍜',
    tagline: '异色瞳蓝熊猫 · 街头卫衣+护目镜',
    species: 'ramian',
    hairStyle: 'short',
    hairColor: '#0ea5e9',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'rf-cui-mage-wolf',
    label: 'RF崔铭哲·魔导狼',
    emoji: '🔮',
    tagline: '蓝白金瞳眼镜狼 · 星辰魔法袍/吟游诗人',
    species: 'rf_cui',
    hairStyle: 'short',
    hairColor: '#2563eb',
    skinColor: '#f8fafc',
    outfitStyle: 'cloak',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'aurora-dragonwolf',
    label: '星穹龙狼游侠',
    emoji: '🐲',
    tagline: '霜银龙狼 · 龙角折翼',
    species: 'dragonwolf',
    hairStyle: 'short',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'cloak',
    outfitColor: '#3b82f6',
    pantsColor: '#334155',
    accessory: 'none',
  },
  {
    id: 'amber-tiger-ranger',
    label: '森系斑纹虎',
    emoji: '🐯',
    tagline: '元气老虎 · 连帽卫衣',
    species: 'tiger',
    hairStyle: 'short',
    hairColor: '#ea580c',
    skinColor: '#fff7ed',
    outfitStyle: 'hoodie',
    outfitColor: '#10b981',
    pantsColor: '#334155',
    accessory: 'none',
  },
];

export const PET_SPECIES_OPTIONS: {
  id: PetSpecies;
  label: string;
  emoji: string;
  defaultFur: string;
  defaultAccent: string;
  defaultName: string;
}[] = [
  { id: 'cat', label: '小橘猫', emoji: '🐱', defaultFur: '#f97316', defaultAccent: '#fed7aa', defaultName: '小橘' },
  { id: 'shiba', label: '小柴犬', emoji: '🐶', defaultFur: '#d97706', defaultAccent: '#fef3c7', defaultName: '阿柴' },
  { id: 'bunny', label: '垂耳兔', emoji: '🐰', defaultFur: '#f8fafc', defaultAccent: '#fbcfe8', defaultName: '糯米' },
  { id: 'fox', label: '迷你小赤狐', emoji: '🦊', defaultFur: '#ea580c', defaultAccent: '#fff7ed', defaultName: '阿狐' },
  { id: 'duck', label: '像素鸭', emoji: '🐣', defaultFur: '#facc15', defaultAccent: '#f97316', defaultName: '嘎嘎' },
  { id: 'dragon', label: '迷你小龙', emoji: '🐉', defaultFur: '#10b981', defaultAccent: '#fde047', defaultName: '小绿龙' },
  { id: 'panda', label: '滚滚小熊猫', emoji: '🐼', defaultFur: '#f8fafc', defaultAccent: '#1e293b', defaultName: '滚滚' },
  { id: 'penguin', label: '像素小企鹅', emoji: '🐧', defaultFur: '#1e293b', defaultAccent: '#f8fafc', defaultName: '波波' },
];

export const PET_OUTFIT_OPTIONS: { id: PetOutfit; label: string; emoji: string }[] = [
  { id: 'none', label: '原生毛茸茸', emoji: '🐾' },
  { id: 'scarf', label: '暖心红围巾', emoji: '🧣' },
  { id: 'bowtie', label: '绅士小领结', emoji: '🎀' },
  { id: 'crown', label: '迷你小皇冠', emoji: '👑' },
  { id: 'hat', label: '魔法小礼帽', emoji: '🎩' },
  { id: 'shades', label: '酷炫像素墨镜', emoji: '🕶️' },
  { id: 'backpack', label: '探险小书包', emoji: '🎒' },
  { id: 'tophat', label: '绅士小礼帽', emoji: '🎩' },
  { id: 'wings', label: '星光小翅膀', emoji: '🪽' },
];

export const HAIR_FUR_PALETTE = [
  '#3b2214', '#1e293b', '#b45309', '#ea580c', '#f59e0b',
  '#f8fafc', '#94a3b8', '#ec4899', '#8b5cf6', '#0ea5e9', '#10b981', '#be123c',
];

export const SKIN_MUZZLE_PALETTE = [
  '#fed7aa', '#fde68a', '#f5c7a9', '#d69e7a', '#fff7ed', '#f1f5f9', '#fef08a', '#fbcfe8',
];

export const CLOTHES_PALETTE = [
  '#f59e0b', '#ef4444', '#3b82f6', '#10b981', '#8b5cf6',
  '#ec4899', '#0ea5e9', '#14b8a6', '#f97316', '#334155', '#e11d48', '#84cc16',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const RANDOM_NAMES = [
  '绒谷旅人', '像素游侠', '森林访客', '云朵漫步者', '糖果冒险家',
  '拾光小友', '柴火守望者', '奇遇小客', '晚风行者', '松果收集家',
];

export function generateRandomCharacter(preferredSpecies?: CharacterSpecies): CharacterConfig {
  const speciesPool: CharacterSpecies[] = [
    'fox',
    'cat',
    'bunny',
    'wolf',
    'bear',
    'panda',
    'dragon',
    'deer',
    'snowleopard',
    'dragonwolf',
    'tiger',
    'owl',
    'corgi',
    'panther',
    'shiba',
    'raccoon',
    'otter',
    'ramian',
    'rf_cui',
  ];
  const species = preferredSpecies || pick(speciesPool);

  const speciesDefaultColors: Record<CharacterSpecies, { fur: string[]; skin: string[] }> = {
    human: {
      fur: ['#3b2214', '#1e293b', '#92400e', '#ec4899', '#6366f1', '#0ea5e9', '#f59e0b'],
      skin: ['#fed7aa', '#fde68a', '#f5c7a9'],
    },
    fox: {
      fur: ['#ea580c', '#f97316', '#f8fafc', '#be123c'],
      skin: ['#fff7ed', '#fef3c7'],
    },
    cat: {
      fur: ['#f59e0b', '#334155', '#f8fafc', '#94a3b8', '#ec4899'],
      skin: ['#fff7ed', '#fbcfe8'],
    },
    bunny: {
      fur: ['#f8fafc', '#fde68a', '#fbcfe8', '#94a3b8'],
      skin: ['#fbcfe8', '#fff7ed'],
    },
    wolf: {
      fur: ['#94a3b8', '#64748b', '#334155', '#f8fafc', '#0ea5e9'],
      skin: ['#f1f5f9', '#e2e8f0'],
    },
    bear: {
      fur: ['#78350f', '#92400e', '#f8fafc', '#b45309'],
      skin: ['#fde68a', '#fed7aa'],
    },
    panda: {
      fur: ['#f8fafc', '#f1f5f9'],
      skin: ['#fff7ed', '#f1f5f9'],
    },
    dragon: {
      fur: ['#8b5cf6', '#10b981', '#0ea5e9', '#be123c'],
      skin: ['#fef08a', '#fde68a', '#f1f5f9'],
    },
    deer: {
      fur: ['#b45309', '#ea580c', '#d69e7a', '#fbcfe8'],
      skin: ['#fed7aa', '#fff7ed', '#fbcfe8'],
    },
    snowleopard: {
      fur: ['#f8fafc', '#94a3b8', '#0ea5e9'],
      skin: ['#f1f5f9', '#fff7ed'],
    },
    dragonwolf: {
      fur: ['#94a3b8', '#0ea5e9', '#8b5cf6', '#f8fafc'],
      skin: ['#f1f5f9', '#fef08a'],
    },
    tiger: {
      fur: ['#ea580c', '#f59e0b', '#f8fafc', '#be123c'],
      skin: ['#fff7ed', '#fed7aa'],
    },
    owl: {
      fur: ['#b45309', '#f8fafc', '#94a3b8'],
      skin: ['#fff7ed', '#fde68a'],
    },
    corgi: {
      fur: ['#f59e0b', '#ea580c', '#b45309'],
      skin: ['#fff7ed', '#fed7aa'],
    },
    panther: {
      fur: ['#1e293b', '#3b2214', '#8b5cf6'],
      skin: ['#f1f5f9', '#fde68a'],
    },
    shiba: {
      fur: ['#f59e0b', '#ea580c', '#f8fafc'],
      skin: ['#fff7ed', '#fed7aa'],
    },
    raccoon: {
      fur: ['#94a3b8', '#b45309', '#3b2214'],
      skin: ['#f1f5f9', '#fed7aa'],
    },
    otter: {
      fur: ['#b45309', '#3b2214', '#94a3b8'],
      skin: ['#fed7aa', '#fff7ed'],
    },
    ramian: {
      fur: ['#0ea5e9', '#3b82f6'],
      skin: ['#f1f5f9'],
    },
    rf_cui: {
      fur: ['#2563eb', '#1d4ed8', '#3b82f6'],
      skin: ['#f8fafc', '#f1f5f9'],
    },
  };

  const num = Math.floor(100 + Math.random() * 900);
  return {
    nickname: `${pick(RANDOM_NAMES)}#${num}`,
    mode: 'procedural',
    species,
    hairStyle: pick(['short', 'ahoge', 'twintails', 'curly', 'bob'] as const),
    hairColor: pick(speciesDefaultColors[species].fur),
    skinColor: pick(speciesDefaultColors[species].skin),
    outfitStyle: pick(['hoodie', 'overalls', 'cloak', 'plaid', 'sweater', 'cyber'] as const),
    outfitColor: pick(CLOTHES_PALETTE),
    pantsColor: pick(['#1e3a8a', '#334155', '#3f6212', '#7c2d12', '#4c1d95', '#0f766e']),
    accessory: pick([
      'none',
      'none',
      'glasses',
      'crown',
      'bow',
      'headphones',
      'wizardHat',
      'flower',
      'goggles',
      'scarf',
      'wings',
      'catphones',
    ] as const),
    customSpriteDataUrl: null,
  };
}

export function loadOrCreateCharacter(): CharacterConfig {
  try {
    const raw = localStorage.getItem(CHAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.species) {
        if (parsed.species === 'human') {
          parsed.species = 'fox';
          parsed.hairColor = '#ea580c';
          parsed.skinColor = '#fff7ed';
          saveCharacter(parsed as CharacterConfig);
        }
        return parsed as CharacterConfig;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh = generateRandomCharacter();
  saveCharacter(fresh);
  return fresh;
}

export function saveCharacter(cfg: CharacterConfig) {
  try {
    localStorage.setItem(CHAR_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota errors
  }
}

export function loadOrCreatePet(): PetConfig {
  try {
    const raw = localStorage.getItem(PET_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.species) return parsed as PetConfig;
    }
  } catch {
    // ignore
  }
  return {
    name: '小橘',
    species: 'cat',
    furColor: '#f97316',
    accentColor: '#fed7aa',
    outfit: 'scarf',
  };
}

export function savePet(cfg: PetConfig) {
  try {
    localStorage.setItem(PET_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadExplorationProgress(): string[] {
  try {
    const raw = localStorage.getItem(EXPLORE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function markExplorationDone(key: string): string[] {
  const current = loadExplorationProgress();
  if (!current.includes(key)) {
    const next = [...current, key];
    try {
      localStorage.setItem(EXPLORE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    return next;
  }
  return current;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function averageBandColor(
  data: Uint8ClampedArray,
  w: number,
  yStart: number,
  yEnd: number,
  bgColor: [number, number, number]
): string {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = Math.floor(w * 0.2); x < Math.floor(w * 0.8); x++) {
      const i = (y * w + x) * 4;
      const alpha = data[i + 3];
      if (alpha < 120) continue;
      const px: [number, number, number] = [data[i], data[i + 1], data[i + 2]];
      if (colorDist(px, bgColor) < 36) continue;
      r += px[0];
      g += px[1];
      b += px[2];
      count++;
    }
  }

  if (count === 0) return '#f59e0b';
  return rgbToHex(r / count, g / count, b / count);
}

/**
 * Intelligently analyzes an uploaded image (photo, anime avatar, OC, or furry art) on client-side Canvas:
 * 1. Extracts top/mid/bottom dominant colors to configure a matching pixel character palette + guesses species vibe.
 * 2. Generates a crisp 20x24 pixel-art sprite data URL (with smart corner background keying) so the visitor
 *    can also walk around directly as a pixelized version of their uploaded image!
 */
export async function analyzeImageToPixelAvatar(
  file: File,
  current: CharacterConfig
): Promise<{
  suggestedConfig: CharacterConfig;
  pixelSpriteDataUrl: string;
}> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取该图片，请换一张 PNG/JPG 图片重试'));
      el.src = imgUrl;
    });

    // 1. Sample 32x32 grid for palette extraction
    const sampleSize = 32;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleSize;
    sampleCanvas.height = sampleSize;
    const sCtx = sampleCanvas.getContext('2d')!;
    sCtx.imageSmoothingEnabled = true;

    // Center-crop square
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    sCtx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);

    const imgData = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;
    // Detect corner background color (top-left pixel)
    const bgColor: [number, number, number] = [imgData[0], imgData[1], imgData[2]];

    const topColor = averageBandColor(imgData, sampleSize, 2, 11, bgColor);
    const midColor = averageBandColor(imgData, sampleSize, 12, 22, bgColor);
    const lowColor = averageBandColor(imgData, sampleSize, 22, 30, bgColor);

    // 2. Build crisp 20x22 pixel-art sprite with optional smart corner background transparency
    const pw = 20;
    const ph = 22;
    const pixCanvas = document.createElement('canvas');
    pixCanvas.width = pw;
    pixCanvas.height = ph;
    const pCtx = pixCanvas.getContext('2d')!;
    pCtx.imageSmoothingEnabled = false;
    pCtx.drawImage(img, sx, sy, side, side, 1, 1, pw - 2, ph - 2);

    const pImg = pCtx.getImageData(0, 0, pw, ph);
    const pData = pImg.data;
    // Check if the 4 corners share roughly the same flat background color -> knock it out!
    const corners = [
      (1 * pw + 1) * 4,
      (1 * pw + (pw - 2)) * 4,
      ((ph - 2) * pw + 1) * 4,
      ((ph - 2) * pw + (pw - 2)) * 4,
    ];
    const c0: [number, number, number] = [pData[corners[0]], pData[corners[0] + 1], pData[corners[0] + 2]];
    const uniformBg = corners.every((idx) => {
      if (pData[idx + 3] < 40) return true;
      return colorDist([pData[idx], pData[idx + 1], pData[idx + 2]], c0) < 42;
    });

    // Quantize colors gently for authentic 16-bit pixel-art look
    for (let i = 0; i < pData.length; i += 4) {
      if (pData[i + 3] < 80) {
        pData[i + 3] = 0;
        continue;
      }
      if (uniformBg && colorDist([pData[i], pData[i + 1], pData[i + 2]], c0) < 38) {
        pData[i + 3] = 0;
        continue;
      }
      pData[i] = Math.round(pData[i] / 24) * 24;
      pData[i + 1] = Math.round(pData[i + 1] / 24) * 24;
      pData[i + 2] = Math.round(pData[i + 2] / 24) * 24;
    }
    pCtx.putImageData(pImg, 0, 0);
    const pixelSpriteDataUrl = pixCanvas.toDataURL('image/png');

    // Guess a fun species hint from the top color warmth if user is on default
    let guessedSpecies = current.species;
    const r = parseInt(topColor.slice(1, 3), 16);
    const g = parseInt(topColor.slice(3, 5), 16);
    const b = parseInt(topColor.slice(5, 7), 16);
    if (r > 195 && g > 85 && g < 165 && b < 95) {
      guessedSpecies = 'fox';
    } else if (r > 220 && g > 215 && b > 215) {
      guessedSpecies = 'bunny';
    }

    const suggestedConfig: CharacterConfig = {
      ...current,
      species: guessedSpecies,
      hairColor: topColor,
      outfitColor: midColor,
      pantsColor: lowColor,
      customSpriteDataUrl: pixelSpriteDataUrl,
    };

    return { suggestedConfig, pixelSpriteDataUrl };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}
