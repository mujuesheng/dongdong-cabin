import type {
  AccessoryType,
  CharacterConfig,
  CharacterSpecies,
  HairStyle,
  OutfitStyle,
  PetConfig,
  PetOutfit,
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
 * directly to its native single-layer NB3 6-outfit wardrobe sheet (`player_<species>_<outfitStyle>`)
 * while preserving `player_fox`'s native 8-frame side-walk when wearing its classic hoodie
 * and `town_ramian_bluepanda` for the exclusive Ramian Blue Panda skin!
 */
export function resolvePlayerNb3SpriteId(config: CharacterConfig): string {
  if (config.species === 'ramian') return 'town_ramian_bluepanda';
  if (config.species === 'fox' && config.outfitStyle === 'hoodie') return 'player_fox';
  return `player_${config.species}_${config.outfitStyle}`;
}

/** Resolves the NB3 6-pose interactive action sheet ID for a playable character */
export function resolvePlayerNb3ActionId(config: CharacterConfig): string {
  if (config.species === 'ramian') return 'town_ramian_bluepanda';
  return `player_${config.species}`;
}

// =========================================================================
// Native NB3 Accessory & Pet Outfit Sprite Sheet Loaders (Zero Procedural Boxes!)
// =========================================================================
const NB3_ASSET_VER = '20261213h';

interface LoadedSheet {
  img: HTMLImageElement;
  ready: boolean;
}

let charAccSheet: LoadedSheet | null = null;
let petAccSheet: LoadedSheet | null = null;

function ensureCharAccSheet(): LoadedSheet | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!charAccSheet) {
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedSheet = { img, ready: false };
    img.onload = () => {
      entry.ready = img.naturalWidth >= 480;
    };
    img.src = `./sprites/nb3/nb3_accessories_64.png?v=${NB3_ASSET_VER}`;
    charAccSheet = entry;
  }
  return charAccSheet;
}

function ensurePetAccSheet(): LoadedSheet | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!petAccSheet) {
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedSheet = { img, ready: false };
    img.onload = () => {
      entry.ready = img.naturalWidth >= 256;
    };
    img.src = `./sprites/nb3/nb3_pet_outfits_48.png?v=${NB3_ASSET_VER}`;
    petAccSheet = entry;
  }
  return petAccSheet;
}

export function preloadNb3AccessorySheets(): void {
  ensureCharAccSheet();
  ensurePetAccSheet();
}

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

// Slot indices in nb3_pet_outfits_48.png (8 x 32x32)
const PET_ACC_SLOT: Partial<Record<PetOutfit, number>> = {
  scarf: 0,
  bowtie: 1,
  crown: 2,
  hat: 3,
  shades: 4,
  backpack: 5,
  tophat: 6,
  wings: 7,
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

// =========================================================================
// Native NB3 Accessory & Human Hair Accent Blitters
// =========================================================================
function pRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawHumanHairAccent64(
  ctx: CanvasRenderingContext2D,
  style: HairStyle,
  hairColor: string,
  cx: number,
  headTopY: number,
  eyeY: number
) {
  if (style === 'short') return;
  const [r, g, b] = hexToRgb(hairColor);
  const dark = `rgb(${Math.round(r * 0.58)},${Math.round(g * 0.58)},${Math.round(b * 0.58)})`;
  const hi = `rgb(${Math.min(255, Math.round(r * 1.2 + 18))},${Math.min(255, Math.round(g * 1.2 + 18))},${Math.min(255, Math.round(b * 1.2 + 18))})`;

  if (style === 'ahoge') {
    const ay = Math.max(0, headTopY - 3);
    pRect(ctx, cx - 2, ay, 5, 4, '#1f1618');
    pRect(ctx, cx - 1, ay + 1, 3, 3, hairColor);
    pRect(ctx, cx, ay, 2, 1, hi);
  } else if (style === 'twintails') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 12 : cx + 8;
      pRect(ctx, tx, eyeY - 2, 5, 11, '#1f1618');
      pRect(ctx, tx + 1, eyeY - 1, 3, 9, hairColor);
      pRect(ctx, tx + 1, eyeY, 2, 3, hi);
      pRect(ctx, tx + 1, eyeY + 6, 3, 2, dark);
      pRect(ctx, tx + 1, eyeY - 2, 3, 2, '#f43f5e');
    }
  } else if (style === 'curly') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 11 : cx + 7;
      pRect(ctx, tx, eyeY - 1, 5, 6, '#1f1618');
      pRect(ctx, tx + 1, eyeY, 3, 4, hairColor);
      pRect(ctx, tx + 1, eyeY, 2, 2, hi);
    }
  } else if (style === 'bob') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 10 : cx + 7;
      pRect(ctx, tx, eyeY + 1, 4, 6, '#1f1618');
      pRect(ctx, tx + 1, eyeY + 2, 2, 4, hairColor);
      pRect(ctx, tx + 1, eyeY + 4, 2, 2, dark);
    }
  }
}

