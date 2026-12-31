import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';
import {
  FISH_SPECIES,
  TOWN_RARITY_META,
  getCanonicalUniqueFishCount,
  getTownHoneyCoins,
  loadTownMeta,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { loadFarmSave, type FarmSaveState } from '../lib/farmState';
import {
  getPetLevelInfo,
  loadPetBondState,
  type PetLevelInfo,
} from '../lib/petBonding';
import {
  COOKING_RECIPES,
  COOK_GRADE_META,
  DAILY_COOK_SELL_PROFIT_LIMIT,
  computeDishRewards,
  computeKitchenMasterySummary,
  getChefTitle,
  getCookingRecipeById,
  getTodayCookSellStatus,
  loadCookingState,
  loadKitchenMastery,
  recordCookOutcome,
  recordDishCooked,
  refundCookingIngredients,
  startCookingRecipe,
  type CookAction,
  type CookGrade,
  type CookingRecipeDef,
  type CookingState,
  type DishMasteryStars,
  type KitchenMasteryMap,
} from '../lib/townCooking';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_BOND_IDS,
  FRIEND_BOND_PROFILES,
  getFriendBondInfo,
  type FriendBondId,
} from '../lib/friendBonding';
import {
  FRIEND_PASSIVE_PERKS,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  equipDungeonMealFromPantry,
  getEquippedDungeonMealBuff,
  getFreshCropStock,
  getFreshFishStock,
  getPantryDishList,
  giftCookedDishToFriend,
  isFarmProduceRecipe,
  isSeafoodRecipe,
  loadGameplayLoopState,
} from '../lib/townGameplayLoop';

export interface PixelKitchenModalProps {
  open: boolean;
  onClose: () => void;
}

type KitchenPhase = 'idle' | 'cooking' | 'cooked';
type RarityFilter = 'all' | RarityTier;
type MasteryFilter = 'all' | 'freshFree' | 'threeStar' | 'uncooked';

interface KitchenParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'steam' | 'spark' | 'star' | 'heart';
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface KitchenToast {
  id: number;
  kind: 'sell' | 'pet' | 'pantry' | 'perfect' | 'warn';
  title: string;
  detail: string;
}

const CANVAS_W = 360;
const CANVAS_H = 226;

const BAR_X = 24;
const BAR_Y = 192;
const BAR_W = 312;
const BAR_H = 22;

const RECIPE_ICON_CYCLE: readonly PixelUiIconName[] = [
  'honey',
  'spring',
  'summer',
  'autumn',
  'heart',
  'star',
];

function getRecipePixelIcon(recipe: CookingRecipeDef): PixelUiIconName {
  if (recipe.rarity === 'legendary') return 'crown';
  if (recipe.rarity === 'epic') return 'sparkle';
  let hash = 0;
  for (let i = 0; i < recipe.id.length; i++) {
    hash = (hash * 31 + recipe.id.charCodeAt(i)) >>> 0;
  }
  return RECIPE_ICON_CYCLE[hash % RECIPE_ICON_CYCLE.length] ?? 'honey';
}

function stripKitchenEmojis(raw: string): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isFriendFavoriteRecipe(
  friendId: FriendBondId,
  recipe: CookingRecipeDef
): boolean {
  const perk = FRIEND_PASSIVE_PERKS.find((p) => p.friendId === friendId);
  if (!perk) return false;
  const combined = `${recipe.id} ${recipe.name}`.toLowerCase();
  return perk.favoriteRecipeKeywords.some((kw) =>
    combined.includes(kw.toLowerCase())
  );
}

function drawPixelDishEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  fillColor: string,
  highlightColor: string
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  // Ceramic plate rim
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 13, y + 3, 26, 6);
  ctx.fillRect(x - 10, y + 8, 20, 3);
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(x - 11, y + 4, 22, 4);
  ctx.fillStyle = '#e7e5e4';
  ctx.fillRect(x - 8, y + 8, 16, 2);
  // Simmering dish mound
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 10, y - 5, 20, 9);
  ctx.fillRect(x - 7, y - 8, 14, 4);
  ctx.fillStyle = fillColor;
  ctx.fillRect(x - 8, y - 4, 16, 8);
  ctx.fillRect(x - 5, y - 6, 10, 3);
  ctx.fillStyle = highlightColor;
  ctx.fillRect(x - 5, y - 4, 5, 3);
  ctx.fillRect(x + 2, y - 2, 3, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 4, y - 5, 2, 2);
}

function getGoodZoneWidth(goldZoneWidth: number): number {
  return Math.min(0.62, Math.max(goldZoneWidth * 2.55, goldZoneWidth + 0.14));
}

function evaluateFireGrade(
  needlePos: number,
  goldCenter: number,
  goldZoneWidth: number
): CookGrade {
  const dist = Math.abs(needlePos - goldCenter);
  if (dist <= goldZoneWidth / 2) return 'perfect';
  const goodWidth = getGoodZoneWidth(goldZoneWidth);
  if (dist <= goodWidth / 2) return 'good';
  return 'ok';
}

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  s: number
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const u = Math.max(1, Math.round(s));
  ctx.fillStyle = color;
  ctx.fillRect(x, y - u * 2, u, u * 5);
  ctx.fillRect(x - u * 2, y, u * 5, u);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, u, u);
}

function drawPixelHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  s: number
) {
  const u = Math.max(1, Math.round(s));
  const ox = Math.round(cx - u * 2.5);
  const oy = Math.round(cy - u * 2);
  const pattern = [
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ];
  ctx.fillStyle = color;
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r].length; c++) {
      if (pattern[r][c]) {
        ctx.fillRect(ox + c * u, oy + r * u, u, u);
      }
    }
  }
  ctx.fillStyle = '#fff1f2';
  ctx.fillRect(ox + u, oy + u, u, u);
}

function drawPixelFlameNeedle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  pulse: number,
  lockedGrade: CookGrade | null
) {
  const x = Math.round(cx);
  // Vertical glowing pointer bar across temperature track
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 4, topY - 4, 8, bottomY - topY + 8);
  ctx.fillStyle =
    lockedGrade === 'perfect'
      ? '#fde047'
      : lockedGrade === 'good'
        ? '#fb923c'
        : '#ffffff';
  ctx.fillRect(x - 2, topY - 2, 4, bottomY - topY + 4);

  // Pixel flame crest above the bar
  const fy = topY - 14 - Math.round(pulse * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(x - 6, fy + 4, 12, 8);
  ctx.fillRect(x - 4, fy + 1, 8, 4);
  ctx.fillRect(x - 2, fy - 2, 4, 4);

  ctx.fillStyle = '#f97316';
  ctx.fillRect(x - 4, fy + 5, 8, 6);
  ctx.fillRect(x - 2, fy + 2, 4, 4);

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(x - 2, fy + 6, 4, 4);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, fy + 8, 2, 2);

  // Pointer triangle foot below bar
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 5, bottomY + 2, 10, 3);
  ctx.fillRect(x - 3, bottomY + 5, 6, 3);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(x - 3, bottomY + 3, 6, 2);
  ctx.fillRect(x - 1, bottomY + 5, 2, 2);
}

