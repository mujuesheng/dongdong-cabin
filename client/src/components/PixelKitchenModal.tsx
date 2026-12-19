import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import {
  FISH_SPECIES,
  TOWN_RARITY_META,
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
  getChefTitle,
  getCookingRecipeById,
  getTodayCookSellStatus,
  loadCookingState,
  recordCookOutcome,
  refundCookingIngredients,
  startCookingRecipe,
  type CookAction,
  type CookGrade,
  type CookingRecipeDef,
  type CookingState,
} from '../lib/townCooking';
import {
  FRIEND_BOND_CHANGED_EVENT,
  getFriendBondInfo,
} from '../lib/friendBonding';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getFreshFishStock,
  isSeafoodRecipe,
  loadGameplayLoopState,
} from '../lib/townGameplayLoop';

export interface PixelKitchenModalProps {
  open: boolean;
  onClose: () => void;
}

type KitchenPhase = 'idle' | 'cooking' | 'cooked';
type RarityFilter = 'all' | RarityTier;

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
const CANVAS_H = 244;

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
  ctx.fillRect(0, 162, CANVAS_W, 82);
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

  // Bar legend text
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fed7aa';
  ctx.fillText('普通 1.0×', BAR_X, BAR_Y + BAR_H + 8);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('黄金完美火候 1.45×', CANVAS_W / 2, BAR_Y + BAR_H + 8);
  drawPixelStar(ctx, CANVAS_W / 2 - 58, BAR_Y + BAR_H + 13, '#fde047', 1);
  drawPixelStar(ctx, CANVAS_W / 2 + 58, BAR_Y + BAR_H + 13, '#fde047', 1);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fdba74';
  ctx.fillText('美味 1.15×', BAR_X + BAR_W, BAR_Y + BAR_H + 8);
}