/**
 * Blits a native NB3 Studio-64 accessory cell (48x48 centered) cleanly onto a 64x64 character frame.
 */
function blitNativeNb3CharAccessory(
  ctx: CanvasRenderingContext2D,
  accImg: HTMLImageElement,
  acc: AccessoryType,
  anchor: Nb3SpeciesAnchor,
  frameIdx: number
): void {
  const slot = CHAR_ACC_SLOT[acc];
  if (slot === undefined) return;

  const cx = anchor.cx;
  const topY = anchor.headTopY;
  const eyeY = anchor.eyeY;
  const neckY = anchor.neckY;
  const flap = frameIdx % 4 === 1 || frameIdx % 4 === 2 ? -1 : 0;

  let targetCenterX = cx;
  let targetCenterY = topY;

  switch (acc) {
    case 'glasses':
      targetCenterX = cx + 1;
      targetCenterY = eyeY;
      break;
    case 'goggles':
      targetCenterX = cx + 1;
      targetCenterY = Math.max(5, eyeY - 4);
      break;
    case 'crown':
      targetCenterX = cx;
      targetCenterY = Math.max(4, topY - 1);
      break;
    case 'bow':
      targetCenterX = cx - 4;
      targetCenterY = Math.max(5, topY + 2);
      break;
    case 'flower':
      targetCenterX = cx + 5;
      targetCenterY = Math.max(5, topY + 2);
      break;
    case 'wizardHat':
      targetCenterX = cx;
      targetCenterY = Math.max(6, topY - 1);
      break;
    case 'headphones':
      targetCenterX = cx;
      targetCenterY = Math.max(9, eyeY - 3);
      break;
    case 'catphones':
      targetCenterX = cx;
      targetCenterY = Math.max(9, eyeY - 4);
      break;
    case 'scarf':
      targetCenterX = cx + 1;
      targetCenterY = neckY + 4;
      break;
    case 'wings':
      targetCenterX = cx - 1;
      targetCenterY = neckY + 12 + flap;
      break;
  }

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    accImg,
    slot * 48,
    0,
    48,
    48,
    Math.round(targetCenterX - 24),
    Math.round(targetCenterY - 24),
    48,
    48
  );
}

/**
 * Blits a native NB3 Cozy-48 pet outfit cell (32x32 centered) cleanly onto a 48x48 pet frame.
 */
