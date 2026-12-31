import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import {
  DEFAULT_CHARACTER_NAMES,
  HAIR_FUR_PALETTE,
  MAX_CHARACTER_NICKNAME_LEN,
  OUTFIT_OPTIONS,
  PET_OUTFIT_OPTIONS,
  PET_SPECIES_OPTIONS,
  SKIN_MUZZLE_PALETTE,
  SPECIES_OPTIONS,
  applySpeciesSwitch,
  getSpeciesOutfitMeta,
  isSpeciesNicknameLocked,
  resolveSpeciesNickname,
  sanitizeCharacterConfig,
  updateSpeciesNickname,
  type CharacterConfig,
  type CharacterSpecies,
  type OutfitStyle,
  type PetConfig,
  type PetOutfit,
  type PetSpecies,
} from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import {
  SPECIES_NB3_ANCHORS,
  resolvePlayerNb3SpriteId,
} from '../lib/nb3Customization';
import {
  NB3_SPRITE_MANIFEST,
  drawNb3Sprite,
  isNb3SpriteReady,
  preloadNb3Sprites,
  preloadPetWardrobeNb3,
  preloadPlayerOutfit,
  resolvePetNb3SpriteId,
} from '../lib/nb3SpriteEngine';
import { SPECIES_PROFILES } from '../lib/hiResCharacterSprites';
import { CharacterPreviewCanvas, PetPreviewCanvas } from './SpritePreviewCanvas';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
import { useApp } from '../context/AppContext';

interface CharacterStudioModalProps {
  open: boolean;
  initialTab?: 'character' | 'pet';
  character: CharacterConfig;
  pet: PetConfig;
  zoneLabel?: string;
  onChangeCharacter: (next: CharacterConfig) => void;
  onChangePet: (next: PetConfig) => void;
  onClose: () => void;
}

type AvatarBackdropId = 'meadow' | 'sakura' | 'cyber' | 'transparent';

interface AvatarBackdropOption {
  id: AvatarBackdropId;
  label: string;
  icon: PixelUiIconName;
  swatch: string;
}

const AVATAR_BACKDROP_OPTIONS: readonly AvatarBackdropOption[] = [
  { id: 'meadow', label: '像素草地', icon: 'sun', swatch: '#4ade80' },
  { id: 'sakura', label: '樱花夜色', icon: 'spring', swatch: '#f472b6' },
  { id: 'cyber', label: '赛博霓虹', icon: 'sparkle', swatch: '#22d3ee' },
  { id: 'transparent', label: '透明星穹', icon: 'star', swatch: '#a78bfa' },
];

const BLIND_BOX_OUTFITS: readonly OutfitStyle[] = [
  'hoodie',
  'overalls',
  'cloak',
  'plaid',
  'sweater',
  'cyber',
  'none',
];

const WARDROBE_SLOTS_STORAGE_KEY = 'dongdong_character_wardrobe_slots_v1';
const WARDROBE_SLOT_COUNT = 3;

interface SavedWardrobeSlot {
  savedAt: number;
  speciesLabel: string;
  displayName: string;
  outfitName: string;
  config: CharacterConfig;
}

function isValidOutfitStyle(v: unknown): v is OutfitStyle {
  return typeof v === 'string' && BLIND_BOX_OUTFITS.includes(v as OutfitStyle);
}

function sanitizeWardrobeConfig(
  rawCfg: Partial<CharacterConfig>,
  sp: CharacterSpecies,
  outfitStyle: OutfitStyle,
  migratedFromHuman: boolean
): CharacterConfig {
  const native = SPECIES_NB3_ANCHORS[sp];
  const rawNickname = typeof rawCfg.nickname === 'string' ? rawCfg.nickname.trim() : '';
  const effectiveNickname =
    migratedFromHuman && (!rawNickname || rawNickname === DEFAULT_CHARACTER_NAMES.human)
      ? DEFAULT_CHARACTER_NAMES[sp]
      : rawNickname.slice(0, MAX_CHARACTER_NICKNAME_LEN);
  const rawMap =
    rawCfg.speciesNicknames &&
    typeof rawCfg.speciesNicknames === 'object' &&
    !Array.isArray(rawCfg.speciesNicknames)
      ? { ...rawCfg.speciesNicknames }
      : undefined;
  if (rawMap && !isSpeciesNicknameLocked(sp) && effectiveNickname) {
    if (effectiveNickname === DEFAULT_CHARACTER_NAMES[sp]) {
      delete rawMap[sp];
    } else {
      rawMap[sp] = effectiveNickname;
    }
  }
  const sanitized = sanitizeCharacterConfig({
    ...rawCfg,
    species: sp,
    outfitStyle,
    nickname: effectiveNickname,
    speciesNicknames: rawMap,
  });
  return {
    ...sanitized,
    mode: 'procedural',
    species: sp,
    hairStyle: 'short',
    hairColor: native.nativeHair,
    skinColor: native.nativeSkin,
    outfitStyle,
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
    customSpriteDataUrl: null,
  };
}

function loadWardrobeSlots(): (SavedWardrobeSlot | null)[] {
  const empty: (SavedWardrobeSlot | null)[] = Array.from({ length: WARDROBE_SLOT_COUNT }, () => null);
  try {
    const raw = window.localStorage.getItem(WARDROBE_SLOTS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;
    return empty.map((_, idx) => {
      const entry = parsed[idx];
      if (!entry || typeof entry !== 'object' || !entry.config || typeof entry.config !== 'object') {
        return null;
      }
      const cfg = entry.config as Partial<CharacterConfig>;
      if (
        typeof cfg.species !== 'string' ||
        !Object.prototype.hasOwnProperty.call(SPECIES_NB3_ANCHORS, cfg.species) ||
        !isValidOutfitStyle(cfg.outfitStyle)
      ) {
        return null;
      }
      const migratedFromHuman = cfg.species === 'human';
      const sp: CharacterSpecies = migratedFromHuman ? 'fox' : (cfg.species as CharacterSpecies);
      const spMeta = SPECIES_OPTIONS.find((s) => s.id === sp);
      const speciesLabel =
        !migratedFromHuman && typeof entry.speciesLabel === 'string' && entry.speciesLabel.trim()
          ? entry.speciesLabel
          : (spMeta?.label ?? DEFAULT_CHARACTER_NAMES[sp]).replace('(福瑞)', '');
      const outfitStyle = cfg.outfitStyle;
      const outfitName =
        !migratedFromHuman && typeof entry.outfitName === 'string' && entry.outfitName.trim()
          ? entry.outfitName
          : getSpeciesOutfitMeta(sp, outfitStyle).name;
      const normalizedConfig = sanitizeWardrobeConfig(cfg, sp, outfitStyle, migratedFromHuman);
      const displayName =
        isSpeciesNicknameLocked(sp)
          ? resolveSpeciesNickname(sp, normalizedConfig.speciesNicknames)
          : !migratedFromHuman && typeof entry.displayName === 'string' && entry.displayName.trim()
            ? entry.displayName.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN)
            : normalizedConfig.nickname.trim() || DEFAULT_CHARACTER_NAMES[sp];
      return {
        savedAt: typeof entry.savedAt === 'number' ? entry.savedAt : Date.now(),
        speciesLabel,
        displayName,
        outfitName,
        config: normalizedConfig,
      };
    });
  } catch {
    return empty;
  }
}

function saveWardrobeSlots(slots: (SavedWardrobeSlot | null)[]): boolean {
  try {
    window.localStorage.setItem(WARDROBE_SLOTS_STORAGE_KEY, JSON.stringify(slots));
    return true;
  } catch {
    return false;
  }
}

const OUTFIT_STYLE_ICON: Readonly<Record<OutfitStyle, PixelUiIconName>> = {
  none: 'sun',
  hoodie: 'dressup',
  overalls: 'decor',
  cloak: 'wand',
  plaid: 'autumn',
  sweater: 'book',
  cyber: 'sparkle',
};

const SPECIES_UI_ICON: Readonly<Record<CharacterSpecies, PixelUiIconName>> = {
  human: 'dressup',
  dongdong: 'crown',
  fox: 'autumn',
  cat: 'heart',
  bunny: 'spring',
  wolf: 'winter',
  bear: 'honey',
  panda: 'summer',
  dragon: 'star',
  deer: 'spring',
  snowleopard: 'winter',
  dragonwolf: 'sparkle',
  tiger: 'firework',
  owl: 'book',
  corgi: 'sun',
  panther: 'sword',
  shiba: 'paw',
  raccoon: 'compass',
  otter: 'rain',
  ramian: 'star',
  rf_cui: 'wand',
  lingxun: 'sparkle',
  cuicuisha: 'shield',
  xiaoyu: 'star',
  mingsu: 'compass',
};

