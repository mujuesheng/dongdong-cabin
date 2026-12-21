import type {
  AccessoryType,
  CharacterConfig,
  CharacterSpecies,
  HairStyle,
  OutfitStyle,
  PetConfig,
  PetSpecies,
} from './character';
import { PET_SPECIES_OPTIONS } from './character';

export interface Nb3SpeciesAnchor {
  headTopY: number;
  eyeY: number;
  neckY: number;
  waistY: number;
  footY: number;
  cx: number;
  /** Native NB3 default hex colors (used both for species button defaults & dirty-check skip) */
  nativeHair: string;
  nativeSkin: string;
  nativeOutfit: string;
  nativePants: string;
  nativeOutfitStyle: OutfitStyle;
  nativeAccessory: AccessoryType;
  /** Native RGB samples used to identify hair/fur vs muzzle/skin in the head band */
  srcHairHex: string;
  srcOutfitHex: string;
  srcPantsHex: string;
}

export const SPECIES_NB3_ANCHORS: Readonly<Record<CharacterSpecies, Nb3SpeciesAnchor>> = {
  human: {
    headTopY: 4, eyeY: 13, neckY: 20, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#3b2214', nativeSkin: '#fed7aa', nativeOutfit: '#f59e0b', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#9a533e', srcOutfitHex: '#e6a83a', srcPantsHex: '#364567',
  },
  fox: {
    headTopY: 7, eyeY: 16, neckY: 23, waistY: 42, footY: 59, cx: 35,
    nativeHair: '#ea580c', nativeSkin: '#fff7ed', nativeOutfit: '#ef4444', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#f96d16', srcOutfitHex: '#dd2624', srcPantsHex: '#3b528c',
  },
  cat: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#f8fafc', nativeSkin: '#fbcfe8', nativeOutfit: '#ec4899', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#fff4e0', srcOutfitHex: '#f27669', srcPantsHex: '#3a486b',
  },
  bunny: {
    headTopY: 4, eyeY: 14, neckY: 23, waistY: 41, footY: 58, cx: 32,
    nativeHair: '#f8fafc', nativeSkin: '#fbcfe8', nativeOutfit: '#0ea5e9', nativePants: '#b45309',
    nativeOutfitStyle: 'overalls', nativeAccessory: 'none',
    srcHairHex: '#faeed2', srcOutfitHex: '#36a2d8', srcPantsHex: '#904933',
  },
  wolf: {
    headTopY: 5, eyeY: 13, neckY: 21, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#94a3b8', nativeSkin: '#f1f5f9', nativeOutfit: '#3b82f6', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#becfdd', srcOutfitHex: '#4538c5', srcPantsHex: '#434959',
  },
  bear: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#b45309', nativeSkin: '#fde68a', nativeOutfit: '#10b981', nativePants: '#334155',
    nativeOutfitStyle: 'plaid', nativeAccessory: 'none',
    srcHairHex: '#da8a46', srcOutfitHex: '#466711', srcPantsHex: '#6d4532',
  },
  panda: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 32,
    nativeHair: '#f8fafc', nativeSkin: '#f1f5f9', nativeOutfit: '#10b981', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#f8f4e7', srcOutfitHex: '#2f9662', srcPantsHex: '#525c6a',
  },
  dragon: {
    headTopY: 5, eyeY: 13, neckY: 20, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#10b981', nativeSkin: '#fef08a', nativeOutfit: '#3b82f6', nativePants: '#334155',
    nativeOutfitStyle: 'cloak', nativeAccessory: 'none',
    srcHairHex: '#40b6a3', srcOutfitHex: '#244ed4', srcPantsHex: '#3b528c',
  },
  deer: {
    headTopY: 6, eyeY: 14, neckY: 20, waistY: 41, footY: 59, cx: 33,
    nativeHair: '#b45309', nativeSkin: '#fed7aa', nativeOutfit: '#10b981', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#e9a363', srcOutfitHex: '#7da26c', srcPantsHex: '#764a40',
  },
  snowleopard: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#f8fafc', nativeSkin: '#f1f5f9', nativeOutfit: '#0ea5e9', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#dce7f0', srcOutfitHex: '#70a4cc', srcPantsHex: '#3b4860',
  },
  dragonwolf: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#94a3b8', nativeSkin: '#f1f5f9', nativeOutfit: '#3b82f6', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#b8ccdc', srcOutfitHex: '#33528c', srcPantsHex: '#3a4252',
  },
  tiger: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 34,
    nativeHair: '#ea580c', nativeSkin: '#fff7ed', nativeOutfit: '#10b981', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#e88228', srcOutfitHex: '#3b7c46', srcPantsHex: '#424b58',
  },
  owl: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#b45309', nativeSkin: '#fff7ed', nativeOutfit: '#10b981', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#9e6a42', srcOutfitHex: '#5c7c52', srcPantsHex: '#484852',
  },
  corgi: {
    headTopY: 6, eyeY: 15, neckY: 22, waistY: 42, footY: 58, cx: 33,
    nativeHair: '#f59e0b', nativeSkin: '#fff7ed', nativeOutfit: '#f97316', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#e89038', srcOutfitHex: '#e89c42', srcPantsHex: '#3d5886',
  },
  panther: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#1e293b', nativeSkin: '#f1f5f9', nativeOutfit: '#ef4444', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#2e3142', srcOutfitHex: '#b82a38', srcPantsHex: '#2f3444',
  },
  shiba: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#f59e0b', nativeSkin: '#fff7ed', nativeOutfit: '#0ea5e9', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#e6943c', srcOutfitHex: '#4a8ec8', srcPantsHex: '#3e4756',
  },
  raccoon: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#94a3b8', nativeSkin: '#f1f5f9', nativeOutfit: '#f97316', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#8d8b92', srcOutfitHex: '#c8603a', srcPantsHex: '#3f5678',
  },
  otter: {
    headTopY: 5, eyeY: 14, neckY: 21, waistY: 41, footY: 58, cx: 33,
    nativeHair: '#b45309', nativeSkin: '#fed7aa', nativeOutfit: '#0ea5e9', nativePants: '#334155',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#8a5534', srcOutfitHex: '#387cb8', srcPantsHex: '#3d4d68',
  },
  ramian: {
    headTopY: 5, eyeY: 14, neckY: 22, waistY: 42, footY: 59, cx: 33,
    nativeHair: '#0ea5e9', nativeSkin: '#f1f5f9', nativeOutfit: '#3b82f6', nativePants: '#3b82f6',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#1f36c8', srcOutfitHex: '#1f36c8', srcPantsHex: '#1f36c8',
  },
  rf_cui: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#2563eb', nativeSkin: '#f8fafc', nativeOutfit: '#1e3a8a', nativePants: '#1e293b',
    nativeOutfitStyle: 'cloak', nativeAccessory: 'none',
    srcHairHex: '#2563eb', srcOutfitHex: '#1d4ed8', srcPantsHex: '#1e293b',
  },
  lingxun: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#3b6796', nativeSkin: '#f8fafc', nativeOutfit: '#f8fafc', nativePants: '#1e293b',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#3b6796', srcOutfitHex: '#f1f5f9', srcPantsHex: '#1e293b',
  },
  cuicuisha: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#0e2c66', nativeSkin: '#f8fafc', nativeOutfit: '#334155', nativePants: '#1e293b',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#0e2c66', srcOutfitHex: '#334155', srcPantsHex: '#1e293b',
  },
  xiaoyu: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#f8fafc', nativeSkin: '#7dd3fc', nativeOutfit: '#38bdf8', nativePants: '#1e3a8a',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#f8fafc', srcOutfitHex: '#38bdf8', srcPantsHex: '#1e3a8a',
  },
  dongdong: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#f59e0b', nativeSkin: '#fef3c7', nativeOutfit: '#e7c697', nativePants: '#475569',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#f59e0b', srcOutfitHex: '#e7c697', srcPantsHex: '#475569',
  },
  mingsu: {
    headTopY: 4, eyeY: 14, neckY: 22, waistY: 41, footY: 59, cx: 32,
    nativeHair: '#374151', nativeSkin: '#f8fafc', nativeOutfit: '#4b5563', nativePants: '#4d5d3b',
    nativeOutfitStyle: 'hoodie', nativeAccessory: 'none',
    srcHairHex: '#374151', srcOutfitHex: '#4b5563', srcPantsHex: '#4d5d3b',
  },
};