function blitNativeNb3PetOutfit(
  ctx: CanvasRenderingContext2D,
  petAccImg: HTMLImageElement,
  outfit: PetOutfit,
  anchor: Nb3PetAnchor,
  frameIdx: number
): void {
  const slot = PET_ACC_SLOT[outfit];
  if (slot === undefined) return;

  const cx = anchor.cx;
  const topY = anchor.headTopY;
  const eyeY = anchor.eyeY;
  const neckY = anchor.neckY;
  const backY = anchor.backY;
  const flap = frameIdx % 2 === 1 ? -1 : 0;

  let tx = cx;
  let ty = topY;

  switch (outfit) {
    case 'scarf':
      tx = cx + 1;
      ty = neckY + 2;
      break;
    case 'bowtie':
      tx = cx + 1;
      ty = neckY + 1;
      break;
    case 'crown':
      tx = cx;
      ty = Math.max(4, topY - 1);
      break;
    case 'hat':
    case 'tophat':
      tx = cx;
      ty = Math.max(6, topY - 2);
      break;
    case 'shades':
      tx = cx + 1;
      ty = eyeY;
      break;
    case 'backpack':
      tx = cx - 6;
      ty = backY;
      break;
    case 'wings':
      tx = cx - 1;
      ty = backY - 3 + flap;
      break;
  }

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    petAccImg,
    slot * 32,
    0,
    32,
    32,
    Math.round(tx - 16),
    Math.round(ty - 16),
    32,
    32
  );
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

export function needsCharacterCustomization(config: CharacterConfig): boolean {
  const a = SPECIES_NB3_ANCHORS[config.species];
  if (!a) return false;
  return (
    !sameHex(config.hairColor, a.nativeHair) ||
    !sameHex(config.skinColor, a.nativeSkin) ||
    !sameHex(config.outfitColor, a.nativeOutfit) ||
    !sameHex(config.pantsColor, a.nativePants) ||
    (config.accessory !== 'none' && config.accessory !== a.nativeAccessory) ||
    (config.species === 'human' && config.hairStyle !== 'short')
  );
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

  const key = [
    'char',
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
    baseImg.src,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = 64;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) return null;
  rctx.imageSmoothingEnabled = false;
  rctx.drawImage(baseImg, 0, 0);

  const hairChanged = !sameHex(config.hairColor, anchor.nativeHair);
  const skinChanged = !sameHex(config.skinColor, anchor.nativeSkin);
  const outfitChanged = !sameHex(config.outfitColor, anchor.nativeOutfit);
  const pantsChanged = !sameHex(config.pantsColor, anchor.nativePants);

  if (hairChanged || skinChanged || outfitChanged || pantsChanged) {
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const [shR, shG, shB] = hexToRgb(anchor.srcHairHex);
    const [srcHairH, srcHairS] = rgbToHsv(shR, shG, shB);

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          const a = data[idx + 3];
          if (a < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          // Protect crisp dark 1px outlines & pupils!
          if (lum < 58) continue;

          const [ph, ps, pv] = rgbToHsv(r, g, b);

          // 1) HEAD / HAIR / FUR BAND (+ back tail/wings extending left of torso)
          const isTailPixel = y > anchor.neckY + 2 && y < anchor.footY - 4 && x <= anchor.cx - 11;
          if (y <= anchor.neckY + 1 || isTailPixel) {
            const isEyeWhite =
              !isTailPixel &&
              y >= anchor.eyeY - 2 &&
              y <= anchor.eyeY + 2 &&
              x >= anchor.cx - 6 &&
              x <= anchor.cx + 7 &&
              ps < 0.14 &&
              pv > 0.88;
            if (isEyeWhite) continue;

            const matchesHair =
              srcHairS < 0.16
                ? ps < 0.24 && lum > 135
                : hueDist(ph, srcHairH) < 0.14 && ps > 0.18;

            const isFaceMuzzleBand =
              !isTailPixel &&
              y >= anchor.eyeY - 1 &&
              y <= anchor.neckY &&
              x >= anchor.cx - 7 &&
              x <= anchor.cx + 8;

            if (hairChanged && (matchesHair || isTailPixel || y < anchor.eyeY - 2)) {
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

          // 2) TORSO / OUTFIT BAND (works seamlessly across all 6 native NB3 outfit styles!)
          if (y > anchor.neckY + 1 && y <= anchor.waistY) {
            if (outfitChanged) {
              // Keep bright white inner collars/buttons & fur paws intact; recolor colored fabric!
              const isWhiteTrim = ps < 0.12 && pv > 0.86;
              if (!isWhiteTrim && x >= anchor.cx - 10 && x <= anchor.cx + 10) {
                const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.outfitColor, 142);
                data[idx] = nr;
                data[idx + 1] = ng;
                data[idx + 2] = nb;
              }
            }
            continue;
          }

          // 3) PANTS / LOWER OUTFIT BAND (keep shoes/boots at bottom 4px intact!)
          if (y > anchor.waistY && y <= anchor.footY - 4) {
            if (pantsChanged && x >= anchor.cx - 10 && x <= anchor.cx + 10) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.pantsColor, 126);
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
    const bobY = variant === 'walk' && (f === 1 || f === 5 || f === 9 || f === 10) ? 1 : 0;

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
      blitNativeNb3CharAccessory(ctx, accSheet.img, 'wings', frameAnchor, f);
    }

    // Layer B: Recolored Native NB3 Studio-64 frame
    ctx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);

    // Layer C: Human Hair Style accent (ahoge/twintails/curly/bob)
    if (config.species === 'human' && config.hairStyle !== 'short') {
      drawHumanHairAccent64(
        ctx,
        config.hairStyle,
        config.hairColor,
        anchor.cx,
        anchor.headTopY + bobY,
        anchor.eyeY + bobY
      );
    }

    // Layer D: Native NB3 Front Accessories (same 1px outline & 4-stop shading layer!)
    if (drawAcc && config.accessory !== 'wings') {
      blitNativeNb3CharAccessory(ctx, accSheet.img, config.accessory, frameAnchor, f);
    }

    ctx.restore();
  }

  putCache(key, out);
  return out;
}

