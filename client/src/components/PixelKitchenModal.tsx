import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Sparkles, Star, UtensilsCrossed, X } from 'lucide-react';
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
  computeDishRewards,
  getChefTitle,
  getCookingRecipeById,
  loadCookingState,
  recordCookOutcome,
  refundCookingIngredients,
  startCookingRecipe,
  type CookAction,
  type CookGrade,
  type CookingRecipeDef,
  type CookingState,
} from '../lib/townCooking';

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
  kind: 'sell' | 'pet' | 'perfect' | 'warn';
  title: string;
  detail: string;
}

const CANVAS_W = 360;
const CANVAS_H = 244;

const BAR_X = 24;
const BAR_Y = 192;
const BAR_W = 312;
const BAR_H = 22;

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
  goldCenter: number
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

  ctx.font = '24px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(recipe.emoji, fireCx, badgeY);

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

  // Inner zone: 美味区 (1.15×)
  const goodW = getGoodZoneWidth(recipe.goldZoneWidth);
  const goodLeftFrac = Math.max(0, goldCenter - goodW / 2);
  const goodRightFrac = Math.min(1, goldCenter + goodW / 2);
  const goodX = BAR_X + Math.round(goodLeftFrac * BAR_W);
  const goodPxW = Math.max(4, Math.round((goodRightFrac - goodLeftFrac) * BAR_W));
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(goodX, BAR_Y, goodPxW, BAR_H);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(goodX, BAR_Y + 2, goodPxW, BAR_H - 6);

  // Core zone: ✨ 黄金完美火候区 (1.45×)
  const goldLeftFrac = Math.max(0, goldCenter - recipe.goldZoneWidth / 2);
  const goldRightFrac = Math.min(1, goldCenter + recipe.goldZoneWidth / 2);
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
  ctx.fillText('✨ 黄金完美火候 1.45×', CANVAS_W / 2, BAR_Y + BAR_H + 8);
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
  const [toast, setToast] = useState<KitchenToast | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<KitchenPhase>('idle');
  const lockedGradeRef = useRef<CookGrade | null>(null);
  const recipeRef = useRef<CookingRecipeDef>(COOKING_RECIPES[0]);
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

  // Sync wallet, cooking progress, farm/pond pantry totals, and pet level when modal opens
  useEffect(() => {
    if (!open) return;
    setCookingState(loadCookingState());
    setFarmSave(loadFarmSave());
    setTownMeta(loadTownMeta());
    setCoins(getTownHoneyCoins());
    setPetLevelInfo(getPetLevelInfo(loadPetBondState().xp));
    setPhase('idle');
    setLockedGrade(null);
    needlePosRef.current = 0.2;
    needleDirRef.current = 1;
    goldCenterRef.current = 0.5;
    particlesRef.current = [];

    const onStorage = () => {
      setCookingState(loadCookingState());
      setFarmSave(loadFarmSave());
      setTownMeta(loadTownMeta());
      setCoins(getTownHoneyCoins());
      setPetLevelInfo(getPetLevelInfo(loadPetBondState().xp));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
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
      refundCookingIngredients(recipeRef.current.id);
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

    if (!result.ok) {
      soundEngine.playHurt();
      const needed = recipeRef.current.ingredientCost - result.coinsLeft;
      showToast(
        'warn',
        '🍯 蜜罐币不足，无法开火',
        `制作「${recipeRef.current.name}」还差 ${Math.max(1, needed)} 🍯，去种田、钓鱼或先做道实惠小点心吧！`
      );
      return;
    }

    // Place golden perfect zone smoothly within [0.34, 0.66] for engaging variety
    goldCenterRef.current = 0.34 + Math.random() * 0.32;
    needlePosRef.current = Math.random() < 0.5 ? 0.04 : 0.96;
    needleDirRef.current = needlePosRef.current < 0.5 ? 1 : -1;
    setLockedGrade(null);
    setPhase('cooking');
    soundEngine.playCookSizzle();
    spawnKitchenBurst('steam');
  }, [showToast, spawnKitchenBurst]);

  const handleLiftPot = useCallback(() => {
    if (phaseRef.current !== 'cooking') return;
    const grade = evaluateFireGrade(
      needlePosRef.current,
      goldCenterRef.current,
      recipeRef.current.goldZoneWidth
    );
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

      const titleTag = outcome.chefTitleUpgraded
        ? ` · 晋升「${outcome.nextChefTitle.emoji} ${outcome.nextChefTitle.title}」！`
        : '';

      if (action === 'sell') {
        if (grade === 'perfect' || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
        spawnKitchenBurst('celebrate', grade);
        const net = outcome.coinsEarned - recipe.ingredientCost;
        showToast(
          grade === 'perfect' ? 'perfect' : 'sell',
          `💰 摆摊售出「${recipe.emoji} ${recipe.name}」+${outcome.coinsEarned} 🍯`,
          `${COOK_GRADE_META[grade].shortLabel} · 净赚 +${net} 🍯 · 厨艺 +${outcome.chefXpGained} XP${titleTag}`
        );
      } else {
        if (outcome.petLeveledUp || outcome.chefTitleUpgraded) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playCatMeow();
        }
        spawnKitchenBurst('pet', grade);
        const levelUpPart = outcome.petLeveledUp && outcome.petLevelInfo
          ? ` 🎉 萌宠升至 Lv.${outcome.petLevelInfo.level}「${outcome.petLevelInfo.title}」并赠礼盒 +${outcome.levelUpGiftCoins} 🍯！`
          : '';
        showToast(
          'pet',
          `🐾 萌宠品尝「${recipe.emoji} ${recipe.name}」亲密度 +${outcome.petXpGained} XP！`,
          `${outcome.petReactionLine ?? ''}（小费 +${outcome.tastingTipCoins} 🍯）${levelUpPart}${titleTag}`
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
          drawBrickHearthScene(
            ctx,
            now,
            currentRecipe,
            currentPhase,
            lockedGradeRef.current,
            needlePosRef.current,
            goldCenterRef.current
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
  const selectedRarityMeta = TOWN_RARITY_META[selectedRecipe.rarity];
  const speedStars =
    selectedRecipe.rarity === 'legendary'
      ? 4
      : selectedRecipe.rarity === 'epic'
        ? 3
        : selectedRecipe.rarity === 'rare'
          ? 2
          : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="东东小镇·治愈像素烹饪厨房"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-[#592c17] bg-[#fcf0d8] text-[#3d2111]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Brick-Hearth & Copper Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b-4 border-[#8c4322] bg-gradient-to-r from-[#7c2d12] via-[#9a3412] to-[#7c2d12] px-4 py-2.5 text-[#fff7ed] sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#f59e0b] bg-[#451a03] text-2xl">
              🍳
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black tracking-wide text-[#fef3c7] sm:text-lg">
                  东东小镇 · 治愈像素烹饪厨房
                </h2>
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-black"
                  style={{
                    backgroundColor: chefTitle.badgeBg,
                    borderColor: chefTitle.badgeBorder,
                    color: chefTitle.badgeText,
                  }}
                >
                  <span>{chefTitle.emoji}</span>
                  <span>{chefTitle.title}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs font-medium text-[#fed7aa]">
                暖炉铜锅掌勺 · 已解锁 {uniqueCookedCount}/{COOKING_RECIPES.length} 道菜谱 · 累计烹饪 {cookingState.totalCooked} 次 · ✨ 完美三星 {totalPerfectCount} 次 · 厨艺 {cookingState.chefXp} XP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#f59e0b] bg-[#451a03] px-3 py-1.5 text-xs font-black text-[#fef08a]">
              <span>🍯</span>
              <span>{coins}</span>
              <span className="text-[11px] font-bold text-[#fdba74]">蜜罐币</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭像素烹饪厨房"
              className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#f59e0b] bg-[#451a03] text-[#fef3c7] transition-colors hover:bg-[#b45309]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Farm & Pond Fresh Pantry Status Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#d6a972] bg-[#f7e5c3] px-4 py-1.5 text-[11px] sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#c89454] bg-[#fff5db] px-2 py-0.5 font-black text-[#6b2410]">
              <span>🧺</span>
              <span>小镇直供鲜材库</span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/80 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
              <span>🌾</span>
              <span>农场累计收获</span>
              <strong className="font-black tabular-nums">
                {farmSave.totalHarvested}
              </strong>
              <span>份</span>
              {ripePlotCount > 0 && (
                <span className="ml-0.5 rounded bg-emerald-600 px-1 py-0.2 text-[10px] font-black text-white">
                  {ripePlotCount} 块熟透
                </span>
              )}
            </span>

            <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/80 bg-sky-50 px-2 py-0.5 font-bold text-sky-900">
              <span>🐟</span>
              <span>鱼塘累计钓获</span>
              <strong className="font-black tabular-nums">
                {totalCaughtFish}
              </strong>
              <span>条</span>
              <span className="text-[10px] font-semibold text-sky-700">
                ({caughtFishSpeciesCount}/{FISH_SPECIES.length} 种)
              </span>
            </span>
          </div>

          <span className="hidden text-[11px] font-semibold text-[#7d4e29] lg:inline">
            {farmSave.totalHarvested > 0 || totalCaughtFish > 0
              ? '✨ 农田鲜蔬与绒溪鱼塘鲜材直供铜锅灶台'
              : '🌱 去农场种田或鱼塘垂钓，为灶台添满鲜材灵感～'}
          </span>
        </div>

        {/* Toast Banner */}
        {toast && (
          <div
            key={toast.id}
            className={`mx-4 mt-3 rounded-xl border-2 px-3.5 py-2 text-xs transition-all sm:mx-5 ${
              toast.kind === 'perfect'
                ? 'border-amber-500 bg-amber-100 text-amber-950'
                : toast.kind === 'pet'
                  ? 'border-rose-400 bg-rose-50 text-rose-950'
                  : toast.kind === 'warn'
                    ? 'border-red-400 bg-red-50 text-red-900'
                    : 'border-emerald-500 bg-emerald-50 text-emerald-950'
            }`}
          >
            <div className="font-black">{toast.title}</div>
            <div className="mt-0.5 font-medium opacity-90">{toast.detail}</div>
          </div>
        )}

        {/* Main 2-Column Kitchen Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 overflow-y-auto p-3.5 lg:grid-cols-12 sm:p-4">
          {/* LEFT: 12-Recipe Illustrated Cookbook Grid */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#592c17]">
                <UtensilsCrossed className="h-4 w-4 text-[#b45309]" />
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
                      onClick={() => {
                        soundEngine.playClick();
                        setRarityFilter(tab.id);
                      }}
                      className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#7c2d12] bg-[#9a3412] text-[#fff7ed]'
                          : 'border-[#d6a972] bg-[#fff8ea] text-[#6d3b1e] hover:bg-[#fde8c2]'
                      }`}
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
                    className={`group flex flex-col rounded-xl border-2 p-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-[#b45309] bg-[#fff5db] ring-2 ring-[#f59e0b]'
                        : 'border-[#d6a972] bg-[#fffaf0] hover:border-[#b45309] hover:bg-[#fff6e3]'
                    } ${locked && !isSelected ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#c89454] bg-[#fef3c7] text-xl">
                          {recipe.emoji}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-[#3d2111]">
                            {recipe.name}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] font-semibold text-[#854d27]">
                            {recipe.ingredientsLabel}
                          </div>
                        </div>
                      </div>

                      <span
                        className="shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-black"
                        style={{
                          backgroundColor: rarityMeta.bgColor,
                          borderColor: rarityMeta.borderColor,
                          color: rarityMeta.textColor,
                        }}
                      >
                        {rarityMeta.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[#ebd0a7] pt-1.5 text-[10px] font-bold">
                      <span className="text-[#9a3412]">
                        食材 -{recipe.ingredientCost} 🍯
                      </span>
                      <span className="text-[#15803d]">
                        售价 {recipe.baseSellCoins}~{maxSell} 🍯 (净利+{baseProfit}+)
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                      <span className="font-bold text-[#be185d]">
                        🐾 萌宠 +{recipe.petXp}~{Math.round(recipe.petXp * 1.4)} XP
                      </span>
                      <div className="flex items-center gap-1">
                        {cookedCount > 0 ? (
                          <span className="rounded bg-[#fde68a] px-1.5 py-0.5 font-black text-[#78350f]">
                            已烹饪 ×{cookedCount}
                          </span>
                        ) : (
                          <span className="rounded bg-[#f3e5cc] px-1.5 py-0.5 font-semibold text-[#8c6239]">
                            未制作
                          </span>
                        )}
                        {perfectCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#fef08a] px-1.5 py-0.5 font-black text-[#a16207]">
                            <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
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

          {/* RIGHT: 🔥 黄金火候烹饪灶台 (Interactive 60fps Timing-Bar Mini-Game) */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            <div className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#7c2d12] bg-[#fff7e6]">
              {/* Hearth Title Strip */}
              <div className="flex items-center justify-between border-b-2 border-[#d69e66] bg-[#f7dfb9] px-3.5 py-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#6b2410]">
                  <Flame className="h-4 w-4 text-[#ea580c]" />
                  <span>黄金火候烹饪灶台</span>
                </div>
                <span className="text-[11px] font-bold text-[#8c4322]">
                  火候难度：{'🔥'.repeat(speedStars)}
                </span>
              </div>

              {/* 60fps Pixel Brick-Hearth & Timing Bar Canvas */}
              <div className="bg-[#2c120a] p-2">
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="mx-auto block w-full max-w-[360px] rounded-xl border-2 border-[#9a4e26]"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Selected Dish Info & Interactive Controls */}
              <div className="space-y-3 p-3.5">
                <div className="rounded-xl border border-[#e3be8a] bg-[#fffdf7] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{selectedRecipe.emoji}</span>
                      <div>
                        <div className="text-sm font-black text-[#3d2111]">
                          {selectedRecipe.name}
                        </div>
                        <div className="text-[11px] font-semibold text-[#8a5126]">
                          配料：{selectedRecipe.ingredientsLabel}
                        </div>
                      </div>
                    </div>
                    <span
                      className="rounded-md border px-2 py-0.5 text-[10px] font-black"
                      style={{
                        backgroundColor: selectedRarityMeta.bgColor,
                        borderColor: selectedRarityMeta.borderColor,
                        color: selectedRarityMeta.textColor,
                      }}
                    >
                      {selectedRarityMeta.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6b4226]">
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
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-black transition-all ${
                        canAfford
                          ? 'border-[#7c2d12] bg-gradient-to-b from-[#f97316] to-[#c2410c] text-white hover:from-[#fb923c] hover:to-[#ea580c] active:translate-y-0.5'
                          : 'cursor-not-allowed border-[#cbd5e1] bg-[#e2e8f0] text-[#64748b]'
                      }`}
                    >
                      <span>🔥 开火烹饪 (-{selectedRecipe.ingredientCost} 🍯)</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-[#7d4e29]">
                      <span>
                        完美三星最高售{' '}
                        <strong className="text-[#15803d]">
                          +{perfectPreview.sellCoins} 🍯
                        </strong>
                      </span>
                      <span>
                        或萌宠亲密度{' '}
                        <strong className="text-[#be185d]">
                          +{perfectPreview.petXp} XP
                        </strong>
                      </span>
                    </div>
                    <p className="text-center text-[10px] font-semibold text-[#9a6b42]">
                      提示：按空格键 <kbd className="rounded border border-[#c89454] bg-[#fff5db] px-1.5 py-0.5 font-black text-[#592c17]">Space</kbd> 可快速开火并在金色火候区起锅！
                    </p>
                  </div>
                )}

                {/* PHASE 2: COOKING -> Lift Pot! */}
                {phase === 'cooking' && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleLiftPot}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#facc15] via-[#f59e0b] to-[#d97706] px-4 py-3 text-sm font-black text-[#451a03] transition-transform hover:brightness-105 active:scale-[0.98]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>🍳 立刻起锅！(按 Space)</span>
                    </button>
                    <p className="text-center text-xs font-bold text-[#b45309]">
                      盯紧金色火焰指针——停在「✨ 黄金完美火候区」立享 1.45× 售价 & 1.4× 亲密度！
                    </p>
                  </div>
                )}

                {/* PHASE 3: COOKED -> Sell or Gift to Pet */}
                {phase === 'cooked' && lockedGrade && activeRewards && (
                  <div className="space-y-2.5">
                    <div
                      className="rounded-xl border-2 px-3 py-2 text-center"
                      style={{
                        backgroundColor: COOK_GRADE_META[lockedGrade].badgeBg,
                        borderColor: COOK_GRADE_META[lockedGrade].badgeBorder,
                        color: COOK_GRADE_META[lockedGrade].badgeText,
                      }}
                    >
                      <div className="text-sm font-black">
                        {COOK_GRADE_META[lockedGrade].label}
                      </div>
                      <div className="mt-0.5 text-[11px] font-bold">
                        热腾腾的「{selectedRecipe.emoji} {selectedRecipe.name}」新鲜出锅啦！快决定怎么享用吧～
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => handleResolveDish('sell')}
                        className="flex flex-col items-center justify-center rounded-xl border-2 border-[#166534] bg-gradient-to-b from-[#22c55e] to-[#15803d] px-3 py-2.5 text-white transition-all hover:brightness-105 active:translate-y-0.5"
                      >
                        <span className="text-xs font-black">
                          💰 摆摊售出 (+{activeRewards.sellCoins} 🍯)
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-emerald-100">
                          净赚 +{activeRewards.netProfit} 🍯 · 厨艺 +{activeRewards.chefXp} XP
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleResolveDish('giftPet')}
                        className="flex flex-col items-center justify-center rounded-xl border-2 border-[#9d174d] bg-gradient-to-b from-[#f43f5e] to-[#be123c] px-3 py-2.5 text-white transition-all hover:brightness-105 active:translate-y-0.5"
                      >
                        <span className="text-xs font-black">
                          🐾 端给萌宠品尝 (+{activeRewards.petXp} 亲密度)
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-rose-100">
                          另赠小费 +{activeRewards.tastingTipCoins} 🍯 · 当前 Lv.{petLevelInfo.level}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Cozy Chef & Pet Progress Strip */}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-[#d6a972] bg-[#fffaf0] px-3 py-2">
                <div className="font-black text-[#6b3410]">
                  {chefTitle.emoji} {chefTitle.title}
                </div>
                <div className="mt-0.5 font-semibold text-[#8f5b30]">
                  {chefTitle.nextThreshold !== null
                    ? `再烹饪 ${Math.max(0, chefTitle.nextThreshold - cookingState.totalCooked)} 道晋升下一称号`
                    : '已达东东小镇最高厨神称号！'}
                </div>
              </div>
              <div className="rounded-xl border border-[#d6a972] bg-[#fffaf0] px-3 py-2">
                <div className="font-black text-[#9d174d]">
                  {petLevelInfo.titleEmoji} 萌宠 Lv.{petLevelInfo.level} · {petLevelInfo.title}
                </div>
                <div className="mt-0.5 font-semibold text-[#8f5b30]">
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