export function PixelKitchenModal({ open, onClose }: PixelKitchenModalProps) {
  const [cookingState, setCookingState] = useState<CookingState>(() =>
    loadCookingState()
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
  const [toast, setToast] = useState<KitchenToast | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<KitchenPhase>('idle');
  const lockedGradeRef = useRef<CookGrade | null>(null);
  const recipeRef = useRef<CookingRecipeDef>(COOKING_RECIPES[0]);
  const usedFreshFishRef = useRef<boolean>(false);
  const needlePosRef = useRef<number>(0.15);
  const needleDirRef = useRef<1 | -1>(1);
  const goldCenterRef = useRef<number>(0.5);
  const particlesRef = useRef<KitchenParticle[]>([]);
  const toastTimerRef = useRef<number | null>(null);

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

  const showToast = useCallback(
    (kind: KitchenToast['kind'], title: string, detail: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), kind, title, detail });
      toastTimerRef.current = window.setTimeout(() => {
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
    },
    []
  );

  // Sync wallet, cooking progress, farm/pond pantry totals, friend perks, and pet level when modal opens
  useEffect(() => {
    if (!open) return;
    const syncAll = () => {
      setCookingState(loadCookingState());
      setFarmSave(loadFarmSave());
      setTownMeta(loadTownMeta());
      setCoins(getTownHoneyCoins());
      setPetLevelInfo(getPetLevelInfo(loadPetBondState().xp));
      setRamianLv5Active(getFriendBondInfo('ramian').level >= 5);
      setHasSakuraGazebo(
        loadGameplayLoopState().builtProjects.includes('sakura_gazebo')
      );
      setFreshFishStock(getFreshFishStock());
    };
    syncAll();
    setPhase('idle');
    setLockedGrade(null);
    setRamianUpgradedLastCook(false);
    needlePosRef.current = 0.2;
    needleDirRef.current = 1;
    goldCenterRef.current = 0.5;
    particlesRef.current = [];

    window.addEventListener('storage', syncAll);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, syncAll);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncAll);
    return () => {
      window.removeEventListener('storage', syncAll);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, syncAll);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncAll);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (phaseRef.current === 'cooking' || phaseRef.current === 'cooked') {
      refundCookingIngredients(recipeRef.current.id, usedFreshFishRef.current);
      usedFreshFishRef.current = false;
      setFreshFishStock(getFreshFishStock());
      setCoins(getTownHoneyCoins());
      setPhase('idle');
      setLockedGrade(null);
    }
    soundEngine.playClick();
    onClose();
  }, [onClose]);

  const handleStartCook = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    const result = startCookingRecipe(recipeRef.current.id);
    setCoins(result.coinsLeft);
    setFreshFishStock(getFreshFishStock());

    if (!result.ok) {
      soundEngine.playHurt();
      const needed = recipeRef.current.ingredientCost - result.coinsLeft;
      showToast(
        'warn',
        '蜜罐币不足，无法开火',
        `制作「${recipeRef.current.name}」还差 ${Math.max(1, needed)} 蜜罐币，去种田、钓鱼或先做道实惠小点心吧！`
      );
      return;
    }

    usedFreshFishRef.current = Boolean(result.usedFreshFish);
    if (result.usedFreshFish) {
      showToast(
        'pantry',
        '鲜鱼直供生效！',
        `消耗 1 份鱼塘鲜鱼免除食材费，黄金完美火候区加宽 25%！`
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
  }, [showToast, spawnKitchenBurst]);

  const handleLiftPot = useCallback(() => {
    if (phaseRef.current !== 'cooking') return;
    const effectiveGoldW = usedFreshFishRef.current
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
    (action: CookAction) => {
      if (phaseRef.current !== 'cooked' || !lockedGradeRef.current) return;
      const grade = lockedGradeRef.current;
      const recipe = recipeRef.current;
      const outcome = recordCookOutcome(recipe.id, grade, action);

      if (!outcome.ok) return;

      setCookingState(outcome.state);
      setCoins(outcome.coinsTotal);
      if (outcome.petLevelInfo) {
        setPetLevelInfo(outcome.petLevelInfo);
      }
      setPhase('idle');
      setLockedGrade(null);
      setRamianUpgradedLastCook(false);
      usedFreshFishRef.current = false;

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
          `已打包「${recipe.name}」×${outcome.pantryAddedCount} 进便当盒${bonusNote}`,
          `可带进地牢触发专属行前增益，或赠送亲友赢取 +90/+140 羁绊值 · 厨艺 +${outcome.chefXpGained} XP${titleTag}`
        );
      } else if (action === 'sell') {
        if (grade === 'perfect' || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
        spawnKitchenBurst('celebrate', grade);
        if (outcome.sellCapped) {
          showToast(
            'sell',
            `今日摆摊满额 · 返还食材本金 +${outcome.coinsEarned} 蜜罐币`,
            `${COOK_GRADE_META[grade].shortLabel} · 厨艺 +${outcome.chefXpGained} XP（今日 ${DAILY_COOK_SELL_PROFIT_LIMIT} 份高利售卖已用完，推荐改选打包便当或投喂萌宠）${titleTag}`
          );
        } else {
          const net = outcome.coinsEarned - recipe.ingredientCost;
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
    },
    [showToast, spawnKitchenBurst]
  );

  // Keyboard shortcuts: Escape closes modal, Space starts cooking or lifts pot
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
        ) {
          return;
        }
        e.preventDefault();
        if (phaseRef.current === 'cooking') {
          handleLiftPot();
        } else if (phaseRef.current === 'idle') {
          handleStartCook();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose, handleLiftPot, handleStartCook]);

  // 60fps Pixel Hearth + Timing Bar Canvas Loop (zero blur)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();
    let steamTick = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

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

      // Ambient cozy steam wisps from copper pot
      steamTick++;
      const steamInterval = currentPhase === 'cooking' ? 10 : 28;
      if (steamTick % steamInterval === 0) {
        particlesRef.current.push({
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
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          const effectiveGoldW = usedFreshFishRef.current
            ? Math.min(0.45, currentRecipe.goldZoneWidth * 1.25)
            : currentRecipe.goldZoneWidth;
          drawBrickHearthScene(
            ctx,
            now,
            currentRecipe,
            currentPhase,
            lockedGradeRef.current,
            needlePosRef.current,
            goldCenterRef.current,
            effectiveGoldW
          );

          // Update & render crisp pixel particles
          const list = particlesRef.current;
          for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.life += 1;
            p.x += p.vx;
            p.y += p.vy;
            if (p.kind === 'spark') {
              p.vy += 0.04;
            }
            if (p.life >= p.maxLife) {
              list.splice(i, 1);
              continue;
            }
            const alpha = Math.max(0, 1 - p.life / p.maxLife);
            ctx.save();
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
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  const chefTitle = useMemo(
    () => getChefTitle(cookingState.totalCooked),
    [cookingState.totalCooked]
  );

  const uniqueCookedCount = useMemo(
    () => Object.keys(cookingState.cookedCounts).length,
    [cookingState.cookedCounts]
  );

  const totalPerfectCount = useMemo(
    () => Object.values(cookingState.perfectCounts).reduce((a, b) => a + b, 0),
    [cookingState.perfectCounts]
  );

  const ripePlotCount = useMemo(
    () => farmSave.plots.filter((p) => p.stage === 2).length,
    [farmSave.plots]
  );

  const totalCaughtFish = useMemo(
    () =>
      Object.values(townMeta.caughtFish).reduce((sum, count) => sum + count, 0),
    [townMeta.caughtFish]
  );

  const caughtFishSpeciesCount = useMemo(
    () => Object.keys(townMeta.caughtFish).length,
    [townMeta.caughtFish]
  );

  const filteredRecipes = useMemo(() => {
    if (rarityFilter === 'all') return COOKING_RECIPES;
    return COOKING_RECIPES.filter((r) => r.rarity === rarityFilter);
  }, [rarityFilter]);

  const activeRewards = useMemo(() => {
    if (!lockedGrade) return null;
    return computeDishRewards(selectedRecipe, lockedGrade);
  }, [selectedRecipe, lockedGrade]);

  const perfectPreview = useMemo(
    () => computeDishRewards(selectedRecipe, 'perfect'),
    [selectedRecipe]
  );

  if (!open) return null;

  const canAfford = coins >= selectedRecipe.ingredientCost;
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
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇·治愈像素烹饪厨房' : '东东小镇·治愈像素烹饪厨房'}
    >
      <div
        className="px-modal max-h-[92vh] w-full max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Brick-Hearth & Copper Header */}
        <div className="px-modal-head flex-wrap gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#462410]">
              <PixelUiIcon name="firework" size={20} />
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-black tracking-wide text-[#fff3d1] sm:text-lg">
                像素厨房
              </h2>
              <span
                className="px-badge"
                style={{
                  backgroundColor: chefTitle.badgeBg,
                  borderColor: '#2a170b',
                  color: chefTitle.badgeText,
                }}
              >
                <PixelUiIcon name="crown" size={12} />
                <span>{chefTitle.title}</span>
              </span>
              <span className="px-plate hidden !py-0.5 text-xs tabular-nums sm:inline-flex">
                菜谱 {uniqueCookedCount}/{COOKING_RECIPES.length}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-plate">
              <PixelUiIcon name="honey" size={14} />
              <span className="text-xs font-black tabular-nums text-[#fef08a]">{coins}</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭像素烹饪厨房"
              className="px-close"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Compact Farm & Pond Fresh Pantry Status Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2a170b] bg-[#ebd1a1] px-4 py-1.5 text-[11px] sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-badge">
              <PixelUiIcon name="chest" size={12} />
              <span>小镇直供鲜材库</span>
            </span>

            <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#e6f7ec] px-2 py-0.5 font-bold text-[#14532d]">
              <PixelUiIcon name="spring" size={12} />
              <span>农场累计收获</span>
              <strong className="font-black tabular-nums">
                {farmSave.totalHarvested}
              </strong>
              <span>份</span>
              {ripePlotCount > 0 && (
                <span className="ml-0.5 border border-[#2a170b] bg-[#248f55] px-1 py-0.2 text-[10px] font-black text-white">
                  {ripePlotCount} 块熟透
                </span>
              )}
            </span>

            <span
              className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#e0f2fe] px-2 py-0.5 font-bold text-[#0c4a6e]"
              title="钓获鱼类自动补充鲜鱼库存，制作海鲜菜谱时免食材费并加宽 25% 完美火候区"
            >
              <PixelUiIcon name="sparkle" size={12} />
              <span>鲜鱼食材</span>
              <strong className="font-black tabular-nums text-[#0369a1]">
                ×{freshFishStock}
              </strong>
              {isSeafoodRecipe(selectedRecipe.id) && freshFishStock > 0 && (
                <span className="ml-0.5 border border-[#0369a1] bg-[#0284c7] px-1 text-[10px] font-black text-white">
                  本菜免单+金区25%
                </span>
              )}
              <span className="hidden text-[10px] font-bold text-[#0369a1] sm:inline">
                (鱼鉴 {caughtFishSpeciesCount}/{FISH_SPECIES.length})
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fef3c7] px-2 py-0.5 font-black text-[#78350f]">
              <PixelUiIcon name="coin" size={12} />
              <span>今日摆摊余 {sellStatus.remainingToday}/{sellStatus.limit}</span>
            </span>
            {ramianLv5Active && (
              <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#dbeafe] px-2 py-0.5 font-black text-[#1e3a8a]">
                <PixelUiIcon name="star" size={12} />
                <span>拉面 Lv.5 保底高星生效</span>
              </span>
            )}
          </div>
        </div>

        {/* Toast Banner */}
        {toast && (
          <div
            key={toast.id}
            className={`px-card mx-4 mt-3 flex items-start gap-2 px-3.5 py-2 text-xs ${
              toast.kind === 'perfect'
                ? '!bg-[#fef3c7] !text-[#451a03]'
                : toast.kind === 'pantry'
                  ? '!bg-[#ede9fe] !text-[#4c1d95]'
                  : toast.kind === 'pet'
                    ? '!bg-[#ffe4e6] !text-[#881337]'
                    : toast.kind === 'warn'
                      ? '!bg-[#fee2e2] !text-[#7f1d1d]'
                      : '!bg-[#dcfce7] !text-[#14532d]'
            } sm:mx-5`}
          >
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
              size={15}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-black">{toast.title}</div>
              <div className="mt-0.5 font-semibold opacity-90">{toast.detail}</div>
            </div>
          </div>
        )}

        {/* Main 2-Column Kitchen Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 overflow-y-auto p-3.5 lg:grid-cols-12 sm:p-4">
          {/* LEFT: 12-Recipe Illustrated Cookbook Grid */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#3b210e]">
                <PixelUiIcon name="book" size={16} />
                <span>暖炉料理图鉴 ({COOKING_RECIPES.length} 道)</span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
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
                      type="button"
                      data-active={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setRarityFilter(tab.id);
                      }}
                      className="px-tab !px-2.5 !py-1 !text-[11px]"
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredRecipes.map((recipe) => {
                const isSelected = recipe.id === selectedRecipe.id;
                const rarityMeta = TOWN_RARITY_META[recipe.rarity];
                const cookedCount = cookingState.cookedCounts[recipe.id] ?? 0;
                const perfectCount = cookingState.perfectCounts[recipe.id] ?? 0;
                const maxSell = Math.round(recipe.baseSellCoins * 1.45);
                const baseProfit = recipe.baseSellCoins - recipe.ingredientCost;
                const locked = phase !== 'idle';

                return (
                  <button
                    key={recipe.id}
                    type="button"
                    disabled={locked && !isSelected}
                    onClick={() => {
                      if (phase !== 'idle') return;
                      soundEngine.playClick();
                      setSelectedRecipeId(recipe.id);
                    }}
                    className={`px-card group flex flex-col p-2.5 text-left transition-transform ${
                      isSelected
                        ? '!bg-[#fef0b8] ring-2 ring-[#e7a93b] -translate-y-0.5'
                        : 'hover:brightness-105'
                    } ${locked && !isSelected ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fef3c7] shadow-[inset_0_2px_0_rgba(255,255,255,0.6)]">
                          <PixelUiIcon name={getRecipePixelIcon(recipe)} size={20} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[#3b210e]">
                            {recipe.name}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] font-bold text-[#754a26]">
                            {recipe.ingredientsLabel}
                          </div>
                        </div>
                      </div>

                      <span
                        className="shrink-0 border-2 px-1.5 py-0.5 text-[10px] font-black"
                        style={{
                          backgroundColor: rarityMeta.bgColor,
                          borderColor: '#2a170b',
                          color: rarityMeta.textColor,
                        }}
                      >
                        {rarityMeta.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t-2 border-[#d4a36a] pt-1.5 text-[10px] font-bold">
                      <span className="inline-flex items-center gap-0.5 text-[#9a3412]">
                        <span>食材 -{recipe.ingredientCost}</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[#15803d]">
                        <span>售价 {recipe.baseSellCoins}~{maxSell}</span>
                        <PixelUiIcon name="honey" size={11} />
                        <span>(净利+{baseProfit}+)</span>
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                      <span className="inline-flex items-center gap-1 font-bold text-[#be185d]">
                        <PixelUiIcon name="paw" size={11} />
                        <span>萌宠 +{recipe.petXp}~{Math.round(recipe.petXp * 1.4)} XP</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {cookedCount > 0 ? (
                          <span className="border border-[#2a170b] bg-[#fde68a] px-1.5 py-0.5 font-black text-[#451a03]">
                            已烹饪 ×{cookedCount}
                          </span>
                        ) : (
                          <span className="border border-[#ba8447] bg-[#f3e5cc] px-1.5 py-0.5 font-bold text-[#754a26]">
                            未制作
                          </span>
                        )}
                        {perfectCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#fef08a] px-1.5 py-0.5 font-black text-[#854d0e]">
                            <PixelUiIcon name="star" size={10} />
                            完美 ×{perfectCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: 黄金火候烹饪灶台 (Interactive 60fps Timing-Bar Mini-Game) */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            <div className="px-card flex flex-col overflow-hidden">
              {/* Hearth Title Strip */}
              <div className="flex items-center justify-between border-b-2 border-[#2a170b] bg-[#6b3d1e] px-3.5 py-2 text-[#fff3d1]">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="firework" size={15} />
                  <span>黄金火候烹饪灶台</span>
                </div>
                <span className="px-plate !py-0.5 !text-[10px]">
                  <span>火候难度</span>
                  <span className="inline-flex items-center gap-0.5">
                    {Array.from({ length: speedStars }, (_, i) => (
                      <PixelUiIcon key={i} name="star" size={11} />
                    ))}
                  </span>
                </span>
              </div>

              {/* 60fps Pixel Brick-Hearth & Timing Bar Canvas */}
              <div className="border-b-2 border-[#2a170b] bg-[#2c120a] p-2">
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="mx-auto block w-full max-w-[360px] border-2 border-[#b87c47]"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Selected Dish Info & Interactive Controls */}
              <div className="space-y-3 p-3.5">
                <div className="border-2 border-[#2a170b] bg-[#fffdf7] p-2.5 shadow-[inset_0_0_0_2px_#e5c687]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fef3c7]">
                        <PixelUiIcon name={getRecipePixelIcon(selectedRecipe)} size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-[#3b210e]">
                          {selectedRecipe.name}
                        </div>
                        <div className="truncate text-[11px] font-bold text-[#754a26]">
                          配料：{selectedRecipe.ingredientsLabel}
                        </div>
                      </div>
                    </div>
                    <span
                      className="shrink-0 border-2 px-2 py-0.5 text-[10px] font-black"
                      style={{
                        backgroundColor: selectedRarityMeta.bgColor,
                        borderColor: '#2a170b',
                        color: selectedRarityMeta.textColor,
                      }}
                    >
                      {selectedRarityMeta.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5c361a]">
                    {selectedRecipe.desc}
                  </p>
                </div>

                {/* PHASE 1: IDLE -> Ignite Stove */}
                {phase === 'idle' && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={handleStartCook}
                      className={`px-btn w-full !py-2.5 !text-sm ${
                        canAfford
                          ? 'px-btn-accent'
                          : '!cursor-not-allowed !opacity-55'
                      }`}
                    >
                      <PixelUiIcon name="firework" size={16} />
                      <span>开火烹饪 (-{selectedRecipe.ingredientCost}</span>
                      <PixelUiIcon name="honey" size={13} />
                      <span>)</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-[#754a26]">
                      <span className="inline-flex items-center gap-0.5">
                        完美三星最高售
                        <strong className="text-[#15803d]">
                          +{perfectPreview.sellCoins}
                        </strong>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                      <span>
                        或萌宠亲密度{' '}
                        <strong className="text-[#be185d]">
                          +{perfectPreview.petXp} XP
                        </strong>
                      </span>
                    </div>
                    <p className="text-center text-[10px] font-bold text-[#754a26]">
                      提示：按空格键 <kbd className="border-2 border-[#2a170b] bg-[#fff5db] px-1.5 py-0.5 font-black text-[#3b210e]">Space</kbd> 可快速开火并在金色火候区起锅！
                    </p>
                  </div>
                )}

                {/* PHASE 2: COOKING -> Lift Pot! */}
                {phase === 'cooking' && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleLiftPot}
                      className="px-btn px-btn-accent w-full !py-3 !text-sm"
                    >
                      <PixelUiIcon name="sparkle" size={16} />
                      <span>立刻起锅！(按 Space)</span>
                    </button>
                    <p className="text-center text-xs font-bold text-[#9a3412]">
                      盯紧金色火焰指针——停在「黄金完美火候区」立享 1.45× 售价 &amp; 1.4× 亲密度！
                    </p>
                  </div>
                )}

                {/* PHASE 3: COOKED -> Pack Pantry, Sell for Coins, or Feed Pet */}
                {phase === 'cooked' && lockedGrade && activeRewards && (
                  <div className="space-y-2">
                    <div
                      className="border-2 border-[#2a170b] px-3 py-1.5 text-center shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]"
                      style={{
                        backgroundColor: COOK_GRADE_META[lockedGrade].badgeBg,
                        color: COOK_GRADE_META[lockedGrade].badgeText,
                      }}
                    >
                      <div className="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs font-black sm:text-sm">
                        <PixelUiIcon
                          name={
                            lockedGrade === 'perfect'
                              ? 'sparkle'
                              : lockedGrade === 'good'
                                ? 'star'
                                : 'check'
                          }
                          size={14}
                        />
                        <span>
                          {COOK_GRADE_META[lockedGrade].shortLabel}{' '}
                          {COOK_GRADE_META[lockedGrade].sellMultiplier}×
                        </span>
                        {ramianUpgradedLastCook && (
                          <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#dbeafe] px-1.5 py-0.5 text-[10px] font-black text-[#1e3a8a]">
                            <PixelUiIcon name="star" size={10} />
                            <span>拉面 Lv.5 保底高星生效</span>
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] font-bold">
                        热腾腾的「{selectedRecipe.name}」新鲜出锅！选择打包、售卖或投喂萌宠～
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => handleResolveDish('pantry')}
                        className="px-btn flex-col !px-2 !py-1.5 !bg-[#6d48c7] !bg-none !text-white"
                      >
                        <span className="inline-flex items-center gap-1 text-[11px] font-black">
                          <PixelUiIcon name="chest" size={13} />
                          <span>打包进便当盒</span>
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-[#ede9fe]">
                          {hasSakuraGazebo
                            ? `入库 +${pantryPackQty} (茶亭+1)`
                            : `入库 +${pantryPackQty} · 地牢/送礼`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleResolveDish('sell')}
                        className={`px-btn flex-col !px-2 !py-1.5 !bg-none !text-white ${
                          sellStatus.remainingToday > 0
                            ? '!bg-[#3bb873]'
                            : '!bg-[#78716c]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 text-[11px] font-black">
                          <PixelUiIcon name="coin" size={13} />
                          <span>
                            {sellStatus.remainingToday > 0
                              ? `售卖换蜜罐币 (今日余 ${sellStatus.remainingToday}/${sellStatus.limit})`
                              : `售卖返本 (今日余 0/${sellStatus.limit})`}
                          </span>
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-[#dcfce7]">
                          {sellStatus.remainingToday > 0
                            ? `+${activeRewards.sellCoins} 币 · 净赚 +${activeRewards.netProfit}`
                            : `返还食材 +${selectedRecipe.ingredientCost} 币 · 保留厨艺`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleResolveDish('giftPet')}
                        className="px-btn flex-col !px-2 !py-1.5 !bg-[#e8587a] !bg-none !text-white"
                      >
                        <span className="inline-flex items-center gap-1 text-[11px] font-black">
                          <PixelUiIcon name="paw" size={13} />
                          <span>投喂萌宠</span>
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-[#ffe4e6]">
                          +{activeRewards.petXp} XP · 小费 +{activeRewards.tastingTipCoins}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Cozy Chef & Pet Progress Strip */}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="px-card px-3 py-2">
                <div className="flex items-center gap-1.5 font-black text-[#3b210e]">
                  <PixelUiIcon name="crown" size={13} />
                  <span className="truncate">{chefTitle.title}</span>
                </div>
                <div className="px-bar mt-1.5 h-2.5 w-full">
                  <div
                    className="px-bar-fill bg-[#e7a93b]"
                    style={{ width: `${chefProgressPct}%` }}
                  />
                </div>
                <div className="mt-1 font-bold text-[#754a26]">
                  {chefTitle.nextThreshold !== null
                    ? `再烹饪 ${Math.max(0, chefTitle.nextThreshold - cookingState.totalCooked)} 道晋升下一称号`
                    : `已达${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}最高厨神称号！`}
                </div>
              </div>
              <div className="px-card px-3 py-2">
                <div className="flex items-center gap-1.5 font-black text-[#9d174d]">
                  <PixelUiIcon name="heart" size={13} />
                  <span className="truncate">萌宠 Lv.{petLevelInfo.level} · {petLevelInfo.title}</span>
                </div>
                <div className="px-bar mt-1.5 h-2.5 w-full">
                  <div
                    className="px-bar-fill bg-[#f43f5e]"
                    style={{ width: `${petXpProgressPct}%` }}
                  />
                </div>
                <div className="mt-1 font-bold text-[#754a26]">
                  {petLevelInfo.isMaxLevel
                    ? '已满级 · 灵魂挚友羁绊满格！'
                    : `距 Lv.${petLevelInfo.level + 1} 还差 ${Math.max(0, petLevelInfo.xpNeededForNext - petLevelInfo.xpIntoLevel)} XP`}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PixelKitchenModal;