export function needsPetCustomization(config: PetConfig): boolean {
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  if (!meta) return config.outfit !== 'none';
  return (
    config.outfit !== 'none' ||
    !sameHex(config.furColor, meta.defaultFur) ||
    !sameHex(config.accentColor, meta.defaultAccent)
  );
}

export function getCustomizedNb3PetCanvas(
  baseImg: HTMLImageElement,
  config: PetConfig
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !baseImg.complete || baseImg.naturalWidth <= 0) {
    return null;
  }
  if (!needsPetCustomization(config)) return null;

  const anchor = PET_NB3_ANCHORS[config.species];
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  const petAcc = config.outfit !== 'none' ? ensurePetAccSheet() : null;
  const petAccReady = Boolean(petAcc?.ready);

  const key = [
    'pet',
    config.species,
    config.furColor,
    config.accentColor,
    config.outfit,
    petAccReady ? '1' : '0',
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = 48;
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
    const [sfR, sfG, sfB] = hexToRgb(anchor.srcFurHex);
    const [srcFurH, srcFurS] = rgbToHsv(sfR, sfG, sfB);

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          if (data[idx + 3] < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          if (lum < 56) continue;

          const [ph, ps, pv] = rgbToHsv(r, g, b);
          if (y >= anchor.eyeY - 2 && y <= anchor.eyeY + 2 && ps < 0.12 && pv > 0.9) continue;

          const isMainFur =
            srcFurS < 0.18
              ? ps < 0.22 && lum > 130
              : hueDist(ph, srcFurH) < 0.16 && ps > 0.16;

          if (furChanged && isMainFur) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.furColor, 160);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          } else if (accentChanged && !isMainFur && y >= anchor.eyeY + 2) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.accentColor, 195);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }
    }
    rctx.putImageData(imgData, 0, 0);
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return recolorCanvas;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < nFrames; f++) {
    const fx = f * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, 0, cell, cell);
    ctx.clip();
    ctx.translate(fx, 0);

    if (config.outfit === 'wings' && petAccReady && petAcc) {
      blitNativeNb3PetOutfit(ctx, petAcc.img, 'wings', anchor, f);
    }
    ctx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);
    if (config.outfit !== 'none' && config.outfit !== 'wings' && petAccReady && petAcc) {
      blitNativeNb3PetOutfit(ctx, petAcc.img, config.outfit, anchor, f);
    }
    ctx.restore();
  }

  putCache(key, out);
  return out;
}