const PET_SPECIES_ICON: Readonly<Record<PetSpecies, PixelUiIconName>> = {
  cat: 'pet',
  shiba: 'paw',
  bunny: 'heart',
  fox: 'autumn',
  duck: 'sun',
  dragon: 'star',
  panda: 'spring',
  penguin: 'winter',
};

const PET_OUTFIT_ICON: Readonly<Record<PetOutfit, PixelUiIconName>> = {
  none: 'paw',
  scarf: 'autumn',
  bowtie: 'bow',
  crown: 'crown',
  hat: 'wand',
  shades: 'star',
  backpack: 'compass',
  tophat: 'trophy',
  wings: 'sparkle',
};

const PET_OUTFIT_DISPLAY_LABEL: Partial<Record<PetOutfit, string>> = {
  hat: '魔法尖尖帽',
};

const PET_FUR_COLOR_NAMES: Readonly<Record<string, string>> = {
  '#3b2214': '焦糖深棕',
  '#1e293b': '墨夜玄黑',
  '#b45309': '琥珀栗棕',
  '#ea580c': '赤狐暖橘',
  '#f59e0b': '蜂蜜金黄',
  '#f8fafc': '霜雪纯白',
  '#94a3b8': '云雾银灰',
  '#ec4899': '樱桃粉红',
  '#8b5cf6': '星云薰紫',
  '#0ea5e9': '晴空蔚蓝',
  '#10b981': '青苔薄荷',
  '#be123c': '玫瑰绯红',
};

const PET_ACCENT_COLOR_NAMES: Readonly<Record<string, string>> = {
  '#fed7aa': '奶油暖杏',
  '#fde68a': '香草浅黄',
  '#f5c7a9': '柔桃浅褐',
  '#d69e7a': '奶茶浅棕',
  '#fff7ed': '乳霜米白',
  '#f1f5f9': '绒雪亮白',
  '#fef08a': '柠檬鹅黄',
  '#fbcfe8': '樱花柔粉',
};

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  coreColor: string,
  armColor: string,
  size: 1 | 2 = 1
) {
  ctx.fillStyle = armColor;
  ctx.fillRect(cx - size, cy, size * 2 + 1, 1);
  ctx.fillRect(cx, cy - size, 1, size * 2 + 1);
  ctx.fillStyle = coreColor;
  ctx.fillRect(cx, cy, 1, 1);
}

function drawAvatarBackdrop64(ctx: CanvasRenderingContext2D, backdrop: AvatarBackdropId) {
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (backdrop === 'meadow') {
    // Golden-hour pixel sky bands
    fill(0, 0, 64, 11, '#60a5fa');
    fill(0, 11, 64, 10, '#93c5fd');
    fill(0, 21, 64, 10, '#bae6fd');
    fill(0, 31, 64, 8, '#fef3c7');
    fill(0, 39, 64, 6, '#fde68a');

    // Warm pixel sun
    fill(48, 8, 7, 7, '#fde047');
    fill(49, 7, 5, 9, '#fde047');
    fill(47, 9, 9, 5, '#fde047');
    fill(49, 9, 5, 5, '#fef9c3');

    // Fluffy pixel clouds
    fill(8, 10, 12, 4, '#ffffff');
    fill(10, 8, 7, 2, '#ffffff');
    fill(9, 13, 10, 1, '#e0f2fe');
    fill(38, 19, 10, 3, '#ffffff');
    fill(40, 17, 5, 2, '#ffffff');
    fill(39, 21, 8, 1, '#e0f2fe');

    // Distant rolling hills
    fill(0, 37, 26, 8, '#86efac');
    fill(4, 35, 16, 3, '#86efac');
    fill(34, 36, 30, 9, '#4ade80');
    fill(40, 34, 18, 3, '#4ade80');

    // Lush foreground meadow
    fill(0, 44, 64, 20, '#22c55e');
    fill(0, 44, 64, 2, '#4ade80');
    fill(0, 56, 64, 8, '#16a34a');

    // Grass tufts & golden wheat stalks
    const tufts = [6, 13, 21, 35, 46, 54];
    for (const tx of tufts) {
      fill(tx, 47, 1, 2, '#15803d');
      fill(tx + 2, 48, 1, 2, '#4ade80');
    }
    const wheatX = [5, 8, 11, 52, 55, 58];
    for (const wx of wheatX) {
      fill(wx, 42, 1, 9, '#a16207');
      fill(wx - 1, 40, 2, 4, '#eab308');
      fill(wx, 39, 1, 3, '#facc15');
    }

    // Tiny pixel wildflowers
    fill(15, 53, 2, 2, '#f472b6');
    fill(16, 53, 1, 1, '#fef08a');
    fill(49, 55, 2, 2, '#ffffff');
    fill(49, 55, 1, 1, '#facc15');
    fill(9, 58, 2, 2, '#fde047');
    return;
  }

  if (backdrop === 'sakura') {
    // Twilight indigo-to-plum sky bands
    fill(0, 0, 64, 12, '#13102b');
    fill(0, 12, 64, 12, '#1e1642');
    fill(0, 24, 64, 11, '#311c52');
    fill(0, 35, 64, 10, '#4c225c');

    // Pixel crescent moon
    fill(48, 8, 7, 7, '#fef08a');
    fill(49, 7, 5, 9, '#fef08a');
    fill(47, 9, 9, 5, '#fef08a');
    fill(51, 8, 5, 6, '#13102b');
    fill(52, 7, 4, 5, '#13102b');

    // Twinkling night stars
    drawPixelStar(ctx, 29, 9, '#ffffff', '#fef08a', 1);
    drawPixelStar(ctx, 41, 16, '#ffffff', '#f9a8d4', 1);
    drawPixelStar(ctx, 18, 22, '#ffffff', '#c4b5fd', 1);
    fill(36, 7, 1, 1, '#fef9c3');
    fill(24, 15, 1, 1, '#f9a8d4');

    // Cherry blossom boughs in top corners
    fill(3, 5, 14, 2, '#3b1d2a');
    fill(14, 7, 8, 2, '#3b1d2a');
    fill(4, 3, 12, 6, '#f472b6');
    fill(7, 4, 11, 5, '#f9a8d4');
    fill(15, 6, 9, 5, '#f472b6');
    fill(17, 7, 6, 3, '#fbcfe8');
    fill(9, 5, 3, 2, '#fff1f2');
    fill(19, 8, 2, 1, '#fff1f2');

    fill(52, 17, 9, 2, '#3b1d2a');
    fill(50, 15, 11, 5, '#f472b6');
    fill(52, 16, 7, 3, '#fbcfe8');

    // Drifting petals
    const petals: [number, number, string][] = [
      [11, 20, '#fbcfe8'],
      [22, 27, '#f9a8d4'],
      [44, 25, '#fbcfe8'],
      [53, 32, '#f472b6'],
      [8, 35, '#f9a8d4'],
      [47, 41, '#fbcfe8'],
    ];
    for (const [px, py, col] of petals) {
      fill(px, py, 2, 1, col);
    }

    // Moonlit ground with fallen petals
    fill(0, 45, 64, 19, '#27173d');
    fill(0, 45, 64, 2, '#5b2a6e');
    fill(0, 56, 64, 8, '#1a0f2e');
    fill(10, 50, 2, 1, '#f9a8d4');
    fill(50, 52, 2, 1, '#fbcfe8');
    fill(16, 58, 2, 1, '#f472b6');
    fill(44, 59, 2, 1, '#f9a8d4');
    return;
  }

  if (backdrop === 'cyber') {
    // Deep synthwave sky
    fill(0, 0, 64, 14, '#070918');
    fill(0, 14, 64, 12, '#0f102c');
    fill(0, 26, 64, 10, '#1a1140');
    fill(0, 36, 64, 9, '#2d124d');

    // Retro sliced vaporwave sun
    fill(22, 14, 20, 4, '#fb923c');
    fill(20, 19, 24, 4, '#f43f5e');
    fill(20, 24, 24, 4, '#ec4899');
    fill(22, 29, 20, 3, '#c026d3');
    // Scanline slices
    fill(20, 22, 24, 1, '#1a1140');
    fill(20, 27, 24, 1, '#1a1140');
    fill(22, 31, 20, 1, '#2d124d');

    // Pixel skyline silhouette
    fill(3, 25, 9, 20, '#0b0e24');
    fill(12, 31, 7, 14, '#0f1330');
    fill(46, 28, 7, 17, '#0f1330');
    fill(53, 22, 8, 23, '#0b0e24');

    // Lit neon pixel windows
    fill(5, 28, 2, 1, '#00f5ff');
    fill(8, 31, 2, 1, '#f472b6');
    fill(5, 35, 2, 1, '#fde047');
    fill(14, 34, 2, 1, '#00f5ff');
    fill(48, 31, 2, 1, '#f472b6');
    fill(55, 25, 2, 1, '#00f5ff');
    fill(58, 29, 2, 1, '#fde047');
    fill(55, 34, 2, 1, '#f472b6');

    // Perspective neon grid floor
    fill(0, 45, 64, 19, '#090b1c');
    fill(0, 45, 64, 1, '#00f5ff');
    fill(0, 49, 64, 1, '#c026d3');
    fill(0, 54, 64, 1, '#0891b2');
    fill(0, 60, 64, 1, '#db2777');
    // Stepped perspective rails
    for (let y = 46; y < 64; y++) {
      const spread = Math.floor((y - 45) * 0.9);
      fill(Math.max(0, 20 - spread), y, 1, 1, '#22d3ee');
      fill(Math.min(63, 44 + spread), y, 1, 1, '#22d3ee');
      fill(32, y, 1, 1, '#a21caf');
    }
    return;
  }

  // transparent: Pure alpha background + delicate celestial starlight & subtle pedestal
  ctx.clearRect(0, 0, 64, 64);
  fill(14, 53, 36, 4, 'rgba(99, 102, 241, 0.22)');
  fill(18, 54, 28, 2, 'rgba(253, 224, 71, 0.26)');
  drawPixelStar(ctx, 10, 12, '#ffffff', '#fde047', 2);
  drawPixelStar(ctx, 53, 14, '#ffffff', '#7dd3fc', 2);
  drawPixelStar(ctx, 12, 34, '#ffffff', '#e879f9', 1);
  drawPixelStar(ctx, 54, 36, '#ffffff', '#fde047', 1);
  fill(18, 8, 1, 1, '#c4b5fd');
  fill(46, 9, 1, 1, '#fef08a');
  fill(8, 24, 1, 1, '#7dd3fc');
  fill(56, 25, 1, 1, '#f9a8d4');
}