export interface Nb3PetAnchor {
  headTopY: number;
  eyeY: number;
  neckY: number;
  backY: number;
  cx: number;
  srcFurHex: string;
}

export const PET_NB3_ANCHORS: Readonly<Record<PetSpecies, Nb3PetAnchor>> = {
  cat: { headTopY: 16, eyeY: 23, neckY: 29, backY: 31, cx: 24, srcFurHex: '#f2aa56' },
  shiba: { headTopY: 13, eyeY: 21, neckY: 28, backY: 30, cx: 24, srcFurHex: '#eca95b' },
  bunny: { headTopY: 15, eyeY: 23, neckY: 29, backY: 31, cx: 23, srcFurHex: '#fbf3e5' },
  fox: { headTopY: 8, eyeY: 17, neckY: 26, backY: 29, cx: 25, srcFurHex: '#f07f38' },
  duck: { headTopY: 4, eyeY: 14, neckY: 25, backY: 29, cx: 24, srcFurHex: '#ffe140' },
  dragon: { headTopY: 6, eyeY: 15, neckY: 25, backY: 29, cx: 26, srcFurHex: '#4fb777' },
  panda: { headTopY: 7, eyeY: 17, neckY: 26, backY: 29, cx: 24, srcFurHex: '#f6f0de' },
  penguin: { headTopY: 13, eyeY: 20, neckY: 27, backY: 30, cx: 23, srcFurHex: '#253145' },
};

/**
 * Resolves the exact NB3 sprite ID for a playable character — routing every species
 * directly to its native single-layer NB3 7-outfit sheet (`none`/onsen + 6 clothes),
 * preserving `player_fox`'s native 8-frame side-walk when wearing its classic hoodie!
 */
export function resolvePlayerNb3SpriteId(config: Pick<CharacterConfig, 'species' | 'outfitStyle'>): string {
  if (config.outfitStyle === 'none') return `player_${config.species}_none`;
  if (config.species === 'fox' && config.outfitStyle === 'hoodie') return 'player_fox';
  return `player_${config.species}_${config.outfitStyle}`;
}

/** Resolves the per-skin NB3 8-pose interactive action sheet ID for a playable character */
export function resolvePlayerNb3ActionId(config: CharacterConfig): string {
  return resolvePlayerNb3SpriteId(config);
}

// =========================================================================
// Native NB3 Accessory & Human 5-Hairstyle Sprite Sheet Loaders
// =========================================================================
const NB3_ASSET_VER = '20261216v8_webp';

interface LoadedSheet {
  img: HTMLImageElement;
  ready: boolean;
}

let charAccSheet: LoadedSheet | null = null;
let humanHairSheet: LoadedSheet | null = null;

function ensureCharAccSheet(): LoadedSheet | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!charAccSheet) {
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedSheet = { img, ready: false };
    img.onload = () => {
      entry.ready = img.naturalWidth >= 480;
    };
    img.src = `./sprites/nb3/nb3_accessories_64.webp?v=${NB3_ASSET_VER}`;
    charAccSheet = entry;
  }
  return charAccSheet;
}

function ensureHumanHairSheet(): LoadedSheet | null {
  // Dedicated human hair sheet is not shipped; skip fetch to avoid runtime 404s.
  return null;
}

export function preloadNb3AccessorySheets(): void {
  ensureCharAccSheet();
}

const HUMAN_HAIR_SLOT: Readonly<Record<HairStyle, number>> = {
  short: 0,
  ahoge: 1,
  twintails: 2,
  curly: 3,
  bob: 4,
};

// Slot indices in nb3_accessories_64.png (10 x 48x48)
const CHAR_ACC_SLOT: Partial<Record<AccessoryType, number>> = {
  glasses: 0,
  crown: 1,
  bow: 2,
  headphones: 3,
  wizardHat: 4,
  flower: 5,
  goggles: 6,
  scarf: 7,
  wings: 8,
  catphones: 9,
};

