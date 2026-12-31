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
import { resolvePublicAssetUrl } from './publicAssetUrl';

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
  headCx: number;
  headTopY: number;
  eyeX: number;
  eyeY: number;
  neckX: number;
  neckY: number;
  backX: number;
  backY: number;
  headScale: number;
  neckScale: number;
  backScale: number;
  srcFurHex: string;
}

/** Calibrated HD-256 (256x256 per cell, right-facing) anatomical anchors for all 8 companion pets */
export const PET_NB3_ANCHORS: Readonly<Record<PetSpecies, Nb3PetAnchor>> = {
  cat: {
    headCx: 164, headTopY: 74, eyeX: 174, eyeY: 120, neckX: 154, neckY: 160, backX: 104, backY: 166,
    headScale: 0.34, neckScale: 0.36, backScale: 0.36, srcFurHex: '#f2aa56',
  },
  shiba: {
    headCx: 164, headTopY: 68, eyeX: 174, eyeY: 116, neckX: 156, neckY: 158, backX: 104, backY: 164,
    headScale: 0.35, neckScale: 0.38, backScale: 0.36, srcFurHex: '#eca95b',
  },
  bunny: {
    headCx: 162, headTopY: 84, eyeX: 172, eyeY: 136, neckX: 154, neckY: 176, backX: 102, backY: 174,
    headScale: 0.34, neckScale: 0.36, backScale: 0.36, srcFurHex: '#fbf3e5',
  },
  fox: {
    headCx: 166, headTopY: 76, eyeX: 176, eyeY: 128, neckX: 156, neckY: 168, backX: 112, backY: 174,
    headScale: 0.33, neckScale: 0.35, backScale: 0.34, srcFurHex: '#f07f38',
  },
  duck: {
    headCx: 138, headTopY: 64, eyeX: 148, eyeY: 112, neckX: 138, neckY: 148, backX: 100, backY: 166,
    headScale: 0.34, neckScale: 0.36, backScale: 0.35, srcFurHex: '#ffe140',
  },
  dragon: {
    headCx: 142, headTopY: 66, eyeX: 154, eyeY: 110, neckX: 140, neckY: 144, backX: 106, backY: 164,
    headScale: 0.33, neckScale: 0.35, backScale: 0.36, srcFurHex: '#4fb777',
  },
  panda: {
    headCx: 138, headTopY: 60, eyeX: 146, eyeY: 104, neckX: 134, neckY: 144, backX: 100, backY: 164,
    headScale: 0.36, neckScale: 0.4, backScale: 0.38, srcFurHex: '#1e293b',
  },
  penguin: {
    headCx: 136, headTopY: 62, eyeX: 148, eyeY: 108, neckX: 136, neckY: 144, backX: 98, backY: 164,
    headScale: 0.36, neckScale: 0.4, backScale: 0.38, srcFurHex: '#253145',
  },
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

const MAX_ACC_SHEET_RETRIES = 3;
const ACC_SHEET_RETRY_BASE_MS = 2000;
let charAccRetryCount = 0;
let charAccRetryAfterMs = 0;
let petAccRetryCount = 0;
let petAccRetryAfterMs = 0;

let charAccSheet: LoadedSheet | null = null;
let petAccSheet: LoadedSheet | null = null;
let humanHairSheet: LoadedSheet | null = null;

const NB3_PET_HD_VER = '20261221_pet_hd256_v1';

const PET_ACC_SLOT: Readonly<Record<Exclude<PetOutfit, 'none'>, number>> = {
  scarf: 0,
  bowtie: 1,
  crown: 2,
  hat: 3,
  shades: 4,
  backpack: 5,
  tophat: 6,
  wings: 7,
};

function ensurePetAccSheet(): LoadedSheet | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!petAccSheet) {
    const now = Date.now();
    if (petAccRetryCount >= MAX_ACC_SHEET_RETRIES || now < petAccRetryAfterMs) {
      return null;
    }
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedSheet = { img, ready: false };
    img.onload = () => {
      img.onload = null;
      img.onerror = null;
      entry.ready = img.naturalWidth >= 1024 && img.naturalHeight > 0;
      if (entry.ready) {
        petAccRetryCount = 0;
        petAccRetryAfterMs = 0;
      } else {
        img.src = '';
        petAccRetryCount += 1;
        petAccRetryAfterMs =
          Date.now() + ACC_SHEET_RETRY_BASE_MS * Math.pow(2, Math.max(0, petAccRetryCount - 1));
        if (petAccSheet === entry) {
          petAccSheet = null;
        }
      }
    };
    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      entry.ready = false;
      petAccRetryCount += 1;
      petAccRetryAfterMs =
        Date.now() + ACC_SHEET_RETRY_BASE_MS * Math.pow(2, Math.max(0, petAccRetryCount - 1));
      if (petAccSheet === entry) {
        petAccSheet = null;
      }
    };
    const retrySuffix = petAccRetryCount > 0 ? `&retry=${petAccRetryCount}` : '';
    img.src = resolvePublicAssetUrl(`sprites/nb3/sheets/pet_accessories_256.webp?v=${NB3_PET_HD_VER}${retrySuffix}`);
    petAccSheet = entry;
  }
  return petAccSheet;
}

export function preloadNb3PetAccessorySheet(): void {
  ensurePetAccSheet();
}