function drawAvatarBorder64(ctx: CanvasRenderingContext2D, backdrop: AvatarBackdropId) {
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (backdrop === 'transparent') {
    // Minimalist celestial gold/violet pixel corner brackets (keeps edges airy & transparent)
    // Top-left
    fill(2, 2, 7, 1, '#fde047');
    fill(2, 2, 1, 7, '#fde047');
    fill(3, 3, 2, 2, '#c4b5fd');
    // Top-right
    fill(55, 2, 7, 1, '#fde047');
    fill(61, 2, 1, 7, '#fde047');
    fill(59, 3, 2, 2, '#7dd3fc');
    // Bottom-left
    fill(2, 61, 7, 1, '#fde047');
    fill(2, 55, 1, 7, '#fde047');
    fill(3, 59, 2, 2, '#7dd3fc');
    // Bottom-right
    fill(55, 61, 7, 1, '#fde047');
    fill(61, 55, 1, 7, '#fde047');
    fill(59, 59, 2, 2, '#c4b5fd');
    return;
  }

  let outer = '#3d2210';
  let midHi = '#fde68a';
  let midLo = '#b8864b';
  let inner = '#593318';
  let rivet = '#fef08a';

  if (backdrop === 'sakura') {
    outer = '#2e1036';
    midHi = '#fbcfe8';
    midLo = '#db2777';
    inner = '#4c1d59';
    rivet = '#fde68a';
  } else if (backdrop === 'cyber') {
    outer = '#050714';
    midHi = '#00f5ff';
    midLo = '#ff2a85';
    inner = '#1e1b4b';
    rivet = '#fde047';
  }

  // Crisp 3px pixel frame
  fill(0, 0, 64, 1, outer);
  fill(0, 63, 64, 1, outer);
  fill(0, 0, 1, 64, outer);
  fill(63, 0, 1, 64, outer);

  fill(1, 1, 62, 1, midHi);
  fill(1, 1, 1, 62, midHi);
  fill(1, 62, 62, 1, midLo);
  fill(62, 1, 1, 62, midLo);

  fill(2, 2, 60, 1, inner);
  fill(2, 61, 60, 1, inner);
  fill(2, 2, 1, 60, inner);
  fill(61, 2, 1, 60, inner);

  // Corner pixel rivets
  fill(1, 1, 2, 2, rivet);
  fill(61, 1, 2, 2, rivet);
  fill(1, 61, 2, 2, rivet);
  fill(61, 61, 2, 2, rivet);
}

function renderPixelAvatar256(
  canvas: HTMLCanvasElement,
  character: CharacterConfig,
  pet: PetConfig,
  backdrop: AvatarBackdropId,
  includePet: boolean
): boolean {
  if (canvas.width !== 256 || canvas.height !== 256) {
    canvas.width = 256;
    canvas.height = 256;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 256, 256);

  ctx.save();
  try {
    ctx.scale(4, 4);
    ctx.imageSmoothingEnabled = false;

    drawAvatarBackdrop64(ctx, backdrop);

    const charX = includePet ? 22 : 32;
    const charY = 55;
    const playerOutfitNb3Id = resolvePlayerNb3SpriteId(character);
    const playerBaseNb3Id =
      character.species === 'ramian' ? 'town_ramian_bluepanda' : `player_${character.species}`;
    const charShadowHalfW =
      character.species === 'bear' || character.species === 'panda'
        ? 12
        : character.species === 'wolf'
          ? 11
          : character.species === 'bunny' || character.species === 'deer'
            ? 9
            : 10;

    const drewStaticChar =
      character.mode !== 'imageSprite' &&
      (drawNb3Sprite(ctx, playerOutfitNb3Id, charX, charY, {
        facing: 'right',
        moving: false,
        scale: 1.0,
        drawShadow: true,
        shadowHalfW: charShadowHalfW,
        deterministicStatic: true,
        characterConfig: character,
      }) ||
        (playerOutfitNb3Id !== playerBaseNb3Id &&
          drawNb3Sprite(ctx, playerBaseNb3Id, charX, charY, {
            facing: 'right',
            moving: false,
            scale: 1.0,
            drawShadow: true,
            shadowHalfW: charShadowHalfW,
            deterministicStatic: true,
            characterConfig: character,
          })));

    if (!drewStaticChar) {
      drawWorldCharacter(ctx, charX, charY, character, 'right', false, 0, false);
    }

    if (includePet) {
      const petX = 44;
      const petY = 56;
      const petSpriteId = resolvePetNb3SpriteId(pet);
      const petFallbackId = `pet_${pet.species}`;
      const petShadowHalfW = pet.species === 'penguin' ? 8 : pet.species === 'panda' ? 12 : 11;
      const drewStaticPet =
        drawNb3Sprite(ctx, petSpriteId, petX, petY, {
          facing: 'left',
          moving: false,
          scale: 1.0,
          drawShadow: true,
          shadowHalfW: petShadowHalfW,
          deterministicStatic: true,
          petConfig: pet,
        }) ||
        (petSpriteId !== petFallbackId &&
          drawNb3Sprite(ctx, petFallbackId, petX, petY, {
            facing: 'left',
            moving: false,
            scale: 1.0,
            drawShadow: true,
            shadowHalfW: petShadowHalfW,
            deterministicStatic: true,
            petConfig: pet,
          }));

      if (!drewStaticPet) {
        drawWorldPet(ctx, petX, petY, pet, 'left', 'happy', 0);
      }
    }

    drawAvatarBorder64(ctx, backdrop);
    return true;
  } finally {
    ctx.restore();
  }
}