// =========================================================================
// Color Math Helpers (Luminance-Preserving NB3 Shading Recolor!)
// =========================================================================
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) / 6;
    else if (max === gf) h = ((bf - rf) / d + 2) / 6;
    else h = ((rf - gf) / d + 4) / 6;
  }
  const s = max <= 1e-5 ? 0 : d / max;
  return [h, s, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = v;
  let g = t;
  let b = p;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return [
    Math.max(0, Math.min(255, Math.round(r * 255))),
    Math.max(0, Math.min(255, Math.round(g * 255))),
    Math.max(0, Math.min(255, Math.round(b * 255))),
  ];
}

function rgbLum(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function hueDist(h1: number, h2: number): number {
  const d = Math.abs(h1 - h2);
  return Math.min(d, 1 - d);
}

function recolorPixelPreserveShade(
  srcLum: number,
  targetHex: string,
  refMidLum = 148
): [number, number, number] {
  const [tr, tg, tb] = hexToRgb(targetHex);
  const [th, ts, tv] = rgbToHsv(tr, tg, tb);
  const shadeRatio = Math.max(0.46, Math.min(1.32, srcLum / Math.max(48, refMidLum)));
  const hueShift = shadeRatio < 0.85 ? -0.025 * (0.85 - shadeRatio) : 0.02 * (shadeRatio - 1);
  const nextV = Math.max(0.18, Math.min(0.99, tv * (0.35 + 0.68 * shadeRatio)));
  const nextS =
    ts < 0.14
      ? ts * (shadeRatio < 0.85 ? 1.25 : 0.9)
      : Math.max(0.08, Math.min(1, ts * (shadeRatio < 0.85 ? 1.14 : shadeRatio > 1.12 ? 0.84 : 1)));
  return hsvToRgb(th + hueShift, nextS, nextV);
}

function sameHex(a?: string, b?: string): boolean {
  return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
}

function isNativeColor(val: string | undefined, nativeHex: string): boolean {
  const clean = (val || '').trim().toLowerCase();
  return !clean || clean === 'native' || clean === nativeHex.trim().toLowerCase();
}

// =========================================================================
// Native NB3 Accessory Blitter (Zero Procedural Rectangles!)
// =========================================================================

/**
 * Blits a native NB3 Studio-64 accessory cell (48x48 centered) cleanly onto a 64x64 character frame.
 */
function blitNativeNb3CharAccessory(
  ctx: CanvasRenderingContext2D,
  accImg: HTMLImageElement,
  acc: AccessoryType,
  anchor: Nb3SpeciesAnchor,
  frameIdx: number,
  sc = 1
): void {
  const slot = CHAR_ACC_SLOT[acc];
  if (slot === undefined) return;

  const cx = anchor.cx * sc;
  const topY = anchor.headTopY * sc;
  const eyeY = anchor.eyeY * sc;
  const neckY = anchor.neckY * sc;
  const flap = (frameIdx % 4 === 1 || frameIdx % 4 === 2 ? -1 : 0) * sc;

  let targetCenterX = cx;
  let targetCenterY = topY;

  switch (acc) {
    case 'glasses':
      targetCenterX = cx + 1 * sc;
      targetCenterY = eyeY;
      break;
    case 'goggles':
      targetCenterX = cx + 1 * sc;
      targetCenterY = Math.max(5 * sc, eyeY - 4 * sc);
      break;
    case 'crown':
      targetCenterX = cx;
      targetCenterY = Math.max(4 * sc, topY - 1 * sc);
      break;
    case 'bow':
      targetCenterX = cx - 4 * sc;
      targetCenterY = Math.max(5 * sc, topY + 2 * sc);
      break;
    case 'flower':
      targetCenterX = cx + 5 * sc;
      targetCenterY = Math.max(5 * sc, topY + 2 * sc);
      break;
    case 'wizardHat':
      targetCenterX = cx;
      targetCenterY = Math.max(6 * sc, topY - 1 * sc);
      break;
    case 'headphones':
      targetCenterX = cx;
      targetCenterY = Math.max(9 * sc, eyeY - 3 * sc);
      break;
    case 'catphones':
      targetCenterX = cx;
      targetCenterY = Math.max(9 * sc, eyeY - 4 * sc);
      break;
    case 'scarf':
      targetCenterX = cx + 1 * sc;
      targetCenterY = neckY + 4 * sc;
      break;
    case 'wings':
      targetCenterX = cx - 1 * sc;
      targetCenterY = neckY + 12 * sc + flap;
      break;
  }

  const accDraw = Math.round(48 * sc);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    accImg,
    slot * 48,
    0,
    48,
    48,
    Math.round(targetCenterX - accDraw / 2),
    Math.round(targetCenterY - accDraw / 2),
    accDraw,
    accDraw
  );
}

/**
 * Auto-measures exact chin/neck pinch Y, torso centerline X, shirt-to-pants waist seam Y,
 * shoe top Y, and head fur/skin color samples directly from the sprite's canonical standing frame!
 * Guarantees pixel-accurate garment & pants recoloring across all 19 species × 7 outfits.
 */
interface SpriteGeometry {
  yTop: number;
  yBot: number;
  neckY: number;
  waistY: number;
  shoeY: number;
  torsoCx: number;
  torsoMidLum: number;
  pantsMidLum: number;
  headRgbs: Array<[number, number, number]>;
}

