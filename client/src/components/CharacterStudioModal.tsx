import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Dices, Download, ImageUp, PawPrint, Sparkles, User, Wand2, X } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  CHARACTER_PRESETS,
  CLOTHES_PALETTE,
  HAIR_FUR_PALETTE,
  OUTFIT_OPTIONS,
  PET_OUTFIT_OPTIONS,
  PET_SPECIES_OPTIONS,
  SKIN_MUZZLE_PALETTE,
  SPECIES_OPTIONS,
  analyzeImageToPixelAvatar,
  type AccessoryType,
  type CharacterConfig,
  type CharacterPreset,
  type CharacterSpecies,
  type HairStyle,
  type OutfitStyle,
  type PetConfig,
} from '../lib/character';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { SPECIES_NB3_ANCHORS, resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import {
  isNb3SpriteReady,
  preloadAllStudioNb3Sprites,
  preloadPetWardrobeNb3,
  preloadSpeciesWardrobeNb3,
  resolvePetNb3SpriteId,
} from '../lib/nb3SpriteEngine';
import { SPECIES_PROFILES } from '../lib/hiResCharacterSprites';
import { CharacterPreviewCanvas, PetPreviewCanvas } from './SpritePreviewCanvas';
import { soundEngine } from '../lib/sound';
import { useApp } from '../context/AppContext';

interface CharacterStudioModalProps {
  open: boolean;
  initialTab?: 'character' | 'pet';
  character: CharacterConfig;
  pet: PetConfig;
  onChangeCharacter: (next: CharacterConfig) => void;
  onChangePet: (next: PetConfig) => void;
  onClose: () => void;
}

type AvatarBackdropId = 'meadow' | 'sakura' | 'cyber' | 'transparent';

interface AvatarBackdropOption {
  id: AvatarBackdropId;
  label: string;
  emoji: string;
  swatch: string;
}

const AVATAR_BACKDROP_OPTIONS: readonly AvatarBackdropOption[] = [
  { id: 'meadow', label: '像素草地', emoji: '🌾', swatch: '#4ade80' },
  { id: 'sakura', label: '樱花夜色', emoji: '🌸', swatch: '#f472b6' },
  { id: 'cyber', label: '赛博霓虹', emoji: '⚡', swatch: '#22d3ee' },
  { id: 'transparent', label: '透明星穹', emoji: '🌌', swatch: '#a78bfa' },
];

const HAIR_STYLE_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'short', label: '清爽短发' },
  { id: 'ahoge', label: '元气呆毛' },
  { id: 'twintails', label: '双马尾' },
  { id: 'curly', label: '蓬松卷毛' },
  { id: 'bob', label: '乖巧波波' },
];

interface BlindBoxRecipe {
  nickname: string;
  vibe: string;
  emoji: string;
  species: CharacterSpecies;
  hairStyle: HairStyle;
  hairColor: string;
  skinColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
}