function drawBrickHearthScene(
  ctx: CanvasRenderingContext2D,
  now: number,
  recipe: CookingRecipeDef,
  phase: KitchenPhase,
  lockedGrade: CookGrade | null,
  needlePos: number,
  goldCenter: number,
  effectiveGoldZoneWidth?: number
) {
  // 1. Warm brick hearth back wall
  ctx.fillStyle = '#532116';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const brickW = 28;
  const brickH = 14;
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * (brickW / 2);
    for (let col = -1; col < 14; col++) {
      const bx = col * brickW + offset;
      const by = row * brickH;
      const tone = (row * 7 + col * 11) % 3;
      ctx.fillStyle =
        tone === 0 ? '#7d3322' : tone === 1 ? '#8f3d29' : '#6c2a1b';
      ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
      ctx.fillStyle = '#a34a32';
      ctx.fillRect(bx + 2, by + 2, brickW - 6, 2);
    }
  }

  // 2. Wooden spice shelf along top
  ctx.fillStyle = '#3f2010';
  ctx.fillRect(0, 22, CANVAS_W, 8);
  ctx.fillStyle = '#8b5328';
  ctx.fillRect(0, 20, CANVAS_W, 6);
  ctx.fillStyle = '#b9783e';
  ctx.fillRect(0, 20, CANVAS_W, 2);

  // Cute pixel spice jars on left & right of shelf
  const jars = [
    { x: 20, color: '#ef4444' },
    { x: 38, color: '#facc15' },
    { x: 56, color: '#22c55e' },
    { x: 294, color: '#fb923c' },
    { x: 312, color: '#a855f7' },
    { x: 330, color: '#38bdf8' },
  ];
  for (const jar of jars) {
    ctx.fillStyle = '#451a03';
    ctx.fillRect(jar.x, 7, 12, 13);
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(jar.x + 1, 9, 10, 10);
    ctx.fillStyle = jar.color;
    ctx.fillRect(jar.x + 2, 12, 8, 6);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(jar.x + 2, 5, 8, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(jar.x + 2, 10, 2, 4);
  }

  // 3. Arched brick hearth niche
  const archX = 76;
  const archY = 38;
  const archW = 208;
  const archH = 128;

  // Outer stone arch frame
  ctx.fillStyle = '#471b11';
  ctx.fillRect(archX - 8, archY + 8, archW + 16, archH - 4);
  ctx.fillRect(archX + 8, archY - 6, archW - 16, 18);

  // Inner dark soot hearth chamber
  ctx.fillStyle = '#1f0f0b';
  ctx.fillRect(archX, archY + 12, archW, archH - 12);
  ctx.fillRect(archX + 16, archY + 2, archW - 32, 14);

  // Warm ambient fire bounce rectangles on inner hearth bricks (layered solid rects)
  const flicker = Math.sin(now / 90) * 0.5 + 0.5;
  const fireIntensity = phase === 'cooking' ? 1 : phase === 'cooked' ? 0.75 : 0.45;
  ctx.fillStyle = `rgba(249, 115, 22, ${(0.1 + flicker * 0.08) * fireIntensity})`;
  ctx.fillRect(archX + 8, archY + 22, archW - 16, archH - 26);
  ctx.fillStyle = `rgba(250, 204, 21, ${(0.08 + flicker * 0.06) * fireIntensity})`;
  ctx.fillRect(archX + 26, archY + 48, archW - 52, archH - 52);

  // Hearth counter ledge
  ctx.fillStyle = '#3b1e10';
  ctx.fillRect(0, 162, CANVAS_W, CANVAS_H - 162);
  ctx.fillStyle = '#6c3a1d';
  ctx.fillRect(0, 162, CANVAS_W, 6);
  ctx.fillStyle = '#9a582e';
  ctx.fillRect(0, 162, CANVAS_W, 2);

  // 4. Firewood logs & pixel hearth flames under copper pot
  const fireCx = CANVAS_W / 2;
  const fireBaseY = 156;

  // Crossed firewood logs
  ctx.fillStyle = '#451a03';
  ctx.fillRect(fireCx - 56, fireBaseY - 6, 112, 10);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(fireCx - 52, fireBaseY - 4, 104, 6);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(fireCx - 48, fireBaseY - 4, 40, 2);
  ctx.fillRect(fireCx + 8, fireBaseY - 3, 38, 2);

  // Glowing ember bed
  for (let i = -3; i <= 3; i++) {
    const ex = fireCx + i * 14;
    const pulse = ((Math.sin(now / 120 + i * 1.4) + 1) * 0.5) * fireIntensity;
    ctx.fillStyle = pulse > 0.45 ? '#f97316' : '#dc2626';
    ctx.fillRect(ex - 4, fireBaseY - 5, 8, 4);
    if (pulse > 0.65) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ex - 2, fireBaseY - 4, 4, 2);
    }
  }

  // Animated pixel flames licking bottom of pot
  const flameCount = 5;
  for (let i = 0; i < flameCount; i++) {
    const fx = fireCx - 36 + i * 18;
    const wave = Math.sin(now / (phase === 'cooking' ? 70 : 120) + i * 1.7);
    const h = Math.round(
      (phase === 'cooking' ? 20 : 13) + wave * (phase === 'cooking' ? 6 : 3)
    );
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(fx - 6, fireBaseY - h, 12, h);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(fx - 4, fireBaseY - Math.round(h * 0.78), 8, Math.round(h * 0.78));
    ctx.fillStyle = '#fde047';
    ctx.fillRect(fx - 2, fireBaseY - Math.round(h * 0.48), 4, Math.round(h * 0.48));
  }

  // 5. Hammered Copper Pot resting on iron grate
  const potBob =
    phase === 'cooking' ? Math.round(Math.sin(now / 65) * 1.5) : 0;
  const potX = fireCx - 54;
  const potY = 86 + potBob;
  const potW = 108;
  const potH = 54;

  // Iron pot legs / trivet
  ctx.fillStyle = '#292524';
  ctx.fillRect(potX + 10, potY + potH - 2, 8, 16);
  ctx.fillRect(potX + potW - 18, potY + potH - 2, 8, 16);

  // Brass side handles
  ctx.fillStyle = '#451a03';
  ctx.fillRect(potX - 14, potY + 12, 16, 16);
  ctx.fillRect(potX + potW - 2, potY + 12, 16, 16);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(potX - 11, potY + 15, 11, 10);
  ctx.fillRect(potX + potW, potY + 15, 11, 10);
  ctx.fillStyle = '#1f0f0b';
  ctx.fillRect(potX - 8, potY + 18, 6, 4);
  ctx.fillRect(potX + potW + 2, potY + 18, 6, 4);

  // Copper pot body silhouette
  ctx.fillStyle = '#451a03';
  ctx.fillRect(potX - 2, potY + 2, potW + 4, potH);
  ctx.fillRect(potX + 4, potY + potH, potW - 8, 4);

  // Hammered copper body bands
  ctx.fillStyle = '#b45309';
  ctx.fillRect(potX, potY + 4, potW, potH - 4);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(potX + 6, potY + 6, potW - 18, potH - 8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(potX + 12, potY + 8, 22, potH - 14);
  // Gleaming specular stripe
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(potX + 16, potY + 12, 6, potH - 22);
  ctx.fillRect(potX + 25, potY + 16, 3, 14);
  // Shaded right edge
  ctx.fillStyle = '#92400e';
  ctx.fillRect(potX + potW - 14, potY + 6, 14, potH - 8);

  // Copper rivets along collar
  ctx.fillStyle = '#fde68a';
  for (let rx = potX + 10; rx < potX + potW - 8; rx += 18) {
    ctx.fillRect(rx, potY + 10, 4, 4);
  }

  // Pot rim & simmering dish broth
  ctx.fillStyle = '#451a03';
  ctx.fillRect(potX - 6, potY - 6, potW + 12, 14);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(potX - 4, potY - 4, potW + 8, 10);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(potX - 2, potY - 4, potW - 18, 3);

  // Broth inside rim
  ctx.fillStyle = recipe.potFillColor;
  ctx.fillRect(potX + 4, potY - 2, potW - 8, 6);
  ctx.fillStyle = recipe.potHighlightColor;
  const bubbleRate = phase === 'cooking' ? 140 : 320;
  for (let b = 0; b < 4; b++) {
    const bx = potX + 14 + b * 24 + Math.round(Math.sin(now / bubbleRate + b) * 3);
    const by = potY - 2 + (Math.floor(now / bubbleRate + b) % 2) * 2;
    ctx.fillRect(bx, by, 6, 3);
  }

  // Floating dish preview emblem above copper pot
  const badgeY = 58 + Math.round(Math.sin(now / 260) * 3);
  if (phase === 'cooked' && lockedGrade) {
    // Celebratory golden halo plate behind dish when cooked
    const haloColor =
      lockedGrade === 'perfect'
        ? '#facc15'
        : lockedGrade === 'good'
          ? '#fb923c'
          : '#cbd5e1';
    ctx.fillStyle = '#451a03';
    ctx.fillRect(fireCx - 22, badgeY - 18, 44, 34);
    ctx.fillStyle = haloColor;
    ctx.fillRect(fireCx - 20, badgeY - 16, 40, 30);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(fireCx - 16, badgeY - 12, 32, 22);
  }

  drawPixelDishEmblem(
    ctx,
    fireCx,
    badgeY,
    recipe.potFillColor,
    recipe.potHighlightColor
  );

  // 6. 60fps Temperature Timing Bar on hearth ledge
  // Frame & brass corner rivets
  ctx.fillStyle = '#1c0f08';
  ctx.fillRect(BAR_X - 4, BAR_Y - 4, BAR_W + 8, BAR_H + 8);
  ctx.fillStyle = '#8b5328';
  ctx.fillRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4);

  // Base zone: 普通区 (1.0×)
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(BAR_X, BAR_Y, BAR_W, BAR_H);
  ctx.fillStyle = '#c2410c';
  ctx.fillRect(BAR_X, BAR_Y + 2, BAR_W, BAR_H - 6);

  const goldW = effectiveGoldZoneWidth ?? recipe.goldZoneWidth;
  // Inner zone: 美味区 (1.15×)
  const goodW = getGoodZoneWidth(goldW);
  const goodLeftFrac = Math.max(0, goldCenter - goodW / 2);
  const goodRightFrac = Math.min(1, goldCenter + goodW / 2);
  const goodX = BAR_X + Math.round(goodLeftFrac * BAR_W);
  const goodPxW = Math.max(4, Math.round((goodRightFrac - goodLeftFrac) * BAR_W));
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(goodX, BAR_Y, goodPxW, BAR_H);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(goodX, BAR_Y + 2, goodPxW, BAR_H - 6);

  // Core zone: 黄金完美火候区 (1.45×)
  const goldLeftFrac = Math.max(0, goldCenter - goldW / 2);
  const goldRightFrac = Math.min(1, goldCenter + goldW / 2);
  const goldX = BAR_X + Math.round(goldLeftFrac * BAR_W);
  const goldPxW = Math.max(6, Math.round((goldRightFrac - goldLeftFrac) * BAR_W));
  ctx.fillStyle = '#eab308';
  ctx.fillRect(goldX, BAR_Y, goldPxW, BAR_H);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(goldX + 2, BAR_Y + 2, Math.max(2, goldPxW - 4), BAR_H - 7);
  // Crisp gold border ticks
  ctx.fillStyle = '#713f12';
  ctx.fillRect(goldX, BAR_Y, 2, BAR_H);
  ctx.fillRect(goldX + goldPxW - 2, BAR_Y, 2, BAR_H);

  // Pixel thermometer graduation ticks
  ctx.fillStyle = 'rgba(28, 15, 8, 0.45)';
  for (let i = 1; i < 10; i++) {
    const tx = BAR_X + Math.round((BAR_W * i) / 10);
    ctx.fillRect(tx, BAR_Y + BAR_H - 5, 2, 5);
  }

  // Glowing pixel flame needle
  const needleX = BAR_X + needlePos * BAR_W;
  const needlePulse = phase === 'cooking' ? (Math.sin(now / 60) + 1) * 0.5 : 0.25;
  drawPixelFlameNeedle(
    ctx,
    needleX,
    BAR_Y,
    BAR_Y + BAR_H,
    needlePulse,
    phase === 'cooked' ? lockedGrade : null
  );
}