function measureSpriteGeometry(
  data: Uint8ClampedArray,
  sheetW: number,
  cell: number,
  refFrameIdx: number,
  style: OutfitStyle
): SpriteGeometry {
  const fx0 = refFrameIdx * cell;
  let yTop = cell;
  let yBot = 0;

  // 1. Find vertical bounds & longest contiguous opaque run per row (ignores detached tails/wings!)
  const rowLeft = new Int16Array(cell).fill(cell);
  const rowRight = new Int16Array(cell).fill(-1);
  const rowWidth = new Int16Array(cell).fill(0);

  for (let y = 0; y < cell; y++) {
    let bestL = -1;
    let bestR = -1;
    let bestLen = 0;
    let curL = -1;
    let gap = 0;
    for (let x = 0; x < cell; x++) {
      const a = data[(y * sheetW + fx0 + x) * 4 + 3];
      if (a >= 128) {
        if (y < yTop) yTop = y;
        if (y > yBot) yBot = y;
        if (curL < 0) curL = x;
        gap = 0;
      } else if (curL >= 0) {
        gap++;
        if (gap > 2) {
          const r = x - gap;
          const len = r - curL + 1;
          if (len > bestLen) {
            bestLen = len;
            bestL = curL;
            bestR = r;
          }
          curL = -1;
          gap = 0;
        }
      }
    }
    if (curL >= 0) {
      const r = cell - 1 - gap;
      const len = r - curL + 1;
      if (len > bestLen) {
        bestLen = len;
        bestL = curL;
        bestR = r;
      }
    }
    if (bestLen > 0) {
      rowLeft[y] = bestL;
      rowRight[y] = bestR;
      rowWidth[y] = bestLen;
    }
  }

  if (yBot <= yTop) {
    return {
      yTop: 6, yBot: 59, neckY: 25, waistY: 43, shoeY: 55, torsoCx: 32,
      torsoMidLum: 120, pantsMidLum: 100, headRgbs: [],
    };
  }

  const H = yBot - yTop + 1;
  // 2. Strict chin/neck pinch band (33%..48% of height — NEVER slips down to chest or waist!)
  const neckMinY = yTop + Math.floor(H * 0.33);
  const neckMaxY = yTop + Math.floor(H * 0.48);
  let neckY = yTop + Math.floor(H * 0.42);
  let minNeckW = 999;
  for (let y = neckMinY; y <= neckMaxY && y < cell; y++) {
    if (rowWidth[y] > 0 && rowWidth[y] < minNeckW) {
      minNeckW = rowWidth[y];
      neckY = y;
    }
  }

  const sc = cell / 64;
  // 3. Torso horizontal center X
  const cxs: number[] = [];
  for (let y = neckY; y <= Math.min(yBot, neckY + Math.round(14 * sc)); y++) {
    if (rowWidth[y] > 0) cxs.push(0.5 * (rowLeft[y] + rowRight[y]));
  }
  cxs.sort((a, b) => a - b);
  const torsoCx = cxs.length > 0 ? Math.round(cxs[Math.floor(cxs.length / 2)]) : Math.round(32 * sc);

  const shoeY = Math.max(neckY + Math.round(8 * sc), yBot - Math.round(4 * sc));

  // 4. Auto-detect exact shirt-to-pants seam Y between yBot-20*sc and yBot-12*sc!
  let waistY = yBot - Math.round(H * 0.28);
  if (style !== 'overalls' && style !== 'none') {
    const seamMin = Math.max(neckY + Math.round(8 * sc), yBot - Math.round(20 * sc));
    const seamMax = Math.min(shoeY - Math.round(3 * sc), yBot - Math.round(12 * sc));
    const rowMean = new Map<number, [number, number, number]>();
    for (let y = seamMin - 2; y <= seamMax + 2; y++) {
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      const halfSpan = Math.round(6 * sc);
      for (let x = Math.max(0, torsoCx - halfSpan); x <= Math.min(cell - 1, torsoCx + halfSpan); x++) {
        const idx = (y * sheetW + fx0 + x) * 4;
        if (data[idx + 3] >= 128) {
          const l = rgbLum(data[idx], data[idx + 1], data[idx + 2]);
          if (l >= 32) {
            sr += data[idx];
            sg += data[idx + 1];
            sb += data[idx + 2];
            cnt++;
          }
        }
      }
      if (cnt >= 3) rowMean.set(y, [sr / cnt, sg / cnt, sb / cnt]);
    }
    let bestDiff = 28;
    for (let y = seamMin; y <= seamMax; y++) {
      const above = rowMean.get(y - Math.max(1, Math.round(sc)));
      const below = rowMean.get(y + Math.round(2 * sc));
      if (!above || !below) continue;
      const diff = Math.hypot(above[0] - below[0], above[1] - below[1], above[2] - below[2]);
      if (diff > bestDiff) {
        bestDiff = diff;
        waistY = y;
      }
    }
  }

  // 5. Sample head fur/skin RGBs (yTop+3*sc .. neckY-1) to protect hands/paws/tails from outfit dye
  const headRgbs: Array<[number, number, number]> = [];
  const headHalf = Math.round(11 * sc);
  for (let y = yTop + Math.round(3 * sc); y < neckY; y++) {
    for (let x = Math.max(0, torsoCx - headHalf); x <= Math.min(cell - 1, torsoCx + headHalf); x++) {
      const idx = (y * sheetW + fx0 + x) * 4;
      if (data[idx + 3] >= 128) {
        const l = rgbLum(data[idx], data[idx + 1], data[idx + 2]);
        if (l >= 50) headRgbs.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    }
  }

  // 6. Median luminance of torso & pants for luminance-preserving shading
  const torsoLums: number[] = [];
  const torsoHalf = Math.round(7 * sc);
  for (let y = neckY + Math.round(2 * sc); y <= waistY; y++) {
    for (let x = Math.max(0, torsoCx - torsoHalf); x <= Math.min(cell - 1, torsoCx + torsoHalf); x++) {
      const idx = (y * sheetW + fx0 + x) * 4;
      if (data[idx + 3] >= 128) {
        const l = rgbLum(data[idx], data[idx + 1], data[idx + 2]);
        if (l >= 30) torsoLums.push(l);
      }
    }
  }
  const pantsLums: number[] = [];
  for (let y = waistY + 1; y <= shoeY; y++) {
    for (let x = Math.max(0, torsoCx - torsoHalf); x <= Math.min(cell - 1, torsoCx + torsoHalf); x++) {
      const idx = (y * sheetW + fx0 + x) * 4;
      if (data[idx + 3] >= 128) {
        const l = rgbLum(data[idx], data[idx + 1], data[idx + 2]);
        if (l >= 30) pantsLums.push(l);
      }
    }
  }
  torsoLums.sort((a, b) => a - b);
  pantsLums.sort((a, b) => a - b);

  return {
    yTop,
    yBot,
    neckY,
    waistY,
    shoeY,
    torsoCx,
    torsoMidLum: torsoLums.length > 0 ? torsoLums[Math.floor(torsoLums.length / 2)] : 120,
    pantsMidLum: pantsLums.length > 0 ? pantsLums[Math.floor(pantsLums.length / 2)] : 100,
    headRgbs,
  };
}

function minRgbDist(r: number, g: number, b: number, palette: ReadonlyArray<[number, number, number]>): number {
  let best = 999;
  // Subsample stride 2 for speed (400 head pixels -> ~200 checks, <0.01ms)
  for (let i = 0; i < palette.length; i += 2) {
    const p = palette[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const d = Math.sqrt(dr * dr + dg * dg + db * db);
    if (d < best) {
      best = d;
      if (best < 12) return best;
    }
  }
  return best;
}

// =========================================================================
// Cached Offscreen Sheet Builders (60fps Zero-Overhead Playback!)
// =========================================================================
const MAX_CACHE_ENTRIES = 64;
const customSheetCache = new Map<string, HTMLCanvasElement>();

function putCache(key: string, canvas: HTMLCanvasElement) {
  if (customSheetCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = customSheetCache.keys().next().value;
    if (oldest) customSheetCache.delete(oldest);
  }
  customSheetCache.set(key, canvas);
}

export function needsCharacterCustomization(_config: CharacterConfig): boolean {
  // Playable characters render 100% pure native-256 bespoke NB3 artwork per species × 7 outfits
  // (no procedural fur/skin/clothes recoloring and no floating accessory overlays).
  return false;
}

export function getCustomizedNb3CharacterCanvas(
  baseImg: HTMLImageElement,
  config: CharacterConfig,
  variant: 'walk' | 'actions'
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !baseImg.complete || baseImg.naturalWidth <= 0) {
    return null;
  }
  if (!needsCharacterCustomization(config)) return null;

  const anchor = SPECIES_NB3_ANCHORS[config.species] ?? SPECIES_NB3_ANCHORS.fox;
  const accSheet = config.accessory !== 'none' ? ensureCharAccSheet() : null;
  const accReady = Boolean(accSheet?.ready);
  const needsHumanHairSwap = config.species === 'human' && config.hairStyle !== 'short';
  const hairSheet = needsHumanHairSwap ? ensureHumanHairSheet() : null;
  const hairReady = Boolean(hairSheet?.ready);

  const key = [
    'char_v3',
    variant,
    config.species,
    config.outfitStyle,
    config.hairStyle,
    config.hairColor,
    config.skinColor,
    config.outfitColor,
    config.pantsColor,
    config.accessory,
    accReady ? '1' : '0',
    hairReady ? '1' : '0',
    baseImg.src,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = h >= 192 ? 256 : h >= 96 ? 128 : 64;
  const sc = cell / 64;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) return null;
  rctx.imageSmoothingEnabled = false;
  rctx.drawImage(baseImg, 0, 0);

  // Step 0: Native NB3 Human Hairstyle Swap BEFORE recoloring
  if (needsHumanHairSwap && hairReady && hairSheet) {
    const hairSlot = HUMAN_HAIR_SLOT[config.hairStyle] ?? 0;
    const hairCell = hairSheet.img.naturalHeight || cell;
    for (let f = 0; f < nFrames; f++) {
      const fx = f * cell;
      const bobY =
        Math.round(
          (variant === 'walk'
            ? f === 0 || f === 4 || f === 9 || f === 10
              ? 1
              : f === 2 || f === 6
                ? -1
                : 0
            : f === 0
              ? 2
              : f === 1
                ? 3
                : f === 2
                  ? 4
                  : f === 3
                    ? -1
                    : f === 5
                      ? -3
                      : 0) * sc
        );
      const clearBot = Math.max(0, Math.min(cell, Math.round(25 * sc) + bobY));
      rctx.clearRect(fx, 0, cell, clearBot);
      rctx.save();
      rctx.beginPath();
      rctx.rect(fx, 0, cell, cell);
      rctx.clip();
      rctx.drawImage(hairSheet.img, hairSlot * hairCell, 0, hairCell, hairCell, fx, bobY, cell, cell);
      rctx.restore();
    }
  }

  const hairChanged = !isNativeColor(config.hairColor, anchor.nativeHair);
  const skinChanged = !isNativeColor(config.skinColor, anchor.nativeSkin);
  const outfitChanged = config.outfitStyle !== 'none' && !isNativeColor(config.outfitColor, anchor.nativeOutfit);
  const pantsChanged = config.outfitStyle !== 'none' && !isNativeColor(config.pantsColor, anchor.nativePants);

  if (hairChanged || skinChanged || outfitChanged || pantsChanged) {
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Measure exact sprite geometry from canonical standing frame (F8 on 12f sheets, F0 otherwise)
    const refFrame = nFrames >= 9 ? 8 : 0;
    const geom = measureSpriteGeometry(data, w, cell, refFrame, config.outfitStyle);

    // Use chestnut hair reference when human hair was swapped from NB3 human hair sheet
    const [shR, shG, shB] = hexToRgb(needsHumanHairSwap ? '#8c4a32' : anchor.srcHairHex);
    const [srcHairH, srcHairS] = rgbToHsv(shR, shG, shB);

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      const bobY =
        Math.round(
          (variant === 'walk'
            ? f === 0 || f === 4 || f === 9 || f === 10
              ? 1
              : f === 2 || f === 6
                ? -1
                : 0
            : 0) * sc
        );
      const fNeckY = geom.neckY + bobY;
      const fWaistY = geom.waistY + bobY;
      const fShoeY = Math.min(cell - 1, geom.shoeY + (f >= 8 ? 0 : 0));

      // Per-row main body span (keeps sleeves & cloaks connected, excludes detached tails & wings!)
      const rowMainMin = new Int16Array(cell).fill(cell);
      const rowMainMax = new Int16Array(cell).fill(-1);
      for (let y = Math.max(0, fNeckY); y <= fShoeY && y < cell; y++) {
        let curL = -1;
        for (let x = 0; x <= cell; x++) {
          const opaque = x < cell && data[(y * w + fx0 + x) * 4 + 3] >= 128;
          if (opaque) {
            if (curL < 0) curL = x;
          } else if (curL >= 0) {
            const curR = x - 1;
            if (y > fWaistY) {
              const span = Math.round((config.outfitStyle === 'cloak' ? 16 : 11) * sc);
              if (curR >= geom.torsoCx - span && curL <= geom.torsoCx + span) {
                if (curL < rowMainMin[y]) rowMainMin[y] = curL;
                if (curR > rowMainMax[y]) rowMainMax[y] = curR;
              }
            } else {
              const midTol = Math.round(4 * sc);
              const armSpan = Math.round(12 * sc);
              if (curL <= geom.torsoCx + midTol && curR >= geom.torsoCx - midTol) {
                const lx0 = config.outfitStyle === 'cloak' ? curL : Math.max(curL, geom.torsoCx - armSpan);
                const rx1 = config.outfitStyle === 'cloak' ? curR : Math.min(curR, geom.torsoCx + armSpan);
                if (lx0 <= rx1) {
                  if (lx0 < rowMainMin[y]) rowMainMin[y] = lx0;
                  if (rx1 > rowMainMax[y]) rowMainMax[y] = rx1;
                }
              }
            }
            curL = -1;
          }
        }
      }

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          const a = data[idx + 3];
          if (a < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          // Protect crisp pure-dark 1px outlines & pupils (lum < 30), while allowing dark navy/cyber fabric!
          if (lum < 30) continue;

          const [ph, ps, pv] = rgbToHsv(r, g, b);

          // ONSEN BATH TOWEL MODE (`outfitStyle === 'none'`): recolor fur/hair & skin, keep white bath towel crisp!
          if (config.outfitStyle === 'none') {
            // Protect crisp folded white Japanese bath towel wrapped around torso/waist (y > fNeckY + 4)!
            if (y > fNeckY + 4 && y <= fShoeY && ps < 0.16 && pv > 0.72) continue;
            const isEyeWhite =
              y >= anchor.eyeY - 2 &&
              y <= anchor.eyeY + 3 &&
              x >= geom.torsoCx - 7 &&
              x <= geom.torsoCx + 7 &&
              ps < 0.14 &&
              pv > 0.88;
            if (isEyeWhite) continue;
            if (needsHumanHairSwap && config.hairStyle === 'twintails' && r > 145 && g < 80 && b < 95) continue;
            const matchesFur =
              srcHairS < 0.16
                ? ps < 0.24 && lum > 130 && y <= fNeckY + 2
                : hueDist(ph, srcHairH) < 0.15 && ps > 0.16;
            if (hairChanged && matchesFur) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.hairColor, 150);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            } else if (skinChanged && !matchesFur && lum > 120) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.skinColor, 198);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            }
            continue;
          }

          // 1) HEAD / HAIR / FUR BAND (+ detached tail/wings left of torso)
          const isDetachedTail = y > fNeckY && y <= fShoeY && (x < rowMainMin[y] || x > rowMainMax[y]);
          if (y <= fNeckY || isDetachedTail) {
            if (lum < 48) continue; // Extra protection for eye pupils & facial outlines
            // Protect crimson twintail hair ribbons on swapped human twintails!
            if (needsHumanHairSwap && config.hairStyle === 'twintails' && r > 145 && g < 80 && b < 95) {
              continue;
            }
            const isEyeWhite =
              !isDetachedTail &&
              y >= anchor.eyeY - 2 + bobY &&
              y <= anchor.eyeY + 3 + bobY &&
              x >= geom.torsoCx - 7 &&
              x <= geom.torsoCx + 7 &&
              ps < 0.14 &&
              pv > 0.88;
            if (isEyeWhite) continue;

            const matchesHair =
              srcHairS < 0.16
                ? ps < 0.24 && lum > 135
                : hueDist(ph, srcHairH) < 0.15 && ps > 0.17;

            const isFaceMuzzleBand =
              !isDetachedTail &&
              y >= Math.round((anchor.eyeY - 1) * sc) + bobY &&
              y <= fNeckY &&
              x >= geom.torsoCx - Math.round(7 * sc) &&
              x <= geom.torsoCx + Math.round(8 * sc);

            if (hairChanged && (matchesHair || isDetachedTail || y < Math.round((anchor.eyeY - 2) * sc) + bobY)) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.hairColor, 152);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            } else if (skinChanged && isFaceMuzzleBand && !matchesHair) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.skinColor, 198);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            }
            continue;
          }

          // 2) UPPER GARMENT BAND (hoodie, overalls bib, cloak, plaid, sweater, cyber jacket + sleeves!)
          if (y > fNeckY && y <= fWaistY) {
            if (outfitChanged) {
              // Protect exposed outer hands/paws matching head fur/skin
              const dHead = minRgbDist(r, g, b, geom.headRgbs);
              if (dHead < 24 && y >= fNeckY + Math.round(9 * sc) && Math.abs(x - geom.torsoCx) >= Math.round(7 * sc)) {
                continue;
              }
              // Keep crisp pure-white inner collar/buttons when torso garment isn't white/cream
              if (ps < 0.08 && pv > 0.92 && geom.torsoMidLum < 175) {
                continue;
              }
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.outfitColor, Math.max(72, geom.torsoMidLum));
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            }
            continue;
          }

          // 3) LOWER GARMENT / PANTS BAND (cloak outer drapes follow outfitColor; legs follow pantsColor!)
          if (y > fWaistY && y <= fShoeY) {
            if (config.outfitStyle === 'cloak' && Math.abs(x - geom.torsoCx) >= Math.round(7 * sc)) {
              if (outfitChanged) {
                const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.outfitColor, Math.max(72, geom.torsoMidLum));
                data[idx] = nr;
                data[idx + 1] = ng;
                data[idx + 2] = nb;
              }
            } else if (pantsChanged) {
              // Protect far-left furry tail tip if touching leg outline
              if (x < geom.torsoCx - Math.round(8 * sc) && minRgbDist(r, g, b, geom.headRgbs) < 24) {
                continue;
              }
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.pantsColor, Math.max(68, geom.pantsMidLum));
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            }
          }
        }
      }
    }
    rctx.putImageData(imgData, 0, 0);
  }

  // Step 2: Composite native NB3 back wings -> recolored native NB3 outfit sprite -> native NB3 front accessories!
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return recolorCanvas;
  ctx.imageSmoothingEnabled = false;

  const drawAcc = config.accessory !== 'none' && config.accessory !== anchor.nativeAccessory && accReady && accSheet;

  for (let f = 0; f < nFrames; f++) {
    const fx = f * cell;
    const bobY =
      variant === 'walk'
        ? f === 0 || f === 4 || f === 9 || f === 10
          ? 1
          : f === 2 || f === 6
            ? -1
            : 0
        : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, 0, cell, cell);
    ctx.clip();
    ctx.translate(fx, 0);

    const frameAnchor: Nb3SpeciesAnchor = {
      ...anchor,
      headTopY: anchor.headTopY + bobY,
      eyeY: anchor.eyeY + bobY,
      neckY: anchor.neckY + bobY,
    };

    // Layer A: Native NB3 Back Angel Wings (behind body!)
    if (drawAcc && config.accessory === 'wings') {
      blitNativeNb3CharAccessory(ctx, accSheet.img, 'wings', frameAnchor, f, sc);
    }

    // Layer B: Recolored Native NB3 HD frame (with swapped NB3 human hair already baked in!)
    ctx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);

    // Layer C: Native NB3 Front Accessories (scaled crisply to match 64px / 128px HD!)
    if (drawAcc && config.accessory !== 'wings') {
      blitNativeNb3CharAccessory(ctx, accSheet.img, config.accessory, frameAnchor, f, sc);
    }

    ctx.restore();
  }

  putCache(key, out);
  return out;
}