const BLIND_BOX_RECIPES: readonly BlindBoxRecipe[] = [
  // Fox
  {
    nickname: '星糖赤狐',
    vibe: '焦糖暖冬风',
    emoji: '🦊',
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
    nickname: '奶盖柯基',
    vibe: '元气奶盖风',
    emoji: '🦊',
    species: 'fox',
    hairStyle: 'ahoge',
    hairColor: '#f59e0b',
    skinColor: '#fff7ed',
    outfitStyle: 'overalls',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'flower',
  },
  {
    nickname: '雪绒白狐',
    vibe: '巫女雪狐风',
    emoji: '🦊',
    species: 'fox',
    hairStyle: 'bob',
    hairColor: '#f8fafc',
    skinColor: '#fbcfe8',
    outfitStyle: 'cloak',
    outfitColor: '#e11d48',
    pantsColor: '#334155',
    accessory: 'bow',
  },
  // Cat
  {
    nickname: '芝士奶猫',
    vibe: '暖阳书屋风',
    emoji: '🐱',
    species: 'cat',
    hairStyle: 'bob',
    hairColor: '#f59e0b',
    skinColor: '#fff7ed',
    outfitStyle: 'sweater',
    outfitColor: '#10b981',
    pantsColor: '#334155',
    accessory: 'glasses',
  },
  {
    nickname: '樱饼猫娘',
    vibe: '樱花甜心风',
    emoji: '🐱',
    species: 'cat',
    hairStyle: 'twintails',
    hairColor: '#ec4899',
    skinColor: '#fbcfe8',
    outfitStyle: 'cloak',
    outfitColor: '#e11d48',
    pantsColor: '#334155',
    accessory: 'bow',
  },
  {
    nickname: '月见黑猫',
    vibe: '夜猫电音风',
    emoji: '🐱',
    species: 'cat',
    hairStyle: 'short',
    hairColor: '#1e293b',
    skinColor: '#f1f5f9',
    outfitStyle: 'cyber',
    outfitColor: '#8b5cf6',
    pantsColor: '#334155',
    accessory: 'catphones',
  },
  // Bunny
  {
    nickname: '草莓兔兔',
    vibe: '草莓奶昔风',
    emoji: '🐰',
    species: 'bunny',
    hairStyle: 'twintails',
    hairColor: '#f8fafc',
    skinColor: '#fbcfe8',
    outfitStyle: 'overalls',
    outfitColor: '#ec4899',
    pantsColor: '#3b82f6',
    accessory: 'bow',
  },
  {
    nickname: '云朵奶兔',
    vibe: '晴空漫游风',
    emoji: '🐰',
    species: 'bunny',
    hairStyle: 'curly',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'headphones',
  },
  {
    nickname: '奶油垂耳兔',
    vibe: '春日野餐风',
    emoji: '🐰',
    species: 'bunny',
    hairStyle: 'bob',
    hairColor: '#f59e0b',
    skinColor: '#fed7aa',
    outfitStyle: 'sweater',
    outfitColor: '#f97316',
    pantsColor: '#334155',
    accessory: 'flower',
  },
  // Wolf
  {
    nickname: '雪团白狼',
    vibe: '冬夜雪原风',
    emoji: '🐺',
    species: 'wolf',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    skinColor: '#f1f5f9',
    outfitStyle: 'cloak',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'scarf',
  },
  {
    nickname: '极光灰狼',
    vibe: '赛博极光风',
    emoji: '🐺',
    species: 'wolf',
    hairStyle: 'ahoge',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'cyber',
    outfitColor: '#14b8a6',
    pantsColor: '#334155',
    accessory: 'goggles',
  },
  {
    nickname: '星夜银狼',
    vibe: '霓虹夜行风',
    emoji: '🐺',
    species: 'wolf',
    hairStyle: 'short',
    hairColor: '#1e293b',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: '#8b5cf6',
    pantsColor: '#334155',
    accessory: 'headphones',
  },
  // Bear
  {
    nickname: '蜂蜜小熊',
    vibe: '森系蜂蜜风',
    emoji: '🐻',
    species: 'bear',
    hairStyle: 'curly',
    hairColor: '#b45309',
    skinColor: '#fde68a',
    outfitStyle: 'overalls',
    outfitColor: '#f59e0b',
    pantsColor: '#3b82f6',
    accessory: 'flower',
  },
  {
    nickname: '可可棕熊',
    vibe: '复古格纹风',
    emoji: '🐻',
    species: 'bear',
    hairStyle: 'short',
    hairColor: '#3b2214',
    skinColor: '#fed7aa',
    outfitStyle: 'plaid',
    outfitColor: '#ef4444',
    pantsColor: '#334155',
    accessory: 'glasses',
  },
  {
    nickname: '北极奶熊',
    vibe: '冰川暖绒风',
    emoji: '🐻',
    species: 'bear',
    hairStyle: 'bob',
    hairColor: '#f8fafc',
    skinColor: '#f1f5f9',
    outfitStyle: 'sweater',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'scarf',
  },
  // Panda
  {
    nickname: '薄荷熊猫',
    vibe: '清新竹林风',
    emoji: '🐼',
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
    nickname: '团子国宝',
    vibe: '春日茶园风',
    emoji: '🐼',
    species: 'panda',
    hairStyle: 'ahoge',
    hairColor: '#f8fafc',
    skinColor: '#fff7ed',
    outfitStyle: 'overalls',
    outfitColor: '#84cc16',
    pantsColor: '#334155',
    accessory: 'flower',
  },
  {
    nickname: '竹影宗师',
    vibe: '国风武侠风',
    emoji: '🐼',
    species: 'panda',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    skinColor: '#f1f5f9',
    outfitStyle: 'cloak',
    outfitColor: '#e11d48',
    pantsColor: '#334155',
    accessory: 'crown',
  },
  // Dragon
  {
    nickname: '极光幼龙',
    vibe: '星穹极光风',
    emoji: '🐉',
    species: 'dragon',
    hairStyle: 'ahoge',
    hairColor: '#0ea5e9',
    skinColor: '#fef08a',
    outfitStyle: 'cloak',
    outfitColor: '#8b5cf6',
    pantsColor: '#334155',
    accessory: 'wings',
  },
  {
    nickname: '翡翠小龙',
    vibe: '秘境龙骑风',
    emoji: '🐉',
    species: 'dragon',
    hairStyle: 'short',
    hairColor: '#10b981',
    skinColor: '#fef08a',
    outfitStyle: 'cyber',
    outfitColor: '#14b8a6',
    pantsColor: '#334155',
    accessory: 'goggles',
  },
  {
    nickname: '绯红星龙',
    vibe: '烈焰王冠风',
    emoji: '🐉',
    species: 'dragon',
    hairStyle: 'short',
    hairColor: '#be123c',
    skinColor: '#fde68a',
    outfitStyle: 'cloak',
    outfitColor: '#f59e0b',
    pantsColor: '#334155',
    accessory: 'crown',
  },
  // Deer
  {
    nickname: '樱桃鹿鹿',
    vibe: '樱桃果园风',
    emoji: '🦌',
    species: 'deer',
    hairStyle: 'bob',
    hairColor: '#b45309',
    skinColor: '#fed7aa',
    outfitStyle: 'overalls',
    outfitColor: '#e11d48',
    pantsColor: '#14b8a6',
    accessory: 'flower',
  },
  {
    nickname: '花雾小鹿',
    vibe: '花间精灵风',
    emoji: '🦌',
    species: 'deer',
    hairStyle: 'curly',
    hairColor: '#ec4899',
    skinColor: '#fbcfe8',
    outfitStyle: 'cloak',
    outfitColor: '#8b5cf6',
    pantsColor: '#334155',
    accessory: 'wings',
  },
  {
    nickname: '秋枫麋鹿',
    vibe: '秋林暖枫风',
    emoji: '🦌',
    species: 'deer',
    hairStyle: 'short',
    hairColor: '#ea580c',
    skinColor: '#fff7ed',
    outfitStyle: 'plaid',
    outfitColor: '#f59e0b',
    pantsColor: '#334155',
    accessory: 'scarf',
  },
  // Human
  {
    nickname: '绒谷旅人',
    vibe: '暖木田园风',
    emoji: '🧑',
    species: 'human',
    hairStyle: 'ahoge',
    hairColor: '#3b2214',
    skinColor: '#fed7aa',
    outfitStyle: 'overalls',
    outfitColor: '#3b82f6',
    pantsColor: '#334155',
    accessory: 'flower',
  },
  {
    nickname: '糖霜魔法师',
    vibe: '星夜秘术风',
    emoji: '🧙',
    species: 'human',
    hairStyle: 'twintails',
    hairColor: '#8b5cf6',
    skinColor: '#f5c7a9',
    outfitStyle: 'cloak',
    outfitColor: '#8b5cf6',
    pantsColor: '#334155',
    accessory: 'wizardHat',
  },
  {
    nickname: '像素电音手',
    vibe: '赛博街机风',
    emoji: '🎧',
    species: 'human',
    hairStyle: 'short',
    hairColor: '#0ea5e9',
    skinColor: '#fed7aa',
    outfitStyle: 'cyber',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'catphones',
  },
];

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
) {
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 256, 256);

  ctx.save();
  ctx.scale(4, 4);
  ctx.imageSmoothingEnabled = false;

  drawAvatarBackdrop64(ctx, backdrop);

  if (includePet) {
    drawWorldCharacter(ctx, 22, 55, character, 'right', false, 0, false);
    drawWorldPet(ctx, 44, 56, pet, 'left', 'happy', 0);
  } else {
    drawWorldCharacter(ctx, 32, 55, character, 'right', false, 0, false);
  }

  drawAvatarBorder64(ctx, backdrop);
  ctx.restore();
}