export function CharacterStudioModal({
  open,
  initialTab = 'character',
  character,
  pet,
  zoneLabel,
  onChangeCharacter,
  onChangePet,
  onClose,
}: CharacterStudioModalProps) {
  const { notify } = useApp();
  const [tab, setTab] = useState<'character' | 'pet'>(initialTab);
  const [avatarBackdrop, setAvatarBackdrop] = useState<AvatarBackdropId>('meadow');
  const [includePetInAvatar, setIncludePetInAvatar] = useState(false);
  const [avatarExportExpanded, setAvatarExportExpanded] = useState(false);
  const [exportJustDone, setExportJustDone] = useState(false);
  const [lastInspirationNote, setLastInspirationNote] = useState<string | null>(null);
  const [wardrobeSlots, setWardrobeSlots] = useState<(SavedWardrobeSlot | null)[]>(() =>
    loadWardrobeSlots()
  );
  const [lastLoadedSlot, setLastLoadedSlot] = useState<number | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const emptyWardrobeSaveBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const backdropDownRef = useRef<boolean>(false);
  const avatarThumbRef = useRef<HTMLCanvasElement | null>(null);
  const exportResetTimerRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);

  // Sync active tab only on closed -> open transition so changing species never kicks back to 'pet'
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
        exportResetTimerRef.current = null;
      }
      setExportJustDone(false);
    } else if (!wasOpenRef.current) {
      backdropDownRef.current = false;
      setTab(initialTab);
      setWardrobeSlots(loadWardrobeSlots());
    }
    wasOpenRef.current = open;
  }, [open, initialTab]);

  // Reload saved wardrobe slots and reset transient UI state on save-slot switches
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
        exportResetTimerRef.current = null;
      }
      setExportJustDone(false);
      setWardrobeSlots(loadWardrobeSlots());
      setLastLoadedSlot(null);
      setLastInspirationNote(null);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

  const normalizeCharacterNickname = useCallback(() => {
    if (isSpeciesNicknameLocked(character.species)) return;
    const trimmed = character.nickname.trim();
    const normalized = trimmed || DEFAULT_CHARACTER_NAMES[character.species];
    if (normalized !== character.nickname) {
      onChangeCharacter(updateSpeciesNickname(character, normalized));
    }
  }, [character, onChangeCharacter]);

  const normalizePetName = useCallback(() => {
    const trimmed = pet.name.trim();
    const fallbackMeta =
      PET_SPECIES_OPTIONS.find((p) => p.id === pet.species) ?? PET_SPECIES_OPTIONS[0];
    const normalized = trimmed || fallbackMeta.defaultName;
    if (normalized !== pet.name) {
      onChangePet({ ...pet, name: normalized });
    }
  }, [onChangePet, pet]);

  const handleCloseModal = useCallback(() => {
    normalizeCharacterNickname();
    normalizePetName();
    onClose();
  }, [normalizeCharacterNickname, normalizePetName, onClose]);

  // Fullscreen-first Escape key dismissal (blurs focused inputs inside modal first so typing is never interrupted)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== 'Escape') return;
      if (e.repeat) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        modalRef.current?.contains(active) &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        e.preventDefault();
        e.stopPropagation();
        active.blur();
        return;
      }
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      handleCloseModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, handleCloseModal]);

  useEffect(() => {
    return () => {
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
        exportResetTimerRef.current = null;
      }
    };
  }, []);

  // Keep live miniature avatar export preview in sync (re-renders once NB3 sheets finish loading)
  useEffect(() => {
    if (!open || tab !== 'character') return;
    const activePlayerSpriteId = resolvePlayerNb3SpriteId(character);
    const activePetSpriteId = resolvePetNb3SpriteId(pet);
    if (character.mode !== 'imageSprite') {
      preloadPlayerOutfit(character.species, character.outfitStyle);
    }
    if (includePetInAvatar) {
      preloadNb3Sprites([activePetSpriteId, `pet_${pet.species}`]);
    }
    const thumb = avatarThumbRef.current;
    if (!thumb) return;
    renderPixelAvatar256(thumb, character, pet, avatarBackdrop, includePetInAvatar);

    let pollTimer: number | null = null;
    if (
      character.mode !== 'imageSprite' &&
      (!isNb3SpriteReady(activePlayerSpriteId) ||
        (includePetInAvatar && !isNb3SpriteReady(activePetSpriteId)))
    ) {
      let pollAttempts = 0;
      const MAX_POLL_ATTEMPTS = 50;
      pollTimer = window.setInterval(() => {
        pollAttempts += 1;
        if (
          avatarThumbRef.current &&
          isNb3SpriteReady(activePlayerSpriteId) &&
          (!includePetInAvatar || isNb3SpriteReady(activePetSpriteId))
        ) {
          renderPixelAvatar256(
            avatarThumbRef.current,
            character,
            pet,
            avatarBackdrop,
            includePetInAvatar
          );
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }
        } else if (pollAttempts >= MAX_POLL_ATTEMPTS && pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 120);
    }

    if (character.mode === 'imageSprite' && character.customSpriteDataUrl) {
      let cancelled = false;
      const img = new Image();
      img.onload = () => {
        if (!cancelled && avatarThumbRef.current) {
          renderPixelAvatar256(
            avatarThumbRef.current,
            character,
            pet,
            avatarBackdrop,
            includePetInAvatar
          );
        }
      };
      img.src = character.customSpriteDataUrl;
      return () => {
        cancelled = true;
        img.onload = null;
        img.onerror = null;
        img.src = '';
        if (pollTimer !== null) window.clearInterval(pollTimer);
      };
    }

    return () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [open, tab, character, pet, avatarBackdrop, includePetInAvatar]);

  const handleRandomInspirationLook = useCallback(() => {
    const trimmedCurrentName = character.nickname.trim();
    const hasCustomPlayerName =
      !isSpeciesNicknameLocked(character.species) &&
      Boolean(trimmedCurrentName) &&
      trimmedCurrentName !== DEFAULT_CHARACTER_NAMES[character.species];

    // If the player entered a custom name, pick from non-locked species so their custom name stays visibly intact!
    const eligibleSpecies = hasCustomPlayerName
      ? SPECIES_OPTIONS.filter((s) => !isSpeciesNicknameLocked(s.id))
      : SPECIES_OPTIONS;
    const spPool = eligibleSpecies.filter((s) => s.id !== character.species);
    const pickedSp =
      spPool[Math.floor(Math.random() * spPool.length)] ??
      eligibleSpecies[Math.floor(Math.random() * eligibleSpecies.length)] ??
      SPECIES_OPTIONS[0];

    const pickedOutfit = BLIND_BOX_OUTFITS[Math.floor(Math.random() * BLIND_BOX_OUTFITS.length)];
    const native = SPECIES_NB3_ANCHORS[pickedSp.id];
    const meta = getSpeciesOutfitMeta(pickedSp.id, pickedOutfit);

    soundEngine.playSecretUnlock();
    preloadPlayerOutfit(pickedSp.id, pickedOutfit);

    const switched = applySpeciesSwitch(character, pickedSp.id, {
      mode: 'procedural',
      hairStyle: 'short',
      hairColor: native.nativeHair,
      skinColor: native.nativeSkin,
      outfitStyle: pickedOutfit,
      outfitColor: 'native',
      pantsColor: 'native',
      accessory: 'none',
    });

    const nextConfig: CharacterConfig = hasCustomPlayerName
      ? {
          ...switched,
          nickname: trimmedCurrentName,
          speciesNicknames: {
            ...(switched.speciesNicknames ?? {}),
            [pickedSp.id]: trimmedCurrentName,
          },
        }
      : switched;

    onChangeCharacter(nextConfig);
    setLastLoadedSlot(null);

    const note = `${pickedSp.label.replace('(福瑞)', '')} · ${meta.name}`;
    setLastInspirationNote(note);
    notify(`灵感造型已生成：「${note}」`, 'success');
  }, [character, notify, onChangeCharacter]);

  const handleSaveWardrobeSlot = useCallback(
    (slotIdx: number) => {
      const migratedFromHuman = character.species === 'human';
      const sp: CharacterSpecies = migratedFromHuman ? 'fox' : character.species;
      const outfitStyle: OutfitStyle = isValidOutfitStyle(character.outfitStyle)
        ? character.outfitStyle
        : 'hoodie';
      const sanitizedConfig = sanitizeWardrobeConfig(
        character,
        sp,
        outfitStyle,
        migratedFromHuman
      );
      const spMeta =
        SPECIES_OPTIONS.find((s) => s.id === sanitizedConfig.species) ?? SPECIES_OPTIONS[0];
      const speciesLabel = spMeta.label.replace('(福瑞)', '');
      const displayName = sanitizedConfig.nickname;
      const outfitName = getSpeciesOutfitMeta(
        sanitizedConfig.species,
        sanitizedConfig.outfitStyle
      ).name;

      const snapshot: SavedWardrobeSlot = {
        savedAt: Date.now(),
        speciesLabel,
        displayName,
        outfitName,
        config: sanitizedConfig,
      };

      const next = [...wardrobeSlots];
      next[slotIdx] = snapshot;
      if (!saveWardrobeSlots(next)) {
        soundEngine.playClick();
        notify('保存造型槽失败：本地存储空间不足或写入受限，请清理后重试。', 'error');
        return;
      }
      setWardrobeSlots(next);
      setLastLoadedSlot(slotIdx);
      soundEngine.playHeal();
      notify(`已保存当前造型至造型槽 ${slotIdx + 1}（${speciesLabel} · ${outfitName}）`, 'success');
    },
    [character, notify, wardrobeSlots]
  );

  const handleLoadWardrobeSlot = useCallback(
    (slotIdx: number) => {
      const slot = wardrobeSlots[slotIdx];
      if (!slot) return;
      const cfg = slot.config;
      if (
        typeof cfg.species !== 'string' ||
        !Object.prototype.hasOwnProperty.call(SPECIES_NB3_ANCHORS, cfg.species)
      ) {
        return;
      }
      const migratedFromHuman = cfg.species === 'human';
      const sp: CharacterSpecies = migratedFromHuman ? 'fox' : cfg.species;
      const outfitStyle: OutfitStyle = isValidOutfitStyle(cfg.outfitStyle)
        ? cfg.outfitStyle
        : 'hoodie';
      preloadPlayerOutfit(sp, outfitStyle);

      const sanitizedCurrent = sanitizeCharacterConfig(character);
      const sanitizedSlot = sanitizeWardrobeConfig(cfg, sp, outfitStyle, migratedFromHuman);
      const mergedNicknames: Partial<Record<CharacterSpecies, string>> = {
        ...(sanitizedCurrent.speciesNicknames ?? {}),
        ...(sanitizedSlot.speciesNicknames ?? {}),
      };

      const rawSlotName = sanitizedSlot.nickname.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
      const slotHasCustomName =
        Boolean(rawSlotName) && rawSlotName !== DEFAULT_CHARACTER_NAMES[sp];

      let resolvedNickname: string;
      if (isSpeciesNicknameLocked(sp)) {
        resolvedNickname = resolveSpeciesNickname(sp, mergedNicknames);
        delete mergedNicknames[sp];
      } else if (slotHasCustomName) {
        resolvedNickname = rawSlotName;
        mergedNicknames[sp] = resolvedNickname;
      } else {
        resolvedNickname = DEFAULT_CHARACTER_NAMES[sp];
        delete mergedNicknames[sp];
      }

      const nextConfig = sanitizeWardrobeConfig(
        {
          ...sanitizedSlot,
          nickname: resolvedNickname,
          speciesNicknames: mergedNicknames,
        },
        sp,
        outfitStyle,
        false
      );

      onChangeCharacter(nextConfig);
      setLastLoadedSlot(slotIdx);
      setLastInspirationNote(null);
      soundEngine.playSecretUnlock();
      notify(`已一键换装：造型槽 ${slotIdx + 1}（${slot.displayName} · ${slot.outfitName}）`, 'success');
    },
    [character, notify, onChangeCharacter, wardrobeSlots]
  );

  const handleClearWardrobeSlot = useCallback(
    (slotIdx: number) => {
      if (!wardrobeSlots[slotIdx]) return;
      const next = [...wardrobeSlots];
      next[slotIdx] = null;
      if (!saveWardrobeSlots(next)) {
        soundEngine.playClick();
        notify('清空造型槽失败：本地存储写入受限，请稍后重试。', 'error');
        return;
      }
      setWardrobeSlots(next);
      setLastLoadedSlot((prev) => (prev === slotIdx ? null : prev));
      soundEngine.playClick();
      notify(`已清空造型槽 ${slotIdx + 1}`, 'info');
      window.requestAnimationFrame(() => {
        const btn = emptyWardrobeSaveBtnRefs.current[slotIdx];
        if (btn && btn.isConnected) {
          btn.focus({ preventScroll: true });
        }
      });
    },
    [notify, wardrobeSlots]
  );

  const handleExportAvatarPng = useCallback(() => {
    const activePlayerSpriteId = resolvePlayerNb3SpriteId(character);
    const activePetSpriteId = resolvePetNb3SpriteId(pet);
    const playerReady =
      character.mode === 'imageSprite' ||
      !(activePlayerSpriteId in NB3_SPRITE_MANIFEST) ||
      isNb3SpriteReady(activePlayerSpriteId);
    const petReady =
      !includePetInAvatar ||
      !(activePetSpriteId in NB3_SPRITE_MANIFEST) ||
      isNb3SpriteReady(activePetSpriteId);

    if (!playerReady || !petReady) {
      if (character.mode !== 'imageSprite') {
        preloadPlayerOutfit(character.species, character.outfitStyle);
      }
      if (includePetInAvatar) {
        preloadNb3Sprites([activePetSpriteId, `pet_${pet.species}`]);
      }
      notify('高清像素立绘加载中，请稍候再导出～', 'info');
      return;
    }

    let ok = false;
    let dataUrl = '';
    const offscreen = document.createElement('canvas');
    try {
      ok = renderPixelAvatar256(offscreen, character, pet, avatarBackdrop, includePetInAvatar);
      if (ok) {
        dataUrl = offscreen.toDataURL('image/png');
      }
    } catch {
      soundEngine.playHurt();
      notify('像素头像导出失败，请稍后重试。', 'error');
      return;
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
    }
    if (!ok || !dataUrl.startsWith('data:image/png')) {
      soundEngine.playHurt();
      notify('像素头像导出失败，请稍后重试。', 'error');
      return;
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = EDITION.isPureGame ? 'furry-town-avatar.png' : 'dongdong-furry-avatar.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    soundEngine.playHeal();
    setExportJustDone(true);
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
    }
    exportResetTimerRef.current = window.setTimeout(() => {
      exportResetTimerRef.current = null;
      setExportJustDone(false);
    }, 2200);
    notify('头像已导出！', 'success');
  }, [avatarBackdrop, character, includePetInAvatar, notify, pet]);

  if (!open) return null;

  const activeSpeciesProfile = SPECIES_PROFILES[character.species] ?? SPECIES_PROFILES.fox;
  const activeSpeciesMeta = SPECIES_OPTIONS.find((s) => s.id === character.species) ?? SPECIES_OPTIONS[0];
  const activePetMeta = PET_SPECIES_OPTIONS.find((p) => p.id === pet.species) ?? PET_SPECIES_OPTIONS[0];
  const hasCustomPetColors =
    pet.furColor.toLowerCase() !== activePetMeta.defaultFur.toLowerCase() ||
    pet.accentColor.toLowerCase() !== activePetMeta.defaultAccent.toLowerCase();
  const savedSlotCount = wardrobeSlots.filter(Boolean).length;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          handleCloseModal();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="魔法穿衣镜"
    >
      <div
        ref={modalRef}
        className="px-modal h-[min(100%,720px)] max-h-full w-full max-w-5xl"
      >
        {/* Warm Oak Cabin Header (Strictly Single-Line flex-nowrap) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-4 [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PixelUiIcon name="dressup" size={18} className="shrink-0" />
            <h2 className="truncate text-[13px] font-black text-[var(--px-head-fg)] sm:text-lg">
              魔法穿衣镜
            </h2>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1 sm:gap-2">
            <button
              type="button"
              aria-pressed={tab === 'character'}
              data-active={tab === 'character' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                normalizeCharacterNickname();
                normalizePetName();
                setTab('character');
              }}
              title="像素小人"
              aria-label="像素小人"
              className={`px-btn !px-1.5 text-[11px] whitespace-nowrap sm:!px-3 sm:text-xs ${tab === 'character' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="dressup" size={14} />
              <span className="sm:hidden">角色</span>
              <span className="hidden sm:inline">像素小人</span>
            </button>
            <button
              type="button"
              aria-pressed={tab === 'pet'}
              data-active={tab === 'pet' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                normalizeCharacterNickname();
                normalizePetName();
                setTab('pet');
              }}
              title="宠物屋"
              aria-label="宠物屋"
              className={`px-btn !px-1.5 text-[11px] whitespace-nowrap sm:!px-3 sm:text-xs ${tab === 'pet' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="paw" size={14} />
              <span className="sm:hidden">宠物</span>
              <span className="hidden sm:inline">宠物屋</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                handleCloseModal();
              }}
              aria-label="关闭角色工坊"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body (independent column scroll on desktop so preview & footer never clip at 1280x610) */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden p-2 text-[var(--px-fg)] sm:p-2.5 md:overflow-hidden [@media(max-height:480px)]:!p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden [[data-px-fullscreen=true]_&]:p-4">
          {tab === 'character' ? (
            <div className="flex flex-col gap-2 md:min-h-0 md:flex-1 md:flex-row md:gap-2.5 [@media(max-height:480px)]:!gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [[data-px-fullscreen=true]_&]:md:gap-5">
              {/* Left live preview + Random Switch + 256x256 Avatar Exporter */}
              <div className="min-w-0 space-y-1 pb-2 md:min-h-0 md:w-[288px] md:shrink-0 md:overflow-y-auto md:pr-1 lg:w-[308px] [@media(max-height:480px)]:space-y-0.5 [@media(max-height:480px)]:!pb-0 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-0.5 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:!w-[196px] [@media(max-height:480px)_and_(min-width:768px)]:!w-[244px] [[data-px-fullscreen=true]_&]:space-y-2 [[data-px-fullscreen=true]_&]:md:w-[376px] [[data-px-fullscreen=true]_&]:lg:w-[420px]">
                <div className="px-card flex flex-col items-center bg-gradient-to-b from-[#e0f2fe] via-[#fef3c7] to-[#c98e5b] p-1.5 [@media(max-height:480px)]:p-1 [&_canvas]:h-24 [&_canvas]:w-[85px] lg:[&_canvas]:h-[108px] lg:[&_canvas]:w-24 [@media(min-height:481px)_and_(max-height:660px)]:[&_canvas]:h-[81px] [@media(min-height:481px)_and_(max-height:660px)]:[&_canvas]:w-[72px] [@media(max-height:480px)]:[&_canvas]:!h-[52px] [@media(max-height:480px)]:[&_canvas]:!w-[46px] [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:p-4 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&_canvas]:!h-[252px] [@media(min-height:560px)]:[[data-px-fullscreen=true]_&_canvas]:!w-56">
                  <div className="px-plate mb-0.5 max-w-full truncate !py-0.5 text-xs [[data-px-fullscreen=true]_&]:mb-1.5">
                    {isSpeciesNicknameLocked(character.species)
                      ? resolveSpeciesNickname(character.species, character.speciesNicknames)
                      : character.nickname.trim() || DEFAULT_CHARACTER_NAMES[character.species]}
                  </div>
                  <CharacterPreviewCanvas config={character} />
                  <div className="mt-1 flex w-full flex-col items-center gap-0.5 [@media(max-height:480px)]:mt-0.5 [[data-px-fullscreen=true]_&]:mt-1.5 [[data-px-fullscreen=true]_&]:gap-1">
                    <div className="inline-flex max-w-full items-start gap-1.5 border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 px-2 py-0.5 text-[10px] font-black text-[#593318] [@media(max-height:480px)]:hidden [[data-px-fullscreen=true]_&]:py-1">
                      <span className="mt-0.5 shrink-0 whitespace-nowrap bg-[#fde08d] px-1 text-[10px] text-[#451a03]">
                        {activeSpeciesProfile.buildTag}
                      </span>
                      <span className="min-w-0 line-clamp-1 break-words text-left leading-snug [[data-px-fullscreen=true]_&]:line-clamp-2">
                        {activeSpeciesProfile.traitBadge}
                      </span>
                    </div>
                    <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 text-[10px] font-semibold text-[#6b3e1f]">
                      <PixelUiIcon name={OUTFIT_STYLE_ICON[character.outfitStyle]} size={12} />
                      <span className="break-words text-center leading-snug">
                        {getSpeciesOutfitMeta(character.species, character.outfitStyle).name}
                      </span>
                    </div>
                  </div>
                    {isSpeciesNicknameLocked(character.species) ? (
                      <div className="mt-1 flex w-full flex-col items-center gap-0.5 [@media(max-height:480px)]:mt-0.5 [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:gap-1">
                        <div className="flex w-full items-center justify-center gap-1.5 border-2 border-[var(--px-ink)] bg-[#f3e5c8] px-2 py-1 text-center text-xs font-black text-[#4a2b13] [@media(max-height:480px)]:py-0.5 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5">
                          <PixelUiIcon name="lock" size={13} />
                          <span>{resolveSpeciesNickname(character.species, character.speciesNicknames)}</span>
                        </div>
                        <span className="hidden items-center gap-1 text-[10px] font-bold text-[#7c4a1d] [[data-px-fullscreen=true]_&]:inline-flex">
                          <PixelUiIcon name="lock" size={11} />
                          <span>专属本名 · 不可修改</span>
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1 flex w-full flex-col items-center gap-0.5 [@media(max-height:480px)]:mt-0.5 [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:gap-1">
                        <input
                          type="text"
                          value={character.nickname}
                          onChange={(e) =>
                            onChangeCharacter(updateSpeciesNickname(character, e.target.value))
                          }
                          onBlur={normalizeCharacterNickname}
                          aria-label="角色昵称"
                          placeholder={`默认名：${DEFAULT_CHARACTER_NAMES[character.species]}`}
                          maxLength={18}
                          className="w-full border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2 py-1 text-center text-xs font-bold text-[#3d2210] outline-none focus:border-[var(--px-accent)] [@media(max-height:480px)]:py-0.5 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5"
                        />
                        <span className="hidden text-[10px] font-semibold text-[#6b3e1f] [[data-px-fullscreen=true]_&]:inline">
                          本角色独立名称 · 默认「{DEFAULT_CHARACTER_NAMES[character.species]}」
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Random Inspiration Look Button */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={handleRandomInspirationLook}
                      className="px-btn px-btn-accent flex w-full !min-h-[26px] !py-0.5 text-xs [[data-px-fullscreen=true]_&]:!min-h-[34px] [[data-px-fullscreen=true]_&]:!py-2"
                    >
                      <PixelUiIcon name="sparkle" size={14} />
                      <span>随机灵感造型</span>
                    </button>
                    {lastInspirationNote && (
                      <div className="px-card flex items-center justify-between gap-1.5 px-2 py-0.5 text-[10px] font-bold text-[var(--px-muted)] [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <PixelUiIcon name="sparkle" size={11} />
                          <span className="truncate">灵感：{lastInspirationNote}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Inline 256x256 Crisp Pixel Avatar Exporter Strip */}
                  <div className="px-card p-1.5 [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:p-2.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--px-fg)] [@media(max-height:480px)]:text-[10.5px]">
                          <PixelUiIcon name="camera" size={13} className="shrink-0" />
                          <span className="truncate">像素头像导出</span>
                          <span className="px-plate text-[10px] [@media(max-height:480px)]:hidden">
                            256×256
                          </span>
                        </div>
                        <p className="mt-0.5 hidden text-[10px] font-semibold text-[var(--px-muted)] [[data-px-fullscreen=true]_&]:block">
                          挑选背景一键保存 PNG
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={handleExportAvatarPng}
                          className={`px-btn hidden !min-h-[22px] !px-1.5 !py-0.5 text-[10px] whitespace-nowrap [@media(max-height:480px)]:inline-flex ${
                            exportJustDone ? '!bg-[#86efac] !text-[#14532d]' : 'px-btn-accent'
                          }`}
                        >
                          <PixelUiIcon name={exportJustDone ? 'check' : 'save'} size={11} />
                          <span>{exportJustDone ? '已导出' : '导出 PNG'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setAvatarExportExpanded((prev) => !prev);
                          }}
                          aria-expanded={avatarExportExpanded}
                          aria-label={avatarExportExpanded ? '收起像素头像导出选项' : '展开像素头像导出选项'}
                          className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] md:hidden [@media(max-height:480px)]:!inline-flex [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1"
                        >
                          <span className="[@media(max-height:480px)]:hidden">{avatarExportExpanded ? '收起' : '展开'}</span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              avatarExportExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        <div
                          className={`h-8 w-8 shrink-0 overflow-hidden border-2 border-[var(--px-ink)] [@media(max-height:480px)]:hidden [[data-px-fullscreen=true]_&]:h-12 [[data-px-fullscreen=true]_&]:w-12 ${
                            avatarBackdrop === 'transparent'
                              ? 'bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:8px_8px]'
                              : 'bg-[#1e1642]'
                          }`}
                          title="256×256 像素头像实时预览"
                        >
                          <canvas
                            ref={avatarThumbRef}
                            width={256}
                            height={256}
                            className="pixel-art h-full w-full"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className={avatarExportExpanded ? 'block' : 'hidden md:block [@media(max-height:480px)]:!hidden'}>
                      {/* 4 Crisp Pixel-Art Backdrop Chips */}
                      <div className="mt-1 grid grid-cols-2 gap-1 [[data-px-fullscreen=true]_&]:mt-1.5">
                        {AVATAR_BACKDROP_OPTIONS.map((bg) => {
                          const active = avatarBackdrop === bg.id;
                          return (
                            <button
                              key={bg.id}
                              type="button"
                              aria-pressed={active}
                              data-active={active ? 'true' : undefined}
                              onClick={() => {
                                soundEngine.playClick();
                                setAvatarBackdrop(bg.id);
                              }}
                              className={`px-btn justify-start !min-h-[22px] !px-1.5 !py-0.5 text-[11px] [[data-px-fullscreen=true]_&]:!min-h-[30px] [[data-px-fullscreen=true]_&]:!px-2 [[data-px-fullscreen=true]_&]:!py-1.5 ${active ? 'px-btn-accent' : ''}`}
                            >
                              <PixelUiIcon name={bg.icon} size={12} />
                              <span className="truncate">{bg.label}</span>
                              <span
                                className="ml-auto h-2 w-2 shrink-0 border border-black/30"
                                style={{ backgroundColor: bg.swatch }}
                              />
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional Include Pet Checkbox */}
                      <label className="mt-1 flex cursor-pointer items-center justify-between gap-2 border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--px-fg)] transition-colors hover:brightness-105 [[data-px-fullscreen=true]_&]:mt-1.5 [[data-px-fullscreen=true]_&]:py-1">
                        <span className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={includePetInAvatar}
                            onChange={(e) => {
                              soundEngine.playClick();
                              setIncludePetInAvatar(e.target.checked);
                            }}
                            className="h-3.5 w-3.5 accent-[#593318]"
                          />
                          <span>带上宠物合影</span>
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-semibold text-[var(--px-muted)]">
                          <PixelUiIcon name={PET_SPECIES_ICON[pet.species] ?? 'pet'} size={12} />
                          <span className="truncate">{pet.name || '小屋宠物'}</span>
                        </span>
                      </label>

                      {/* 1-Click PNG Download Button */}
                      <button
                        type="button"
                        onClick={handleExportAvatarPng}
                        className={`px-btn mt-1 flex w-full py-1 text-[11px] [[data-px-fullscreen=true]_&]:mt-1.5 [[data-px-fullscreen=true]_&]:py-1.5 ${
                          exportJustDone ? '!bg-[#86efac] !text-[#14532d]' : 'px-btn-accent'
                        }`}
                      >
                        {exportJustDone ? (
                          <>
                            <PixelUiIcon name="check" size={14} />
                            <span>头像已导出！</span>
                          </>
                        ) : (
                          <>
                            <PixelUiIcon name="save" size={14} />
                            <span>导出 256×256 PNG</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Species Selection + 7 Bespoke Outfits + 3 Persistent Wardrobe Slots */}
                <div className="min-w-0 space-y-1.5 pb-2 md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-1 [[data-px-fullscreen=true]_&]:space-y-3">
                  {/* Species (1 Canonical Character per Species) */}
                  <div className="px-card p-1.5 sm:p-2 [[data-px-fullscreen=true]_&]:p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                        <PixelUiIcon name="dressup" size={14} />
                        <span>选择福瑞角色</span>
                      </div>
                      <span className="px-plate text-[10px]">
                        {SPECIES_OPTIONS.length} 物种唯一高定 · HD-256 × 7 专属服装
                      </span>
                    </div>
                    <div className="mt-1.5 grid max-h-[212px] [@media(max-height:480px)]:!max-h-none grid-cols-2 gap-1.5 overflow-y-auto [@media(max-height:480px)]:!overflow-visible pb-1.5 pr-1 sm:grid-cols-3 lg:grid-cols-4 [@media(max-height:480px)_and_(min-width:640px)]:!grid-cols-2 [@media(max-height:480px)]:!gap-1 [[data-px-fullscreen=true]_&]:max-h-none [[data-px-fullscreen=true]_&]:gap-2 md:[[data-px-fullscreen=true]_&]:grid-cols-4 lg:[[data-px-fullscreen=true]_&]:grid-cols-5 xl:[[data-px-fullscreen=true]_&]:grid-cols-6">
                      {SPECIES_OPTIONS.map((sp) => {
                        const spProfile = SPECIES_PROFILES[sp.id];
                        const active = character.species === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              soundEngine.playClick();
                              setLastInspirationNote(null);
                              setLastLoadedSlot(null);
                              const native = SPECIES_NB3_ANCHORS[sp.id];
                              preloadPlayerOutfit(sp.id, native.nativeOutfitStyle);
                              onChangeCharacter(
                                applySpeciesSwitch(character, sp.id, {
                                  mode: 'procedural',
                                  hairStyle: 'short',
                                  hairColor: native.nativeHair,
                                  skinColor: native.nativeSkin,
                                  outfitStyle: native.nativeOutfitStyle,
                                  outfitColor: 'native',
                                  pantsColor: 'native',
                                  accessory: 'none',
                                })
                              );
                            }}
                            className={`flex min-w-0 flex-col items-center border-2 px-2 py-1.5 text-xs font-bold transition-all [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1 ${
                              active
                                ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                                : 'border-[var(--px-card-border)] bg-[var(--px-bg)] hover:border-[var(--px-frame)] hover:bg-[#fef6dc]'
                            }`}
                          >
                            <div className="flex max-w-full min-w-0 items-center gap-1">
                              <PixelUiIcon name={SPECIES_UI_ICON[sp.id]} size={13} />
                              <span
                                className="h-2 w-2 shrink-0 border border-[var(--px-ink)]/60"
                                style={{ backgroundColor: SPECIES_NB3_ANCHORS[sp.id].nativeHair }}
                              />
                              <span className="truncate text-[11px] font-black text-[var(--px-fg)]">
                                {sp.label.replace('(福瑞)', '')}
                              </span>
                            </div>
                            <span
                              title={spProfile.traitBadge}
                              className={`mt-1 line-clamp-2 w-full break-words px-1 py-0.5 text-center text-[10px] leading-tight font-bold [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:line-clamp-1 ${
                                active
                                  ? 'bg-[#593318]/15 text-[#3d2210]'
                                  : 'bg-[#f7ebd2] text-[#754822]'
                              }`}
                            >
                              {spProfile.traitBadge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 7 Bespoke Species-Tailored Outfits */}
                  <div className="px-card p-1.5 sm:p-2 [[data-px-fullscreen=true]_&]:p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                        <PixelUiIcon name="sparkle" size={14} />
                        <span>
                          {activeSpeciesMeta.label.replace('(福瑞)', '')} · 专属 7 套高定服装
                        </span>
                      </div>
                      <span className="px-plate text-[10px]">
                        独立配色剪裁 · 贴合物种审美
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2 [[data-px-fullscreen=true]_&]:gap-2 [[data-px-fullscreen=true]_&]:xl:grid-cols-3">
                      {OUTFIT_OPTIONS.map((o) => {
                        const active = character.outfitStyle === o.id;
                        const bespoke = getSpeciesOutfitMeta(character.species, o.id);
                        return (
                          <button
                            key={o.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onPointerEnter={() => preloadPlayerOutfit(character.species, o.id)}
                            onFocus={() => preloadPlayerOutfit(character.species, o.id)}
                            onClick={() => {
                              soundEngine.playClick();
                              setLastInspirationNote(null);
                              setLastLoadedSlot(null);
                              onChangeCharacter({
                                ...character,
                                mode: 'procedural',
                                outfitStyle: o.id,
                                outfitColor: 'native',
                                pantsColor: 'native',
                              });
                            }}
                            className={`flex min-w-0 items-center gap-2 border-2 px-2 py-1.5 text-left transition-all ${
                              active
                                ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                                : 'border-[var(--px-card-border)] bg-[var(--px-bg)] hover:-translate-y-0.5 hover:border-[var(--px-frame)] hover:bg-[#fef6dc]'
                            }`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--px-ink)]/25 bg-[#fffaf0]">
                              <PixelUiIcon name={OUTFIT_STYLE_ICON[o.id]} size={15} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate text-xs font-black text-[var(--px-fg)]">
                                  {bespoke.name}
                                </span>
                                <span className="shrink-0 bg-[#593318]/12 px-1.5 py-0.5 text-[10px] font-black text-[#593318]">
                                  {o.category}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[10px] font-semibold text-[var(--px-muted)]">
                                {bespoke.vibe}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3 Persistent Saved Wardrobe Look Slots */}
                  <div className="px-card p-1.5 sm:p-2 [[data-px-fullscreen=true]_&]:p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                        <PixelUiIcon name="save" size={14} />
                        <span>我的造型槽位</span>
                      </div>
                      <span className="px-plate text-[10px] tabular-nums">
                        已保存 {savedSlotCount}/{WARDROBE_SLOT_COUNT} · 本地持久
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3 [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:gap-2">
                      {wardrobeSlots.map((slot, idx) => {
                        const isLastLoaded = lastLoadedSlot === idx && slot !== null;
                        return (
                          <div
                            key={idx}
                            className={`flex min-w-0 flex-col justify-between gap-1.5 border-2 p-2 transition-colors ${
                              isLastLoaded
                                ? 'border-[var(--px-ink)] bg-[#fef3c7] shadow-[0_2px_0_0_var(--px-ink)]'
                                : 'border-[var(--px-card-border)] bg-[var(--px-bg)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-black text-[var(--px-fg)]">
                                <PixelUiIcon
                                  name={slot ? SPECIES_UI_ICON[slot.config.species] : 'dressup'}
                                  size={12}
                                />
                                <span className="truncate">造型槽 {idx + 1}</span>
                              </span>
                              {slot ? (
                                <span className="inline-flex shrink-0 items-center gap-1">
                                  <span className="bg-[#fde08d] px-1 py-[1px] text-[10px] font-black text-[#451a03]">
                                    {slot.speciesLabel}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-[var(--px-muted)]">
                                  空槽位
                                </span>
                              )}
                            </div>

                            {slot ? (
                              <div className="min-w-0 text-[10px] leading-tight">
                                <div className="truncate font-black text-[#3d2210]">
                                  {slot.displayName}
                                </div>
                                <div className="mt-0.5 truncate font-semibold text-[var(--px-muted)]">
                                  {slot.outfitName}
                                </div>
                              </div>
                            ) : (
                              <div className="text-[10px] font-semibold text-[var(--px-muted)]">
                                点击保存当前角色穿搭
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1">
                              {slot ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleLoadWardrobeSlot(idx)}
                                    className="px-btn px-btn-accent flex-1 !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] whitespace-nowrap"
                                  >
                                    <PixelUiIcon name="dressup" size={11} />
                                    <span>换装</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveWardrobeSlot(idx)}
                                    title="保存当前造型覆盖此槽位"
                                    aria-label={`保存当前造型至造型槽 ${idx + 1}`}
                                    className="px-btn shrink-0 !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] whitespace-nowrap"
                                  >
                                    <PixelUiIcon name="save" size={11} />
                                    <span>覆存</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleClearWardrobeSlot(idx)}
                                    title="清空此槽位"
                                    aria-label={`清空造型槽 ${idx + 1}`}
                                    className="px-btn shrink-0 !min-h-[24px] !px-1.5 !py-0.5 !text-[10px]"
                                  >
                                    <PixelUiIcon name="trash" size={11} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  ref={(el) => {
                                    emptyWardrobeSaveBtnRefs.current[idx] = el;
                                  }}
                                  type="button"
                                  onClick={() => handleSaveWardrobeSlot(idx)}
                                  className="px-btn px-btn-accent w-full !min-h-[24px] !px-2 !py-0.5 !text-[10px] whitespace-nowrap"
                                >
                                  <PixelUiIcon name="save" size={11} />
                                  <span>保存当前造型</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
            </div>
          ) : (
            /* ========== TAB 2: PET STUDIO ========== */
            <div className="flex flex-col gap-2 md:min-h-0 md:flex-1 md:flex-row md:gap-2.5 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [[data-px-fullscreen=true]_&]:md:gap-5">
              <div className="min-w-0 space-y-2 [@media(max-height:480px)]:space-y-1 md:min-h-0 md:w-[280px] md:shrink-0 md:overflow-y-auto md:pr-1 lg:w-[300px] [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-0.5 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:!w-[196px] [[data-px-fullscreen=true]_&]:md:w-[360px] [[data-px-fullscreen=true]_&]:lg:w-[400px]">
                <div className="px-card flex flex-col items-center bg-gradient-to-b from-[#fef3c7] via-[#fde68a] to-[#c98e5b] p-2.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:[&_canvas]:h-[88px] [@media(max-height:480px)]:[&_canvas]:w-[88px] [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&_canvas]:!h-48 [[data-px-fullscreen=true]_&_canvas]:!w-48">
                  <div className="px-plate mb-1.5 [@media(max-height:480px)]:mb-0.5 [@media(max-height:480px)]:!py-0.5 max-w-full truncate text-xs">
                    <PixelUiIcon name="paw" size={12} />
                    <span>{pet.name.trim() || activePetMeta.defaultName}</span>
                  </div>
                  <PetPreviewCanvas config={pet} />
                  <input
                    type="text"
                    value={pet.name}
                    onChange={(e) => onChangePet({ ...pet, name: e.target.value })}
                    onBlur={normalizePetName}
                    aria-label="宠物名字"
                    placeholder="给宠物起个名字..."
                    maxLength={12}
                    className="mt-1.5 [@media(max-height:480px)]:mt-1 w-full border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2.5 py-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 text-center text-xs font-bold text-[#3d2210] outline-none focus:border-[var(--px-accent)]"
                  />
                </div>
                <p className="px-card flex items-start gap-2 p-2.5 [@media(max-height:480px)]:p-1.5 text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                  <PixelUiIcon name="sparkle" size={13} className="mt-0.5 shrink-0" />
                  <span>宠物会在小屋自由漫步打盹，点击还能摸摸它并跟随同行～</span>
                </p>
              </div>

              <div className="min-w-0 space-y-2 md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-1">
                <div className="px-card p-2 sm:p-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                    <PixelUiIcon name="pet" size={14} />
                    <span>选择宠物种类（8 款）</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {PET_SPECIES_OPTIONS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        aria-pressed={pet.species === sp.id}
                        onClick={() => {
                          soundEngine.playCatMeow();
                          preloadPetWardrobeNb3(sp.id);
                          const trimmedPetName = pet.name.trim();
                          const isDefaultName =
                            !trimmedPetName ||
                            PET_SPECIES_OPTIONS.some((opt) => opt.defaultName === trimmedPetName);
                          onChangePet({
                            ...pet,
                            species: sp.id,
                            furColor: sp.defaultFur,
                            accentColor: sp.defaultAccent,
                            name: isDefaultName ? sp.defaultName : pet.name,
                          });
                        }}
                        className={`flex flex-col items-center border-2 p-1.5 text-xs font-bold transition-all ${
                          pet.species === sp.id
                            ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-bg)] hover:border-[var(--px-frame)]'
                        }`}
                      >
                        <span className="relative flex h-7 w-7 items-center justify-center border-2 border-[var(--px-ink)]/40 bg-[#fffaf0]">
                          <PixelUiIcon name={PET_SPECIES_ICON[sp.id]} size={16} />
                          <span
                            className="absolute -right-1 -bottom-1 h-2.5 w-2.5 border border-[var(--px-ink)]"
                            style={{ backgroundColor: sp.defaultFur }}
                          />
                        </span>
                        <span className="mt-1 text-[11px]">{sp.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-card p-2 sm:p-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                    <PixelUiIcon name="dressup" size={14} />
                    <span>宠物装扮</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {PET_OUTFIT_OPTIONS.map((o) => {
                      const label = PET_OUTFIT_DISPLAY_LABEL[o.id] ?? o.label;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          aria-pressed={pet.outfit === o.id}
                          data-active={pet.outfit === o.id ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangePet({ ...pet, outfit: o.id });
                          }}
                          className={`px-btn !py-1 !text-[11px] ${pet.outfit === o.id ? 'px-btn-accent' : ''}`}
                        >
                          <PixelUiIcon name={PET_OUTFIT_ICON[o.id]} size={12} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="px-card p-2 sm:p-2.5">
                    <div className="flex items-center justify-between gap-1.5 text-xs font-black text-[var(--px-fg)]">
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon name="decor" size={14} />
                        <span>宠物毛色</span>
                      </span>
                      {hasCustomPetColors && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onChangePet({
                              ...pet,
                              furColor: activePetMeta.defaultFur,
                              accentColor: activePetMeta.defaultAccent,
                            });
                          }}
                          className="border border-[var(--px-ink)]/50 bg-[#fffaf0] px-1.5 py-0.5 text-[10px] font-black text-[#593318] transition-colors hover:bg-[#fde08d]"
                        >
                          恢复原色
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {HAIR_FUR_PALETTE.map((c) => {
                        const colorName = PET_FUR_COLOR_NAMES[c.toLowerCase()] ?? c;
                        const selected = pet.furColor.toLowerCase() === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            title={`宠物毛色：${colorName}`}
                            aria-label={`宠物毛色：${colorName}`}
                            aria-pressed={selected}
                            onClick={() => {
                              soundEngine.playClick();
                              onChangePet({ ...pet, furColor: c });
                            }}
                            style={{ backgroundColor: c }}
                            className={`h-6 w-6 border-2 ${
                              selected
                                ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400'
                                : 'border-black/30'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-card p-2 sm:p-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={14} />
                      <span>肚皮 / 爪爪配色</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SKIN_MUZZLE_PALETTE.map((c) => {
                        const colorName = PET_ACCENT_COLOR_NAMES[c.toLowerCase()] ?? c;
                        const selected = pet.accentColor.toLowerCase() === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            title={`肚皮/爪爪配色：${colorName}`}
                            aria-label={`肚皮/爪爪配色：${colorName}`}
                            aria-pressed={selected}
                            onClick={() => {
                              soundEngine.playClick();
                              onChangePet({ ...pet, accentColor: c });
                            }}
                            style={{ backgroundColor: c }}
                            className={`h-6 w-6 border-2 ${
                              selected
                                ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400'
                                : 'border-black/30'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer confirm */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--px-muted)]">
            <PixelUiIcon name="sparkle" size={14} />
            <span>
              形象自动保存
              <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> · ESC 关闭</span>
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              handleCloseModal();
            }}
            className="px-btn px-btn-accent shrink-0 px-4 py-1.5 text-xs [@media(max-height:480px)]:py-1"
          >
            <PixelUiIcon name="check" size={14} />
            <span>{zoneLabel ? `换装完成 · 返回${zoneLabel}` : '换装完成 · 返回'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