/**
 * Pets now use 72 dedicated single-layer native NB3 sprites (`pet_<species>` & `pet_<species>_<outfit>`),
 * so offscreen customization ONLY runs when the user customizes furColor or accentColor!
 */
export function needsPetCustomization(config: PetConfig): boolean {
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  if (!meta) return false;
  return (
    !sameHex(config.furColor, meta.defaultFur) ||
    !sameHex(config.accentColor, meta.defaultAccent)
  );
}

type PetPixelRole = 'fur' | 'accent' | 'keep';

function isPetOuterOutline(
  data: Uint8ClampedArray,
  sheetW: number,
  fx0: number,
  x: number,
  y: number,
  cell: number,
  r: number,
  g: number,
  b: number,
  lum: number,
  hDeg: number,
  s: number
): boolean {
  if (lum < 36) return true;
  const isTransparentAt = (nx: number, ny: number): boolean => {
    if (nx < 0 || nx >= cell || ny < 0 || ny >= cell) return true;
    return data[(ny * sheetW + fx0 + nx) * 4 + 3] < 128;
  };
  const adjTrans =
    isTransparentAt(x - 1, y) ||
    isTransparentAt(x + 1, y) ||
    isTransparentAt(x, y - 1) ||
    isTransparentAt(x, y + 1);
  if (adjTrans && lum < 88) return true;
  // Warm plum/maroon NB3 1px pixel outline
  if (lum < 92 && s > 0.28 && (hDeg >= 275 || hDeg <= 8)) return true;
  return false;
}

