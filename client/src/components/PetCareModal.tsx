import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { loadOrCreatePet, markExplorationDone, type PetConfig } from '../lib/character';
import { getActiveSlotId } from '../lib/saveSlotManager';
import { drawWorldPet, getPetSpriteCanvas } from '../lib/pixelRenderer';
import { drawNb3Sprite, resolvePetNb3SpriteId } from '../lib/nb3SpriteEngine';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import {
  TOWN_RARITY_META,
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
} from '../lib/townEconomy';
import {
  DAILY_FREE_BRUSH_XP_CAP,
  PET_CARE_ACTIONS,
  PET_TITLE_TIERS,
  getLevelGiftCoins,
  getPetBondBonus,
  getPetLevelInfo,
  getPetTrickStatus,
  getTierMetaForLevel,
  getTodayBrushXpCount,
  getTodayDateKey,
  isDailyFreeBrushAvailable,
  loadPetBondState,
  performPetCareAction,
  performPetTrick,
  preserveFuturePetDate,
  recordPetPlayInteraction,
  trySavePetBondState,
  type PetBondState,
  type PetCareActionId,
  type PetMood,
  type PetTrickAnimationKind,
  type PetTrickId,
} from '../lib/petBonding';
import {
  consumeCookedPantryDish,
  loadCookingState,
  restoreCookedPantryDish,
  type CookingRecipeDef,
  type CookingState,
} from '../lib/townCooking';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getPantryDishList,
} from '../lib/townGameplayLoop';

export interface PetCareModalProps {
  open: boolean;
  pet: PetConfig;
  onClose: () => void;
  onOpenPetStudio?: () => void;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'heart' | 'star' | 'spark';
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface FeedbackToast {
  id: number;
  kind: 'care' | 'levelup' | 'warn';
  title: string;
  detail: string;
}

const HOMEMADE_FEED_COOLDOWN_MS = 15_000;
const homemadeCooldownUntilBySlot = new Map<string, number>();

function getMonoNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

if (typeof window !== 'undefined') {
  window.addEventListener('furrytown:save-slot-changed', () => {
    homemadeCooldownUntilBySlot.clear();
  });
}

function readSlotHomemadeCooldownUntil(): number {
  const slotKey = String(getActiveSlotId());
  const until = homemadeCooldownUntilBySlot.get(slotKey) ?? 0;
  if (until <= getMonoNow()) {
    homemadeCooldownUntilBySlot.delete(slotKey);
    return 0;
  }
  return until;
}

function getHomemadeDishXp(
  dish: CookingRecipeDef,
  perfectCount: number
): number {
  const base = Math.max(12, Math.min(36, Math.round(dish.petXp * 0.45)));
  return base + (perfectCount > 0 ? 4 : 0);
}

const MOOD_META: Record<
  PetMood,
  { label: string; icon: PixelUiIconName; badgeClass: string }
> = {
  ecstatic: {
    label: '超级粘人',
    icon: 'heart',
    badgeClass: 'border-[#2a170b] bg-[#ffe4e6] text-[#9f1239]',
  },
  happy: {
    label: '开心撒欢',
    icon: 'star',
    badgeClass: 'border-[#2a170b] bg-[#fef3c7] text-[#92400e]',
  },
  cozy: {
    label: '慵懒惬意',
    icon: 'paw',
    badgeClass: 'border-[#14532d] bg-[#14532d] !text-[#ecfdf5]',
  },
};

const CARE_ACTION_ICON: Record<PetCareActionId, PixelUiIconName> = {
  brush: 'paw',
  strawberry_snack: 'spring',
  fish_jerky: 'star',
  honey_cake: 'honey',
};

const TRICK_ICON_MAP: Record<PetTrickAnimationKind, PixelUiIconName> = {
  roll: 'paw',
  spin: 'sparkle',
  flip: 'star',
  roar: 'firework',
};

const TRICK_DURATION_MS: Record<PetTrickAnimationKind, number> = {
  roll: 1050,
  spin: 1000,
  flip: 1120,
  roar: 1150,
};

interface ActiveTrickPlayback {
  kind: PetTrickAnimationKind;
  name: string;
  startMs: number;
  durationMs: number;
}

interface DailyPetMoodDef {
  readonly id: 'energetic' | 'cuddly' | 'foodie' | 'sunbathing';
  readonly label: string;
  readonly icon: PixelUiIconName;
  readonly badgeClass: string;
}

const DAILY_PET_MOODS: readonly DailyPetMoodDef[] = [
  {
    id: 'energetic',
    label: '元气满满',
    icon: 'sparkle',
    badgeClass: 'border-[#2a170b] bg-[#fef3c7] text-[#92400e]',
  },
  {
    id: 'cuddly',
    label: '撒娇贴贴',
    icon: 'heart',
    badgeClass: 'border-[#2a170b] bg-[#ffe4e6] text-[#9f1239]',
  },
  {
    id: 'foodie',
    label: '馋嘴寻宝',
    icon: 'honey',
    badgeClass: 'border-[#2a170b] bg-[#ffedd5] text-[#9a3412]',
  },
  {
    id: 'sunbathing',
    label: '慵懒晒太阳',
    icon: 'sun',
    badgeClass: 'border-[#14532d] bg-[#14532d] !text-[#ecfdf5]',
  },
] as const;

interface TownFriendPetRemarkDef {
  readonly shortName: string;
  readonly accent: string;
  readonly makeRemark: (petName: string) => string;
}

const SEVEN_TOWN_FRIEND_PET_REMARKS: readonly TownFriendPetRemarkDef[] = [
  {
    shortName: '东东',
    accent: '#f59e0b',
    makeRemark: (petName) =>
      `刚才放黑胶时，${petName}跟着节拍摇尾巴打拍子，简直是小屋首席小乐迷！`,
  },
  {
    shortName: '脆脆鲨',
    accent: '#38bdf8',
    makeRemark: (petName) =>
      `路过庭院看见${petName}追着亮晶晶泡泡转圈，回头带它一起去海滨捡贝壳吧！`,
  },
  {
    shortName: '溟溯',
    accent: '#facc15',
    makeRemark: (petName) =>
      `刚在拉面馆闻见汤香，就猜到${petName}今天肯定也在惦记小鱼干和暖炉加餐啦！`,
  },
  {
    shortName: '萧羽',
    accent: '#7dd3fc',
    makeRemark: (petName) =>
      `微风里带着暖炉甜香，${petName}今天气色特别好，记得多顺顺它耳后的软毛。`,
  },
  {
    shortName: '拉面',
    accent: '#38bdf8',
    makeRemark: (petName) =>
      `帮我给${petName}留块小零食呀，昨天它朝我歪头摇尾巴的样子可爱到犯规！`,
  },
  {
    shortName: 'RF崔铭哲',
    accent: '#60a5fa',
    makeRemark: (petName) =>
      `星象显示今日宜贴贴，${petName}正把满满好运星光藏在小屋地毯上等你回来呢！`,
  },
  {
    shortName: '凌巽',
    accent: '#38bdf8',
    makeRemark: (petName) =>
      `乘风掠过屋檐时瞧见${petName}在窗边打盹等门，今天也请好好疼爱这小家伙！`,
  },
] as const;

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDailyPetMoodAndFriendRemark(petName: string) {
  const dateKey = getLocalDateKey();
  const seed = hashDateKey(dateKey);
  const dailyMood = DAILY_PET_MOODS[seed % DAILY_PET_MOODS.length];
  const friend =
    SEVEN_TOWN_FRIEND_PET_REMARKS[
      Math.floor(seed / 7 + seed * 3) % SEVEN_TOWN_FRIEND_PET_REMARKS.length
    ];
  return {
    dateKey,
    dailyMood,
    friendName: friend.shortName,
    friendAccent: friend.accent,
    remark: friend.makeRemark(petName),
  };
}

function drawPixelHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  scale = 2
) {
  const s = Math.max(1, Math.round(scale));
  const ox = Math.round(cx - 2.5 * s);
  const oy = Math.round(cy - 2 * s);
  const pattern = [
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ];
  ctx.fillStyle = color;
  for (let row = 0; row < pattern.length; row++) {
    for (let col = 0; col < pattern[row].length; col++) {
      if (pattern[row][col]) {
        ctx.fillRect(ox + col * s, oy + row * s, s, s);
      }
    }
  }
  ctx.fillStyle = '#fff1f2';
  ctx.fillRect(ox + s, oy + s, s, s);
}

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  scale = 2
) {
  const s = Math.max(1, Math.round(scale));
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(x, y - 2 * s, s, 5 * s);
  ctx.fillRect(x - 2 * s, y, 5 * s, s);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, s, s);
}

function drawPixelShockwaveRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  const steps = 16;
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(angle) * radius);
    const py = Math.round(cy + Math.sin(angle) * (radius * 0.72));
    ctx.fillRect(px - 1, py - 1, 3, 3);
  }
}

function drawCozyCabinBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeMs: number
) {
  // Warm wooden cabin wall planks
  ctx.fillStyle = '#6c3f21';
  ctx.fillRect(0, 0, width, 96);
  for (let y = 0; y < 96; y += 12) {
    ctx.fillStyle = y % 24 === 0 ? '#7c4a27' : '#653a1e';
    ctx.fillRect(0, y, width, 10);
    ctx.fillStyle = '#4e2b14';
    ctx.fillRect(0, y + 10, width, 2);
  }

  // Cozy little window in top-left with starry twilight sky
  ctx.fillStyle = '#3d2210';
  ctx.fillRect(14, 14, 48, 38);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(18, 18, 40, 30);
  ctx.fillStyle = '#312e81';
  ctx.fillRect(18, 18, 40, 14);
  // Twinkling pixel stars through window
  const twinkleA = Math.sin(timeMs / 420) > 0 ? '#fef08a' : '#93c5fd';
  const twinkleB = Math.cos(timeMs / 530) > 0 ? '#ffffff' : '#fde047';
  ctx.fillStyle = twinkleA;
  ctx.fillRect(24, 24, 2, 2);
  ctx.fillStyle = twinkleB;
  ctx.fillRect(46, 22, 2, 2);
  ctx.fillRect(36, 30, 2, 2);
  // Crescent moon
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(50, 22, 4, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(52, 24, 2, 4);
  // Window mullions & sill
  ctx.fillStyle = '#8b522c';
  ctx.fillRect(37, 18, 2, 30);
  ctx.fillRect(18, 32, 40, 2);
  ctx.fillStyle = '#c89454';
  ctx.fillRect(12, 52, 52, 4);

  // Cute bunting fairy lights across top-right wall
  ctx.fillStyle = '#4a2511';
  ctx.fillRect(72, 16, 136, 2);
  const bulbColors = ['#fde047', '#fda4af', '#67e8f9', '#bef264', '#f9a8d4'];
  for (let i = 0; i < 5; i++) {
    const bx = 84 + i * 28;
    const pulse = Math.floor(timeMs / 350 + i) % 2 === 0;
    ctx.fillStyle = pulse ? bulbColors[i] : '#fcd34d';
    ctx.fillRect(bx, 18, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 2, 19, 2, 2);
  }

  // Baseboard trim
  ctx.fillStyle = '#4e2b14';
  ctx.fillRect(0, 92, width, 4);
  ctx.fillStyle = '#b97b41';
  ctx.fillRect(0, 96, width, 3);

  // Warm honey-oak floorboards
  ctx.fillStyle = '#d49a5a';
  ctx.fillRect(0, 99, width, height - 99);
  for (let y = 100; y < height; y += 12) {
    ctx.fillStyle = y % 24 === 0 ? '#c98d4e' : '#dba465';
    ctx.fillRect(0, y, width, 10);
    ctx.fillStyle = '#a46b35';
    ctx.fillRect(0, y + 10, width, 2);
  }

  // Woven cozy pixel pet rug (centered under pet)
  ctx.fillStyle = '#9f1239';
  ctx.fillRect(44, 114, 132, 34);
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(48, 117, 124, 28);
  ctx.fillStyle = '#fda4af';
  ctx.fillRect(54, 121, 112, 20);
  ctx.fillStyle = '#fff1f2';
  ctx.fillRect(60, 125, 100, 12);
  // Fringe tassels on rug edges
  ctx.fillStyle = '#fef3c7';
  for (let ty = 116; ty <= 144; ty += 6) {
    ctx.fillRect(40, ty, 4, 3);
    ctx.fillRect(176, ty, 4, 3);
  }

  // Cute pixel snack bowl on bottom-right floor
  ctx.fillStyle = '#451a03';
  ctx.fillRect(182, 134, 22, 12);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(184, 136, 18, 8);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(186, 134, 14, 3);
  // Tiny treats inside bowl
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(188, 133, 3, 2);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(193, 133, 4, 2);
}

export function PetCareModal({
  open,
  pet,
  onClose,
  onOpenPetStudio,
}: PetCareModalProps) {
  const [bondState, setBondState] = useState<PetBondState>(() =>
    loadPetBondState()
  );
  const [cookingState, setCookingState] = useState<CookingState>(() =>
    loadCookingState()
  );
  const [pantryDishes, setPantryDishes] = useState(() => getPantryDishList());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [homemadeCooldownUntil, setHomemadeCooldownUntil] = useState<number>(() =>
    readSlotHomemadeCooldownUntil()
  );
  const homemadeCooldownUntilRef = useRef<number>(homemadeCooldownUntil);
  const [nowMs, setNowMs] = useState<number>(() => getMonoNow());
  const [dialogue, setDialogue] = useState<string>(
    `${pet.name}凑到脚边蹭了蹭，快来摸摸或喂小零食吧！`
  );
  const [toast, setToast] = useState<FeedbackToast | null>(null);
  const [sessionStreak, setSessionStreak] = useState<number>(0);
  const [streakBurstActive, setStreakBurstActive] = useState<boolean>(false);
  const [trickRefreshTick, setTrickRefreshTick] = useState<number>(0);
  const [activeTrickCue, setActiveTrickCue] = useState<{
    name: string;
    kind: PetTrickAnimationKind;
  } | null>(null);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const firstCareActionBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<FloatingParticle[]>([]);
  const celebrateUntilRef = useRef<number>(0);
  const hopStartRef = useRef<number>(0);
  const activeTrickRef = useRef<ActiveTrickPlayback | null>(null);
  const prefersReducedMotionRef = useRef<boolean>(false);
  const moodRef = useRef<PetMood>(bondState.mood);
  const levelRef = useRef<number>(bondState.level);
  const toastTimerRef = useRef<number | null>(null);
  const streakBurstTimerRef = useRef<number | null>(null);
  const trickCueTimerRef = useRef<number | null>(null);

  moodRef.current = bondState.mood;
  levelRef.current = bondState.level;

  const levelInfo = useMemo(
    () => getPetLevelInfo(bondState.xp),
    [bondState.xp]
  );
  const bondBonus = useMemo(
    () => getPetBondBonus(levelInfo.level),
    [levelInfo.level]
  );
  const nextLevelPreview = useMemo(() => {
    if (levelInfo.isMaxLevel) return null;
    const nextLevel = levelInfo.level + 1;
    const nextBonusPercent = nextLevel * 2;
    const nextTier = getTierMetaForLevel(nextLevel);
    const unlocksNewTitleNow = nextTier.title !== levelInfo.title;
    const upcomingTier =
      PET_TITLE_TIERS.find((t) => t.minLevel > levelInfo.level) ?? null;
    return {
      nextLevel,
      giftCoins: levelInfo.nextLevelGiftCoins,
      nextBonusPercent,
      nextTier,
      unlocksNewTitleNow,
      upcomingTier,
    };
  }, [levelInfo]);

  const dailyBrushFree = useMemo(
    () => isDailyFreeBrushAvailable(bondState),
    [bondState]
  );
  const todayBrushXpCount = useMemo(
    () => getTodayBrushXpCount(bondState),
    [bondState]
  );
  const brushXpCapReached = todayBrushXpCount >= DAILY_FREE_BRUSH_XP_CAP;
  const trickStatus = useMemo(
    () => getPetTrickStatus(bondState),
    [bondState, trickRefreshTick]
  );
  const totalPantryPortions = useMemo(
    () => pantryDishes.reduce((sum, item) => sum + item.count, 0),
    [pantryDishes]
  );

  const homemadeCooldownSec = Math.max(
    0,
    Math.ceil((homemadeCooldownUntil - nowMs) / 1000)
  );

  const dailyFeature = useMemo(
    () => getDailyPetMoodAndFriendRemark(pet.name),
    [pet.name]
  );

  const clearTransientTimers = useCallback((resetState = true) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (streakBurstTimerRef.current !== null) {
      window.clearTimeout(streakBurstTimerRef.current);
      streakBurstTimerRef.current = null;
    }
    if (trickCueTimerRef.current !== null) {
      window.clearTimeout(trickCueTimerRef.current);
      trickCueTimerRef.current = null;
    }
    if (resetState) {
      setToast(null);
      setStreakBurstActive(false);
      setActiveTrickCue(null);
      activeTrickRef.current = null;
    }
  }, []);

  const bumpSessionStreak = useCallback(() => {
    setSessionStreak((prev) => prev + 1);
    setStreakBurstActive(true);
    if (streakBurstTimerRef.current !== null) {
      window.clearTimeout(streakBurstTimerRef.current);
    }
    streakBurstTimerRef.current = window.setTimeout(() => {
      setStreakBurstActive(false);
      streakBurstTimerRef.current = null;
    }, 420);
  }, []);

  // Respect system prefers-reduced-motion for trick animations and bursts
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotionRef.current = mq.matches;
    const onChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = ev.matches;
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  // Sync persisted state, cooked dishes & wallet whenever modal opens
  useEffect(() => {
    if (!open) {
      clearTransientTimers();
      return;
    }
    clearTransientTimers();
    const latest = loadPetBondState();
    setBondState(latest);
    setCookingState(loadCookingState());
    setPantryDishes(getPantryDishList());
    setCoins(getTownHoneyCoins());
    const slotCooldown = readSlotHomemadeCooldownUntil();
    homemadeCooldownUntilRef.current = slotCooldown;
    setHomemadeCooldownUntil(slotCooldown);
    setNowMs(getMonoNow());
    setTrickRefreshTick((n) => n + 1);
    setDialogue(
      latest.mood === 'ecstatic'
        ? `${pet.name}眼睛亮晶晶地看着你，围着地毯开心转圈圈～`
        : `${pet.name}凑到脚边蹭了蹭，快来摸摸或喂小零食吧！`
    );
    setSessionStreak(0);

    const onStorage = () => {
      setBondState(loadPetBondState());
      setCookingState(loadCookingState());
      setPantryDishes(getPantryDishList());
      setCoins(getTownHoneyCoins());
      setTrickRefreshTick((n) => n + 1);
    };
    const onPetBondChanged = () => {
      setBondState(loadPetBondState());
      setTrickRefreshTick((n) => n + 1);
    };
    const onGameplayLoopChanged = () => {
      setCookingState(loadCookingState());
      setPantryDishes(getPantryDishList());
    };
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:pet-bond-changed', onPetBondChanged);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onGameplayLoopChanged);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:pet-bond-changed', onPetBondChanged);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onGameplayLoopChanged);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
    };
  }, [open, pet.name, clearTransientTimers]);

  // Unconditionally reset pet care state & reload slot data on save-slot change (even when closed)
  useEffect(() => {
    const onSlotChanged = () => {
      clearTransientTimers();
      const nextBond = loadPetBondState();
      const nextPetName = loadOrCreatePet().name;
      setBondState(nextBond);
      setCookingState(loadCookingState());
      setPantryDishes(getPantryDishList());
      setCoins(getTownHoneyCoins());
      homemadeCooldownUntilBySlot.clear();
      homemadeCooldownUntilRef.current = 0;
      setHomemadeCooldownUntil(0);
      setNowMs(getMonoNow());
      setTrickRefreshTick((n) => n + 1);
      setDialogue(
        nextBond.mood === 'ecstatic'
          ? `${nextPetName}眼睛亮晶晶地看着你，围着地毯开心转圈圈～`
          : `${nextPetName}凑到你脚边蹭了蹭，点点我或给我梳毛喂小零食吧！`
      );
      setSessionStreak(0);
    };
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
    };
  }, [clearTransientTimers]);

  // Gentle cooldown countdown ticker for homemade dish feeding (pauses while tab is hidden)
  useEffect(() => {
    if (!open || homemadeCooldownUntil <= getMonoNow()) return;
    let timer = 0;
    const syncCooldown = () => {
      const current = getMonoNow();
      setNowMs(current);
      if (current >= homemadeCooldownUntil) {
        homemadeCooldownUntilBySlot.delete(String(getActiveSlotId()));
        if (timer) {
          window.clearInterval(timer);
          timer = 0;
        }
      }
    };
    timer = window.setInterval(() => {
      if (document.hidden) return;
      syncCooldown();
    }, 400);
    const onVisibilityChange = () => {
      if (!document.hidden) {
        syncCooldown();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timer) {
        window.clearInterval(timer);
        timer = 0;
      }
    };
  }, [open, homemadeCooldownUntil]);

  // Topmost-dialog guarded, fullscreen-first & input-blur ESC key handling (guarded against IME, repeat & modifier chords)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return;
      if (!isElementTopmostDialog(modalRef.current ?? dialogRootRef.current)) return;
      if (
        event.key === 'Escape' &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement ||
            activeEl.isContentEditable)
        ) {
          event.preventDefault();
          event.stopPropagation();
          activeEl.blur();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          event.preventDefault();
          event.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          modalRef.current
            .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
            ?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  useEffect(() => {
    return () => {
      clearTransientTimers(false);
    };
  }, [clearTransientTimers]);

  const showToast = useCallback(
    (kind: FeedbackToast['kind'], title: string, detail: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: Date.now(),
        kind,
        title,
        detail,
      });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast(null);
      }, 3600);
    },
    []
  );

  const spawnBurst = useCallback(
    (count: number, includeGoldenStars: boolean) => {
      const heartColors = ['#fb7185', '#f43f5e', '#f472b6', '#fb923c'];
      const starColors = ['#fde047', '#facc15', '#67e8f9', '#fef08a'];
      const list = particlesRef.current;

      for (let i = 0; i < count; i++) {
        const isStar =
          includeGoldenStars && (i % 2 === 0 || Math.random() < 0.45);
        list.push({
          x: 110 + (Math.random() - 0.5) * 76,
          y: 94 + (Math.random() - 0.5) * 28,
          vx: (Math.random() - 0.5) * 0.75,
          vy: -(0.55 + Math.random() * 0.85),
          kind: isStar ? 'star' : 'heart',
          color: isStar
            ? starColors[i % starColors.length]
            : heartColors[i % heartColors.length],
          life: 0,
          maxLife: 48 + Math.floor(Math.random() * 28),
          scale: isStar ? 2 : Math.random() < 0.35 ? 2 : 1,
        });
      }

      if (list.length > 64) {
        list.splice(0, list.length - 64);
      }
    },
    []
  );

  // Interactive 220x160 pixel canvas animation loop (zero blur effects, pauses on hidden tab or dialog occlusion)
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let mounted = true;
    let rafId = 0;
    let lastTs = performance.now();
    let ambientAccum = 0;
    let pausedByOcclusion = isElementOccludedByBlockingDialog(
      modalRef.current ?? dialogRootRef.current
    );

    const render = (now: number) => {
      rafId = 0;
      if (!mounted || document.hidden || pausedByOcclusion) return;
      rafId = window.requestAnimationFrame(render);
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const step = dt * 60;
      const width = canvas.width;
      const height = canvas.height;
      if (width <= 0 || height <= 0) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);

      drawCozyCabinBackdrop(ctx, width, height, now);

      const isCelebrating = now < celebrateUntilRef.current;
      const reducedMotion = prefersReducedMotionRef.current;
      const activeTrick = activeTrickRef.current;
      const trickElapsed = activeTrick ? now - activeTrick.startMs : -1;
      const trickActive =
        activeTrick !== null &&
        trickElapsed >= 0 &&
        trickElapsed < activeTrick.durationMs;
      if (activeTrick !== null && trickElapsed >= activeTrick.durationMs) {
        activeTrickRef.current = null;
      }

      const hopElapsed = now - hopStartRef.current;
      const hopCycle = reducedMotion
        ? isCelebrating || trickActive
          ? 2
          : 0
        : hopElapsed >= 0 && hopElapsed < 900
          ? Math.abs(Math.sin((hopElapsed / 900) * Math.PI * 2)) * 12
          : isCelebrating
            ? Math.abs(Math.sin(now / 150)) * 7
            : Math.abs(Math.sin(now / 520)) * 2.5;

      // Gentle playful wander across the rug
      const swayX = reducedMotion || trickActive ? 0 : Math.sin(now / 1500) * 14;
      let facing: 'left' | 'right' =
        reducedMotion || Math.cos(now / 1500) >= 0 ? 'right' : 'left';
      let petX = 110 + swayX;
      let petY = 128 - hopCycle;
      let rotationRad = 0;
      let scaleX = 3;
      let scaleY = 3;
      const animState: 'idle' | 'walking' | 'happy' =
        isCelebrating || trickActive
          ? 'happy'
          : !reducedMotion && Math.abs(Math.cos(now / 1500)) > 0.45
            ? 'walking'
            : 'idle';

      // Playful, reduced-motion-safe pet trick canvas choreography
      if (trickActive && activeTrick) {
        const t = Math.max(0, Math.min(1, trickElapsed / activeTrick.durationMs));
        if (reducedMotion) {
          // Reduced-motion mode: steady celebratory pose + crisp pixel highlight halo (no spin/shake)
          petX = 110;
          petY = 126;
          drawPixelShockwaveRing(ctx, petX, petY - 14, 24, '#fde047');
          drawPixelStar(ctx, petX - 28, petY - 30, '#fde047', 1);
          drawPixelStar(ctx, petX + 28, petY - 30, '#67e8f9', 1);
        } else if (activeTrick.kind === 'roll') {
          const slide = Math.sin(t * Math.PI * 2) * 18;
          petX = 110 + slide;
          petY = 128 - Math.abs(Math.sin(t * Math.PI * 2)) * 8;
          rotationRad = t * Math.PI * 2;
          if (t > 0.86) {
            const settle = (t - 0.86) / 0.14;
            scaleX = 3 * (1 + (1 - settle) * 0.14);
            scaleY = 3 * (1 - (1 - settle) * 0.12);
          }
        } else if (activeTrick.kind === 'spin') {
          petX = 110;
          petY = 128 - Math.sin(t * Math.PI) * 12;
          const spinCos = Math.cos(t * Math.PI * 6);
          const sign = spinCos >= 0 ? 1 : -1;
          const mag = Math.max(0.28, Math.abs(spinCos));
          scaleX = 3 * mag;
          facing = sign >= 0 ? 'right' : 'left';
          const orbitAngle = t * Math.PI * 4;
          drawPixelStar(
            ctx,
            petX + Math.cos(orbitAngle) * 30,
            petY - 16 + Math.sin(orbitAngle) * 10,
            '#fde047',
            1
          );
          drawPixelStar(
            ctx,
            petX + Math.cos(orbitAngle + Math.PI) * 30,
            petY - 16 + Math.sin(orbitAngle + Math.PI) * 10,
            '#67e8f9',
            1
          );
        } else if (activeTrick.kind === 'flip') {
          petX = 110;
          if (t < 0.16) {
            const crouch = t / 0.16;
            petY = 128 + crouch * 2;
            scaleX = 3 * (1 + crouch * 0.15);
            scaleY = 3 * (1 - crouch * 0.15);
          } else if (t <= 0.84) {
            const airT = (t - 0.16) / 0.68;
            petY = 128 - Math.sin(airT * Math.PI) * 42;
            rotationRad = -airT * Math.PI * 2;
          } else {
            const landT = (t - 0.84) / 0.16;
            petY = 128;
            scaleX = 3 * (1 + (1 - landT) * 0.16);
            scaleY = 3 * (1 - (1 - landT) * 0.14);
          }
        } else if (activeTrick.kind === 'roar') {
          petX = 110;
          if (t < 0.18) {
            const prep = t / 0.18;
            petY = 128 + prep * 2;
            scaleX = 3 * (1 + prep * 0.1);
            scaleY = 3 * (1 - prep * 0.12);
          } else {
            const roarT = (t - 0.18) / 0.82;
            const puff = Math.sin(roarT * Math.PI);
            const shakeX = Math.round(Math.sin(roarT * 46) * 1.5 * puff);
            petX = 110 + shakeX;
            petY = 128 - puff * 6;
            scaleX = 3 * (1 + puff * 0.18);
            scaleY = 3 * (1 + puff * 0.18);
            const ringA = 14 + roarT * 38;
            drawPixelShockwaveRing(ctx, 110, 112, ringA, '#fde047');
            if (roarT > 0.22) {
              const ringB = 10 + (roarT - 0.22) * 38;
              drawPixelShockwaveRing(ctx, 110, 112, ringB, '#fb7185');
            }
          }
        }
      }

      if (rotationRad !== 0) {
        // Draw unrotated ground contact shadow on the rug floor BEFORE rotating the pet
        const shadowHalfW =
          pet.species === 'penguin' ? 8 : pet.species === 'panda' ? 12 : 11;
        const airLift = Math.max(0, 128 - petY);
        const airScale = Math.max(0.65, 1 - airLift / 140);
        const midW = Math.max(4, Math.round(shadowHalfW * airScale));
        const rimW = Math.max(2, midW - 3);
        ctx.save();
        try {
          ctx.translate(Math.round(petX), 128);
          ctx.scale(Math.abs(scaleX), Math.abs(scaleY));
          ctx.fillStyle = `rgba(20, 12, 8, ${(0.28 * airScale).toFixed(3)})`;
          ctx.fillRect(-rimW, -2, rimW * 2, 1);
          ctx.fillRect(-midW, -1, midW * 2, 2);
          ctx.fillRect(-rimW, 1, rimW * 2, 1);
        } finally {
          ctx.restore();
        }

        ctx.save();
        try {
          ctx.translate(Math.round(petX), Math.round(petY - 14));
          ctx.rotate(rotationRad);
          ctx.scale(scaleX, scaleY);
          const petSpriteId = resolvePetNb3SpriteId(pet);
          const petFallbackId = `pet_${pet.species}`;
          const petDrawOpts = {
            facing,
            moving: animState === 'walking' || animState === 'happy',
            timeMs: now,
            drawShadow: false,
            scale: 1.0,
            entityKey: `pet_${pet.species}`,
            offsetY:
              animState === 'happy'
                ? -Math.round(Math.abs(Math.sin(now / 160)) * 5)
                : 0,
            petConfig: pet,
          };
          const drewNb3Pet =
            drawNb3Sprite(ctx, petSpriteId, 0, 5, petDrawOpts) ||
            (petSpriteId !== petFallbackId &&
              drawNb3Sprite(ctx, petFallbackId, 0, 5, petDrawOpts));
          if (!drewNb3Pet) {
            const phase =
              animState === 'walking'
                ? Math.floor(now / 150) % 4
                : Math.floor(now / 450) % 2;
            const sprite = getPetSpriteCanvas(pet, animState, phase);
            if (sprite.width > 0 && sprite.height > 0) {
              const drawW = 34;
              const drawH = 26;
              ctx.imageSmoothingEnabled = false;
              if (facing === 'right') {
                ctx.translate(Math.round(drawW / 2), Math.round(5 - drawH + 2));
                ctx.scale(-1, 1);
                ctx.drawImage(sprite, 0, 0, drawW, drawH);
              } else {
                ctx.drawImage(
                  sprite,
                  Math.round(-drawW / 2),
                  Math.round(5 - drawH + 2),
                  drawW,
                  drawH
                );
              }
            }
          }
        } finally {
          ctx.restore();
        }
      } else {
        ctx.save();
        try {
          ctx.translate(Math.round(petX), Math.round(petY));
          ctx.scale(scaleX, scaleY);
          drawWorldPet(ctx, 0, 0, pet, facing, animState, now);
        } finally {
          ctx.restore();
        }
      }

      // Gentle ambient hearts/sparkles for ecstatic or high-bond pets (~0.7s interval)
      ambientAccum += dt;
      if (ambientAccum >= 0.7) {
        ambientAccum -= 0.7;
        if (ambientAccum > 0.7) ambientAccum = 0;
        if (moodRef.current === 'ecstatic' || levelRef.current >= 5) {
          particlesRef.current.push({
            x: petX + (Math.random() - 0.5) * 44,
            y: 78 + (Math.random() - 0.5) * 16,
            vx: (Math.random() - 0.5) * 0.25,
            vy: -0.45,
            kind: levelRef.current >= 7 && Math.random() < 0.5 ? 'star' : 'heart',
            color: levelRef.current >= 7 ? '#fde047' : '#fb7185',
            life: 0,
            maxLife: 46,
            scale: 1,
          });
        }
      }

      // Update & draw pixel particles (frame-rate independent: 60Hz baseline)
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        if (p.life >= p.maxLife) {
          list.splice(i, 1);
          continue;
        }
        const alpha =
          p.life > p.maxLife * 0.7
            ? Math.max(0, 1 - (p.life - p.maxLife * 0.7) / (p.maxLife * 0.3))
            : 1;
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          if (p.kind === 'heart') {
            drawPixelHeart(ctx, p.x, p.y, p.color, p.scale);
          } else {
            drawPixelStar(ctx, p.x, p.y, p.color, p.scale);
          }
        } finally {
          ctx.restore();
        }
      }
    };

    const syncLoopState = () => {
      if (!mounted) return;
      if (document.hidden || pausedByOcclusion) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onVisibilityChange = () => {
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
    syncLoopState();
    return () => {
      mounted = false;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [open, pet]);

  const handleCanvasPat = () => {
    const result = recordPetPlayInteraction();
    setBondState(result.state);
    if (result && 'ok' in result && result.ok === false) {
      soundEngine.playHurt();
      setDialogue(result.reactionLine);
      showToast('warn', '存档写入失败', '请清理存储空间后重试');
      return;
    }
    setDialogue(`${pet.name}${result.reactionLine}`);
    bumpSessionStreak();
    const now = performance.now();
    hopStartRef.current = now;
    celebrateUntilRef.current = now + 1300;
    spawnBurst(7, false);
    soundEngine.playCatMeow();
  };

  const handleCareAction = (actionId: PetCareActionId) => {
    const result = performPetCareAction(actionId);
    setBondState(result.state);
    setCoins(result.coinsLeft);

    if (!result.ok) {
      soundEngine.playHurt();
      setDialogue(result.reactionLine);
      if (result.reason === 'save_failed') {
        showToast('warn', '存档写入失败', '请清理存储空间后重试');
      } else {
        showToast('warn', '蜜罐币不足', result.reactionLine);
      }
      return;
    }

    bumpSessionStreak();
    const now = performance.now();
    hopStartRef.current = now;
    celebrateUntilRef.current = now + (result.leveledUp ? 2800 : 1800);
    setDialogue(`${pet.name}${result.reactionLine}`);

    if (result.leveledUp) {
      soundEngine.playSecretUnlock();
      spawnBurst(20, true);
      showToast(
        'levelup',
        `亲密度升级至 Lv.${result.levelInfo.level}「${result.levelInfo.title}」！`,
        `开启升级礼盒：获赠 +${result.levelUpGiftCoins} 蜜罐币 · 羁绊加成提升至 +${result.levelInfo.level * 2}%`
      );
    } else {
      if (actionId === 'brush') {
        soundEngine.playCatMeow();
        spawnBurst(9, result.usedDailyFreeBrush);
      } else {
        soundEngine.playHeal();
        spawnBurst(12, true);
      }
      const actionName = result.action?.name ?? '贴心照顾';
      const bonusTag = result.usedDailyFreeBrush ? '（每日首梳三倍加赠 +15 XP！）' : '';
      showToast(
        'care',
        `${actionName}成功 · +${result.xpGained} XP`,
        `${pet.name}开心极了${bonusTag}`
      );
    }
  };

  const handleFeedHomemadeDish = (dish: CookingRecipeDef) => {
    const nowMono = getMonoNow();
    const slotKey = String(getActiveSlotId());
    const effectiveCooldownUntil = Math.max(
      homemadeCooldownUntil,
      homemadeCooldownUntilRef.current,
      homemadeCooldownUntilBySlot.get(slotKey) ?? 0
    );
    const remainingMs = effectiveCooldownUntil - nowMono;
    if (remainingMs > 0) {
      const waitSec = Math.ceil(remainingMs / 1000);
      soundEngine.playClick();
      const waitLine = `${pet.name}小肚皮圆滚滚的，再等 ${waitSec} 秒消化一下就能继续享用亲手料理啦～`;
      setDialogue(waitLine);
      showToast('warn', `细嚼慢咽中（剩余 ${waitSec} 秒）`, waitLine);
      return;
    }

    const prevPantry = pantryDishes;
    const prevIdx = prevPantry.findIndex((entry) => entry.recipe.id === dish.id);
    const consumed = consumeCookedPantryDish(dish.id);
    const nextPantry = getPantryDishList();
    setCookingState(consumed.state);
    setPantryDishes(nextPantry);
    if (!consumed.ok) {
      soundEngine.playHurt();
      const emptyLine = `「${dish.name}」的食橱库存已吃完，去像素厨房烹制并装盘入库就能继续投喂啦！`;
      setDialogue(emptyLine);
      showToast('warn', '亲手料理库存不足', emptyLine);
      return;
    }

    const prevCooldownUntil = homemadeCooldownUntilRef.current;
    const prevSlotCooldownUntil = homemadeCooldownUntilBySlot.get(slotKey) ?? 0;
    const nextCooldown = nowMono + HOMEMADE_FEED_COOLDOWN_MS;
    homemadeCooldownUntilRef.current = nextCooldown;
    homemadeCooldownUntilBySlot.set(slotKey, nextCooldown);

    const restoreCooldown = () => {
      homemadeCooldownUntilRef.current = prevCooldownUntil;
      if (prevSlotCooldownUntil > 0) {
        homemadeCooldownUntilBySlot.set(slotKey, prevSlotCooldownUntil);
      } else {
        homemadeCooldownUntilBySlot.delete(slotKey);
      }
    };

    const perfectCount = consumed.state.perfectCounts[dish.id] ?? 0;
    const xpGained = getHomemadeDishXp(dish, perfectCount);
    const current = loadPetBondState();
    const prevLevelInfo = getPetLevelInfo(current.xp);
    const nextXp = current.xp + xpGained;
    const nextLevelInfo = getPetLevelInfo(nextXp);
    const leveledUp = nextLevelInfo.level > prevLevelInfo.level;

    let levelUpGiftCoins = 0;
    if (leveledUp) {
      for (let lv = prevLevelInfo.level + 1; lv <= nextLevelInfo.level; lv++) {
        levelUpGiftCoins += getLevelGiftCoins(lv);
      }
    }

    const restoreOpts = {
      restoreLoop: consumed.decrementedLoop,
      restoreCooked: consumed.decrementedCooked,
    };

    const petSaveRes = trySavePetBondState(
      {
        ...current,
        xp: nextXp,
        level: nextLevelInfo.level,
        feedsCount: current.feedsCount + 1,
        lastCareDate: preserveFuturePetDate(current.lastCareDate, getTodayDateKey()),
        mood: 'ecstatic',
      },
      { markExplored: false, emitEvent: false }
    );
    if (!petSaveRes.ok) {
      restoreCooldown();
      restoreCookedPantryDish(dish.id, 1, restoreOpts);
      setCookingState(loadCookingState());
      setPantryDishes(getPantryDishList());

      soundEngine.playHurt();
      const failLine = '存档写入失败，亲手料理已退回食橱，请稍后重试～';
      setDialogue(failLine);
      showToast('warn', '存档写入失败', failLine);
      return;
    }

    let nextCoins = getTownHoneyCoins();
    if (levelUpGiftCoins > 0) {
      const credit = tryAddTownHoneyCoins(levelUpGiftCoins, {
        skipArcadeMultiplier: true,
      });
      if (!credit.ok) {
        restoreCooldown();
        trySavePetBondState(current, { markExplored: false, emitEvent: false });
        restoreCookedPantryDish(dish.id, 1, restoreOpts);
        setBondState(loadPetBondState());
        setCookingState(loadCookingState());
        setPantryDishes(getPantryDishList());
        setCoins(credit.coins);

        soundEngine.playHurt();
        const failLine = '钱包存档写入失败，已回滚本次投喂并退回亲手料理，请清理存储空间后重试～';
        setDialogue(failLine);
        showToast('warn', '存档写入失败', failLine);
        return;
      }
      nextCoins = credit.coins;
    }

    markExplorationDone('pet');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dongdong:pet-bond-changed'));
      window.dispatchEvent(new CustomEvent('dongdong:achievement-check'));
    }

    setBondState(petSaveRes.state);
    setCoins(nextCoins);
    setNowMs(nowMono);
    setHomemadeCooldownUntil(nextCooldown);
    bumpSessionStreak();

    const animNow = performance.now();
    hopStartRef.current = animNow;
    celebrateUntilRef.current = animNow + (leveledUp ? 3000 : 2200);
    setDialogue(`哇！是主人亲手做的「${dish.name}」，太幸福啦！`);

    if (leveledUp) {
      soundEngine.playSecretUnlock();
      spawnBurst(22, true);
      showToast(
        'levelup',
        `亲手料理触发升级至 Lv.${nextLevelInfo.level}「${nextLevelInfo.title}」！`,
        `开启升级礼盒：获赠 +${levelUpGiftCoins} 蜜罐币 · 羁绊加成提升至 +${nextLevelInfo.level * 2}%（余库存 ×${consumed.remaining}）`
      );
    } else {
      soundEngine.playHeal();
      spawnBurst(14, true);
      const perfectTag = perfectCount > 0 ? '（完美三星拿手菜加赠 +4 XP！）' : '';
      showToast(
        'care',
        `投喂亲手料理「${dish.name}」· +${xpGained} XP`,
        `${pet.name}幸福地转起了圈圈${perfectTag}（剩余库存 ×${consumed.remaining}）`
      );
    }

    if (!nextPantry.some((entry) => entry.recipe.id === dish.id)) {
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
        if (nextPantry.length > 0) {
          const nextId =
            nextPantry[Math.min(Math.max(prevIdx, 0), nextPantry.length - 1)]?.recipe.id;
          nextBtn = nextId
            ? modalEl?.querySelector<HTMLButtonElement>(
                `[data-homemade-dish="${nextId}"]`
              ) ?? null
            : null;
        }
        const target = nextBtn ?? firstCareActionBtnRef.current ?? modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    }
  };

  const handlePerformTrick = (trickId: PetTrickId) => {
    const result = performPetTrick(trickId);
    setBondState(result.state);
    setCoins(result.coinsLeft);
    setTrickRefreshTick((n) => n + 1);

    if (!result.ok || !result.trick) {
      if (result.reason === 'save_failed') {
        soundEngine.playHurt();
        setDialogue(result.message);
        showToast('warn', '存档写入失败', result.message);
        return;
      }
      soundEngine.playClick();
      setDialogue(result.message);
      showToast(
        'warn',
        result.trick ? `Lv.${result.trick.unlockLevel} 解锁「${result.trick.name}」` : '才艺暂不可用',
        result.message
      );
      return;
    }

    bumpSessionStreak();
    const animNow = performance.now();
    const durationMs = TRICK_DURATION_MS[result.trick.animationKind];
    activeTrickRef.current = {
      kind: result.trick.animationKind,
      name: result.trick.name,
      startMs: animNow,
      durationMs,
    };
    hopStartRef.current = animNow;
    celebrateUntilRef.current = animNow + (result.leveledUp ? 2800 : durationMs + 500);
    setActiveTrickCue({
      name: result.trick.name,
      kind: result.trick.animationKind,
    });
    if (trickCueTimerRef.current !== null) {
      window.clearTimeout(trickCueTimerRef.current);
    }
    trickCueTimerRef.current = window.setTimeout(() => {
      setActiveTrickCue(null);
      trickCueTimerRef.current = null;
    }, durationMs);

    setDialogue(`${pet.name}${result.message}`);
    const reduced = prefersReducedMotionRef.current;

    if (result.leveledUp) {
      soundEngine.playSecretUnlock();
      spawnBurst(reduced ? 6 : 20, true);
      showToast(
        'levelup',
        `才艺练习触发升级至 Lv.${result.levelInfo.level}「${result.levelInfo.title}」！`,
        `开启升级礼盒：获赠 +${result.levelUpGiftCoins} 蜜罐币 · 羁绊加成提升至 +${result.levelInfo.level * 2}%`
      );
      return;
    }

    if (result.trick.animationKind === 'roll') {
      soundEngine.playCatMeow();
    } else if (result.trick.animationKind === 'spin') {
      soundEngine.playMagicSparkle();
    } else if (result.trick.animationKind === 'flip') {
      soundEngine.playJump();
    } else {
      soundEngine.playEasterEggChime();
    }

    spawnBurst(
      reduced ? 4 : result.alreadyPracticedToday ? 8 : 14,
      !result.alreadyPracticedToday || result.trick.animationKind !== 'roll'
    );

    if (result.alreadyPracticedToday) {
      showToast(
        'care',
        `才艺表演「${result.trick.name}」`,
        `${pet.name}卖力演出一番！（今日练习奖励已领取）`
      );
    } else {
      showToast(
        'care',
        `才艺「${result.trick.name}」· +${result.gainedXp} XP`,
        `${pet.name}元气满满，今日该才艺已打卡！`
      );
    }
  };

  if (!open) return null;

  const moodMeta = MOOD_META[bondState.mood];

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/82 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="萌宠亲密度养成与羁绊小屋"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal max-h-[96dvh] w-full max-w-5xl !bg-[#f6e6c4] outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Crisp Single-Line Header */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 py-1.5 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822] [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6">
              <PixelUiIcon name="pet" size={18} />
            </div>
            <h2 className="truncate text-base font-black sm:text-lg">
              萌宠羁绊小屋
            </h2>
            <span className="px-badge hidden shrink-0 tabular-nums sm:inline-flex">
              <PixelUiIcon name="crown" size={12} />
              <span>
                Lv.{levelInfo.level} {levelInfo.title}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="px-plate text-xs">
              <PixelUiIcon name="honey" size={14} />
              <span className="tabular-nums">{coins}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭萌宠羁绊小屋"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewport-Fit Body: Daily Mood & Friend Remark Strip + 2-Column Stage */}
        <div className="relative flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden !bg-[#f6e6c4] px-2.5 py-1.5 text-[#3b210e] sm:overflow-hidden sm:px-3 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-3">
          {/* Non-Layout-Shifting Floating Feedback Toast */}
          {toast && (
            <div
              key={toast.id}
              role={toast.kind === 'warn' ? 'alert' : 'status'}
              aria-live={toast.kind === 'warn' ? 'assertive' : 'polite'}
              className={`pointer-events-none absolute top-2 right-3 z-20 max-w-sm border-2 border-[#2a170b] px-3 py-2 text-xs shadow-[3px_3px_0_0_rgba(42,23,11,0.55)] ${
                toast.kind === 'levelup'
                  ? 'bg-[#fae094] text-[#351b09]'
                  : toast.kind === 'warn'
                    ? 'bg-[#ffe4e6] text-[#881337]'
                    : 'bg-[#dcfce7] text-[#14532d]'
              }`}
            >
              <div className="flex items-start gap-2">
                <PixelUiIcon
                  name={
                    toast.kind === 'levelup'
                      ? 'crown'
                      : toast.kind === 'warn'
                        ? 'warning'
                        : 'heart'
                  }
                  size={15}
                  className="mt-0.5"
                />
                <div className="min-w-0">
                  <div className="truncate font-black">{toast.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] font-semibold opacity-90">
                    {toast.detail}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Compact Daily Mood & Town Friend Remark Strip + Tactile Session Care-Streak Counter */}
          <div className="px-card flex shrink-0 flex-wrap items-center justify-between gap-1.5 !bg-[#fff8e6] px-2 py-1 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:hidden">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:flex-nowrap [@media(max-height:480px)]:gap-1">
              <span className="hidden shrink-0 items-center gap-1 text-[10px] font-black text-[#754a26] lg:inline-flex">
                <PixelUiIcon name="mail" size={11} />
                <span>今日寄语</span>
              </span>
              <span
                className={`inline-flex shrink-0 items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black leading-none ${dailyFeature.dailyMood.badgeClass}`}
                title={`今日运势心情 (${dailyFeature.dateKey})`}
              >
                <PixelUiIcon name={dailyFeature.dailyMood.icon} size={10} />
                <span>{dailyFeature.dailyMood.label}</span>
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#462410] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#fff3d1]"
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 border border-[#2a170b]"
                  style={{ backgroundColor: dailyFeature.friendAccent }}
                />
                <span>{dailyFeature.friendName}</span>
              </span>
              <span
                title={dailyFeature.remark}
                className="basis-full whitespace-normal text-[10.5px] leading-snug font-bold text-[#3b210e] sm:basis-auto sm:min-w-0 sm:flex-1 sm:truncate [@media(max-height:480px)]:line-clamp-1"
              >
                “{dailyFeature.remark}”
              </span>
            </div>

            <div
              className={`inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums transition-transform duration-150 ${
                streakBurstActive
                  ? '-translate-y-0.5 scale-105 bg-[#fae094] text-[#351b09] shadow-[2px_2px_0_0_rgba(42,23,11,0.65)]'
                  : sessionStreak > 0
                    ? 'bg-[#ffe4e6] text-[#9f1239]'
                    : 'bg-[#ebd1a1] text-[#593318]'
              }`}
              title="本次打开小屋累计的摸摸、梳毛与投喂互动次数"
            >
              <PixelUiIcon
                name={sessionStreak >= 5 ? 'sparkle' : 'heart'}
                size={10}
              />
              <span>互动 ×{sessionStreak}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:grid sm:min-h-0 sm:flex-1 sm:grid-rows-[minmax(0,1fr)] sm:grid-cols-[260px_1fr] md:grid-cols-[324px_1fr] lg:grid-cols-[356px_1fr] [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-[270px_1fr] [@media(max-height:480px)_and_(min-width:640px)]:gap-1.5 [[data-px-fullscreen=true]_&]:lg:gap-3.5 [[data-px-fullscreen=true]_&]:lg:grid-cols-[412px_1fr]">
            {/* Left Column: Live Pet Stage + Affection & Next-Bond-Level Reward Preview */}
            <div className="flex min-w-0 flex-col gap-2 sm:min-h-0 sm:overflow-y-auto sm:pr-0.5 [@media(max-height:480px)]:gap-1">
              {/* Interactive Pet Preview & Dialogue Card */}
              <div className="px-card flex shrink-0 flex-col gap-1.5 p-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:gap-2.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                {/* Name + Mood + Passive Bonus */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black text-[#2a170b]">
                    <PixelUiIcon name="pet" size={16} />
                    <span className="truncate">{pet.name}</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black leading-none ${moodMeta.badgeClass}`}
                    >
                      <PixelUiIcon name={moodMeta.icon} size={11} />
                      <span>{moodMeta.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums text-[#381e0c]">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>+{bondBonus.bonusPercent}% 幸运</span>
                    </span>
                  </div>
                </div>

                {/* Interactive Cabin Canvas (0% overlay occlusion) */}
                <div className="relative mx-auto max-w-full">
                  <canvas
                    ref={canvasRef}
                    width={220}
                    height={160}
                    tabIndex={0}
                    role="button"
                    aria-label={`摸摸${pet.name}贴贴互动`}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={handleCanvasPat}
                    onKeyDown={(e) => {
                      if (e.altKey || e.ctrlKey || e.metaKey) return;
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
                        e.preventDefault();
                        if (!e.repeat) {
                          handleCanvasPat();
                        }
                      }
                    }}
                    title="点击摸摸萌宠互动"
                    className="pixel-art block h-[116px] w-[160px] max-w-full cursor-pointer border-2 border-[#2a170b] bg-[#6c3f21] shadow-[3px_3px_0_0_rgba(42,23,11,0.45)] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] focus-visible:ring-offset-1 motion-reduce:transition-none motion-reduce:active:scale-100 md:h-[130px] md:w-[180px] [@media(max-height:480px)]:!h-[86px] [@media(max-height:480px)]:!w-[118px] [[data-px-fullscreen=true]_&]:lg:h-[192px] [[data-px-fullscreen=true]_&]:lg:w-[264px]"
                  />
                </div>

                {/* Compact In-Flow Level & Pat Interaction Row */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="px-plate shrink-0 px-1.5 py-0.5 text-[10px] leading-none tabular-nums">
                      Lv.{levelInfo.level}
                    </span>
                    {activeTrickCue && (
                      <span className="inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#351b09]">
                        <PixelUiIcon
                          name={TRICK_ICON_MAP[activeTrickCue.kind]}
                          size={10}
                        />
                        <span>{activeTrickCue.name}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCanvasPat}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-2 border-[#2a170b] bg-[#fff6e0] px-2 py-0.5 text-[10px] font-black leading-none text-[#3b210e] shadow-[2px_2px_0_0_rgba(42,23,11,0.35)] transition-colors hover:bg-[#fae094] active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] motion-reduce:transition-none motion-reduce:active:translate-y-0"
                  >
                    <PixelUiIcon name="paw" size={11} />
                    <span>点我贴贴</span>
                  </button>
                </div>

                {/* Live Cute Dialogue Reaction Bubble */}
                <div className="flex min-h-[34px] items-start gap-1.5 border-2 border-[#2a170b] bg-[#fffaf0] px-2 py-1 text-[11px] font-bold leading-snug text-[#3b210e] [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
                  <PixelUiIcon name="emote" size={13} className="mt-0.5 shrink-0" />
                  <span className="line-clamp-2 [text-wrap:pretty] [@media(max-height:480px)]:line-clamp-1">“{dialogue}”</span>
                </div>
              </div>

              {/* Affection Bar & Clear Next-Bond-Level Reward Preview */}
              <div className="px-card flex shrink-0 flex-col justify-between gap-1.5 p-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-black tabular-nums text-[#3b210e]">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="heart" size={13} />
                      <span>
                        亲密度 Lv.{levelInfo.level} / {levelInfo.maxLevel}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#754a26]">
                      {levelInfo.isMaxLevel
                        ? `MAX · ${levelInfo.totalXp} XP`
                        : `${levelInfo.xpIntoLevel} / ${levelInfo.xpNeededForNext} XP`}
                    </span>
                  </div>

                  <div className="px-bar mt-1.5 h-3 w-full [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:h-2.5">
                    <div
                      className="px-bar-fill transition-all duration-300"
                      style={{
                        width: `${levelInfo.progressPercent}%`,
                        backgroundColor: '#e8587a',
                      }}
                    />
                  </div>
                </div>

                {/* Next-Bond-Level Reward Preview Box */}
                {nextLevelPreview ? (
                  <div className="border-2 border-[#2a170b] bg-[#fae094] px-2.5 py-1.5 text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
                    <div className="flex items-center justify-between gap-1 font-black text-[#351b09]">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="chest" size={13} />
                        <span>下一级 Lv.{nextLevelPreview.nextLevel} 奖励预告</span>
                      </span>
                      <span className="tabular-nums text-[10px] text-[#754a26]">
                        差 {Math.max(0, levelInfo.xpNeededForNext - levelInfo.xpIntoLevel)} XP
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-black tabular-nums [@media(max-height:480px)]:mt-1">
                      <span className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fff6e0] px-1.5 py-0.5 text-[10px] text-[#351b09]">
                        <PixelUiIcon name="honey" size={11} />
                        <span>礼盒 +{nextLevelPreview.giftCoins} 蜜罐币</span>
                      </span>
                      <span className="inline-flex items-center gap-1 border border-[#14532d] bg-[#14532d] px-1.5 py-0.5 text-[10px] !text-[#ecfdf5]">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>
                          幸运 +{bondBonus.bonusPercent}% → +{nextLevelPreview.nextBonusPercent}%
                        </span>
                      </span>
                    </div>

                    {nextLevelPreview.unlocksNewTitleNow ? (
                      <div className="mt-1 flex items-center gap-1 text-[10px] font-black text-[#7c2d12] [@media(max-height:480px)]:hidden">
                        <PixelUiIcon name="crown" size={11} />
                        <span>
                          升级即解锁新称号「{nextLevelPreview.nextTier.title}」！
                        </span>
                      </div>
                    ) : (
                      nextLevelPreview.upcomingTier && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-[#754a26] [@media(max-height:480px)]:hidden">
                          <PixelUiIcon name="star" size={11} />
                          <span>
                            Lv.{nextLevelPreview.upcomingTier.minLevel} 解锁下一称号「
                            {nextLevelPreview.upcomingTier.title}」
                          </span>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#ede9fe] px-2.5 py-2 text-[11px] font-black text-[#5b21b6] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="crown" size={14} />
                    <span>
                      已达成满级灵魂羁绊！全镇幸运拉满 +{bondBonus.bonusPercent}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Care Actions + Unlockable Tricks + Homemade Dishes + Title Roadmap */}
            <div className="flex min-w-0 flex-col gap-1.5 sm:min-h-0 sm:overflow-y-auto sm:pr-0.5 [[data-px-fullscreen=true]_&]:gap-2.5">
              {/* 4 Interactive Care & Treat Cards */}
              <div className="px-card px-2 py-1.5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 [[data-px-fullscreen=true]_&]:mb-1.5">
                  <h3 className="inline-flex shrink-0 items-center gap-1.5 text-xs font-black text-[#3b210e] sm:text-sm">
                    <PixelUiIcon name="heart" size={14} />
                    <span>贴心照料与美味零食</span>
                  </h3>
                  <span className="whitespace-normal text-[10px] font-bold tabular-nums text-[#754a26] sm:truncate">
                    全镇探索 / 钓鱼 / 种田幸运 +{bondBonus.bonusPercent}%
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 [[data-px-fullscreen=true]_&]:gap-2.5">
                  {PET_CARE_ACTIONS.map((action, actionIdx) => {
                    const isBrush = action.id === 'brush';
                    const isBrushCapped = isBrush && brushXpCapReached;
                    const effectiveXp = isBrushCapped
                      ? 0
                      : isBrush && dailyBrushFree
                        ? (action.dailyFirstXp ?? action.xp)
                        : action.xp;
                    const canAfford = action.cost === 0 || coins >= action.cost;

                    return (
                      <button
                        key={action.id}
                        ref={actionIdx === 0 ? firstCareActionBtnRef : undefined}
                        type="button"
                        onClick={() => handleCareAction(action.id)}
                        className={`px-card group flex cursor-pointer flex-col justify-between gap-1 px-2 py-1 text-left transition-transform motion-reduce:transition-none motion-reduce:transform-none [[data-px-fullscreen=true]_&]:gap-1.5 [[data-px-fullscreen=true]_&]:p-2 ${
                          canAfford
                            ? '!bg-[#fff9eb] hover:-translate-y-0.5 hover:!bg-[#fff2cc] active:translate-y-0.5'
                            : '!bg-[#e8d2a6] hover:!bg-[#efddb8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822] transition-transform group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 [[data-px-fullscreen=true]_&]:lg:h-7 [[data-px-fullscreen=true]_&]:lg:w-7">
                              <PixelUiIcon name={CARE_ACTION_ICON[action.id]} size={13} />
                            </span>
                            <span className="text-xs font-black whitespace-nowrap text-[#2a170b]">
                              {action.name}
                            </span>
                            {isBrush && dailyBrushFree && !isBrushCapped && (
                              <span className="shrink-0 border border-[#2a170b] bg-[#dc3b3b] px-1 py-0.5 text-[10px] font-black leading-none text-[#fff6f6]">
                                首梳
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <span className="border border-[#2a170b] bg-[#ffe4e6] px-1 py-0.5 text-[10px] font-black leading-none tabular-nums text-[#9f1239]">
                            {isBrushCapped
                              ? `+0 XP (今日已满 ${DAILY_FREE_BRUSH_XP_CAP}/${DAILY_FREE_BRUSH_XP_CAP})`
                              : `+${effectiveXp} XP`}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 border px-1 py-0.5 text-[10px] font-black leading-none tabular-nums ${
                              action.cost === 0
                                ? 'border-[#14532d] bg-[#14532d] !text-[#ecfdf5]'
                                : canAfford
                                  ? 'border-[#2a170b] bg-[#fae094] text-[#381e0c]'
                                  : 'border-[#2a170b] bg-[#ffe4e6] text-[#9f1239]'
                            }`}
                          >
                            {action.cost === 0 ? (
                              '免费'
                            ) : (
                              <>
                                <span>{action.cost}</span>
                                <PixelUiIcon name="honey" size={10} />
                              </>
                            )}
                          </span>
                        </div>

                        <div className="text-[10px] leading-tight font-bold text-[#754a26]">
                          {isBrush
                            ? isBrushCapped
                              ? `今日 ${DAILY_FREE_BRUSH_XP_CAP}/${DAILY_FREE_BRUSH_XP_CAP} 次免费梳毛经验已满，仍可免费温柔顺毛互动～`
                              : dailyBrushFree
                                ? '今日首次免费三倍亲密度（+15 XP），温柔顺毛超治愈！'
                                : `随时可免费温柔梳毛，增进每日陪伴默契（${todayBrushXpCount}/${DAILY_FREE_BRUSH_XP_CAP}）～`
                            : action.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Unlockable Pet Tricks Performance Strip */}
              <div className="px-card !bg-[#fff8e6] px-2 py-1.5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-black text-[#3b210e] sm:text-sm">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>萌宠才艺表演</span>
                  </h3>
                  <span className="truncate text-[10px] font-bold tabular-nums text-[#754a26]">
                    已解锁 {trickStatus.unlockedCount}/{trickStatus.totalCount} · 今日已练{' '}
                    {trickStatus.practicedTodayCount}/{trickStatus.unlockedCount}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4 [[data-px-fullscreen=true]_&]:lg:gap-2">
                  {trickStatus.tricks.map((entry) => {
                    const { trick, unlocked, practicedToday } = entry;
                    const isPerforming = activeTrickCue?.name === trick.name;

                    return (
                      <button
                        key={trick.id}
                        type="button"
                        aria-disabled={!unlocked}
                        onClick={() => handlePerformTrick(trick.id)}
                        title={
                          unlocked
                            ? `${trick.summary}（每日首次表演 +${trick.dailyXp} XP）`
                            : `Lv.${trick.unlockLevel} 解锁：${trick.summary}`
                        }
                        className={`px-card group flex flex-col justify-between gap-1 px-2 py-1 text-left transition-transform motion-reduce:transition-none motion-reduce:transform-none [[data-px-fullscreen=true]_&]:py-1.5 ${
                          !unlocked
                            ? 'cursor-not-allowed !bg-[#e8d2a6] !opacity-100'
                            : isPerforming
                              ? 'cursor-pointer !bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6]'
                              : 'cursor-pointer !bg-[#fff9eb] hover:-translate-y-0.5 hover:!bg-[#fff0c2] active:translate-y-0.5'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center border border-[#2a170b] ${
                              unlocked
                                ? 'bg-[#fae094] text-[#2a170b]'
                                : 'bg-[#d8b780] text-[#593318]'
                            }`}
                          >
                            <PixelUiIcon
                              name={
                                unlocked
                                  ? TRICK_ICON_MAP[trick.animationKind]
                                  : 'lock'
                              }
                              size={11}
                            />
                          </span>
                          <span className="truncate text-[11px] font-black text-[#2a170b]">
                            {trick.name}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          {!unlocked ? (
                            <span className="inline-flex items-center gap-0.5 border border-[#6b3d1e]/70 bg-[#f6e6c4] px-1 py-0.5 text-[10px] font-black leading-none tabular-nums text-[#754a26]">
                              <PixelUiIcon name="lock" size={9} />
                              <span>Lv.{trick.unlockLevel} 解锁</span>
                            </span>
                          ) : practicedToday ? (
                            <span className="inline-flex items-center gap-0.5 border border-[#14532d] bg-[#14532d] px-1 py-0.5 text-[10px] font-black leading-none !text-[#ecfdf5]">
                              <PixelUiIcon name="check" size={9} />
                              <span>今日已练</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#ffe4e6] px-1 py-0.5 text-[10px] font-black leading-none tabular-nums text-[#9f1239]">
                              <span>+{trick.dailyXp} XP</span>
                            </span>
                          )}
                          <span className="shrink-0 text-[10px] font-bold text-[#754a26]">
                            {unlocked ? (practicedToday ? '可重演' : '表演') : '未解锁'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kitchen -> Pet Homemade Dish Feeding Cross-Link */}
              <div className="px-card px-2 py-1.5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 [[data-px-fullscreen=true]_&]:mb-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PixelUiIcon name="honey" size={14} />
                    <h3 className="shrink-0 text-xs font-black text-[#3b210e] sm:text-sm">
                      投喂亲手料理
                    </h3>
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      像素厨房联动
                    </span>
                  </div>
                  {homemadeCooldownSec > 0 ? (
                    <span className="px-plate shrink-0 !py-0.5 text-[10px] tabular-nums">
                      <PixelUiIcon name="clock" size={11} />
                      <span>消化中 · {homemadeCooldownSec}s</span>
                    </span>
                  ) : pantryDishes.length > 0 ? (
                    <span className="whitespace-normal text-[10px] font-bold tabular-nums text-[#754a26] sm:truncate">
                      消耗 1 份食橱库存 · 可投喂 {pantryDishes.length} 道料理（共 {totalPantryPortions} 份）
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-bold text-[#754a26]">
                      食橱暂无料理库存
                    </span>
                  )}
                </div>

                {pantryDishes.length > 0 ? (
                  <div className="grid max-h-[168px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:max-h-[240px] [[data-px-fullscreen=true]_&]:gap-2">
                    {pantryDishes.map(({ recipe: dish, count: pantryStock }) => {
                      const perfectCount = cookingState.perfectCounts[dish.id] ?? 0;
                      const xpReward = getHomemadeDishXp(dish, perfectCount);
                      const rarityMeta = TOWN_RARITY_META[dish.rarity];
                      const coolingDown = homemadeCooldownSec > 0;

                      return (
                        <button
                          key={dish.id}
                          type="button"
                          data-homemade-dish={dish.id}
                          onClick={() => handleFeedHomemadeDish(dish)}
                          className={`px-card group flex flex-col justify-between px-2 py-1.5 text-left transition-transform motion-reduce:transition-none motion-reduce:transform-none [[data-px-fullscreen=true]_&]:p-2 ${
                            coolingDown
                              ? 'cursor-not-allowed !bg-[#e8d2a6] !opacity-100'
                              : 'cursor-pointer !bg-[#fff9eb] hover:-translate-y-0.5 hover:!bg-[#fff2cc] active:translate-y-0.5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-black text-[#2a170b]">
                              {dish.name}
                            </span>
                            <span
                              className="shrink-0 border px-1 py-0.5 text-[10px] font-black leading-none"
                              style={{
                                backgroundColor: rarityMeta.bgColor,
                                borderColor: '#2a170b',
                                color: rarityMeta.textColor,
                              }}
                            >
                              {rarityMeta.label}
                            </span>
                          </div>

                          <div className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold tabular-nums text-[#754a26]">
                            <span className="font-black text-[#451a03]">库存 ×{pantryStock}</span>
                            {perfectCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-black text-[#b45309]">
                                <span>·</span>
                                <PixelUiIcon name="star" size={10} />
                                <span>三星</span>
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex items-center justify-between gap-1 border-t border-[#ba8447] pt-1 text-[10px] font-black tabular-nums">
                            <span className="text-[#9f1239]">+{xpReward} XP</span>
                            <span className="inline-flex items-center gap-0.5 border border-[#14532d] bg-[#14532d] px-1.5 py-0.5 leading-none !text-[#ecfdf5]">
                              {coolingDown ? (
                                `${homemadeCooldownSec}s`
                              ) : (
                                <>
                                  <PixelUiIcon name="heart" size={10} />
                                  <span>投喂</span>
                                </>
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 border-2 border-dashed border-[#6b3d1e] bg-[#f6e6c4] px-2.5 py-1.5 text-[11px] font-semibold text-[#593318] [[data-px-fullscreen=true]_&]:py-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] [[data-px-fullscreen=true]_&]:h-7 [[data-px-fullscreen=true]_&]:w-7">
                      <PixelUiIcon name="firework" size={14} />
                    </span>
                    <p className="leading-snug">
                      先去{EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的{' '}
                      <strong className="font-black text-[#9a3412]">
                        「像素烹饪厨房」
                      </strong>{' '}
                      掌勺并选择「装盘入库」，即可在此消耗库存投喂给 {pet.name} 品尝！
                    </p>
                  </div>
                )}
              </div>

              {/* Bond Title Roadmap */}
              <div className="px-card !bg-[#ebd1a1] px-2 py-1.5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1 flex items-center justify-between gap-1 text-[11px] font-black text-[#3b210e] [[data-px-fullscreen=true]_&]:mb-1.5">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="trophy" size={13} />
                    <span>亲密度称号成长路线</span>
                  </span>
                  <span className="text-[10px] font-bold tabular-nums text-[#754a26]">
                    每升 1 级 +2% 全镇幸运 · 必送蜜罐币礼盒
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PET_TITLE_TIERS.map((tier) => {
                    const unlocked = levelInfo.level >= tier.minLevel;
                    const isCurrent =
                      levelInfo.level >= tier.minLevel &&
                      levelInfo.level <= tier.maxLevel;
                    return (
                      <span
                        key={tier.title}
                        className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          isCurrent
                            ? 'border-[#2a170b] bg-[#fae094] font-black text-[#2a170b]'
                            : unlocked
                              ? 'border-[#2a170b] bg-[#fff6e0] text-[#3b210e]'
                              : 'border-[#6b3d1e]/60 bg-[#e9ce9c] text-[#754a26]'
                        }`}
                      >
                        <PixelUiIcon
                          name={isCurrent ? 'crown' : unlocked ? 'star' : 'lock'}
                          size={10}
                        />
                        <span>
                          Lv.{tier.minLevel} {tier.title}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Single-Line Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[#2a170b] bg-[#e9ce9c] px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPetStudio ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenPetStudio();
                }}
                className="px-btn px-btn-accent px-3 py-1.5 text-xs [@media(max-height:480px)]:py-1"
              >
                <PixelUiIcon name="dressup" size={14} />
                <span>宠物换装与品种工坊</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#593318]">
                <PixelUiIcon name="sparkle" size={13} />
                <span>多多陪伴 {pet.name}，羁绊自动存档</span>
              </span>
            )}
            <span className="hidden text-[11px] font-bold tabular-nums text-[#754a26] sm:inline">
              梳毛 {bondState.brushesCount} · 投喂 {bondState.feedsCount} · 逗玩 {bondState.playsCount}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-3.5 py-1.5 text-xs [@media(max-height:480px)]:py-1"
          >
            稍后再陪它
          </button>
        </div>
      </div>
    </div>
  );
}