export function PixelKitchenModal({ open, onClose }: PixelKitchenModalProps) {
  const [cookingState, setCookingState] = useState<CookingState>(() =>
    loadCookingState()
  );
  const [masteryMap, setMasteryMap] = useState<KitchenMasteryMap>(() =>
    loadKitchenMastery()
  );
  const [farmSave, setFarmSave] = useState<FarmSaveState>(() =>
    loadFarmSave()
  );
  const [townMeta, setTownMeta] = useState<TownMetaState>(() =>
    loadTownMeta()
  );
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [petLevelInfo, setPetLevelInfo] = useState<PetLevelInfo>(() =>
    getPetLevelInfo(loadPetBondState().xp)
  );
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    COOKING_RECIPES[0].id
  );
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [phase, setPhase] = useState<KitchenPhase>('idle');
  const [lockedGrade, setLockedGrade] = useState<CookGrade | null>(null);
  const [ramianLv5Active, setRamianLv5Active] = useState<boolean>(
    () => getFriendBondInfo('ramian').level >= 5
  );
  const [ramianUpgradedLastCook, setRamianUpgradedLastCook] = useState<boolean>(false);
  const [hasSakuraGazebo, setHasSakuraGazebo] = useState<boolean>(
    () => loadGameplayLoopState().builtProjects.includes('sakura_gazebo')
  );
  const [freshFishStock, setFreshFishStock] = useState<number>(() => getFreshFishStock());
  const [freshCropStock, setFreshCropStock] = useState<number>(() => getFreshCropStock());
  const [usedFreshFishActive, setUsedFreshFishActive] = useState<boolean>(false);
  const [usedFreshCropActive, setUsedFreshCropActive] = useState<boolean>(false);
  const [paidIngredientCostActive, setPaidIngredientCostActive] = useState<number>(0);
  const [pantryDishes, setPantryDishes] = useState(() => getPantryDishList());
  const [equippedMeal, setEquippedMeal] = useState(() => getEquippedDungeonMealBuff());
  const [giftingRecipeId, setGiftingRecipeId] = useState<string | null>(null);
  const [perkSyncTick, setPerkSyncTick] = useState<number>(0);
  const [toast, setToast] = useState<KitchenToast | null>(null);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const stoveSectionRef = useRef<HTMLDivElement | null>(null);
  const pantrySectionRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const firstRarityTabRef = useRef<HTMLButtonElement | null>(null);
  const cookStartBtnRef = useRef<HTMLButtonElement | null>(null);
  const pantryDishesRef = useRef(pantryDishes);
  pantryDishesRef.current = pantryDishes;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<KitchenPhase>('idle');
  const lockedGradeRef = useRef<CookGrade | null>(null);
  const closeAfterSaveFailRef = useRef<boolean>(false);
  const recipeRef = useRef<CookingRecipeDef>(COOKING_RECIPES[0]);
  const usedFreshFishRef = useRef<boolean>(false);
  const usedFreshCropRef = useRef<boolean>(false);
  const paidIngredientCostRef = useRef<number>(0);
  const freshFishStockRef = useRef<number>(getFreshFishStock());
  const freshCropStockRef = useRef<number>(getFreshCropStock());
  const needlePosRef = useRef<number>(0.15);
  const needleDirRef = useRef<1 | -1>(1);
  const goldCenterRef = useRef<number>(0.5);
  const particlesRef = useRef<KitchenParticle[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const selectedRecipe = useMemo(
    () => getCookingRecipeById(selectedRecipeId) ?? COOKING_RECIPES[0],
    [selectedRecipeId]
  );

  useEffect(() => {
    recipeRef.current = selectedRecipe;
  }, [selectedRecipe]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    lockedGradeRef.current = lockedGrade;
  }, [lockedGrade]);

  useEffect(() => {
    freshFishStockRef.current = freshFishStock;
  }, [freshFishStock]);

  useEffect(() => {
    freshCropStockRef.current = freshCropStock;
  }, [freshCropStock]);

  const showToast = useCallback(
    (kind: KitchenToast['kind'], title: string, detail: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), kind, title, detail });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast(null);
      }, 4600);
    },
    []
  );

  const spawnKitchenBurst = useCallback(
    (kind: 'steam' | 'celebrate' | 'pet', grade: CookGrade = 'good') => {
      const cx = CANVAS_W / 2;
      const cy = 84;
      const count =
        kind === 'steam'
          ? 8
          : grade === 'perfect'
            ? 24
            : grade === 'good'
              ? 15
              : 10;

      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed =
          kind === 'steam'
            ? 0.5 + Math.random() * 0.7
            : 1.0 + Math.random() * 2.1;

        let pKind: KitchenParticle['kind'] = 'steam';
        let color = '#fff7ed';

        if (kind === 'pet') {
          pKind = i % 2 === 0 ? 'heart' : 'star';
          color = pKind === 'heart' ? '#fb7185' : '#fde047';
        } else if (kind === 'celebrate') {
          if (grade === 'perfect') {
            pKind = i % 3 === 0 ? 'star' : i % 3 === 1 ? 'spark' : 'steam';
            color =
              pKind === 'star'
                ? '#fde047'
                : pKind === 'spark'
                  ? '#fb923c'
                  : '#fef3c7';
          } else if (grade === 'good') {
            pKind = i % 2 === 0 ? 'spark' : 'steam';
            color = pKind === 'spark' ? '#fb923c' : '#ffedd5';
          } else {
            pKind = 'steam';
            color = '#f1f5f9';
          }
        }

        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 68,
          y: cy + (Math.random() - 0.5) * 16,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.4,
          kind: pKind,
          color,
          life: 0,
          maxLife: 34 + Math.floor(Math.random() * 22),
          size: pKind === 'steam' ? 5 + Math.floor(Math.random() * 4) : 2,
        });
      }
      if (particlesRef.current.length > 80) {
        particlesRef.current.splice(0, particlesRef.current.length - 80);
      }
    },
    []
  );

  // Sync wallet, cooking progress, farm/pond pantry totals, friend perks, and pet level when modal opens
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast(null);
      return;
    }
    const syncAll = () => {
      setCookingState(loadCookingState());
      setMasteryMap(loadKitchenMastery());
      setFarmSave(loadFarmSave());
      setTownMeta(loadTownMeta());
      setCoins(getTownHoneyCoins());
      setPetLevelInfo(getPetLevelInfo(loadPetBondState().xp));
      setRamianLv5Active(getFriendBondInfo('ramian').level >= 5);
      setHasSakuraGazebo(
        loadGameplayLoopState().builtProjects.includes('sakura_gazebo')
      );
      const nextFish = getFreshFishStock();
      setFreshFishStock(nextFish);
      freshFishStockRef.current = nextFish;
      const nextCrop = getFreshCropStock();
      setFreshCropStock(nextCrop);
      freshCropStockRef.current = nextCrop;
      const nextPantry = getPantryDishList();
      setPantryDishes(nextPantry);
      setEquippedMeal(getEquippedDungeonMealBuff());
      setGiftingRecipeId((prev) =>
        prev && nextPantry.some((item) => item.recipe.id === prev) ? prev : null
      );
      setPerkSyncTick((n) => n + 1);
    };
    const syncCoins = () => {
      setCoins(getTownHoneyCoins());
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ev.key !== 'dongdong_cooking_v1' &&
        ev.key !== 'dongdong_kitchen_mastery_v1' &&
        ev.key !== 'dongdong_farm_v1' &&
        ev.key !== 'dongdong_town_meta_v1' &&
        ev.key !== 'dongdong_lying_flat_v1' &&
        ev.key !== 'dongdong_town_honey_coins_v1' &&
        ev.key !== 'dongdong_pet_bond_v1' &&
        ev.key !== 'dongdong_friend_bonding_v1' &&
        ev.key !== 'furry_town_gameplay_loop_v1' &&
        ev.key !== 'furry_town_active_slot_v1'
      ) {
        return;
      }
      syncAll();
    };
    const onSaveSlotChanged = () => {
      // Synchronously clear active cook refs BEFORE React unmounts/remounts on slot switch
      // so unmount cleanup NEVER writes outgoing Slot 1's refund or dish into incoming Slot 2.
      backdropDownRef.current = false;
      closeAfterSaveFailRef.current = false;
      phaseRef.current = 'idle';
      lockedGradeRef.current = null;
      usedFreshFishRef.current = false;
      usedFreshCropRef.current = false;
      paidIngredientCostRef.current = 0;
      needlePosRef.current = 0.2;
      needleDirRef.current = 1;
      goldCenterRef.current = 0.5;
      particlesRef.current = [];
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      setPhase('idle');
      setLockedGrade(null);
      setRamianUpgradedLastCook(false);
      setUsedFreshFishActive(false);
      setUsedFreshCropActive(false);
      setPaidIngredientCostActive(0);
      setGiftingRecipeId(null);
      setToast(null);
      syncAll();
    };
    syncAll();
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
    closeAfterSaveFailRef.current = false;
    phaseRef.current = 'idle';
    lockedGradeRef.current = null;
    setPhase('idle');
    setLockedGrade(null);
    setRamianUpgradedLastCook(false);
    usedFreshFishRef.current = false;
    usedFreshCropRef.current = false;
    paidIngredientCostRef.current = 0;
    setUsedFreshFishActive(false);
    setUsedFreshCropActive(false);
    setPaidIngredientCostActive(0);
    setGiftingRecipeId(null);
    needlePosRef.current = 0.2;
    needleDirRef.current = 1;
    goldCenterRef.current = 0.5;
    particlesRef.current = [];

    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, syncAll);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncAll);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, syncAll);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncAll);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast(null);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      // Refund ingredients on unmount / !open ONLY while actively cooking (never after grade reveal!)
      if (phaseRef.current === 'cooking') {
        const refundFish = usedFreshFishRef.current;
        const refundCrop = usedFreshCropRef.current;
        phaseRef.current = 'idle';
        lockedGradeRef.current = null;
        usedFreshFishRef.current = false;
        usedFreshCropRef.current = false;
        paidIngredientCostRef.current = 0;
        refundCookingIngredients(
          recipeRef.current.id,
          refundFish,
          refundCrop
        );
      } else if (phaseRef.current === 'cooked' && lockedGradeRef.current) {
        const grade = lockedGradeRef.current;
        const recipeId = recipeRef.current.id;
        const usedFreshIngredient =
          usedFreshFishRef.current || usedFreshCropRef.current;
        const paidIngredientCost = paidIngredientCostRef.current;
        phaseRef.current = 'idle';
        lockedGradeRef.current = null;
        usedFreshFishRef.current = false;
        usedFreshCropRef.current = false;
        paidIngredientCostRef.current = 0;
        recordCookOutcome(recipeId, grade, 'pantry', {
          usedFreshIngredient,
          paidIngredientCost,
        });
      }
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, []);

  const handleStartCook = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    // Synchronously lock out re-entry BEFORE charging ingredients to block double-charge
    phaseRef.current = 'cooking';
    lockedGradeRef.current = null;
    const result = startCookingRecipe(recipeRef.current.id);
    setCoins(result.coinsLeft);
    const nextFish = getFreshFishStock();
    setFreshFishStock(nextFish);
    freshFishStockRef.current = nextFish;
    const nextCrop = getFreshCropStock();
    setFreshCropStock(nextCrop);
    freshCropStockRef.current = nextCrop;

    if (!result.ok) {
      phaseRef.current = 'idle';
      soundEngine.playHurt();
      if (result.reason === 'save_failed') {
        showToast(
          'warn',
          '存档写入失败，请清理存储空间后重试',
          `制作「${recipeRef.current.name}」时未能写入本地存档，未扣除食材或蜜罐币。`
        );
        return;
      }
      const needed = recipeRef.current.ingredientCost - result.coinsLeft;
      showToast(
        'warn',
        '蜜罐币不足，无法开火',
        `制作「${recipeRef.current.name}」还差 ${Math.max(1, needed)} 蜜罐币，去种田、钓鱼或先做道实惠小点心吧！`
      );
      return;
    }

    const usedFish = Boolean(result.usedFreshFish);
    const usedCrop = Boolean(result.usedFreshCrop);
    const paidCost = Math.max(0, result.coinsSpent);
    usedFreshFishRef.current = usedFish;
    usedFreshCropRef.current = usedCrop;
    paidIngredientCostRef.current = paidCost;
    setUsedFreshFishActive(usedFish);
    setUsedFreshCropActive(usedCrop);
    setPaidIngredientCostActive(paidCost);
    if (usedFish) {
      showToast(
        'pantry',
        '鲜鱼免费下锅生效！',
        `消耗 1 份鲜鱼库存（余 ×${nextFish}），免除食材费且黄金完美火候区加宽 25%！`
      );
    } else if (usedCrop) {
      showToast(
        'pantry',
        '鲜蔬免费下锅生效！',
        `消耗 1 份鲜蔬库存（余 ×${nextCrop}），免除食材费且黄金完美火候区加宽 25%！`
      );
    }

    // Place golden perfect zone smoothly within [0.34, 0.66] for engaging variety
    goldCenterRef.current = 0.34 + Math.random() * 0.32;
    needlePosRef.current = Math.random() < 0.5 ? 0.04 : 0.96;
    needleDirRef.current = needlePosRef.current < 0.5 ? 1 : -1;
    setLockedGrade(null);
    setRamianUpgradedLastCook(false);
    setPhase('cooking');
    soundEngine.playCookSizzle();
    spawnKitchenBurst('steam');
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      stoveSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, [showToast, spawnKitchenBurst]);

  const handleLiftPot = useCallback(() => {
    if (phaseRef.current !== 'cooking') return;
    const hasFreshBoost = usedFreshFishRef.current || usedFreshCropRef.current;
    const effectiveGoldW = hasFreshBoost
      ? Math.min(0.45, recipeRef.current.goldZoneWidth * 1.25)
      : recipeRef.current.goldZoneWidth;
    const rawGrade = evaluateFireGrade(
      needlePosRef.current,
      goldCenterRef.current,
      effectiveGoldW
    );
    const hasRamianGuarantee = getFriendBondInfo('ramian').level >= 5;
    const upgradedByRamian = hasRamianGuarantee && rawGrade === 'ok';
    const grade: CookGrade = upgradedByRamian ? 'good' : rawGrade;
    phaseRef.current = 'cooked';
    lockedGradeRef.current = grade;
    setRamianLv5Active(hasRamianGuarantee);
    setRamianUpgradedLastCook(upgradedByRamian);
    setLockedGrade(grade);
    setPhase('cooked');
    spawnKitchenBurst('celebrate', grade);

    if (grade === 'perfect') {
      soundEngine.playSecretUnlock();
    } else if (grade === 'good') {
      soundEngine.playHeal();
    } else {
      soundEngine.playClick();
    }
  }, [spawnKitchenBurst]);

  const handleResolveDish = useCallback(
    (action: CookAction): boolean => {
      if (phaseRef.current !== 'cooked' || !lockedGradeRef.current) return false;
      const grade = lockedGradeRef.current;
      const recipe = recipeRef.current;
      const origFish = usedFreshFishRef.current;
      const origCrop = usedFreshCropRef.current;
      const wasFreshIngredient = origFish || origCrop;
      const paidIngredientCost = paidIngredientCostRef.current;
      // Synchronously lock out re-entry BEFORE awarding coins/dish/XP
      phaseRef.current = 'idle';
      lockedGradeRef.current = null;
      usedFreshFishRef.current = false;
      usedFreshCropRef.current = false;
      paidIngredientCostRef.current = 0;

      const masteryStars: DishMasteryStars =
        grade === 'perfect' ? 3 : grade === 'good' ? 2 : 1;
      const outcome = recordCookOutcome(recipe.id, grade, action, {
        skipMastery: true,
        usedFreshIngredient: wasFreshIngredient,
        paidIngredientCost,
      });

      if (!outcome.ok) {
        phaseRef.current = 'cooked';
        lockedGradeRef.current = grade;
        usedFreshFishRef.current = origFish;
        usedFreshCropRef.current = origCrop;
        paidIngredientCostRef.current = paidIngredientCost;
        soundEngine.playHurt();
        showToast('warn', '存档写入失败', '存档写入失败，请清理存储空间后重试～');
        return false;
      }

      const nextMastery = recordDishCooked(recipe.id, masteryStars);
      setMasteryMap(nextMastery);
      setCookingState(outcome.state);
      setCoins(outcome.coinsTotal);
      if (outcome.petLevelInfo) {
        setPetLevelInfo(outcome.petLevelInfo);
      }
      setPhase('idle');
      setLockedGrade(null);
      setRamianUpgradedLastCook(false);
      setUsedFreshFishActive(false);
      setUsedFreshCropActive(false);
      setPaidIngredientCostActive(0);
      setPantryDishes(getPantryDishList());
      setEquippedMeal(getEquippedDungeonMealBuff());

      const titleTag = outcome.chefTitleUpgraded
        ? ` · 晋升「${outcome.nextChefTitle.title}」！`
        : '';

      if (action === 'pantry') {
        if (grade === 'perfect' || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
        spawnKitchenBurst('celebrate', grade);
        const bonusNote =
          outcome.pantryAddedCount > 1 ? '（樱花温泉茶亭 +1 份）' : '';
        showToast(
          'pantry',
          `已装盘入库「${recipe.name}」×${outcome.pantryAddedCount}${bonusNote}`,
          `已存入萌宠与便当食橱，可留给萌宠投喂、带进地牢或赠友 · 厨艺 +${outcome.chefXpGained} XP${titleTag}`
        );
      } else if (action === 'sell') {
        if (grade === 'perfect' || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
        spawnKitchenBurst('celebrate', grade);
        if (outcome.sellCapped) {
          if (outcome.coinsEarned <= 0) {
            showToast(
              'sell',
              '+0 蜜罐币（已达今日售卖上限）',
              `${COOK_GRADE_META[grade].shortLabel} · 鲜摘免费下锅无食材本金返还 · 厨艺 +${outcome.chefXpGained} XP（推荐装盘入库或投喂萌宠）${titleTag}`
            );
          } else {
            showToast(
              'sell',
              `今日摆摊满额 · 返还食材本金 +${outcome.coinsEarned} 蜜罐币`,
              `${COOK_GRADE_META[grade].shortLabel} · 厨艺 +${outcome.chefXpGained} XP（今日 ${DAILY_COOK_SELL_PROFIT_LIMIT} 份高利售卖已用完，推荐改选装盘入库或投喂萌宠）${titleTag}`
            );
          }
        } else {
          const net = outcome.coinsEarned - paidIngredientCost;
          showToast(
            grade === 'perfect' ? 'perfect' : 'sell',
            `售卖「${recipe.name}」+${outcome.coinsEarned} 蜜罐币（今日余 ${outcome.dailySellRemaining}/${DAILY_COOK_SELL_PROFIT_LIMIT}）`,
            `${COOK_GRADE_META[grade].shortLabel} · 净赚 +${net} 蜜罐币 · 厨艺 +${outcome.chefXpGained} XP${titleTag}`
          );
        }
      } else {
        if (outcome.petLeveledUp || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playCatMeow();
        }
        spawnKitchenBurst('pet', grade);
        const levelUpPart = outcome.petLeveledUp && outcome.petLevelInfo
          ? ` · 萌宠升至 Lv.${outcome.petLevelInfo.level}「${outcome.petLevelInfo.title}」并赠礼盒 +${outcome.levelUpGiftCoins} 蜜罐币！`
          : '';
        showToast(
          'pet',
          `萌宠品尝「${recipe.name}」亲密度 +${outcome.petXpGained} XP！`,
          `${stripKitchenEmojis(outcome.petReactionLine ?? '')}（小费 +${outcome.tastingTipCoins} 蜜罐币）${levelUpPart}${titleTag}`
        );
      }
      closeAfterSaveFailRef.current = false;
      return true;
    },
    [showToast, spawnKitchenBurst]
  );

  const handleClose = useCallback(() => {
    if (phaseRef.current === 'cooking') {
      const refundFish = usedFreshFishRef.current;
      const refundCrop = usedFreshCropRef.current;
      // Synchronously clear phase & ingredient refs BEFORE refunding to block double-refunds
      phaseRef.current = 'idle';
      lockedGradeRef.current = null;
      closeAfterSaveFailRef.current = false;
      usedFreshFishRef.current = false;
      usedFreshCropRef.current = false;
      paidIngredientCostRef.current = 0;
      refundCookingIngredients(
        recipeRef.current.id,
        refundFish,
        refundCrop
      );
      setUsedFreshFishActive(false);
      setUsedFreshCropActive(false);
      setPaidIngredientCostActive(0);
      const nextFish = getFreshFishStock();
      setFreshFishStock(nextFish);
      freshFishStockRef.current = nextFish;
      const nextCrop = getFreshCropStock();
      setFreshCropStock(nextCrop);
      freshCropStockRef.current = nextCrop;
      setCoins(getTownHoneyCoins());
      setPhase('idle');
      setLockedGrade(null);
    } else if (phaseRef.current === 'cooked') {
      // Never refund after grade reveal; auto-resolve cooked dish cleanly into pantry before closing
      if (!handleResolveDish('pantry')) {
        if (!closeAfterSaveFailRef.current) {
          closeAfterSaveFailRef.current = true;
          showToast(
            'warn',
            '存档写入失败',
            '浏览器存储已满或受限；请清理空间后重试，或再次点击关闭以放弃本次装盘并退出。'
          );
          return;
        }
        // Second close attempt: escape hatch so modal is never softlocked under permanent storage failure
        closeAfterSaveFailRef.current = false;
        phaseRef.current = 'idle';
        lockedGradeRef.current = null;
        usedFreshFishRef.current = false;
        usedFreshCropRef.current = false;
        paidIngredientCostRef.current = 0;
        setPhase('idle');
        setLockedGrade(null);
      }
    }
    setGiftingRecipeId(null);
    soundEngine.playClick();
    onClose();
  }, [handleResolveDish, onClose, showToast]);

  const recoverPantryFocus = useCallback(
    (consumedRecipeId: string, prevList: typeof pantryDishes, nextList: typeof pantryDishes) => {
      if (nextList.some((item) => item.recipe.id === consumedRecipeId)) return;
      window.requestAnimationFrame(() => {
        const modalEl = modalRef.current;
        const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
        if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
        const active = document.activeElement;
        const dropped =
          !active ||
          active === document.body ||
          active === document.documentElement ||
          !active.isConnected ||
          (active instanceof HTMLButtonElement && active.disabled);
        if (!dropped) return;
        let nextBtn: HTMLButtonElement | null = null;
        if (nextList.length > 0) {
          const prevIdx = prevList.findIndex((item) => item.recipe.id === consumedRecipeId);
          const nextId =
            nextList[Math.min(Math.max(prevIdx, 0), nextList.length - 1)]?.recipe.id;
          nextBtn = nextId
            ? pantrySectionRef.current?.querySelector<HTMLButtonElement>(
                `[data-pantry-equip="${nextId}"]`
              ) ?? null
            : null;
        }
        const target =
          nextBtn ??
          (cookStartBtnRef.current && !cookStartBtnRef.current.disabled
            ? cookStartBtnRef.current
            : null) ??
          firstRarityTabRef.current ??
          modalEl?.querySelector<HTMLElement>('.px-close') ??
          modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    },
    []
  );

  const handleEquipPantryDish = useCallback(
    (recipeId: string) => {
      const prevPantry = pantryDishesRef.current;
      const res = equipDungeonMealFromPantry(recipeId);
      if (!res.ok || !res.buff) {
        soundEngine.playHurt();
        showToast('warn', '食橱库存不足', '该料理已用完，重新烹饪并打包进便当盒吧！');
        return;
      }
      soundEngine.playSecretUnlock();
      const nextPantry = getPantryDishList();
      setPantryDishes(nextPantry);
      setEquippedMeal(getEquippedDungeonMealBuff());
      setGiftingRecipeId((prev) =>
        prev && nextPantry.some((item) => item.recipe.id === prev) ? prev : null
      );
      showToast(
        'pantry',
        `已设「${res.recipeName}」为地牢便当`,
        `${res.buff.name}（${res.buff.shortLabel}）将在下次进入地牢冒险时自动生效！`
      );
      recoverPantryFocus(recipeId, prevPantry, nextPantry);
    },
    [recoverPantryFocus, showToast]
  );

  const handleGiftPantryDish = useCallback(
    (friendId: FriendBondId, recipeId: string) => {
      const prevPantry = pantryDishesRef.current;
      const prevLevel = getFriendBondInfo(friendId).level;
      const res = giftCookedDishToFriend(friendId, recipeId);
      if (!res.ok) {
        soundEngine.playHurt();
        showToast('warn', '赠礼失败', stripKitchenEmojis(res.reply || '便当盒暂无该料理'));
        return;
      }
      const nextInfo = getFriendBondInfo(friendId);
      const leveledUp = nextInfo.level > prevLevel;
      if (leveledUp) {
        soundEngine.playSecretUnlock();
      } else {
        soundEngine.playMagicSparkle();
      }
      const nextPantry = getPantryDishList();
      setPantryDishes(nextPantry);
      setRamianLv5Active(getFriendBondInfo('ramian').level >= 5);
      setPerkSyncTick((n) => n + 1);
      setGiftingRecipeId((prev) =>
        prev && nextPantry.some((item) => item.recipe.id === prev) ? prev : null
      );
      const friendName = FRIEND_BOND_PROFILES[friendId]?.shortName ?? '亲友';
      const levelNote = leveledUp ? ` · 羁绊升至 Lv.${nextInfo.level}！` : '';
      showToast(
        res.isFavorite ? 'perfect' : 'pet',
        `已赠「${res.recipeName}」给${friendName}（${res.isFavorite ? '偏爱料理 ' : ''}+${res.xpGained} 羁绊${levelNote}）`,
        stripKitchenEmojis(res.reply)
      );
      recoverPantryFocus(recipeId, prevPantry, nextPantry);
    },
    [recoverPantryFocus, showToast]
  );

  const giftingRecipeIdRef = useRef(giftingRecipeId);
  giftingRecipeIdRef.current = giftingRecipeId;
  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;
  const handleLiftPotRef = useRef(handleLiftPot);
  handleLiftPotRef.current = handleLiftPot;
  const handleStartCookRef = useRef(handleStartCook);
  handleStartCookRef.current = handleStartCook;

  // Keyboard shortcuts: Topmost-dialog guarded, Escape blurs inputs / exits fullscreen first, then closes modal; Space / Enter locks fire heat or starts cook
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current ?? dialogRootRef.current)) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        const active = document.activeElement as HTMLElement | null;
        if (
          active &&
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
        if (giftingRecipeIdRef.current) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setGiftingRecipeId(null);
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn =
            modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleCloseRef.current();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const inInput =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (inInput || e.altKey || e.ctrlKey || e.metaKey) return;

      const isSpace = e.code === 'Space' || e.key === ' ';
      const isEnter = e.key === 'Enter';
      if (!isSpace && !isEnter) return;

      if (phaseRef.current === 'cooking') {
        if (e.repeat) return;
        e.preventDefault();
        handleLiftPotRef.current();
        return;
      }

      if (phaseRef.current === 'idle') {
        if (e.repeat) return;
        const interactiveControl = target?.closest?.(
          'button, a[href], summary, [role="button"]'
        ) as HTMLElement | null;
        if (
          Boolean(interactiveControl) &&
          target?.dataset.cookStart !== 'true' &&
          interactiveControl?.dataset.cookStart !== 'true' &&
          target?.dataset.recipeSelected !== 'true' &&
          interactiveControl?.dataset.recipeSelected !== 'true'
        ) {
          return;
        }
        if (isSpace && target?.dataset.kitchenControl === 'true') {
          return;
        }
        e.preventDefault();
        handleStartCookRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // 60fps Pixel Hearth + Timing Bar Canvas Loop (zero blur, dt-normalized, pauses on hidden tab, window blur, or dialog occlusion)
  useEffect(() => {
    if (!open) return;
    let mounted = true;
    let rafId = 0;
    let lastTs = performance.now();
    let steamAccum = 0;
    let pausedByOcclusion = isElementOccludedByBlockingDialog(
      modalRef.current ?? dialogRootRef.current
    );
    let pausedByBlur = false;

    const frame = (now: number) => {
      rafId = 0;
      if (!mounted || document.hidden || pausedByOcclusion || pausedByBlur) return;
      rafId = window.requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const step = dt * 60;

      const currentPhase = phaseRef.current;
      const currentRecipe = recipeRef.current;

      // Advance needle smoothly at recipe.cookSpeed bar-widths/sec
      if (currentPhase === 'cooking') {
        let nextPos =
          needlePosRef.current + needleDirRef.current * currentRecipe.cookSpeed * dt;
        if (nextPos >= 0.985) {
          nextPos = 0.985 - (nextPos - 0.985);
          needleDirRef.current = -1;
        } else if (nextPos <= 0.015) {
          nextPos = 0.015 + (0.015 - nextPos);
          needleDirRef.current = 1;
        }
        needlePosRef.current = Math.max(0.015, Math.min(0.985, nextPos));
      }

      const reducedMotion = isPixelcoreReducedMotion();

      // Ambient cozy steam wisps from copper pot (skipped under reduced motion)
      if (!reducedMotion) {
        steamAccum += dt;
        const steamIntervalSec = currentPhase === 'cooking' ? 10 / 60 : 28 / 60;
        if (steamAccum >= steamIntervalSec) {
          steamAccum -= steamIntervalSec;
          if (steamAccum > steamIntervalSec) steamAccum = 0;
          const list = particlesRef.current;
          list.push({
            x: CANVAS_W / 2 + (Math.random() - 0.5) * 58,
            y: 84,
            vx: (Math.random() - 0.5) * 0.25,
            vy: currentPhase === 'cooking' ? -0.95 : -0.5,
            kind: 'steam',
            color: currentPhase === 'cooking' ? '#fff7ed' : '#fed7aa',
            life: 0,
            maxLife: currentPhase === 'cooking' ? 38 : 48,
            size: currentPhase === 'cooking' ? 6 : 4,
          });
          if (list.length > 80) {
            list.splice(0, list.length - 80);
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          const freshBoostKind: 'none' | 'fish' | 'crop' =
            currentPhase === 'idle'
              ? isSeafoodRecipe(currentRecipe.id) && freshFishStockRef.current > 0
                ? 'fish'
                : isFarmProduceRecipe(currentRecipe.id) &&
                    freshCropStockRef.current > 0
                  ? 'crop'
                  : 'none'
              : usedFreshFishRef.current
                ? 'fish'
                : usedFreshCropRef.current
                  ? 'crop'
                  : 'none';
          const effectiveGoldW =
            freshBoostKind !== 'none'
              ? Math.min(0.45, currentRecipe.goldZoneWidth * 1.25)
              : currentRecipe.goldZoneWidth;
          drawBrickHearthScene(
            ctx,
            reducedMotion ? 0 : now,
            currentRecipe,
            currentPhase,
            lockedGradeRef.current,
            needlePosRef.current,
            goldCenterRef.current,
            effectiveGoldW
          );

          // Update & render crisp pixel particles (60Hz baseline via step = dt * 60)
          const list = particlesRef.current;
          if (list.length > 80) {
            list.splice(0, list.length - 80);
          }
          for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.life += step;
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.kind === 'spark') {
              p.vy += 0.04 * step;
            }
            if (p.life >= p.maxLife) {
              list.splice(i, 1);
              continue;
            }
            if (reducedMotion && p.kind === 'steam') {
              continue;
            }
            const alpha = Math.max(0, 1 - p.life / p.maxLife);
            ctx.save();
            try {
              ctx.globalAlpha = alpha;
              if (p.kind === 'star') {
                drawPixelStar(ctx, p.x, p.y, p.color, p.size);
              } else if (p.kind === 'heart') {
                drawPixelHeart(ctx, p.x, p.y, p.color, p.size);
              } else if (p.kind === 'spark') {
                ctx.fillStyle = p.color;
                ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
              } else {
                const s = Math.max(2, Math.round(p.size));
                ctx.fillStyle = p.color;
                ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
                ctx.fillRect(
                  Math.round(p.x - s / 2 + 2),
                  Math.round(p.y - s / 2 - 2),
                  Math.max(2, s - 2),
                  Math.max(2, s - 2)
                );
              }
            } finally {
              ctx.restore();
            }
          }
        }
      }
    };

    const syncLoopState = () => {
      if (!mounted) return;
      if (document.hidden || pausedByOcclusion || pausedByBlur) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const onVisibilityChange = () => {
      syncLoopState();
    };
    const onWindowBlur = () => {
      pausedByBlur = true;
      syncLoopState();
    };
    const onWindowFocus = () => {
      pausedByBlur = false;
      syncLoopState();
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(() => {
      if (!mounted) return;
      pausedByOcclusion = isElementOccludedByBlockingDialog(
        modalRef.current ?? dialogRootRef.current
      );
      syncLoopState();
    });

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    syncLoopState();
    return () => {
      mounted = false;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [open]);

  const chefTitle = useMemo(
    () => getChefTitle(cookingState.totalCooked),
    [cookingState.totalCooked]
  );

  const masterySummary = useMemo(
    () => computeKitchenMasterySummary(masteryMap),
    [masteryMap]
  );

  const ripePlotCount = useMemo(
    () => farmSave.plots.filter((p) => p.stage === 2).length,
    [farmSave.plots]
  );

  const caughtFishSpeciesCount = useMemo(
    () => getCanonicalUniqueFishCount(townMeta),
    [townMeta]
  );

  const totalPantryCount = useMemo(
    () => pantryDishes.reduce((sum, item) => sum + item.count, 0),
    [pantryDishes]
  );

  const masteryFilterCounts = useMemo(() => {
    let freshFree = 0;
    let threeStar = 0;
    let uncooked = 0;
    for (const r of COOKING_RECIPES) {
      const isSeafood = isSeafoodRecipe(r.id);
      const isFreshReady =
        (isSeafood && freshFishStock > 0) ||
        (!isSeafood && isFarmProduceRecipe(r.id) && freshCropStock > 0);
      if (isFreshReady) freshFree += 1;
      const rec = masteryMap[r.id];
      if ((rec?.bestStars ?? 0) >= 3) threeStar += 1;
      if ((rec?.cookCount ?? 0) === 0) uncooked += 1;
    }
    return {
      all: COOKING_RECIPES.length,
      freshFree,
      threeStar,
      uncooked,
    };
  }, [freshFishStock, freshCropStock, masteryMap]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COOKING_RECIPES.filter((r) => {
      if (rarityFilter !== 'all' && r.rarity !== rarityFilter) return false;
      if (masteryFilter === 'freshFree') {
        const isSeafood = isSeafoodRecipe(r.id);
        const isFreshReady =
          (isSeafood && freshFishStock > 0) ||
          (!isSeafood && isFarmProduceRecipe(r.id) && freshCropStock > 0);
        if (!isFreshReady) return false;
      } else if (masteryFilter === 'threeStar') {
        if ((masteryMap[r.id]?.bestStars ?? 0) < 3) return false;
      } else if (masteryFilter === 'uncooked') {
        if ((masteryMap[r.id]?.cookCount ?? 0) > 0) return false;
      }
      if (q) {
        const hay = `${r.name} ${r.ingredientsLabel} ${r.desc}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    rarityFilter,
    masteryFilter,
    searchQuery,
    freshFishStock,
    freshCropStock,
    masteryMap,
  ]);

  const activeRewards = useMemo(() => {
    void perkSyncTick;
    if (!lockedGrade) return null;
    return computeDishRewards(selectedRecipe, lockedGrade);
  }, [selectedRecipe, lockedGrade, perkSyncTick]);

  const perfectPreview = useMemo(() => {
    void perkSyncTick;
    return computeDishRewards(selectedRecipe, 'perfect');
  }, [selectedRecipe, perkSyncTick]);

  if (!open) return null;

  const selectedIsSeafood = isSeafoodRecipe(selectedRecipe.id);
  const willUseFreshFish = selectedIsSeafood && freshFishStock > 0;
  const selectedIsFarmProduce =
    !selectedIsSeafood && isFarmProduceRecipe(selectedRecipe.id);
  const willUseFreshCrop = selectedIsFarmProduce && freshCropStock > 0;
  const activeFreshBoostKind: 'none' | 'fish' | 'crop' =
    phase === 'idle'
      ? willUseFreshFish
        ? 'fish'
        : willUseFreshCrop
          ? 'crop'
          : 'none'
      : usedFreshFishActive
        ? 'fish'
        : usedFreshCropActive
          ? 'crop'
          : 'none';
  const canStartCook =
    willUseFreshFish ||
    willUseFreshCrop ||
    coins >= selectedRecipe.ingredientCost;
  const sellStatus = getTodayCookSellStatus(cookingState);
  const pantryPackQty = hasSakuraGazebo ? 2 : 1;
  const selectedRarityMeta = TOWN_RARITY_META[selectedRecipe.rarity];
  const speedStars =
    selectedRecipe.rarity === 'legendary'
      ? 4
      : selectedRecipe.rarity === 'epic'
        ? 3
        : selectedRecipe.rarity === 'rare'
          ? 2
          : 1;

  const chefProgressPct =
    chefTitle.nextThreshold !== null && chefTitle.nextThreshold > 0
      ? Math.min(100, Math.round((cookingState.totalCooked / chefTitle.nextThreshold) * 100))
      : 100;
  const petXpProgressPct = petLevelInfo.isMaxLevel
    ? 100
    : petLevelInfo.xpNeededForNext > 0
      ? Math.min(100, Math.round((petLevelInfo.xpIntoLevel / petLevelInfo.xpNeededForNext) * 100))
      : 0;

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇·治愈像素烹饪厨房' : '东东小镇·治愈像素烹饪厨房'}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        data-esc-substate={giftingRecipeId ? 'true' : undefined}
        className="px-modal h-[min(100%,760px)] max-h-full w-full max-w-5xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Single-Line Brick-Hearth & Copper Header (zero subtitles) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#462410]">
              <PixelUiIcon name="firework" size={16} />
            </div>
            <h2 className="truncate text-base font-black tracking-wide text-[#fff3d1] sm:text-lg">
              像素厨房
            </h2>
            <span
              className="px-badge hidden shrink-0 !py-0.5 text-[11px] sm:inline-flex"
              style={{
                backgroundColor: chefTitle.badgeBg,
                borderColor: '#2a170b',
                color: chefTitle.badgeText,
              }}
            >
              <PixelUiIcon name="crown" size={11} />
              <span>{chefTitle.title}</span>
            </span>
            <span
              className="px-plate hidden shrink-0 !py-0.5 text-[11px] tabular-nums md:inline-flex"
              title={`累计烹饪 ${masterySummary.totalCooked} 次`}
            >
              <PixelUiIcon name="star" size={11} />
              <span>
                厨艺精通 {masterySummary.discoveredDishes}/{masterySummary.totalDishes} · 三星{' '}
                {masterySummary.threeStarDishes} 道
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="px-plate !py-0.5">
              <PixelUiIcon name="honey" size={13} />
              <span className="text-xs font-black tabular-nums text-[#fef08a]">{coins}</span>
            </div>
            <button
              type="button"
              data-kitchen-control="true"
              onClick={handleClose}
              aria-label="关闭像素烹饪厨房"
              className="px-close"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Compact Single-Strip Farm, Pond Fresh Fish & Stall Status Bar */}
        <div className="no-scrollbar flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b-2 border-[#2a170b] bg-[#ebd1a1] px-3 py-1 text-[11px] sm:px-4 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:overflow-x-auto [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-1.5">
          <div className="flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1">
            <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#e6f7ec] px-1.5 py-0.5 font-bold text-[#14532d] [@media(max-height:480px)]:hidden">
              <PixelUiIcon name="spring" size={11} />
              <span>农场收获</span>
              <strong className="font-black tabular-nums">{farmSave.totalHarvested}</strong>
              {ripePlotCount > 0 && (
                <span className="ml-1.5 border-l-2 border-[#2a170b]/30 pl-1.5 font-black tabular-nums text-[#15803d]">
                  {ripePlotCount} 块熟透
                </span>
              )}
            </span>

            <span
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-2 border-[#0369a1] bg-[#e0f2fe] px-1.5 py-0.5 font-bold text-[#0c4a6e]"
              title="钓获鱼类自动补充鲜鱼库存，制作海鲜菜谱时免食材费并加宽 25% 完美火候区"
            >
              <PixelUiIcon name="sparkle" size={11} />
              <span>鲜鱼库存</span>
              <strong className="font-black tabular-nums text-[#0369a1]">
                ×{freshFishStock}
              </strong>
              <span className="hidden text-[11px] font-bold text-[#0369a1] sm:inline [@media(max-height:480px)]:hidden">
                (鱼鉴 {caughtFishSpeciesCount}/{FISH_SPECIES.length})
              </span>
            </span>

            <span
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-2 border-[#15803d] bg-[#dcfce7] px-1.5 py-0.5 font-bold text-[#14532d]"
              title="收获成熟农场作物自动补充鲜蔬库存，制作农产菜谱时免食材费并加宽 25% 完美火候区"
            >
              <PixelUiIcon name="spring" size={11} />
              <span>鲜蔬库存</span>
              <strong className="font-black tabular-nums text-[#15803d]">
                ×{freshCropStock}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-2 border-[#2a170b] bg-[#fef3c7] px-1.5 py-0.5 font-black tabular-nums text-[#78350f]">
              <PixelUiIcon name="coin" size={11} />
              <span>今日摆摊余 {sellStatus.remainingToday}/{sellStatus.limit}</span>
            </span>
            {ramianLv5Active && (
              <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#dbeafe] px-1.5 py-0.5 font-black text-[#1e3a8a] [@media(max-height:480px)]:hidden">
                <PixelUiIcon name="star" size={11} />
                <span>拉面 Lv.5 保底高星</span>
              </span>
            )}
          </div>
        </div>

        {/* Compact Dismissible Toast Banner */}
        {toast && (
          <div
            key={toast.id}
            role={toast.kind === 'warn' ? 'alert' : 'status'}
            aria-live={toast.kind === 'warn' ? 'assertive' : 'polite'}
            className={`px-card mx-3 mt-1.5 flex shrink-0 items-center justify-between gap-2 px-3 py-1.5 text-[11px] sm:mx-4 [[data-px-fullscreen=true]_&]:mx-5 ${
              toast.kind === 'perfect'
                ? '!bg-[#fef3c7] !text-[#451a03]'
                : toast.kind === 'pantry'
                  ? '!bg-[#ede9fe] !text-[#4c1d95]'
                  : toast.kind === 'pet'
                    ? '!bg-[#ffe4e6] !text-[#881337]'
                    : toast.kind === 'warn'
                      ? '!bg-[#fee2e2] !text-[#7f1d1d]'
                      : '!bg-[#dcfce7] !text-[#14532d]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon
                name={
                  toast.kind === 'warn'
                    ? 'warning'
                    : toast.kind === 'pantry'
                      ? 'chest'
                      : toast.kind === 'pet'
                        ? 'paw'
                        : toast.kind === 'perfect'
                          ? 'sparkle'
                          : 'coin'
                }
                size={14}
                className="shrink-0"
              />
              <div className="min-w-0 truncate">
                <strong className="font-black">{toast.title}</strong>
                <span className="ml-1.5 font-semibold opacity-90">{toast.detail}</span>
              </div>
            </div>
            <button
              type="button"
              data-kitchen-control="true"
              onClick={() => {
                setToast(null);
                window.requestAnimationFrame(() => {
                  const modalEl = modalRef.current;
                  const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                  if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) {
                    return;
                  }
                  const active = document.activeElement;
                  const dropped =
                    !active ||
                    active === document.body ||
                    active === document.documentElement ||
                    !active.isConnected ||
                    (active instanceof HTMLButtonElement && active.disabled);
                  if (!dropped) return;
                  const target =
                    (cookStartBtnRef.current && !cookStartBtnRef.current.disabled
                      ? cookStartBtnRef.current
                      : null) ??
                    firstRarityTabRef.current ??
                    modalEl?.querySelector<HTMLElement>('.px-close') ??
                    modalEl;
                  if (target && target.isConnected) target.focus({ preventScroll: true });
                });
              }}
              aria-label="关闭提示"
              className="shrink-0 border border-[#2a170b]/40 bg-white/50 px-1.5 py-0.5 text-[10px] font-black hover:bg-white/80"
            >
              ×
            </button>
          </div>
        )}

        {/* Main 2-Column Kitchen Body (independent scroll on lg so 1280x610 has zero overflow; expands in fullscreen) */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2 lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-2 lg:overflow-hidden sm:p-2 [@media(max-height:480px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-12 [@media(max-height:480px)_and_(min-width:520px)]:grid-rows-[minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:520px)]:gap-2 [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:p-1.5 [[data-px-fullscreen=true]_&]:gap-4 [[data-px-fullscreen=true]_&]:p-4">
          {/* LEFT: 12-Recipe Illustrated Cookbook + Pinned Cooked Dish Pantry */}
          <div className="order-2 flex shrink-0 flex-col gap-2 lg:order-1 lg:col-span-7 lg:min-h-0 lg:shrink lg:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:order-2 [@media(max-height:480px)_and_(min-width:520px)]:col-span-7 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:!overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:gap-1 [[data-px-fullscreen=true]_&]:gap-3">
            {/* Cookbook Filter Row */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#3b210e] sm:text-sm">
                <PixelUiIcon name="book" size={15} />
                <span className="tabular-nums">
                  暖炉料理图鉴 ({filteredRecipes.length}/{COOKING_RECIPES.length})
                </span>
                <button
                  type="button"
                  data-kitchen-control="true"
                  onClick={() => {
                    soundEngine.playClick();
                    pantrySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  title="快速定位到底部便当食橱（装备地牢便当或赠给亲友）"
                  className="px-btn hidden items-center gap-1 !border-[#4c1d95] !bg-[#ede9fe] !bg-none !px-1.5 !py-0.5 !text-[10px] !text-[#4c1d95] [@media(max-height:480px)_and_(min-width:520px)]:inline-flex"
                >
                  <PixelUiIcon name="chest" size={11} />
                  <span className="tabular-nums">便当 ×{totalPantryCount}</span>
                </button>
              </div>

              <div
                role="tablist"
                aria-label="料理稀有度筛选"
                onKeyDown={(e) => {
                  if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.altKey || e.ctrlKey || e.metaKey) return;
                  const order: readonly ('all' | RarityTier)[] = [
                    'all',
                    'common',
                    'rare',
                    'epic',
                    'legendary',
                  ];
                  const tabs = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                  );
                  const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
                  const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(rarityFilter);
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % order.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx = (curIdx - 1 + order.length) % order.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = order.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  soundEngine.playClick();
                  setRarityFilter(order[nextIdx]);
                  tabs[nextIdx]?.focus({ preventScroll: true });
                }}
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'common', label: '普通' },
                    { id: 'rare', label: '稀有' },
                    { id: 'epic', label: '史诗' },
                    { id: 'legendary', label: '传说' },
                  ] as const
                ).map((tab) => {
                  const active = rarityFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`kitchen-rarity-tab-${tab.id}`}
                      ref={tab.id === 'all' ? firstRarityTabRef : undefined}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls="kitchen-recipe-panel"
                      tabIndex={active ? 0 : -1}
                      data-kitchen-control="true"
                      data-active={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setRarityFilter(tab.id);
                      }}
                      className="px-tab !px-2 !py-0.5 !text-[11px]"
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Recipe Search + Mastery Filter Pills */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:hidden">
              <div
                role="group"
                aria-label="料理熟练度筛选"
                onKeyDown={(e) => {
                  if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.altKey || e.ctrlKey || e.metaKey) return;
                  const order: readonly ('all' | 'freshFree' | 'threeStar' | 'uncooked')[] = [
                    'all',
                    'freshFree',
                    'threeStar',
                    'uncooked',
                  ];
                  const btns = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('button')
                  );
                  const focusedIdx = btns.findIndex((btn) => btn === document.activeElement);
                  const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(masteryFilter);
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % order.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx = (curIdx - 1 + order.length) % order.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = order.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  soundEngine.playClick();
                  setMasteryFilter(order[nextIdx]);
                  btns[nextIdx]?.focus({ preventScroll: true });
                }}
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'all', label: '全部食谱', count: masteryFilterCounts.all },
                    { id: 'freshFree', label: '可鲜摘零币', count: masteryFilterCounts.freshFree },
                    { id: 'threeStar', label: '已三星', count: masteryFilterCounts.threeStar },
                    { id: 'uncooked', label: '未烹饪', count: masteryFilterCounts.uncooked },
                  ] as const
                ).map((pill) => {
                  const active = masteryFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      data-kitchen-control="true"
                      data-active={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setMasteryFilter(pill.id);
                      }}
                      className="px-tab inline-flex items-center gap-1 !px-2 !py-0.5 !text-[11px]"
                    >
                      <span>{pill.label}</span>
                      <span className="tabular-nums opacity-80">{pill.count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-1.5 h-3 w-3 text-[#754a26]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜菜名/配料..."
                  aria-label="搜索食谱"
                  className="h-6 w-32 border-2 border-[#2a170b] bg-[#fffdf7] pl-5 pr-5 text-[11px] font-bold text-[#3b210e] placeholder:text-[#a1784e] focus:bg-white focus:outline-none sm:w-36"
                />
                {searchQuery && (
                  <button
                    type="button"
                    data-kitchen-control="true"
                    onClick={() => {
                      setSearchQuery('');
                      window.requestAnimationFrame(() => {
                        const modalEl = modalRef.current;
                        const ownDialog =
                          modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                        if (
                          !ownDialog ||
                          !ownDialog.isConnected ||
                          !isElementTopmostDialog(ownDialog)
                        ) {
                          return;
                        }
                        const active = document.activeElement;
                        const dropped =
                          !active ||
                          active === document.body ||
                          active === document.documentElement ||
                          !active.isConnected ||
                          (active instanceof HTMLButtonElement && active.disabled);
                        if (!dropped) return;
                        const target = searchInputRef.current;
                        if (target && target.isConnected) target.focus({ preventScroll: true });
                      });
                    }}
                    aria-label="清空食谱搜索"
                    className="absolute right-1 text-[11px] font-black leading-none text-[#754a26] hover:text-[#3b210e]"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Recipe Grid */}
            <div
              id="kitchen-recipe-panel"
              role="tabpanel"
              aria-labelledby={`kitchen-rarity-tab-${rarityFilter}`}
              className="grid min-h-0 flex-1 grid-cols-1 content-start gap-2 pr-0.5 sm:grid-cols-2 lg:max-h-none lg:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:!flex-none [@media(max-height:480px)_and_(min-width:520px)]:!overflow-visible [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [[data-px-fullscreen=true]_&]:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-2.5"
            >
              {filteredRecipes.length === 0 ? (
                <div className="px-card col-span-full flex flex-col items-center justify-center gap-2 p-5 text-center">
                  <div className="text-xs font-black text-[#3b210e]">
                    暂无符合当前筛选条件的食谱
                  </div>
                  <div className="text-[11px] font-bold text-[#754a26]">
                    {masteryFilter === 'freshFree'
                      ? '收获农场熟作物或池塘钓鱼补充库存后，即可解锁鲜摘零币下锅。'
                      : '尝试切换筛选标签或清空关键词查看全部 12 道暖炉料理。'}
                  </div>
                  <button
                    type="button"
                    data-kitchen-control="true"
                    onClick={() => {
                      soundEngine.playClick();
                      setRarityFilter('all');
                      setMasteryFilter('all');
                      setSearchQuery('');
                      window.requestAnimationFrame(() => {
                        const modalEl = modalRef.current;
                        const ownDialog =
                          modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                        if (
                          !ownDialog ||
                          !ownDialog.isConnected ||
                          !isElementTopmostDialog(ownDialog)
                        ) {
                          return;
                        }
                        const active = document.activeElement;
                        const dropped =
                          !active ||
                          active === document.body ||
                          active === document.documentElement ||
                          !active.isConnected ||
                          (active instanceof HTMLButtonElement && active.disabled);
                        if (!dropped) return;
                        const target = firstRarityTabRef.current;
                        if (target && target.isConnected) target.focus({ preventScroll: true });
                      });
                    }}
                    className="px-btn !px-3 !py-1 !text-[11px]"
                  >
                    重置筛选
                  </button>
                </div>
              ) : (
                filteredRecipes.map((recipe) => {
                const isSelected = recipe.id === selectedRecipe.id;
                const rarityMeta = TOWN_RARITY_META[recipe.rarity];
                const dishMastery = masteryMap[recipe.id];
                const cookedCount = dishMastery?.cookCount ?? 0;
                const bestStars = dishMastery?.bestStars ?? 0;
                const okRewards = computeDishRewards(recipe, 'ok');
                const perfectRewards = computeDishRewards(recipe, 'perfect');
                const minSell = okRewards.sellCoins;
                const maxSell = perfectRewards.sellCoins;
                const baseProfit = okRewards.netProfit;
                const locked = phase !== 'idle';
                const isSeafood = isSeafoodRecipe(recipe.id);
                const freeSeafoodReady = isSeafood && freshFishStock > 0;
                const isFarmProduce =
                  !isSeafood && isFarmProduceRecipe(recipe.id);
                const freeCropReady = isFarmProduce && freshCropStock > 0;

                return (
                  <button
                    key={recipe.id}
                    type="button"
                    aria-pressed={isSelected}
                    data-recipe-selected={isSelected ? 'true' : undefined}
                    disabled={locked && !isSelected}
                    onClick={() => {
                      if (phase !== 'idle') return;
                      soundEngine.playClick();
                      setSelectedRecipeId(recipe.id);
                    }}
                    className={`px-card group flex flex-col p-2 [@media(max-height:480px)_and_(min-width:520px)]:p-1.5 text-left transition-transform ${
                      isSelected
                        ? '!bg-[#fef0b8] ring-2 ring-[#e7a93b]'
                        : 'hover:brightness-105'
                    } ${locked && !isSelected ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fef3c7] shadow-[inset_0_2px_0_rgba(255,255,255,0.6)]">
                          <PixelUiIcon name={getRecipePixelIcon(recipe)} size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[#3b210e]">
                            {recipe.name}
                          </div>
                          <div className="truncate text-[11px] font-bold text-[#754a26]">
                            {recipe.ingredientsLabel}
                          </div>
                        </div>
                      </div>

                      <span
                        className="shrink-0 border-2 px-1.5 py-0.5 text-[11px] font-black leading-none"
                        style={{
                          backgroundColor: rarityMeta.bgColor,
                          borderColor: '#2a170b',
                          color: rarityMeta.textColor,
                        }}
                      >
                        {rarityMeta.label}
                      </span>
                    </div>

                    {isSeafood && (
                      <div
                        title="鲜鱼免费下锅 · 完美火候 +25%"
                        className={`mt-1.5 mb-1.5 flex flex-nowrap items-center justify-between gap-1 border px-1.5 py-0.5 text-[10px] font-black leading-tight ${
                          freeSeafoodReady
                            ? 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]'
                            : 'border-[#7dd3fc] bg-[#f0f9ff] text-[#0369a1]'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-0.5">
                          <PixelUiIcon name="sparkle" size={10} className="shrink-0" />
                          <span className="truncate">鲜鱼免费 · 火候+25%</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap tabular-nums">
                          鲜鱼库存 ×{freshFishStock}
                        </span>
                      </div>
                    )}

                    {isFarmProduce && (
                      <div
                        title="鲜蔬免费下锅 · 完美火候 +25%"
                        className={`mt-1.5 mb-1.5 flex flex-nowrap items-center justify-between gap-1 border px-1.5 py-0.5 text-[10px] font-black leading-tight ${
                          freeCropReady
                            ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                            : 'border-[#86efac] bg-[#f0fdf4] text-[#15803d]'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-0.5">
                          <PixelUiIcon name="spring" size={10} className="shrink-0" />
                          <span className="truncate">鲜蔬免费 · 火候+25%</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap tabular-nums">
                          鲜蔬库存 ×{freshCropStock}
                        </span>
                      </div>
                    )}

                    {!isSeafood && !isFarmProduce && (
                      <div className="mt-1.5 mb-1.5 flex flex-wrap items-center justify-between gap-1 border border-[#d97706] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black leading-tight text-[#92400e]">
                        <span className="inline-flex items-center gap-0.5">
                          <PixelUiIcon name="star" size={10} />
                          <span>秘制招牌 · 现采食材烹制</span>
                        </span>
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-1 border-t-2 border-[#d4a36a] pt-1 text-[11px] font-bold tabular-nums">
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          freeSeafoodReady
                            ? 'text-[#0369a1]'
                            : freeCropReady
                              ? 'text-[#15803d]'
                              : 'text-[#9a3412]'
                        }`}
                      >
                        {freeSeafoodReady ? (
                          <span>鲜鱼免费 (省 {recipe.ingredientCost} 币)</span>
                        ) : freeCropReady ? (
                          <span>鲜蔬免费 (省 {recipe.ingredientCost} 币)</span>
                        ) : (
                          <>
                            <span>食材 -{recipe.ingredientCost}</span>
                            <PixelUiIcon name="honey" size={10} />
                          </>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[#15803d]">
                        <span>售 {minSell}~{maxSell}</span>
                        <PixelUiIcon name="honey" size={10} />
                        <span>(+{baseProfit}+)</span>
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-1 text-[11px]">
                      <span className="inline-flex items-center gap-0.5 font-bold tabular-nums text-[#be185d]">
                        <PixelUiIcon name="paw" size={10} />
                        <span>萌宠 +{recipe.petXp}~{Math.round(recipe.petXp * 1.4)}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {bestStars > 0 && (
                          <span
                            className={`border px-1 py-0.2 font-black tracking-tight ${
                              bestStars >= 3
                                ? 'border-[#b45309] bg-[#fef08a] text-[#92400e]'
                                : bestStars === 2
                                  ? 'border-[#c2410c] bg-[#ffedd5] text-[#9a3412]'
                                  : 'border-[#64748b] bg-[#f1f5f9] text-[#334155]'
                            }`}
                            title={`最高星级：${bestStars} 星`}
                          >
                            {'★'.repeat(bestStars)}
                          </span>
                        )}
                        {cookedCount > 0 ? (
                          <span className="border border-[#2a170b] bg-[#fde68a] px-1 py-0.2 font-black tabular-nums text-[#451a03]">
                            已烹 {cookedCount} 次
                          </span>
                        ) : (
                          <span className="border border-[#ba8447] bg-[#f3e5cc] px-1 py-0.2 font-bold text-[#754a26]">
                            未烹饪
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
              )}
            </div>

            {/* Pinned Compact Cooked Dish Pantry (Always visible: 设为地牢便当 + 赠给亲友) */}
            <div
              ref={pantrySectionRef}
              className="px-card shrink-0 p-2 [@media(max-height:480px)_and_(min-width:520px)]:p-1.5 [[data-px-fullscreen=true]_&]:p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-[#d4a36a] pb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#3b210e]">
                  <PixelUiIcon name="chest" size={14} />
                  <span>便当食橱</span>
                  <span className="border border-[#2a170b] bg-[#ede9fe] px-1.5 py-0.2 text-[11px] font-black tabular-nums text-[#4c1d95]">
                    {totalPantryCount} 份
                  </span>
                </div>

                {equippedMeal ? (
                  <span className="inline-flex max-w-full items-center gap-1 border-2 border-[#2a170b] bg-[#fef3c7] px-1.5 py-0.5 text-[11px] font-black text-[#78350f]">
                    <PixelUiIcon name="dungeon" size={11} />
                    <span className="truncate">
                      当前地牢便当：{equippedMeal.recipeName}（{equippedMeal.buff.shortLabel}）
                    </span>
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-[#754a26]">
                    未装备地牢便当 · 打包菜品可在此备战或赠友
                  </span>
                )}
              </div>

              {pantryDishes.length === 0 ? (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-[#754a26] [@media(max-height:480px)_and_(min-width:520px)]:hidden">
                  <span>
                    食橱暂无料理——出锅后点「打包进便当盒」，即可一键「设为地牢便当」或「赠给亲友」。
                  </span>
                </div>
              ) : (
                <div className="mt-1.5 grid grid-cols-1 gap-1.5 pr-0.5 lg:max-h-[112px] lg:overflow-y-auto [[data-px-fullscreen=true]_&]:lg:max-h-[208px] [[data-px-fullscreen=true]_&]:grid-cols-2">
                  {pantryDishes.map(({ recipe, count, buff }) => {
                    const isGiftOpen = giftingRecipeId === recipe.id;
                    return (
                      <div
                        key={recipe.id}
                        className="border-2 border-[#2a170b] bg-[#fffdf7] px-2 py-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <PixelUiIcon name={getRecipePixelIcon(recipe)} size={14} />
                            <span className="truncate text-xs font-black text-[#3b210e]">
                              {recipe.name}
                            </span>
                            <span className="shrink-0 border border-[#2a170b] bg-[#fde68a] px-1 text-[10px] font-black tabular-nums text-[#451a03]">
                              ×{count}
                            </span>
                            <span className="hidden truncate text-[10px] font-bold text-[#6d28d9] sm:inline">
                              {buff.shortLabel}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              data-kitchen-control="true"
                              data-pantry-equip={recipe.id}
                              onClick={() => handleEquipPantryDish(recipe.id)}
                              className="px-btn !bg-[#6d48c7] !bg-none !px-2 !py-0.5 !text-[10px] !text-white"
                              title={`${buff.name}：${buff.desc}`}
                            >
                              <PixelUiIcon name="dungeon" size={11} />
                              <span>设为地牢便当</span>
                            </button>
                            <button
                              type="button"
                              data-kitchen-control="true"
                              aria-pressed={isGiftOpen}
                              aria-expanded={isGiftOpen}
                              onClick={() => {
                                soundEngine.playClick();
                                setGiftingRecipeId((prev) =>
                                  prev === recipe.id ? null : recipe.id
                                );
                              }}
                              className={`px-btn !bg-none !px-2 !py-0.5 !text-[10px] !text-white ${
                                isGiftOpen ? '!bg-[#be185d]' : '!bg-[#e8587a]'
                              }`}
                            >
                              <PixelUiIcon name="heart" size={11} />
                              <span>赠给亲友</span>
                            </button>
                          </div>
                        </div>

                        {isGiftOpen && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-[#e5c687] pt-1.5">
                            <span className="text-[10px] font-black text-[#754a26]">
                              选择亲友：
                            </span>
                            {FRIEND_BOND_IDS.map((fid) => {
                              const profile = FRIEND_BOND_PROFILES[fid];
                              const fav = isFriendFavoriteRecipe(fid, recipe);
                              return (
                                <button
                                  key={fid}
                                  type="button"
                                  data-kitchen-control="true"
                                  onClick={() => handleGiftPantryDish(fid, recipe.id)}
                                  className={`border-2 px-1.5 py-0.5 text-[10px] font-black transition-transform hover:-translate-y-0.5 ${
                                    fav
                                      ? 'border-[#b45309] bg-[#fef08a] text-[#78350f]'
                                      : 'border-[#2a170b] bg-[#fff5db] text-[#3b210e]'
                                  }`}
                                  title={
                                    fav
                                      ? `${profile.shortName}最爱这道菜！赠礼大幅提升羁绊`
                                      : `赠给${profile.shortName}提升羁绊`
                                  }
                                >
                                  {profile.shortName}
                                  {fav ? ' ★最爱' : ''}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: 黄金火候烹饪灶台 (Interactive 60fps Timing-Bar Mini-Game) */}
          <div className="order-1 flex shrink-0 flex-col gap-1.5 pr-0.5 lg:order-2 lg:col-span-5 lg:min-h-0 lg:shrink lg:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:order-1 [@media(max-height:480px)_and_(min-width:520px)]:col-span-5 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [[data-px-fullscreen=true]_&]:gap-3">
            <div ref={stoveSectionRef} className="px-card flex shrink-0 flex-col overflow-hidden">
              {/* Hearth Title Strip */}
              <div className="flex items-center justify-between border-b-2 border-[#2a170b] bg-[#6b3d1e] px-2.5 py-1 text-[#fff3d1] [@media(max-height:480px)]:py-0.5 [[data-px-fullscreen=true]_&]:px-3 [[data-px-fullscreen=true]_&]:py-1.5">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="firework" size={14} />
                  <span>黄金火候烹饪灶台</span>
                </div>
                <span className="px-plate !py-0.5 !text-[10px]">
                  <span>火候难度</span>
                  <span className="inline-flex items-center gap-0.5">
                    {Array.from({ length: speedStars }, (_, i) => (
                      <PixelUiIcon key={i} name="star" size={10} />
                    ))}
                  </span>
                </span>
              </div>

              {/* 60fps Pixel Brick-Hearth & Timing Bar Canvas + Crisp DOM Legend */}
              <div className="flex flex-col items-center justify-center border-b-2 border-[#2a170b] bg-[#3b1e10] p-1.5 [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:p-2.5">
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => {
                    if (phase === 'cooking') {
                      handleLiftPot();
                    }
                  }}
                  title={
                    phase === 'cooking'
                      ? '点击灶台立刻起锅'
                      : undefined
                  }
                  className={`mx-auto block w-full max-w-[260px] aspect-[360/226] border-2 border-[#b87c47] [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:max-w-[158px] [@media(max-height:480px)_and_(min-width:640px)]:max-w-[186px] [[data-px-fullscreen=true]_&]:max-w-[360px] ${
                    phase === 'cooking' ? 'cursor-pointer' : ''
                  }`}
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className="mt-1 flex w-full max-w-[260px] items-center justify-between gap-1 border-2 border-[#5c3018] bg-[#2a150b] px-2 py-0.5 text-[11px] font-black leading-tight tabular-nums [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:max-w-[158px] [@media(max-height:480px)_and_(min-width:640px)]:max-w-[186px] [@media(max-height:480px)_and_(min-width:520px)]:px-1.5 [@media(max-height:480px)_and_(min-width:520px)]:text-[10px] [[data-px-fullscreen=true]_&]:max-w-[360px]">
                  <span className="shrink-0 text-[#fff7ed]">普通 1.0×</span>
                  <span
                    className={`inline-flex min-w-0 items-center gap-0.5 truncate ${
                      activeFreshBoostKind === 'fish'
                        ? 'text-[#7dd3fc]'
                        : activeFreshBoostKind === 'crop'
                          ? 'text-[#86efac]'
                          : 'text-[#fef08a]'
                    }`}
                  >
                    <PixelUiIcon name="star" size={10} />
                    <span className="truncate">
                      {activeFreshBoostKind === 'fish'
                        ? '鲜鱼完美 +25%'
                        : activeFreshBoostKind === 'crop'
                          ? '鲜蔬完美 +25%'
                          : '黄金完美 1.45×'}
                    </span>
                  </span>
                  <span className="shrink-0 text-[#fdba74]">美味 1.15×</span>
                </div>
              </div>

              {/* Selected Dish Info */}
              <div className="p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:p-1 [[data-px-fullscreen=true]_&]:p-3">
                <div className="border-2 border-[#2a170b] bg-[#fffdf7] p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:p-1 shadow-[inset_0_0_0_2px_#e5c687] [[data-px-fullscreen=true]_&]:p-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fef3c7]">
                        <PixelUiIcon name={getRecipePixelIcon(selectedRecipe)} size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-[#3b210e] sm:text-sm">
                          {selectedRecipe.name}
                        </div>
                        <div className="truncate text-[11px] font-bold text-[#754a26]">
                          配料：{selectedRecipe.ingredientsLabel}
                        </div>
                      </div>
                    </div>
                    <span
                      className="shrink-0 border-2 px-1.5 py-0.5 text-[11px] font-black"
                      style={{
                        backgroundColor: selectedRarityMeta.bgColor,
                        borderColor: '#2a170b',
                        color: selectedRarityMeta.textColor,
                      }}
                    >
                      {selectedRarityMeta.label}
                    </span>
                  </div>

                  {selectedIsSeafood && (
                    <div
                      className={`mt-1 flex flex-wrap items-center justify-between gap-1 border-2 px-2 py-0.5 text-[10px] font-black ${
                        willUseFreshFish || usedFreshFishActive
                          ? 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]'
                          : 'border-[#7dd3fc] bg-[#f0f9ff] text-[#0369a1]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>鲜鱼免费下锅 · 完美火候 +25%</span>
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <span>鲜鱼库存 ×{freshFishStock}</span>
                        {usedFreshFishActive && phase !== 'idle' && (
                          <span className="border border-[#0369a1] bg-[#0284c7] px-1 text-white">
                            本锅生效
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {selectedIsFarmProduce && (
                    <div
                      className={`mt-1 flex flex-wrap items-center justify-between gap-1 border-2 px-2 py-0.5 text-[10px] font-black ${
                        willUseFreshCrop || usedFreshCropActive
                          ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                          : 'border-[#86efac] bg-[#f0fdf4] text-[#15803d]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="spring" size={11} />
                        <span>鲜蔬免费下锅 · 完美火候 +25%</span>
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <span>鲜蔬库存 ×{freshCropStock}</span>
                        {usedFreshCropActive && phase !== 'idle' && (
                          <span className="border border-[#15803d] bg-[#16a34a] px-1 text-white">
                            本锅生效
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  <p className="mt-1 text-[11px] leading-snug text-[#5c361a] lg:line-clamp-1 [@media(max-height:480px)_and_(min-width:520px)]:hidden [[data-px-fullscreen=true]_&]:line-clamp-none [[data-px-fullscreen=true]_&]:text-xs">
                    {selectedRecipe.desc}
                  </p>
                </div>
              </div>
            </div>

            {/* Cozy Chef & Pet Progress Strip */}
            <div className="grid shrink-0 grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:hidden [[data-px-fullscreen=true]_&]:gap-2">
              <div className="px-card px-2 py-1 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5">
                <div className="flex items-center gap-1 font-black text-[#3b210e]">
                  <PixelUiIcon name="crown" size={12} className="shrink-0" />
                  <span className="sm:truncate">{chefTitle.title}</span>
                </div>
                <div className="px-bar mt-1 h-2 w-full">
                  <div
                    className="px-bar-fill bg-[#e7a93b]"
                    style={{ width: `${chefProgressPct}%` }}
                  />
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-[#754a26] sm:truncate">
                  {chefTitle.nextThreshold !== null
                    ? `再做 ${Math.max(0, chefTitle.nextThreshold - cookingState.totalCooked)} 道晋升`
                    : `${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}最高厨神`}
                </div>
              </div>
              <div className="px-card px-2 py-1 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5">
                <div className="flex items-center gap-1 font-black text-[#9d174d]">
                  <PixelUiIcon name="heart" size={12} className="shrink-0" />
                  <span className="sm:truncate">萌宠 Lv.{petLevelInfo.level} · {petLevelInfo.title}</span>
                </div>
                <div className="px-bar mt-1 h-2 w-full">
                  <div
                    className="px-bar-fill bg-[#f43f5e]"
                    style={{ width: `${petXpProgressPct}%` }}
                  />
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-[#754a26] sm:truncate">
                  {petLevelInfo.isMaxLevel
                    ? '已满级 · 灵魂挚友满格'
                    : `距 Lv.${petLevelInfo.level + 1} 差 ${Math.max(0, petLevelInfo.xpNeededForNext - petLevelInfo.xpIntoLevel)} XP`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Compact Sticky Action Footer (开火烹饪 / 立刻起锅 / 出锅结算 always reachable without scrolling at 658px-720px height!) */}
        <div className="shrink-0 border-t-2 border-[#2a170b] bg-[#ebd1a1] px-2.5 py-1.5 sm:px-3.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:px-2.5 [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-2.5">
          {/* PHASE 1: IDLE -> Ignite Stove */}
          {phase === 'idle' && (
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:items-center [@media(max-height:480px)_and_(min-width:520px)]:justify-between [@media(max-height:480px)_and_(min-width:520px)]:gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold text-[#5c361a]">
                <span className="inline-flex min-w-0 items-center gap-1 font-black text-[#3b210e]">
                  <PixelUiIcon name={getRecipePixelIcon(selectedRecipe)} size={13} />
                  <span className="truncate">{selectedRecipe.name}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  完美三星售
                  <strong className="text-[#15803d]">+{perfectPreview.sellCoins}</strong>
                  <PixelUiIcon name="honey" size={11} />
                </span>
                <span className="tabular-nums">
                  萌宠 <strong className="text-[#be185d]">+{perfectPreview.petXp} XP</strong>
                </span>
                <span className="hidden text-[10.5px] text-[#754a26] md:inline [@media(pointer:coarse)]:!hidden">
                  按 <kbd className="border border-[#2a170b] bg-[#fff5db] px-1 font-black text-[#3b210e]">Space</kbd> /{' '}
                  <kbd className="border border-[#2a170b] bg-[#fff5db] px-1 font-black text-[#3b210e]">Enter</kbd> 快速开火
                </span>
                <span className="inline text-[10.5px] text-[#754a26] md:hidden [@media(pointer:coarse)_and_(min-width:768px)]:!inline [@media(max-height:480px)_and_(max-width:639px)]:hidden">
                  点击开火，再点灶台停在黄金区
                </span>
              </div>

              <button
                ref={cookStartBtnRef}
                type="button"
                data-cook-start="true"
                disabled={!canStartCook}
                onClick={handleStartCook}
                className={`px-btn w-full shrink-0 !py-1.5 !text-xs sm:w-auto sm:min-w-[210px] sm:!px-4 sm:!text-sm [@media(max-height:480px)_and_(min-width:520px)]:w-auto ${
                  canStartCook
                    ? 'px-btn-accent'
                    : '!cursor-not-allowed !opacity-55'
                }`}
              >
                <PixelUiIcon
                  name={
                    willUseFreshFish
                      ? 'sparkle'
                      : willUseFreshCrop
                        ? 'spring'
                        : 'firework'
                  }
                  size={15}
                />
                {willUseFreshFish ? (
                  <span>鲜鱼免费下锅 (鲜鱼 ×1 · +25%)</span>
                ) : willUseFreshCrop ? (
                  <span>鲜蔬免费 (省 {selectedRecipe.ingredientCost} 币 · +25%)</span>
                ) : (
                  <>
                    <span>开火烹饪 (-{selectedRecipe.ingredientCost}</span>
                    <PixelUiIcon name="honey" size={12} />
                    <span>)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* PHASE 2: COOKING -> Lift Pot! */}
          {phase === 'cooking' && (
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:items-center [@media(max-height:480px)_and_(min-width:520px)]:justify-between [@media(max-height:480px)_and_(min-width:520px)]:gap-2">
              <p className="text-[11px] font-bold text-[#9a3412]">
                盯紧火焰指针，点击灶台
                <span className="hidden md:inline [@media(pointer:coarse)]:!hidden">
                  或按 Space / Enter{' '}
                </span>
                停在黄金火候区享 1.45× 收益！
              </p>
              <button
                type="button"
                onClick={handleLiftPot}
                className="px-btn px-btn-accent w-full shrink-0 !py-1.5 !text-sm sm:w-auto sm:min-w-[230px] [@media(max-height:480px)_and_(min-width:520px)]:w-auto"
              >
                <PixelUiIcon name="sparkle" size={15} />
                <span>
                  立刻起锅！
                  <span className="hidden md:inline [@media(pointer:coarse)]:!hidden">
                    (按 Space / Enter)
                  </span>
                </span>
              </button>
            </div>
          )}

          {/* PHASE 3: COOKED -> Pack Pantry, Sell for Coins, or Feed Pet */}
          {phase === 'cooked' && lockedGrade && activeRewards && (
            <div className="space-y-1.5 [@media(max-height:480px)]:space-y-1">
              <div
                className="flex flex-wrap items-center justify-between gap-1.5 border-2 border-[#2a170b] px-2.5 py-1 shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
                style={{
                  backgroundColor: COOK_GRADE_META[lockedGrade].badgeBg,
                  color: COOK_GRADE_META[lockedGrade].badgeText,
                }}
              >
                <div className="inline-flex flex-wrap items-center gap-1.5 text-xs font-black [@media(max-height:480px)]:text-[11px]">
                  <PixelUiIcon
                    name={
                      lockedGrade === 'perfect'
                        ? 'sparkle'
                        : lockedGrade === 'good'
                          ? 'star'
                          : 'check'
                    }
                    size={13}
                  />
                  <span>
                    {COOK_GRADE_META[lockedGrade].shortLabel}{' '}
                    {COOK_GRADE_META[lockedGrade].sellMultiplier}×
                  </span>
                  {ramianUpgradedLastCook && (
                    <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#dbeafe] px-1 py-0.2 text-[10px] font-black text-[#1e3a8a]">
                      <PixelUiIcon name="star" size={10} />
                      <span>拉面 Lv.5 保底</span>
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-bold [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight">
                  「{selectedRecipe.name}」出锅！选择装盘入库、摆摊售卖或投喂萌宠
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 [@media(max-height:480px)_and_(min-width:480px)]:grid-cols-3 [@media(max-height:480px)]:gap-1 sm:grid-cols-3">
                <button
                  type="button"
                  data-kitchen-control="true"
                  onClick={() => handleResolveDish('pantry')}
                  className="px-btn min-w-0 flex-col !whitespace-normal !bg-[#6d48c7] !bg-none !px-1.5 !py-1 text-center !text-white [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!py-0.5"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="chest" size={12} />
                    <span>装盘入库</span>
                  </span>
                  <span className="mt-0.5 whitespace-normal text-[10px] leading-tight font-bold text-[#ede9fe] [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-none">
                    {hasSakuraGazebo
                      ? `入库 +${pantryPackQty} · 萌宠/便当(+1)`
                      : `入库 +${pantryPackQty} · 萌宠/地牢/赠友`}
                  </span>
                </button>

                <button
                  type="button"
                  data-kitchen-control="true"
                  onClick={() => handleResolveDish('sell')}
                  className={`px-btn min-w-0 flex-col !whitespace-normal !bg-none !px-1.5 !py-1 text-center !text-white [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!py-0.5 ${
                    sellStatus.remainingToday > 0
                      ? '!bg-[#3bb873]'
                      : '!bg-[#78716c]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="coin" size={12} />
                    <span>
                      {sellStatus.remainingToday > 0
                        ? `售卖 (${sellStatus.remainingToday}/${sellStatus.limit})`
                        : paidIngredientCostActive > 0
                          ? `返本 (0/${sellStatus.limit})`
                          : `售卖上限 0/${sellStatus.limit}`}
                    </span>
                  </span>
                  <span className="mt-0.5 whitespace-normal text-[10px] leading-tight font-bold text-[#dcfce7] [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-none">
                    {sellStatus.remainingToday > 0
                      ? usedFreshFishActive
                        ? `+${activeRewards.sellCoins} 币 · 鲜鱼纯赚`
                        : usedFreshCropActive
                          ? `+${activeRewards.sellCoins} 币 · 鲜蔬纯赚`
                          : `+${activeRewards.sellCoins} 币 · 净 +${activeRewards.netProfit}`
                      : paidIngredientCostActive > 0
                        ? `返本 +${paidIngredientCostActive} 币`
                        : '+0 蜜罐币（已达上限）'}
                  </span>
                </button>

                <button
                  type="button"
                  data-kitchen-control="true"
                  onClick={() => handleResolveDish('giftPet')}
                  className="px-btn min-w-0 flex-col !whitespace-normal !bg-[#e8587a] !bg-none !px-1.5 !py-1 text-center !text-white [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!py-0.5"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="paw" size={12} />
                    <span>投喂萌宠</span>
                  </span>
                  <span className="mt-0.5 whitespace-normal text-[10px] leading-tight font-bold text-[#ffe4e6] [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-none">
                    +{activeRewards.petXp} XP · +{activeRewards.tastingTipCoins} 币
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default PixelKitchenModal;