/**
 * Per-species chromatic + anatomical spatial classifier for all 8 NB3 pet species.
 * Strictly isolates `fur` (main coat) vs `accent` (belly/chest/cheeks/paws) vs `keep`
 * (outlines, eyes, rosy cheeks, beaks/feet, and all 8 worn outfits).
 */
function classifyPetPixel(
  species: PetSpecies,
  outfit: PetConfig['outfit'],
  x: number,
  y: number,
  lum: number,
  hDeg: number,
  s: number,
  v: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  isOutline: boolean
): PetPixelRole {
  if (isOutline) return 'keep';

  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  const nx = (x - x0) / bw; // 0 (back/left) .. 1 (front/right)
  const ny = (y - y0) / bh; // 0 (top) .. 1 (bottom)

  // Protect bright eye specular highlights in upper-front head zone
  if (
    ny >= 0.22 &&
    ny <= 0.56 &&
    nx >= 0.42 &&
    nx <= 0.88 &&
    s < 0.14 &&
    v > 0.9 &&
    species !== 'bunny' &&
    species !== 'panda' &&
    species !== 'penguin'
  ) {
    return 'keep';
  }

  // Protect worn outfit pixels (scarf, bowtie, crown, wizard hat, shades, backpack, tophat, wings)
  if (outfit !== 'none') {
    if (s > 0.52 && (hDeg >= 342 || hDeg <= 12) && v > 0.35) return 'keep';
    if (species !== 'penguin' && s > 0.42 && hDeg >= 185 && hDeg <= 315) return 'keep';
    if ((outfit === 'crown' || outfit === 'hat' || outfit === 'tophat') && ny < 0.24) return 'keep';
    if (outfit === 'shades' && ny >= 0.24 && ny <= 0.48 && nx >= 0.44 && lum < 110) return 'keep';
    if (
      outfit === 'wings' &&
      nx < 0.34 &&
      ny >= 0.32 &&
      ny <= 0.72 &&
      (s < 0.22 || (hDeg >= 175 && hDeg <= 290))
    ) {
      return 'keep';
    }
  }

  if (species === 'cat') {
    if (hDeg >= 12 && hDeg <= 48) {
      const isCream = (s < 0.36 && v > 0.78) || (s < 0.42 && v > 0.88 && ny >= 0.42);
      if (isCream) return 'accent';
      if (s >= 0.3 && lum >= 65) return 'fur';
    } else if (s < 0.24 && lum > 155 && ny >= 0.4) {
      return 'accent';
    }
    return 'keep';
  }

  if (species === 'shiba') {
    if (hDeg >= 14 && hDeg <= 50) {
      const isCream = (s < 0.38 && v > 0.76) || (s < 0.44 && v > 0.89 && ny >= 0.36);
      if (isCream) return 'accent';
      if (s >= 0.32 && lum >= 68) return 'fur';
    } else if (s < 0.25 && lum > 150 && ny >= 0.35) {
      return 'accent';
    }
    return 'keep';
  }

  if (species === 'fox') {
    if (lum < 86 && ny >= 0.72) return 'keep'; // Protect dark espresso paws/socks
    if (hDeg <= 46 || hDeg >= 352) {
      const isCream = (s < 0.38 && v > 0.76) || (s < 0.44 && v > 0.88);
      if (isCream) return 'accent';
      if (s >= 0.38 && lum >= 65) return 'fur';
    } else if (s < 0.26 && lum > 155) {
      return 'accent';
    }
    return 'keep';
  }

  if (species === 'bunny') {
    // Protect dark eye iris/sclera
    if (ny >= 0.24 && ny <= 0.48 && nx >= 0.46 && nx <= 0.82 && lum < 118) return 'keep';
    const isPink = (hDeg >= 312 || hDeg <= 16) && s >= 0.16 && s <= 0.58 && v > 0.68;
    if (isPink) {
      // Keep rosy cheek blush & nose cute pink; tint right inner-ear pink with accent; left ear warm shadow follows fur
      if (ny >= 0.36 && ny <= 0.56 && nx >= 0.52 && nx <= 0.84) return 'keep';
      if (nx >= 0.78 && ny >= 0.25 && ny <= 0.62) return 'accent';
      return 'fur';
    }
    if (s < 0.24 && lum >= 130) {
      // Anatomical chest/belly oval + lower paws + tail puff strictly isolated from fur
      const dxB = (nx - 0.6) / 0.22;
      const dyB = (ny - 0.73) / 0.2;
      const inBelly = dxB * dxB + dyB * dyB <= 1;
      const inPaws = ny >= 0.86 && nx >= 0.24 && nx <= 0.84;
      const inTailPuff = nx <= 0.16 && ny >= 0.62;
      return inBelly || inPaws || inTailPuff ? 'accent' : 'fur';
    }
    return 'keep';
  }

  if (species === 'duck') {
    // Preserve natural vibrant orange beak & webbed feet
    if (hDeg < 36 && s > 0.45) return 'keep';
    if (hDeg >= 36 && hDeg <= 68 && s >= 0.26 && lum >= 95) {
      const dxB = (nx - 0.6) / 0.24;
      const dyB = (ny - 0.71) / 0.19;
      return dxB * dxB + dyB * dyB <= 1 ? 'accent' : 'fur';
    }
    return 'keep';
  }

  if (species === 'dragon') {
    if (hDeg >= 85 && hDeg <= 178 && s >= 0.18 && lum >= 58) return 'fur';
    if (hDeg >= 22 && hDeg <= 74 && s >= 0.22 && lum >= 105 && ny >= 0.48) return 'accent';
    if (s < 0.24 && lum >= 160 && ny >= 0.5) return 'accent';
    return 'keep';
  }

  if (species === 'panda') {
    // Dark ears, eye-patches, shoulders & limbs -> fur; white face, body & belly -> accent
    if ((hDeg >= 315 || hDeg <= 15) && s >= 0.18 && v > 0.72) return 'keep'; // Rosy cheeks
    if (s < 0.24 && lum >= 138) return 'accent';
    if (s < 0.34 && lum >= 36 && lum <= 122) return 'fur';
    return 'keep';
  }

  if (species === 'penguin') {
    // Preserve natural orange beak & webbed feet
    if ((hDeg <= 42 || hDeg >= 350) && s > 0.42 && v > 0.5) return 'keep';
    if (hDeg >= 315 && hDeg <= 355 && s >= 0.18 && v > 0.72) return 'keep'; // Rosy cheeks
    if (s < 0.2 && lum >= 145) return 'accent';
    if ((hDeg >= 180 && hDeg <= 262 && s >= 0.14 && lum >= 38) || (s < 0.22 && lum >= 42 && lum < 140)) {
      return 'fur';
    }
    return 'keep';
  }

  return 'keep';
}