export function CharacterStudioModal({
  open,
  initialTab = 'character',
  character,
  pet,
  onChangeCharacter,
  onChangePet,
  onClose,
}: CharacterStudioModalProps) {
  const { notify } = useApp();
  const [tab, setTab] = useState<'character' | 'pet'>(initialTab);
  const [analyzing, setAnalyzing] = useState(false);
  const [avatarBackdrop, setAvatarBackdrop] = useState<AvatarBackdropId>('meadow');
  const [includePetInAvatar, setIncludePetInAvatar] = useState(false);
  const [exportJustDone, setExportJustDone] = useState(false);
  const [lastBlindBoxNote, setLastBlindBoxNote] = useState<string | null>(null);
  const avatarThumbRef = useRef<HTMLCanvasElement | null>(null);
  const exportResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      preloadAllStudioNb3Sprites();
      preloadSpeciesWardrobeNb3(character.species);
    }
  }, [open, initialTab, character.species]);

  // Clean Escape key dismissal (blurs focused inputs first so typing is never interrupted)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        active.blur();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
      }
    };
  }, []);

  // Keep live miniature avatar export preview in sync (re-renders once NB3 sheets finish loading)
  useEffect(() => {
    if (!open || tab !== 'character') return;
    const thumb = avatarThumbRef.current;
    if (!thumb) return;
    renderPixelAvatar256(thumb, character, pet, avatarBackdrop, includePetInAvatar);

    let pollTimer: number | null = null;
    const activePlayerSpriteId = resolvePlayerNb3SpriteId(character);
    const activePetSpriteId = resolvePetNb3SpriteId(pet);
    if (
      character.mode !== 'imageSprite' &&
      (!isNb3SpriteReady(activePlayerSpriteId) ||
        (includePetInAvatar && !isNb3SpriteReady(activePetSpriteId)))
    ) {
      pollTimer = window.setInterval(() => {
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
        if (pollTimer !== null) window.clearInterval(pollTimer);
      };
    }

    return () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [open, tab, character, pet, avatarBackdrop, includePetInAvatar]);

  const handleBlindBoxRandomize = useCallback(() => {
    const candidates = BLIND_BOX_RECIPES.filter(
      (r) => r.nickname !== character.nickname && !(r.species === character.species && r.hairColor === character.hairColor && r.outfitColor === character.outfitColor)
    );
    const pool = candidates.length > 0 ? candidates : BLIND_BOX_RECIPES;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    soundEngine.playSecretUnlock();
    onChangeCharacter({
      ...character,
      nickname: picked.nickname,
      mode: 'procedural',
      species: picked.species,
      hairStyle: picked.hairStyle,
      hairColor: picked.hairColor,
      skinColor: picked.skinColor,
      outfitStyle: picked.outfitStyle,
      outfitColor: picked.outfitColor,
      pantsColor: picked.pantsColor,
      accessory: picked.accessory,
    });
    const note = `${picked.emoji} ${picked.nickname} · ${picked.vibe}`;
    setLastBlindBoxNote(note);
    notify(`🎲 盲盒开出「${note}」！`);
  }, [character, notify, onChangeCharacter]);

  const handleExportAvatarPng = useCallback(() => {
    const offscreen = document.createElement('canvas');
    renderPixelAvatar256(offscreen, character, pet, avatarBackdrop, includePetInAvatar);

    const dataUrl = offscreen.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'dongdong-furry-avatar.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    soundEngine.playHeal();
    setExportJustDone(true);
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
    }
    exportResetTimerRef.current = window.setTimeout(() => {
      setExportJustDone(false);
    }, 2200);
    notify('✓ 头像已导出！', 'success');
  }, [avatarBackdrop, character, includePetInAvatar, notify, pet]);

  if (!open) return null;

  const handleApplyPreset = (preset: CharacterPreset) => {
    soundEngine.playSecretUnlock();
    setLastBlindBoxNote(null);
    onChangeCharacter({
      ...character,
      mode: 'procedural',
      species: preset.species,
      hairStyle: preset.hairStyle,
      hairColor: preset.hairColor,
      skinColor: preset.skinColor,
      outfitStyle: preset.outfitStyle,
      outfitColor: preset.outfitColor,
      pantsColor: preset.pantsColor,
      accessory: preset.accessory,
    });
    notify(`✨ 已换上「${preset.emoji} ${preset.label}」造型！`);
  };

  const isPresetActive = (preset: CharacterPreset) =>
    character.mode === 'procedural' &&
    character.species === preset.species &&
    character.hairColor === preset.hairColor &&
    character.skinColor === preset.skinColor &&
    character.outfitStyle === preset.outfitStyle &&
    character.outfitColor === preset.outfitColor &&
    character.accessory === preset.accessory;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    try {
      const { suggestedConfig } = await analyzeImageToPixelAvatar(file, character);
      soundEngine.playSecretUnlock();
      setLastBlindBoxNote(null);
      onChangeCharacter({
        ...suggestedConfig,
        mode: 'imageSprite',
      });
      notify('🎨 图片已智能转为像素小人！也可以切换为「智能配色捏人」模式继续换装');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '图片解析失败', 'error');
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const activePetMeta = PET_SPECIES_OPTIONS.find((p) => p.id === pet.species);
  const activeSpeciesProfile = SPECIES_PROFILES[character.species] ?? SPECIES_PROFILES.fox;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="px-modal max-h-[92vh] w-full max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Oak Cabin Header */}
        <div className="px-modal-head flex-wrap px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-bg)] text-lg">
              🪞
            </span>
            <h2 className="truncate text-base font-black text-[var(--px-head-fg)] sm:text-lg">
              魔法穿衣镜
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              data-active={tab === 'character' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                setTab('character');
              }}
              className={`px-btn ${tab === 'character' ? 'px-btn-accent' : ''}`}
            >
              <User className="h-3.5 w-3.5" />
              像素小人
            </button>
            <button
              type="button"
              data-active={tab === 'pet' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                setTab('pet');
              }}
              className={`px-btn ${tab === 'pet' ? 'px-btn-accent' : ''}`}
            >
              <PawPrint className="h-3.5 w-3.5" />
              宠物屋
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭角色工坊"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 text-[var(--px-fg)] sm:p-5">
          {tab === 'character' ? (
            <div className="space-y-4">
              {/* One-Click Furry Presets Strip */}
              <div className="px-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                    <span>✨ 精选造型预设</span>
                    <span className="px-plate text-[10px]">
                      {CHARACTER_PRESETS.length} 套 · 点击换装
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {CHARACTER_PRESETS.map((preset) => {
                    const active = isPresetActive(preset);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className={`group min-w-0 flex flex-col items-start rounded-[2px] border-2 px-2.5 py-2 text-left transition-all ${
                          active
                            ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] hover:-translate-y-0.5 hover:border-[var(--px-frame)] hover:bg-[#fef6dc]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-base leading-none">{preset.emoji}</span>
                          <div className="flex items-center gap-0.5">
                            <span
                              className="h-2.5 w-2.5 rounded-[1px] border border-black/30"
                              style={{ backgroundColor: preset.hairColor }}
                            />
                            <span
                              className="h-2.5 w-2.5 rounded-[1px] border border-black/30"
                              style={{ backgroundColor: preset.outfitColor }}
                            />
                          </div>
                        </div>
                        <div className="mt-1.5 w-full truncate text-xs font-black text-[var(--px-fg)]">
                          {preset.label}
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-[10px] font-semibold text-[var(--px-muted)]">
                          {preset.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
                {/* Left live preview + Blind Box + 256x256 Avatar Exporter + Image Upload */}
                <div className="min-w-0 space-y-3 lg:col-span-4">
                  <div className="px-card flex flex-col items-center bg-gradient-to-b from-[#e0f2fe] via-[#fef3c7] to-[#c98e5b] p-4">
                    <div className="px-plate mb-1.5 max-w-full truncate text-xs">
                      {character.nickname || '小屋旅人'}
                    </div>
                    <CharacterPreviewCanvas config={character} />
                    {character.mode === 'procedural' && (
                      <div className="mt-1.5 flex w-full flex-col items-center gap-1">
                        <div className="inline-flex max-w-full items-center gap-1 rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 px-2 py-0.5 text-[10px] font-black text-[#593318]">
                          <span className="rounded-[2px] bg-[#fde08d] px-1 text-[9px] text-[#451a03]">
                            {activeSpeciesProfile.buildTag}
                          </span>
                          <span className="truncate">{activeSpeciesProfile.traitBadge}</span>
                        </div>
                        <div className="max-w-full truncate text-[10px] font-semibold text-[#6b3e1f]">
                          {activeSpeciesProfile.detailNote}
                        </div>
                      </div>
                    )}
                    <input
                      type="text"
                      value={character.nickname}
                      onChange={(e) => onChangeCharacter({ ...character, nickname: e.target.value })}
                      placeholder="输入访客昵称..."
                      maxLength={18}
                      className="mt-2 w-full rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2.5 py-1.5 text-center text-xs font-bold text-[#3d2210] outline-none focus:border-[var(--px-accent)]"
                    />
                  </div>

                  {/* Harmonious Random Furry Blind-Box Button */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={handleBlindBoxRandomize}
                      className="px-btn px-btn-accent flex w-full py-2.5 text-xs"
                    >
                      <Dices className="h-4 w-4 shrink-0" />
                      <span>🎲 随机盲盒造型</span>
                    </button>
                    {lastBlindBoxNote && (
                      <div className="px-card truncate px-2.5 py-1 text-center text-[11px] font-bold text-[var(--px-muted)]">
                        ✨ 刚开出：{lastBlindBoxNote}
                      </div>
                    )}
                  </div>

                  {/* Inline 256x256 Crisp Pixel Avatar Exporter Strip */}
                  <div className="px-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                          <span>🖼️ 像素头像导出</span>
                          <span className="px-plate text-[10px]">
                            256×256
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] font-semibold text-[var(--px-muted)]">
                          挑选背景一键保存 PNG
                        </p>
                      </div>
                      <div
                        className={`h-12 w-12 shrink-0 overflow-hidden rounded-[2px] border-2 border-[var(--px-ink)] ${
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

                    {/* 4 Crisp Pixel-Art Backdrop Chips */}
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      {AVATAR_BACKDROP_OPTIONS.map((bg) => {
                        const active = avatarBackdrop === bg.id;
                        return (
                          <button
                            key={bg.id}
                            type="button"
                            data-active={active ? 'true' : undefined}
                            onClick={() => {
                              soundEngine.playClick();
                              setAvatarBackdrop(bg.id);
                            }}
                            className={`px-btn justify-start ${active ? 'px-btn-accent' : ''}`}
                          >
                            <span className="shrink-0">{bg.emoji}</span>
                            <span className="truncate">{bg.label}</span>
                            <span
                              className="ml-auto h-2 w-2 shrink-0 rounded-[1px] border border-black/30"
                              style={{ backgroundColor: bg.swatch }}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional Include Pet Checkbox */}
                    <label className="mt-2 flex cursor-pointer items-center justify-between gap-2 rounded-[2px] border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--px-fg)] transition-colors hover:brightness-105">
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
                      <span className="truncate text-[10px] font-semibold text-[var(--px-muted)]">
                        {activePetMeta?.emoji ?? '🐾'} {pet.name || '小屋宠物'}
                      </span>
                    </label>

                    {/* 1-Click PNG Download Button */}
                    <button
                      type="button"
                      onClick={handleExportAvatarPng}
                      className={`px-btn mt-2.5 flex w-full py-2 text-[11px] ${
                        exportJustDone ? '!bg-[#86efac] !text-[#14532d]' : 'px-btn-accent'
                      }`}
                    >
                      {exportJustDone ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>✓ 头像已导出！</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          <span>导出 256×256 PNG</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Upload image to pixel avatar */}
                  <div className="px-card border-dashed p-3">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                      <Wand2 className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>传图转像素小人</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed font-medium text-[var(--px-muted)]">
                      上传自拍、OC 或福瑞设定图，自动提取配色生成像素形象。
                    </p>
                    <label className="px-btn mt-2 flex w-full cursor-pointer py-2 text-xs">
                      <ImageUp className="h-4 w-4 shrink-0" />
                      <span>{analyzing ? '正在解析像素...' : '选择本地图片'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                    </label>

                    {character.customSpriteDataUrl && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-active={character.mode === 'imageSprite' ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangeCharacter({ ...character, mode: 'imageSprite' });
                          }}
                          className={`px-btn ${character.mode === 'imageSprite' ? 'px-btn-accent' : ''}`}
                        >
                          🖼️ 原图贴图
                        </button>
                        <button
                          type="button"
                          data-active={character.mode === 'procedural' ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangeCharacter({ ...character, mode: 'procedural' });
                          }}
                          className={`px-btn ${character.mode === 'procedural' ? 'px-btn-accent' : ''}`}
                        >
                          🎨 配色捏人
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right customization options */}
                <div className="min-w-0 space-y-3.5 lg:col-span-8">
                {/* Species */}
                <div className="px-card p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="text-xs font-black text-[var(--px-fg)]">
                      种族 / 形态
                    </div>
                    <span className="px-plate text-[10px]">
                      {SPECIES_OPTIONS.length} 物种 · Studio-64 × 6 独立服装
                    </span>
                  </div>
                  <div className="mt-2 grid max-h-56 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                    {SPECIES_OPTIONS.map((sp) => {
                      const spProfile = SPECIES_PROFILES[sp.id];
                      const active = character.mode === 'procedural' && character.species === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            preloadSpeciesWardrobeNb3(sp.id);
                            const native = SPECIES_NB3_ANCHORS[sp.id];
                            onChangeCharacter({
                              ...character,
                              mode: 'procedural',
                              species: sp.id,
                              hairColor: native.nativeHair,
                              skinColor: native.nativeSkin,
                              outfitStyle: native.nativeOutfitStyle,
                              outfitColor: 'native',
                              pantsColor: 'native',
                              accessory: native.nativeAccessory,
                            });
                          }}
                          className={`flex min-w-0 flex-col items-center rounded-[2px] border-2 px-2 py-2 text-xs font-bold transition-all ${
                            active
                              ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                              : 'border-[var(--px-card-border)] bg-[var(--px-bg)] hover:border-[var(--px-frame)] hover:bg-[#fef6dc]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-lg leading-none">{sp.emoji}</span>
                            <span className="truncate text-[11px] font-black text-[var(--px-fg)]">
                              {sp.label.replace('(福瑞)', '')}
                            </span>
                          </div>
                          <span
                            className={`mt-1 w-full truncate rounded-[2px] px-1.5 py-0.5 text-center text-[9px] font-bold ${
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

                {/* Hair style (Human only) */}
                {character.species === 'human' && character.mode === 'procedural' && (
                  <div className="px-card p-3.5">
                    <div className="text-xs font-black text-[var(--px-fg)]">发型款式</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {HAIR_STYLE_OPTIONS.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          data-active={character.hairStyle === h.id ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangeCharacter({ ...character, hairStyle: h.id });
                          }}
                          className={`px-btn ${character.hairStyle === h.id ? 'px-btn-accent' : ''}`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Outfit styles */}
                <div className="px-card p-3.5">
                  <div className="text-xs font-black text-[var(--px-fg)]">服装款式</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {OUTFIT_OPTIONS.map((o) => {
                      const active = character.mode === 'procedural' && character.outfitStyle === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          data-active={active ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangeCharacter({
                              ...character,
                              mode: 'procedural',
                              outfitStyle: o.id,
                              outfitColor: 'native',
                              pantsColor: 'native',
                            });
                          }}
                          className={`px-btn ${active ? 'px-btn-accent' : ''}`}
                        >
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accessories */}
                <div className="px-card p-3.5">
                  <div className="text-xs font-black text-[var(--px-fg)]">头饰与配饰</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ACCESSORY_OPTIONS.map((acc) => {
                      const active = character.mode === 'procedural' && character.accessory === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          data-active={active ? 'true' : undefined}
                          onClick={() => {
                            soundEngine.playClick();
                            onChangeCharacter({ ...character, mode: 'procedural', accessory: acc.id });
                          }}
                          className={`px-btn ${active ? 'px-btn-accent' : ''}`}
                        >
                          <span>{acc.emoji}</span>
                          <span>{acc.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Palettes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="px-card p-3">
                    <div className="text-xs font-black text-[var(--px-fg)]">
                      {character.species === 'human' ? '发色' : '主毛色'}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {HAIR_FUR_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangeCharacter({ ...character, mode: 'procedural', hairColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            character.hairColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="px-card p-3">
                    <div className="text-xs font-black text-[var(--px-fg)]">
                      {character.species === 'human' ? '肤色' : '耳内 / 脸颊毛色'}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SKIN_MUZZLE_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangeCharacter({ ...character, mode: 'procedural', skinColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            character.skinColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="px-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black text-[var(--px-fg)]">上衣颜色</div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onChangeCharacter({ ...character, mode: 'procedural', outfitColor: 'native' });
                        }}
                        className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black transition-colors ${
                          character.outfitColor === 'native'
                            ? 'border-[var(--px-ink)] bg-[#fde08d] text-[#3d2210]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-bg)] text-[var(--px-muted)] hover:bg-[#fef6dc]'
                        }`}
                      >
                        ✨ 原生
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CLOTHES_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangeCharacter({ ...character, mode: 'procedural', outfitColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            character.outfitColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="px-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black text-[var(--px-fg)]">下装颜色</div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onChangeCharacter({ ...character, mode: 'procedural', pantsColor: 'native' });
                        }}
                        className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black transition-colors ${
                          character.pantsColor === 'native'
                            ? 'border-[var(--px-ink)] bg-[#fde08d] text-[#3d2210]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-bg)] text-[var(--px-muted)] hover:bg-[#fef6dc]'
                        }`}
                      >
                        ✨ 原生
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CLOTHES_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangeCharacter({ ...character, mode: 'procedural', pantsColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            character.pantsColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          ) : (
            /* ========== TAB 2: PET STUDIO ========== */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
              <div className="min-w-0 space-y-3.5 lg:col-span-4">
                <div className="px-card flex flex-col items-center bg-gradient-to-b from-[#fef3c7] via-[#fde68a] to-[#c98e5b] p-4">
                  <div className="px-plate mb-2 max-w-full truncate text-xs">
                    🐾 {pet.name || '小屋宠物'}
                  </div>
                  <PetPreviewCanvas config={pet} />
                  <input
                    type="text"
                    value={pet.name}
                    onChange={(e) => onChangePet({ ...pet, name: e.target.value })}
                    placeholder="给宠物起个名字..."
                    maxLength={12}
                    className="mt-2 w-full rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2.5 py-1.5 text-center text-xs font-bold text-[#3d2210] outline-none focus:border-[var(--px-accent)]"
                  />
                </div>
                <p className="px-card p-3 text-xs leading-relaxed font-semibold text-[var(--px-muted)]">
                  💡 宠物会在小屋自由漫步打盹，点击还能摸摸它并跟随同行～
                </p>
              </div>

              <div className="min-w-0 space-y-3.5 lg:col-span-8">
                <div className="px-card p-3.5">
                  <div className="text-xs font-black text-[var(--px-fg)]">选择宠物种类（8 款）</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PET_SPECIES_OPTIONS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playCatMeow();
                          preloadPetWardrobeNb3(sp.id);
                          onChangePet({
                            ...pet,
                            species: sp.id,
                            furColor: sp.defaultFur,
                            accentColor: sp.defaultAccent,
                            name: sp.defaultName,
                          });
                        }}
                        className={`flex flex-col items-center rounded-[2px] border-2 p-2 text-xs font-bold transition-all ${
                          pet.species === sp.id
                            ? 'border-[var(--px-ink)] bg-[#fde08d] shadow-[0_2px_0_0_var(--px-ink)]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-bg)] hover:border-[var(--px-frame)]'
                        }`}
                      >
                        <span className="text-xl">{sp.emoji}</span>
                        <span className="mt-1 text-[11px]">{sp.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-card p-3.5">
                  <div className="text-xs font-black text-[var(--px-fg)]">宠物装扮</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {PET_OUTFIT_OPTIONS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        data-active={pet.outfit === o.id ? 'true' : undefined}
                        onClick={() => {
                          soundEngine.playClick();
                          onChangePet({ ...pet, outfit: o.id });
                        }}
                        className={`px-btn ${pet.outfit === o.id ? 'px-btn-accent' : ''}`}
                      >
                        <span>{o.emoji}</span>
                        <span>{o.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="px-card p-3">
                    <div className="text-xs font-black text-[var(--px-fg)]">宠物毛色</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {HAIR_FUR_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangePet({ ...pet, furColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            pet.furColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="px-card p-3">
                    <div className="text-xs font-black text-[var(--px-fg)]">肚皮 / 爪爪配色</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SKIN_MUZZLE_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onChangePet({ ...pet, accentColor: c })}
                          style={{ backgroundColor: c }}
                          className={`h-6 w-6 rounded-[2px] border-2 ${
                            pet.accentColor === c ? 'scale-110 border-[var(--px-ink)] ring-2 ring-amber-400' : 'border-black/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer confirm */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2.5 sm:px-5">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--px-muted)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            形象自动保存 · ESC 关闭
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-btn-accent shrink-0 px-4 py-1.5 text-xs"
          >
            换装完成 · 回小屋
          </button>
        </div>
      </div>
    </div>
  );
}