function ensureCharAccSheet(): LoadedSheet | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!charAccSheet) {
    const now = Date.now();
    if (charAccRetryCount >= MAX_ACC_SHEET_RETRIES || now < charAccRetryAfterMs) {
      return null;
    }
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedSheet = { img, ready: false };
    img.onload = () => {
      img.onload = null;
      img.onerror = null;
      entry.ready = img.naturalWidth >= 480 && img.naturalHeight > 0;
      if (entry.ready) {
        charAccRetryCount = 0;
        charAccRetryAfterMs = 0;
      } else {
        img.src = '';
        charAccRetryCount += 1;
        charAccRetryAfterMs =
          Date.now() + ACC_SHEET_RETRY_BASE_MS * Math.pow(2, Math.max(0, charAccRetryCount - 1));
        if (charAccSheet === entry) {
          charAccSheet = null;
        }
      }
    };
    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      entry.ready = false;
      charAccRetryCount += 1;
      charAccRetryAfterMs =
        Date.now() + ACC_SHEET_RETRY_BASE_MS * Math.pow(2, Math.max(0, charAccRetryCount - 1));
      if (charAccSheet === entry) {
        charAccSheet = null;
      }
    };
    const retrySuffix = charAccRetryCount > 0 ? `&retry=${charAccRetryCount}` : '';
    img.src = resolvePublicAssetUrl(`sprites/nb3/sheets/nb3_accessories_64.webp?v=${NB3_ASSET_VER}${retrySuffix}`);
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
function normalizeHex(v: unknown): string {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function isValidHex6(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  return /^#?[0-9a-f]{6}$/i.test(v.trim());
}

function hexToRgb(hex: unknown): [number, number, number] {
  if (typeof hex !== 'string') return [128, 128, 128];
  const trimmed = hex.trim();
  const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [128, 128, 128];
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

function sameHex(a?: unknown, b?: unknown): boolean {
  const na = normalizeHex(a);
  const nb = normalizeHex(b);
  if (na === nb) return true;
  const ca = na.startsWith('#') ? na.slice(1) : na;
  const cb = nb.startsWith('#') ? nb.slice(1) : nb;
  return /^[0-9a-f]{6}$/i.test(ca) && ca === cb;
}

function isNativeColor(val: unknown, nativeHex: string): boolean {
  const clean = normalizeHex(val);
  return !clean || clean === 'native' || sameHex(clean, nativeHex);
}

function hasCustomPetOutfit(outfit: unknown): outfit is Exclude<PetOutfit, 'none'> {
  return typeof outfit === 'string' && Object.prototype.hasOwnProperty.call(PET_ACC_SLOT, outfit);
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

/** Release all cached customized NB3 offscreen sprite sheets to reclaim canvas memory. */
export function disposeNb3CustomizationCache(): void {
  for (const canvas of customSheetCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  customSheetCache.clear();
}

function putCache(key: string, canvas: HTMLCanvasElement) {
  const prev = customSheetCache.get(key);
  if (prev) {
    if (prev !== canvas) {
      prev.width = 0;
      prev.height = 0;
    }
    customSheetCache.delete(key);
  } else if (customSheetCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = customSheetCache.keys().next().value;
    if (oldest) {
      const evicted = customSheetCache.get(oldest);
      if (evicted && evicted !== canvas) {
        evicted.width = 0;
        evicted.height = 0;
      }
      customSheetCache.delete(oldest);
    }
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
  if (
    typeof document === 'undefined' ||
    !baseImg.complete ||
    baseImg.naturalWidth <= 0 ||
    baseImg.naturalHeight <= 0
  ) {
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
  if (hit) {
    customSheetCache.delete(key);
    customSheetCache.set(key, hit);
    return hit;
  }

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = h >= 192 ? 256 : h >= 96 ? 128 : 64;
  const sc = cell / 64;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) {
    recolorCanvas.width = 0;
    recolorCanvas.height = 0;
    return null;
  }
  try {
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
        try {
          rctx.beginPath();
          rctx.rect(fx, 0, cell, cell);
          rctx.clip();
          rctx.drawImage(hairSheet.img, hairSlot * hairCell, 0, hairCell, hairCell, fx, bobY, cell, cell);
        } finally {
          rctx.restore();
        }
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
  } catch {
    recolorCanvas.width = 0;
    recolorCanvas.height = 0;
    return null;
  }

  // Step 2: Composite native NB3 back wings -> recolored native NB3 outfit sprite -> native NB3 front accessories!
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) {
    out.width = 0;
    out.height = 0;
    return recolorCanvas;
  }
  ctx.imageSmoothingEnabled = false;

  const drawAcc = config.accessory !== 'none' && config.accessory !== anchor.nativeAccessory && accReady && accSheet;

  try {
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
      try {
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
      } finally {
        ctx.restore();
      }
    }
  } catch {
    out.width = 0;
    out.height = 0;
    recolorCanvas.width = 0;
    recolorCanvas.height = 0;
    return null;
  }

  recolorCanvas.width = 0;
  recolorCanvas.height = 0;

  putCache(key, out);
  return out;
}

/**
 * Pets use crisp native HD-256 4-frame base strips (`pet_<species>.webp`, 1024×256)
 * plus a layered HD-256 accessory atlas (`pet_accessories_256.webp`, 2048×256) composited
 * AFTER fur/belly recoloring so outfits are mathematically 100% immune to color bleed!
 */
export function needsPetCustomization(config: PetConfig): boolean {
  if (!config || typeof config !== 'object') return false;
  if (hasCustomPetOutfit(config.outfit)) return true;
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  if (!meta) return false;
  const furChanged = isValidHex6(config.furColor) && !sameHex(config.furColor, meta.defaultFur);
  const accentChanged =
    isValidHex6(config.accentColor) && !sameHex(config.accentColor, meta.defaultAccent);
  return furChanged || accentChanged;
}

type PetPixelRole = 'fur' | 'accent' | 'keep';

/** Native grounded body heights (in 256-space) for each HD-256 pet species so tall hats/crowns never shift face/belly `ny`. */
const PET_HD256_NATIVE_BODY_H: Record<PetSpecies, number> = {
  cat: 171,
  shiba: 182,
  bunny: 153,
  fox: 164,
  duck: 173,
  dragon: 175,
  panda: 182,
  penguin: 176,
};

/**
 * Anti-bleed protection mask for bespoke baked HD-256 outfit walk sheets (`pet_<species>_<outfit>.webp`).
 * Protects scarf, bowtie, crown, wizard hat, sunglasses, explorer backpack, top hat, and starlight wings
 * from being recolored when the player changes pet fur or belly/paw colors.
 */
function isProtectedBakedOutfitPixel(
  species: PetSpecies,
  outfit: PetOutfit,
  nx: number,
  bodyNy: number,
  lum: number,
  hDeg: number,
  s: number,
  v: number
): boolean {
  if (outfit === 'none') return false;

  const isRed = (hDeg <= 16 || hDeg >= 332) && s >= 0.3;
  const isScarfRed = species === 'fox' ? (hDeg <= 8 || hDeg >= 336) && s >= 0.38 : isRed;
  const isGold = hDeg >= 40 && hDeg <= 66 && s >= 0.36;
  const isBlueNavy = hDeg >= 186 && hDeg <= 262 && s >= 0.18;
  const isPurple = hDeg >= 225 && hDeg <= 320 && s >= 0.18;
  const isQuadruped =
    species === 'cat' || species === 'shiba' || species === 'bunny' || species === 'fox';
  const headLeft = isQuadruped ? 0.38 : 0.2;
  const headRight = isQuadruped ? 0.9 : 0.84;

  switch (outfit) {
    case 'scarf':
      if (bodyNy >= 0.32 && bodyNy <= 0.88) {
        if (isScarfRed) return true;
        // Gold knit stripes / tassels on the scarf
        if (
          isGold &&
          bodyNy >= 0.44 &&
          bodyNy <= 0.78 &&
          nx >= 0.14 &&
          nx <= 0.88 &&
          !(species === 'dragon' && bodyNy >= 0.5)
        ) {
          if (species !== 'duck' || (bodyNy <= 0.62 && hDeg <= 46 && s >= 0.58)) return true;
        }
      }
      return false;

    case 'bowtie':
      if (bodyNy >= 0.4 && bodyNy <= 0.82 && nx >= (isQuadruped ? 0.46 : 0.22) && nx <= 0.94) {
        if (isScarfRed) return true;
        if (isBlueNavy && species !== 'penguin') return true;
      }
      return false;

    case 'crown':
      // Strictly above the ear/head top line is 100% crown
      if (bodyNy <= -0.04) return true;
      // Crown base nestled strictly BETWEEN the ears/horns (never covering ear tips!)
      if (bodyNy <= 0.24 && nx >= headLeft && nx <= headRight) {
        if (bodyNy <= 0.11 && nx >= (isQuadruped ? 0.58 : 0.34) && nx <= (isQuadruped ? 0.78 : 0.7)) {
          return true;
        }
        if (isRed || (isBlueNavy && (species !== 'penguin' || bodyNy <= 0.06))) return true;
        if (isGold && species !== 'duck') return true;
        if (species === 'duck' && bodyNy <= 0.14 && (s >= 0.55 || hDeg <= 46)) return true;
      }
      return false;

    case 'hat': {
      if (bodyNy <= -0.04) return true;
      const hatMinX = !isQuadruped && bodyNy <= 0.04 ? 0.06 : headLeft - 0.04;
      const hatMaxX = !isQuadruped && bodyNy <= 0.04 ? 0.92 : headRight + 0.04;
      if (bodyNy <= 0.34 && nx >= hatMinX && nx <= hatMaxX) {
        if (isPurple || (isBlueNavy && (species === 'dragon' || bodyNy <= 0.02))) return true;
        if (
          bodyNy <= 0.06 &&
          ((hDeg >= 235 && hDeg <= 290 && s >= 0.08) || ((hDeg >= 315 || hDeg <= 16) && s >= 0.22))
        ) {
          return true;
        }
        if (isGold && (species !== 'duck' || bodyNy <= 0.16)) return true;
      }
      return false;
    }

    case 'tophat':
      if (bodyNy <= -0.04) return true;
      if (bodyNy <= 0.24 && nx >= headLeft && nx <= headRight) {
        if (isRed) return true;
        if (isGold && (species !== 'duck' || (bodyNy <= 0.14 && nx >= 0.42 && nx <= 0.66))) return true;
        const inHatCol = isQuadruped
          ? nx >= 0.48 && nx <= 0.82
          : bodyNy <= 0.06
            ? nx >= 0.2 && nx <= 0.78
            : nx >= 0.3 && nx <= 0.74;
        const hatColBottom = species === 'penguin' ? 0.1 : 0.16;
        if (inHatCol && bodyNy <= hatColBottom && (isBlueNavy || (s < 0.3 && lum < 165))) return true;
        if (species !== 'panda' && species !== 'penguin' && (isBlueNavy || (s < 0.3 && lum < 165))) {
          return true;
        }
      }
      return false;

    case 'shades':
      if (bodyNy >= 0.2 && bodyNy <= 0.5 && nx >= (isQuadruped ? 0.42 : 0.24) && nx <= 0.99) {
        if (species === 'penguin' && nx < 0.42) return false;
        const inLensBand =
          bodyNy >= 0.24 && bodyNy <= 0.38 && nx >= (isQuadruped ? 0.52 : 0.42) && nx <= 0.96;
        if ((isBlueNavy || (hDeg >= 170 && hDeg <= 260 && s >= 0.14)) && (species !== 'penguin' || v >= 0.58)) {
          return true;
        }
        if (species === 'bunny' || species === 'panda' || species === 'penguin') {
          if (s < 0.26 && lum < 145) {
            if (species === 'panda' && lum < 75 && nx < 0.46) return false;
            return true;
          }
          if (species === 'bunny' && inLensBand && s < 0.18 && lum >= 225) return true; // Crisp white specular glare inside lens only
          return false;
        }
        if (s < 0.26 && (lum < 145 || (inLensBand && v > 0.76))) return true;
      }
      return false;

    case 'backpack': {
      if (species === 'penguin') {
        // Penguin wears warm chestnut-caramel leather backpack + sky-blue sleeping roll
        if (
          bodyNy >= 0.2 &&
          bodyNy <= 0.62 &&
          nx <= 0.4 &&
          hDeg >= 182 &&
          hDeg <= 212 &&
          s >= 0.32 &&
          v >= 0.58
        ) {
          return true;
        }
        if (bodyNy >= 0.32 && bodyNy <= 0.86 && nx >= 0.04 && nx <= 0.72) {
          if (hDeg >= 14 && hDeg <= 48 && s >= 0.32 && lum >= 50) return true;
          if (hDeg >= 182 && hDeg <= 212 && s >= 0.32 && v >= 0.58 && nx <= 0.46 && bodyNy <= 0.62) {
            return true;
          }
          if (isGold && nx <= 0.68) return true;
        }
        return false;
      }
      const isDragonGreen = species === 'dragon' && hDeg >= 75 && hDeg <= 178;
      // Royal-indigo explorer canvas
      if (isBlueNavy && bodyNy >= 0.34 && bodyNy <= 0.88 && nx >= 0.04 && nx <= 0.78) return true;
      // Brass buckles
      if (isGold && bodyNy >= 0.44 && bodyNy <= 0.84 && nx >= 0.1 && nx <= 0.68) {
        if (species === 'duck') {
          if (s >= 0.58 && nx >= 0.16 && nx <= 0.38 && bodyNy >= 0.52 && bodyNy <= 0.72 && hDeg <= 46) {
            return true;
          }
        } else if (!(species === 'dragon' && bodyNy >= 0.52 && nx >= 0.38)) {
          return true;
        }
      }
      // Rolled cream sleeping mat tucked on top of the pack
      if (
        !isDragonGreen &&
        bodyNy >= 0.24 &&
        bodyNy <= 0.58 &&
        nx >= (isQuadruped ? 0.18 : 0.04) &&
        nx <= (isQuadruped ? 0.48 : species === 'duck' ? 0.34 : 0.42)
      ) {
        if (species === 'duck') {
          if (s < 0.36 && lum >= 115) return true; // Protect pale cream roll without touching bright yellow feathers
        } else if (species === 'bunny' || species === 'panda') {
          if (hDeg >= 20 && hDeg <= 54 && s >= 0.14 && lum >= 115) return true;
        } else if (species === 'fox' || species === 'shiba') {
          if (s < 0.38 && lum >= 108) return true;
        } else if (s < 0.44 || (hDeg >= 20 && hDeg <= 50 && lum >= 120)) {
          return true;
        }
      }
      // Dark espresso / caramel leather harness straps crossing chest & waist
      if (
        !isDragonGreen &&
        bodyNy >= 0.44 &&
        bodyNy <= 0.88 &&
        nx >= (isQuadruped ? 0.2 : 0.12) &&
        nx <= (isQuadruped ? 0.72 : 0.74)
      ) {
        if (species === 'panda') {
          if (hDeg >= 16 && hDeg <= 48 && s >= 0.28 && lum >= 55) return true;
        } else if (species === 'fox' || species === 'shiba') {
          if (lum < 88 && ((hDeg >= 10 && hDeg <= 48) || s < 0.35)) return true;
        } else if (lum < 122 && ((hDeg >= 10 && hDeg <= 48) || s < 0.35)) {
          return true;
        }
      }
      return false;
    }

    case 'wings': {
      const wingX0 = bodyNy <= 0.56 ? 0.0 : isQuadruped ? 0.15 : 0.0;
      const wingX1 = isQuadruped ? 0.54 : 0.42;
      const inLeftWing = nx >= wingX0 && nx <= wingX1 && bodyNy >= -0.25 && bodyNy <= 0.66;
      const inRightWing =
        (species === 'duck' || species === 'penguin') &&
        nx >= 0.74 &&
        nx <= 1.0 &&
        bodyNy >= 0.26 &&
        bodyNy <= 0.68;

      if (inLeftWing || inRightWing) {
        if (species === 'penguin') {
          // Only bright icy-white/pale-blue/gold wing feathers (never dark navy back!)
          if (v >= 0.72 && ((hDeg >= 165 && hDeg <= 265) || s < 0.26)) return true;
          if (hDeg >= 38 && hDeg <= 68 && s >= 0.22 && lum >= 150) return true;
          return false;
        }
        if (species === 'duck') {
          if ((hDeg >= 165 && hDeg <= 265) || (s < 0.32 && lum >= 145)) return true;
          if (inRightWing && nx >= 0.8 && (s < 0.45 || lum >= 205)) return true;
          if (inLeftWing && nx <= 0.3 && (s < 0.45 || lum >= 205)) return true;
          return false;
        }
        if (species === 'bunny' || species === 'panda') {
          if ((hDeg >= 170 && hDeg <= 255 && s >= 0.09) || (hDeg >= 38 && hDeg <= 68 && s >= 0.22 && lum >= 145)) {
            return true;
          }
          if (nx <= (isQuadruped ? 0.36 : 0.3) && bodyNy <= 0.52 && s < 0.28 && lum >= 150) {
            return true;
          }
          return false;
        }
        if (hDeg >= 165 && hDeg <= 265) return true;
        if (s < 0.28 && lum >= 132) return true;
        if (hDeg >= 42 && hDeg <= 68 && s >= 0.22 && lum >= 155) return true;
      }
      return false;
    }

    default:
      return false;
  }
}

/**
 * Per-species chromatic + organic anatomical classifier for all 8 HD-256 companion pets.
 * Strictly isolates `fur` (main coat) vs `accent` (belly/chest/cheeks/paws) vs `keep`
 * (outlines, eyes, rosy cheeks, beaks/feet, and baked bespoke outfits).
 */
function classifyHd256PetPixel(
  species: PetSpecies,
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
  bakedOutfit: PetOutfit = 'none',
  cell = 256
): PetPixelRole {
  const isOutline =
    lum < 48 || (lum < 88 && s > 0.25 && (hDeg >= 280 || hDeg <= 12));
  if (isOutline) return 'keep';

  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  const nx = (x - x0) / bw; // 0 (back/left) .. 1 (front/right)
  // Anchor vertical normalization to grounded feet (`y1`) when a bespoke outfit is baked in
  // so tall hats, crowns, or raised wings NEVER shift the face/belly coordinate grid!
  const refBodyH =
    bakedOutfit !== 'none'
      ? Math.max(1, Math.min(bh, Math.round((PET_HD256_NATIVE_BODY_H[species] * cell) / 256)))
      : bh;
  const bodyY0 = bakedOutfit !== 'none' ? y1 - refBodyH : y0;
  const ny = (y - bodyY0) / refBodyH; // <0 above head, 0..1 body top-to-feet

  if (
    bakedOutfit !== 'none' &&
    isProtectedBakedOutfitPixel(species, bakedOutfit, nx, ny, lum, hDeg, s, v)
  ) {
    return 'keep';
  }

  if (species === 'cat') {
    const eyeWhite = ny >= 0.22 && ny <= 0.48 && nx >= 0.48 && nx <= 0.9 && s < 0.14 && v > 0.9;
    const pink = (hDeg >= 325 || hDeg <= 14) && s >= 0.22 && s <= 0.62 && v > 0.72 && ny <= 0.56;
    if (eyeWhite || pink) return 'keep';
    const warm = hDeg >= 10 && hDeg <= 52;
    const isCream = (s < 0.28 && v > 0.78) || (s < 0.34 && v > 0.88 && ny >= 0.36);
    if ((warm && isCream) || (s < 0.22 && lum > 155)) return 'accent';
    if (warm && s >= 0.26 && lum >= 62) return 'fur';
    return 'keep';
  }

  if (species === 'shiba') {
    const eyeWhite = ny >= 0.2 && ny <= 0.46 && nx >= 0.48 && nx <= 0.9 && s < 0.14 && v > 0.9;
    if (eyeWhite) return 'keep';
    const warm = hDeg >= 12 && hDeg <= 54;
    const isCream = (s < 0.29 && v > 0.78) || (s < 0.35 && v > 0.89 && ny >= 0.34);
    if ((warm && isCream) || (s < 0.22 && lum > 155)) return 'accent';
    if (warm && s >= 0.28 && lum >= 64) return 'fur';
    return 'keep';
  }

  if (species === 'fox') {
    const eyeWhite = ny >= 0.22 && ny <= 0.48 && nx >= 0.48 && nx <= 0.9 && s < 0.14 && v > 0.9;
    if (eyeWhite || (lum < 95 && ny >= 0.7)) return 'keep'; // Protect eyes & dark espresso paws
    const warm = hDeg <= 48 || hDeg >= 350;
    const isCream = (s < 0.3 && v > 0.76) || (s < 0.38 && v > 0.88);
    if ((warm && isCream) || (s < 0.24 && lum > 155)) return 'accent';
    if (warm && s >= 0.34 && lum >= 62) return 'fur';
    return 'keep';
  }

  if (species === 'bunny') {
    if (ny >= 0.22 && ny <= 0.5 && nx >= 0.52 && nx <= 0.88 && lum < 120) return 'keep';
    const isPink = (hDeg >= 320 || hDeg <= 18) && s >= 0.16 && s <= 0.62 && v > 0.66;
    if (isPink) {
      if (ny >= 0.36 && ny <= 0.58 && nx >= 0.5 && nx <= 0.88) return 'keep'; // Rosy cheek & nose
      if (nx >= 0.78 && ny >= 0.24 && ny <= 0.68) return 'accent'; // Right inner ear
      return 'fur';
    }
    if (s < 0.24 && lum >= 125) {
      // Smooth organic ellipses for chest/belly, round cottontail & paw tips (zero sharp seams!)
      const dxB = (nx - 0.67) / 0.25;
      const dyB = (ny - 0.79) / 0.21;
      const inBelly = dxB * dxB + dyB * dyB <= 1;
      const dxT = (nx - 0.07) / 0.11;
      const dyT = (ny - 0.73) / 0.15;
      const inTail = dxT * dxT + dyT * dyT <= 1;
      const inPaws = ny >= 0.91 && nx >= 0.26 && nx <= 0.84;
      return inBelly || inPaws || inTail ? 'accent' : 'fur';
    }
    return 'keep';
  }

  if (species === 'duck') {
    if (hDeg < 36 && s > 0.44) return 'keep'; // Natural orange beak & webbed feet
    if ((hDeg >= 330 || hDeg <= 14) && s >= 0.2 && v > 0.72 && ny <= 0.52) return 'keep'; // Rosy cheeks
    if (hDeg >= 35 && hDeg <= 70 && s >= 0.18 && lum >= 95) {
      const dxB = (nx - 0.56) / 0.24;
      const dyB = (ny - 0.69) / 0.19;
      const inBelly =
        dxB * dxB + dyB * dyB <= 1 ||
        (s < 0.42 && v > 0.88 && ny >= 0.52 && nx >= 0.34 && nx <= 0.8);
      return inBelly ? 'accent' : 'fur';
    }
    return 'keep';
  }

  if (species === 'dragon') {
    const eyeWhite = ny >= 0.18 && ny <= 0.42 && nx >= 0.44 && nx <= 0.88 && s < 0.14 && v > 0.9;
    if (eyeWhite) return 'keep';
    if (hDeg >= 78 && hDeg <= 178 && s >= 0.18 && lum >= 52) return 'fur';
    if (hDeg >= 22 && hDeg <= 74 && s >= 0.22 && lum >= 100 && ny >= 0.44) return 'accent';
    return 'keep';
  }

  if (species === 'panda') {
    // Dark markings (ears, eye patches, shoulders, limbs) -> fur; white head & belly -> accent
    if ((hDeg >= 325 || hDeg <= 16) && s >= 0.16 && v > 0.72) return 'keep'; // Rosy cheeks
    if (s < 0.24 && lum >= 140) return 'accent';
    if (s < 0.34 && lum >= 48 && lum < 140) return 'fur';
    return 'keep';
  }

  if (species === 'penguin') {
    if ((hDeg <= 42 || hDeg >= 350) && s > 0.4 && v > 0.48) return 'keep'; // Orange beak & feet
    if (hDeg >= 325 && hDeg <= 358 && s >= 0.16 && v > 0.72) return 'keep'; // Rosy cheeks
    if (ny >= 0.18 && ny <= 0.4 && nx >= 0.42 && nx <= 0.88 && lum < 52) return 'keep';
    if (s < 0.2 && lum >= 145) return 'accent';
    if ((hDeg >= 182 && hDeg <= 262 && s >= 0.12 && lum >= 44) || (s < 0.22 && lum >= 46 && lum < 142)) {
      return 'fur';
    }
    return 'keep';
  }

  return 'keep';
}

function drawHd256PetAccessory(
  ctx: CanvasRenderingContext2D,
  accImg: HTMLImageElement,
  species: PetSpecies,
  outfit: Exclude<PetOutfit, 'none'>,
  anchor: Nb3PetAnchor,
  frameDy: number,
  cell: number
): void {
  const slot = PET_ACC_SLOT[outfit];
  if (slot === undefined) return;
  const sc = cell / 256;
  const srcCell = accImg.naturalHeight > 0 ? accImg.naturalHeight : 256;

  let sz = 0;
  let ax = 0;
  let ay = 0;
  switch (outfit) {
    case 'wings': {
      const liftRatio = species === 'cat' || species === 'shiba' ? 0.88 : 0.76;
      sz = Math.round(cell * anchor.backScale * 1.72);
      ax = Math.round(anchor.backX * sc - sz * 0.56);
      ay = Math.round((anchor.backY + frameDy) * sc - sz * liftRatio);
      break;
    }
    case 'scarf':
      sz = Math.round(cell * anchor.neckScale * 1.05);
      ax = Math.round(anchor.neckX * sc - sz * 0.5 - 4 * sc);
      ay = Math.round((anchor.neckY + frameDy) * sc - sz * 0.44);
      break;
    case 'bowtie':
      sz = Math.round(cell * anchor.neckScale * 0.72);
      ax = Math.round(anchor.neckX * sc - sz * 0.5 + 8 * sc);
      ay = Math.round((anchor.neckY + frameDy) * sc - sz * 0.42);
      break;
    case 'crown':
      sz = Math.round(cell * anchor.headScale * 0.82);
      ax = Math.round(anchor.headCx * sc - sz * 0.5);
      ay = Math.round((anchor.headTopY + frameDy) * sc - sz * 0.48);
      break;
    case 'hat':
      sz = Math.round(cell * anchor.headScale * 1.24);
      ax = Math.round(anchor.headCx * sc - sz * 0.5 - 4 * sc);
      ay = Math.round((anchor.headTopY + frameDy) * sc - sz * 0.48);
      break;
    case 'tophat':
      sz = Math.round(cell * anchor.headScale * 1.04);
      ax = Math.round(anchor.headCx * sc - sz * 0.5);
      ay = Math.round((anchor.headTopY + frameDy) * sc - sz * 0.5);
      break;
    case 'shades':
      sz = Math.round(cell * anchor.headScale * 0.96);
      ax = Math.round(anchor.eyeX * sc - sz * 0.5 - 4 * sc);
      ay = Math.round((anchor.eyeY + frameDy) * sc - sz * 0.48);
      break;
    case 'backpack':
      sz = Math.round(cell * anchor.backScale * 0.92);
      ax = Math.round(anchor.backX * sc - sz * 0.5 - 4 * sc);
      ay = Math.round((anchor.backY + frameDy) * sc - sz * 0.52);
      break;
  }

  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(accImg, slot * srcCell, 0, srcCell, srcCell, ax, ay, sz, sz);
}

export function getCustomizedNb3PetCanvas(
  baseImg: HTMLImageElement,
  config: PetConfig,
  options?: { bespokeOutfitBaked?: boolean }
): HTMLCanvasElement | null {
  if (
    typeof document === 'undefined' ||
    !config ||
    typeof config !== 'object' ||
    !baseImg.complete ||
    baseImg.naturalWidth <= 0 ||
    baseImg.naturalHeight <= 0
  ) {
    return null;
  }
  const validOutfit: Exclude<PetOutfit, 'none'> | null = hasCustomPetOutfit(config.outfit)
    ? config.outfit
    : null;
  const bespokeBaked = Boolean(options?.bespokeOutfitBaked && validOutfit !== null);
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  const furChanged = meta
    ? isValidHex6(config.furColor) && !sameHex(config.furColor, meta.defaultFur)
    : false;
  const accentChanged = meta
    ? isValidHex6(config.accentColor) && !sameHex(config.accentColor, meta.defaultAccent)
    : false;

  if (bespokeBaked) {
    // Bespoke per-outfit walk sheet already has the outfit baked in! If colors are native, render pristine WebP directly.
    if (!furChanged && !accentChanged) return null;
  } else if (validOutfit === null && !furChanged && !accentChanged) {
    return null;
  }

  const anchor = PET_NB3_ANCHORS[config.species] ?? PET_NB3_ANCHORS.cat;
  const accSheet = !bespokeBaked && validOutfit !== null ? ensurePetAccSheet() : null;
  const accReady = Boolean(accSheet?.ready);
  if (!furChanged && !accentChanged && (!accReady || !accSheet)) {
    return null;
  }

  const key = [
    bespokeBaked ? 'pet_hd256_bespoke_v1' : 'pet_hd256_v1',
    config.species,
    validOutfit ?? 'none',
    furChanged ? normalizeHex(config.furColor) : '',
    accentChanged ? normalizeHex(config.accentColor) : '',
    accReady ? '1' : '0',
    baseImg.src,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) {
    customSheetCache.delete(key);
    customSheetCache.set(key, hit);
    return hit;
  }

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = h > 0 ? h : 256;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) {
    recolorCanvas.width = 0;
    recolorCanvas.height = 0;
    return null;
  }
  const frameBounds: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
  try {
    rctx.imageSmoothingEnabled = false;
    rctx.drawImage(baseImg, 0, 0);

    // Measure per-frame bounding boxes for both anatomical recoloring AND vertical hop-bob accessory tracking!
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;

  for (let f = 0; f < nFrames; f++) {
    const fx0 = f * cell;
    let x0 = cell;
    let x1 = -1;
    let y0 = h;
    let y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < cell; x++) {
        if (data[(y * w + fx0 + x) * 4 + 3] >= 128) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    frameBounds.push({ x0, x1, y0, y1 });
  }

  if (furChanged || accentChanged) {
    const furRefLum = config.species === 'panda' ? 72 : config.species === 'penguin' ? 96 : 156;
    const accentRefLum = config.species === 'duck' || config.species === 'dragon' ? 178 : 198;

    for (let f = 0; f < nFrames; f++) {
      const { x0, x1, y0, y1 } = frameBounds[f];
      if (x1 < x0 || y1 < y0) continue;
      const fx0 = f * cell;
      const bw = Math.max(1, x1 - x0);
      const bh = Math.max(1, y1 - y0);
      const bakedOutfit: PetOutfit = bespokeBaked && validOutfit ? validOutfit : 'none';
      const refBodyH =
        bakedOutfit !== 'none'
          ? Math.max(1, Math.min(bh, Math.round((PET_HD256_NATIVE_BODY_H[config.species] * cell) / 256)))
          : bh;
      const bodyY0 = bakedOutfit !== 'none' ? y1 - refBodyH : y0;
      const eyeSpecRad = Math.max(2, Math.round((7 * cell) / 256));

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          if (data[idx + 3] < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          const [ph, ps, pv] = rgbToHsv(r, g, b);

          let role = classifyHd256PetPixel(
            config.species,
            x,
            y,
            lum,
            ph * 360,
            ps,
            pv,
            x0,
            x1,
            y0,
            y1,
            bakedOutfit,
            cell
          );

          // Protect crisp white bunny eye catchlight speculars enclosed by dark eye pixels
          if (role === 'fur' && config.species === 'bunny' && ps < 0.12 && pv > 0.94) {
            const nx = (x - x0) / bw;
            const ny = (y - bodyY0) / refBodyH;
            if (ny >= 0.18 && ny <= 0.38 && nx >= 0.56 && nx <= 0.86) {
              const isDarkEyeAt = (px: number, py: number) => {
                if (px < x0 || px > x1 || py < y0 || py > y1) return false;
                const nIdx = (py * w + (fx0 + px)) * 4;
                if (data[nIdx + 3] < 128) return false;
                return rgbLum(data[nIdx], data[nIdx + 1], data[nIdx + 2]) < 95;
              };
              let hasN = false;
              let hasS = false;
              let hasW = false;
              let hasE = false;
              for (let d = 1; d <= eyeSpecRad; d++) {
                if (!hasN && isDarkEyeAt(x, y - d)) hasN = true;
                if (!hasS && isDarkEyeAt(x, y + d)) hasS = true;
                if (!hasW && isDarkEyeAt(x - d, y)) hasW = true;
                if (!hasE && isDarkEyeAt(x + d, y)) hasE = true;
              }
              if ((hasN && hasS) || (hasW && hasE)) {
                role = 'keep';
              }
            }
          } else if (
            role === 'accent' &&
            ((config.species === 'penguin' && ps < 0.14 && pv > 0.86) ||
              (config.species === 'panda' && ps < 0.12 && pv > 0.86))
          ) {
            // Protect white eye catchlight speculars enclosed by dark eye pixels while letting the white face mask recolor cleanly
            const nx = (x - x0) / bw;
            const ny = (y - bodyY0) / refBodyH;
            const minNx = config.species === 'panda' ? 0.44 : 0.42;
            if (ny >= 0.18 && ny <= 0.4 && nx >= minNx && nx <= 0.88) {
              const darkThresh = config.species === 'panda' ? 58 : 52;
              const specRad = Math.max(2, Math.round((6 * cell) / 256));
              const isDarkEyeAt = (px: number, py: number) => {
                if (px < x0 || px > x1 || py < y0 || py > y1) return false;
                const nIdx = (py * w + (fx0 + px)) * 4;
                if (data[nIdx + 3] < 128) return false;
                return rgbLum(data[nIdx], data[nIdx + 1], data[nIdx + 2]) < darkThresh;
              };
              let hasN = false;
              let hasS = false;
              let hasW = false;
              let hasE = false;
              for (let d = 1; d <= specRad; d++) {
                if (!hasN && isDarkEyeAt(x, y - d)) hasN = true;
                if (!hasS && isDarkEyeAt(x, y + d)) hasS = true;
                if (!hasW && isDarkEyeAt(x - d, y)) hasW = true;
                if (!hasE && isDarkEyeAt(x + d, y)) hasE = true;
              }
              const enclosedSides =
                (hasN ? 1 : 0) + (hasS ? 1 : 0) + (hasW ? 1 : 0) + (hasE ? 1 : 0);
              if (enclosedSides >= 3) {
                role = 'keep';
              }
            }
          }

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
  } catch {
    recolorCanvas.width = 0;
    recolorCanvas.height = 0;
    return null;
  }

  // Layer 2: Composite fallback HD-256 pet accessory ONLY for species not yet migrated to bespoke per-outfit sheets
  if (!bespokeBaked && validOutfit !== null && accReady && accSheet) {
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d');
    if (!octx) {
      out.width = 0;
      out.height = 0;
      putCache(key, recolorCanvas);
      return recolorCanvas;
    }

    const baseTopY = frameBounds[0]?.y0 ?? anchor.headTopY;
    try {
      for (let f = 0; f < nFrames; f++) {
        const fx = f * cell;
        const curTopY = frameBounds[f]?.y0 ?? baseTopY;
        // Track natural hop/bounce vertical shift per frame (scaled back to 256-space)
        const frameDy = Math.max(-28, Math.min(18, Math.round(((curTopY - baseTopY) * 256) / cell)));

        octx.save();
        try {
          octx.beginPath();
          octx.rect(fx, 0, cell, cell);
          octx.clip();
          octx.translate(fx, 0);

          if (validOutfit === 'wings') {
            drawHd256PetAccessory(octx, accSheet.img, config.species, 'wings', anchor, frameDy, cell);
            octx.imageSmoothingEnabled = false;
            octx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);
          } else {
            octx.imageSmoothingEnabled = false;
            octx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);
            drawHd256PetAccessory(octx, accSheet.img, config.species, validOutfit, anchor, frameDy, cell);
          }
        } finally {
          octx.restore();
        }
      }
    } catch {
      out.width = 0;
      out.height = 0;
      recolorCanvas.width = 0;
      recolorCanvas.height = 0;
      return null;
    }

    recolorCanvas.width = 0;
    recolorCanvas.height = 0;

    putCache(key, out);
    return out;
  }

  putCache(key, recolorCanvas);
  return recolorCanvas;
}