export function getCustomizedNb3PetCanvas(
  baseImg: HTMLImageElement,
  config: PetConfig
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !baseImg.complete || baseImg.naturalWidth <= 0) {
    return null;
  }
  if (!needsPetCustomization(config)) return null;

  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);

  const key = [
    'pet_v3',
    config.species,
    config.outfit,
    config.furColor,
    config.accentColor,
    baseImg.src,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = h > 0 ? h : 48;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) return null;
  rctx.imageSmoothingEnabled = false;
  rctx.drawImage(baseImg, 0, 0);

  const furChanged = meta ? !sameHex(config.furColor, meta.defaultFur) : false;
  const accentChanged = meta ? !sameHex(config.accentColor, meta.defaultAccent) : false;

  if (furChanged || accentChanged) {
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const srcCopy = new Uint8ClampedArray(data);
    const furRefLum = config.species === 'panda' ? 72 : config.species === 'penguin' ? 96 : 156;
    const accentRefLum =
      config.species === 'duck' || config.species === 'dragon' ? 172 : 196;

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      let x0 = cell;
      let x1 = -1;
      let y0 = h;
      let y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          if (srcCopy[(y * w + fx0 + x) * 4 + 3] >= 128) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < x0 || y1 < y0) continue;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          if (srcCopy[idx + 3] < 128) continue;
          const r = srcCopy[idx];
          const g = srcCopy[idx + 1];
          const b = srcCopy[idx + 2];
          const lum = rgbLum(r, g, b);
          const [ph, ps, pv] = rgbToHsv(r, g, b);
          const hDeg = ph * 360;
          const isOutline = isPetOuterOutline(srcCopy, w, fx0, x, y, cell, r, g, b, lum, hDeg, ps);

          const role = classifyPetPixel(
            config.species,
            config.outfit,
            x,
            y,
            lum,
            hDeg,
            ps,
            pv,
            x0,
            x1,
            y0,
            y1,
            isOutline
          );

          if (role === 'fur' && furChanged) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.furColor, furRefLum);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          } else if (role === 'accent' && accentChanged) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.accentColor, accentRefLum);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }
    }
    rctx.putImageData(imgData, 0, 0);
  }

  putCache(key, recolorCanvas);
  return recolorCanvas;
}
