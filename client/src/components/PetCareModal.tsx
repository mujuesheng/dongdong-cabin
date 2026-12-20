import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { type PetConfig } from '../lib/character';
import { drawWorldPet } from '../lib/pixelRenderer';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import {
  TOWN_RARITY_META,
  addTownHoneyCoins,
  getTownHoneyCoins,
} from '../lib/townEconomy';
import {
  PET_CARE_ACTIONS,
  PET_TITLE_TIERS,
  getLevelGiftCoins,
  getPetBondBonus,
  getPetLevelInfo,
  getTierMetaForLevel,
  isDailyFreeBrushAvailable,
  loadPetBondState,
  performPetCareAction,
  recordPetPlayInteraction,
  savePetBondState,
  type PetBondState,
  type PetCareActionId,
  type PetMood,
} from '../lib/petBonding';
import {
  getCookingRecipeById,
  loadCookingState,
  type CookingRecipeDef,
  type CookingState,
} from '../lib/townCooking';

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
    badgeClass: 'border-[#2a170b] bg-[#dcfce7] text-[#166534]',
  },
};

const CARE_ACTION_ICON: Record<PetCareActionId, PixelUiIconName> = {
  brush: 'paw',
  strawberry_snack: 'spring',
  fish_jerky: 'star',
  honey_cake: 'honey',
};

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
    badgeClass: 'border-[#2a170b] bg-[#dcfce7] text-[#166534]',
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
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [homemadeCooldownUntil, setHomemadeCooldownUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [dialogue, setDialogue] = useState<string>(
    `${pet.name}摇着尾巴跑了过来，看起来很想和你贴贴！`
  );
  const [toast, setToast] = useState<FeedbackToast | null>(null);
  const [sessionStreak, setSessionStreak] = useState<number>(0);
  const [streakBurstActive, setStreakBurstActive] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<FloatingParticle[]>([]);
  const celebrateUntilRef = useRef<number>(0);
  const hopStartRef = useRef<number>(0);
  const moodRef = useRef<PetMood>(bondState.mood);
  const levelRef = useRef<number>(bondState.level);
  const toastTimerRef = useRef<number | null>(null);
  const streakBurstTimerRef = useRef<number | null>(null);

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
  const recentCookedDishes = useMemo(() => {
    const unlockedIds = Object.keys(cookingState.cookedCounts).filter(
      (id) => (cookingState.cookedCounts[id] ?? 0) > 0
    );
    return unlockedIds
      .slice(-3)
      .reverse()
      .map((id) => getCookingRecipeById(id))
      .filter((recipe): recipe is CookingRecipeDef => Boolean(recipe));
  }, [cookingState.cookedCounts]);

  const homemadeCooldownSec = Math.max(
    0,
    Math.ceil((homemadeCooldownUntil - nowMs) / 1000)
  );

  const dailyFeature = useMemo(
    () => getDailyPetMoodAndFriendRemark(pet.name),
    [pet.name]
  );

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

  // Sync persisted state, cooked dishes & wallet whenever modal opens
  useEffect(() => {
    if (!open) return;
    const latest = loadPetBondState();
    setBondState(latest);
    setCookingState(loadCookingState());
    setCoins(getTownHoneyCoins());
    setNowMs(Date.now());
    setDialogue(
      latest.mood === 'ecstatic'
        ? `${pet.name}眼睛亮晶晶地看着你，围着地毯开心转圈圈～`
        : `${pet.name}凑到你脚边蹭了蹭，点点我或给我梳毛喂小零食吧！`
    );
    setToast(null);
    setSessionStreak(0);
    setStreakBurstActive(false);

    const onStorage = () => {
      setBondState(loadPetBondState());
      setCookingState(loadCookingState());
      setCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open, pet.name]);

  // Gentle cooldown countdown ticker for homemade dish feeding
  useEffect(() => {
    if (!open || homemadeCooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= homemadeCooldownUntil) {
        window.clearInterval(timer);
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [open, homemadeCooldownUntil]);

  // ESC key closes modal (guarded against IME & modifier chords like Alt+Enter)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (
        event.key === 'Escape' &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        event.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (streakBurstTimerRef.current !== null) {
        window.clearTimeout(streakBurstTimerRef.current);
      }
    };
  }, []);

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
        setToast(null);
    setSessionStreak(0);
    setStreakBurstActive(false);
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

  // Interactive 220x160 pixel canvas animation loop (zero blur effects)
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let ambientAccum = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const step = dt * 60;
      const width = canvas.width;
      const height = canvas.height;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);

      drawCozyCabinBackdrop(ctx, width, height, now);

      const isCelebrating = now < celebrateUntilRef.current;
      const hopElapsed = now - hopStartRef.current;
      const hopCycle =
        hopElapsed >= 0 && hopElapsed < 900
          ? Math.abs(Math.sin((hopElapsed / 900) * Math.PI * 2)) * 12
          : isCelebrating
            ? Math.abs(Math.sin(now / 150)) * 7
            : Math.abs(Math.sin(now / 520)) * 2.5;

      // Gentle playful wander across the rug
      const swayX = Math.sin(now / 1500) * 14;
      const facing: 'left' | 'right' =
        Math.cos(now / 1500) >= 0 ? 'right' : 'left';
      const petX = 110 + swayX;
      const petY = 128 - hopCycle;
      const animState: 'idle' | 'walking' | 'happy' = isCelebrating
        ? 'happy'
        : Math.abs(Math.cos(now / 1500)) > 0.45
          ? 'walking'
          : 'idle';

      ctx.save();
      ctx.translate(Math.round(petX), Math.round(petY));
      ctx.scale(3, 3);
      drawWorldPet(ctx, 0, 0, pet, facing, animState, now);
      ctx.restore();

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
        ctx.globalAlpha = alpha;
        if (p.kind === 'heart') {
          drawPixelHeart(ctx, p.x, p.y, p.color, p.scale);
        } else {
          drawPixelStar(ctx, p.x, p.y, p.color, p.scale);
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, pet]);

  const handleCanvasPat = () => {
    const result = recordPetPlayInteraction();
    setBondState(result.state);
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
      showToast('warn', '蜜罐币不足', result.reactionLine);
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
      const bonusTag = result.usedDailyFreeBrush ? '（每日首梳双倍加赠！）' : '';
      showToast(
        'care',
        `${actionName}成功 · +${result.xpGained} XP`,
        `${pet.name}开心极了${bonusTag}`
      );
    }
  };

  const handleFeedHomemadeDish = (dish: CookingRecipeDef) => {
    const nowEpoch = Date.now();
    const remainingMs = homemadeCooldownUntil - nowEpoch;
    if (remainingMs > 0) {
      const waitSec = Math.ceil(remainingMs / 1000);
      soundEngine.playClick();
      const waitLine = `${pet.name}小肚皮圆滚滚的，再等 ${waitSec} 秒消化一下就能继续享用亲手料理啦～`;
      setDialogue(waitLine);
      showToast('warn', `细嚼慢咽中（剩余 ${waitSec} 秒）`, waitLine);
      return;
    }

    const perfectCount = cookingState.perfectCounts[dish.id] ?? 0;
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
      if (levelUpGiftCoins > 0) {
        addTownHoneyCoins(levelUpGiftCoins);
      }
    }

    const saved = savePetBondState({
      ...current,
      xp: nextXp,
      level: nextLevelInfo.level,
      feedsCount: current.feedsCount + 1,
      mood: 'ecstatic',
    });

    setBondState(saved);
    setCoins(getTownHoneyCoins());
    setNowMs(nowEpoch);
    setHomemadeCooldownUntil(nowEpoch + HOMEMADE_FEED_COOLDOWN_MS);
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
        `开启升级礼盒：获赠 +${levelUpGiftCoins} 蜜罐币 · 羁绊加成提升至 +${nextLevelInfo.level * 2}%`
      );
    } else {
      soundEngine.playHeal();
      spawnBurst(14, true);
      const perfectTag = perfectCount > 0 ? '（完美三星拿手菜加赠 +4 XP！）' : '';
      showToast(
        'care',
        `投喂亲手料理「${dish.name}」· +${xpGained} XP`,
        `${pet.name}幸福地转起了圈圈${perfectTag}`
      );
    }
  };

  if (!open) return null;

  const moodMeta = MOOD_META[bondState.mood];

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="萌宠亲密度养成与羁绊小屋"
    >
      <div
        className="px-modal max-h-[96dvh] w-full max-w-5xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Crisp Single-Line Header */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="pet" size={18} />
            </div>
            <h2 className="truncate text-base font-black sm:text-lg">
              萌宠羁绊小屋
            </h2>
            <span className="px-badge hidden shrink-0 sm:inline-flex">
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

        {/* Viewport-Fit Body: Daily Mood & Friend Remark Strip + 2-Column Stage (Zero Vertical Scroll at 1280x610) */}
        <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden bg-[#f6e6c4] px-3 py-2 text-[#3b210e] md:overflow-hidden [[data-px-fullscreen=true]_&]:gap-3 [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-3">
          {/* Non-Layout-Shifting Floating Feedback Toast */}
          {toast && (
            <div
              key={toast.id}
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
          <div className="px-card flex shrink-0 flex-wrap items-center justify-between gap-2 !bg-[#fff8e6] px-2.5 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="hidden shrink-0 items-center gap-1 text-[10px] font-black text-[#754a26] lg:inline-flex">
                <PixelUiIcon name="mail" size={12} />
                <span>今日心情与亲友寄语</span>
              </span>
              <span
                className={`inline-flex shrink-0 items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black leading-none ${dailyFeature.dailyMood.badgeClass}`}
                title={`今日运势心情 (${dailyFeature.dateKey})`}
              >
                <PixelUiIcon name={dailyFeature.dailyMood.icon} size={11} />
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
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-[#3b210e]">
                “{dailyFeature.remark}”
              </span>
            </div>

            <div
              className={`inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-black leading-none tabular-nums transition-transform duration-150 ${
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
                size={11}
              />
              <span>本次照料互动 ×{sessionStreak}</span>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 md:grid-cols-[324px_1fr] lg:grid-cols-[356px_1fr] [[data-px-fullscreen=true]_&]:gap-3.5 [[data-px-fullscreen=true]_&]:lg:grid-cols-[412px_1fr]">
            {/* Left Column: Live Pet Stage + Affection & Next-Bond-Level Reward Preview */}
            <div className="flex min-w-0 flex-col gap-2">
              {/* Interactive Pet Preview & Dialogue Card */}
              <div className="px-card flex flex-col gap-1.5 p-2 [[data-px-fullscreen=true]_&]:gap-2.5 [[data-px-fullscreen=true]_&]:p-3">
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
                    <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#381e0c]">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>+{bondBonus.bonusPercent}% 幸运</span>
                    </span>
                  </div>
                </div>

                {/* Interactive Cabin Canvas */}
                <div className="relative mx-auto">
                  <canvas
                    ref={canvasRef}
                    width={220}
                    height={160}
                    onClick={handleCanvasPat}
                    title="点击摸摸萌宠互动"
                    className="pixel-art block h-[130px] w-[180px] cursor-pointer border-2 border-[#2a170b] bg-[#6c3f21] shadow-[3px_3px_0_0_rgba(42,23,11,0.45)] transition-transform active:scale-[0.98] [[data-px-fullscreen=true]_&]:h-[192px] [[data-px-fullscreen=true]_&]:w-[264px]"
                  />
                  <span className="px-plate pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px]">
                    Lv.{levelInfo.level}
                  </span>
                  <span className="pointer-events-none absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fff6e0] px-1.5 py-0.5 text-[10px] font-black text-[#3b210e]">
                    <PixelUiIcon name="paw" size={11} />
                    <span>点我贴贴</span>
                  </span>
                </div>

                {/* Live Cute Dialogue Reaction Bubble */}
                <div className="flex min-h-[34px] items-start gap-1.5 border-2 border-[#2a170b] bg-[#fffaf0] px-2 py-1 text-[11px] font-bold leading-snug text-[#3b210e]">
                  <PixelUiIcon name="emote" size={13} className="mt-0.5 shrink-0" />
                  <span className="line-clamp-2">“{dialogue}”</span>
                </div>
              </div>

              {/* Affection Bar & Clear Next-Bond-Level Reward Preview */}
              <div className="px-card flex flex-1 flex-col justify-between gap-1.5 p-2 [[data-px-fullscreen=true]_&]:p-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-black text-[#3b210e]">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="heart" size={13} />
                      <span>
                        亲密度 Lv.{levelInfo.level} / {levelInfo.maxLevel}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-[#754a26]">
                      {levelInfo.isMaxLevel
                        ? `MAX · ${levelInfo.totalXp} XP`
                        : `${levelInfo.xpIntoLevel} / ${levelInfo.xpNeededForNext} XP`}
                    </span>
                  </div>

                  <div className="px-bar mt-1.5 h-3 w-full">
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
                  <div className="border-2 border-[#2a170b] bg-[#fae094]/65 px-2.5 py-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-1 font-black text-[#351b09]">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="chest" size={13} />
                        <span>下一级 Lv.{nextLevelPreview.nextLevel} 奖励预告</span>
                      </span>
                      <span className="tabular-nums text-[10px] text-[#754a26]">
                        差 {Math.max(0, levelInfo.xpNeededForNext - levelInfo.xpIntoLevel)} XP
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-black">
                      <span className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fff6e0] px-1.5 py-0.5 text-[10px] text-[#351b09]">
                        <PixelUiIcon name="honey" size={11} />
                        <span>礼盒 +{nextLevelPreview.giftCoins} 蜜罐币</span>
                      </span>
                      <span className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] text-[#166534]">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>
                          幸运 +{bondBonus.bonusPercent}% → +{nextLevelPreview.nextBonusPercent}%
                        </span>
                      </span>
                    </div>

                    {nextLevelPreview.unlocksNewTitleNow ? (
                      <div className="mt-1 flex items-center gap-1 text-[10px] font-black text-[#7c2d12]">
                        <PixelUiIcon name="crown" size={11} />
                        <span>
                          升级即解锁新称号「{nextLevelPreview.nextTier.title}」！
                        </span>
                      </div>
                    ) : (
                      nextLevelPreview.upcomingTier && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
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
                  <div className="flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#ede9fe] px-2.5 py-2 text-[11px] font-black text-[#5b21b6]">
                    <PixelUiIcon name="crown" size={14} />
                    <span>
                      已达成满级灵魂羁绊！全镇幸运拉满 +{bondBonus.bonusPercent}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Care Actions + Homemade Dishes + Title Roadmap */}
            <div className="flex min-w-0 flex-col justify-between gap-2">
              {/* 4 Interactive Care & Treat Cards */}
              <div className="px-card p-2 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-black text-[#3b210e] sm:text-sm">
                    <PixelUiIcon name="heart" size={14} />
                    <span>贴心照料与美味零食</span>
                  </h3>
                  <span className="truncate text-[10px] font-bold text-[#754a26]">
                    全镇探索 / 钓鱼 / 种田幸运 +{bondBonus.bonusPercent}%
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 [[data-px-fullscreen=true]_&]:gap-2.5">
                  {PET_CARE_ACTIONS.map((action) => {
                    const isBrush = action.id === 'brush';
                    const effectiveXp =
                      isBrush && dailyBrushFree
                        ? (action.dailyFirstXp ?? action.xp)
                        : action.xp;
                    const canAfford = action.cost === 0 || coins >= action.cost;

                    return (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => handleCareAction(action.id)}
                        className={`px-card group flex cursor-pointer flex-col justify-between p-2 text-left transition-transform ${
                          canAfford
                            ? 'hover:-translate-y-0.5 hover:!bg-[#fff2cc] active:translate-y-0.5'
                            : '!bg-[#e9ce9c] opacity-80 hover:opacity-95'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822] transition-transform group-hover:scale-105">
                              <PixelUiIcon name={CARE_ACTION_ICON[action.id]} size={16} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="truncate text-xs font-black text-[#2a170b]">
                                  {action.name}
                                </span>
                                {isBrush && dailyBrushFree && (
                                  <span className="shrink-0 border border-[#2a170b] bg-[#dc3b3b] px-1 py-0.5 text-[9px] font-black leading-none text-[#fff6f6]">
                                    首梳
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] font-bold text-[#754a26]">
                                {isBrush
                                  ? dailyBrushFree
                                    ? '今日首次免费双倍'
                                    : '随时可免费温柔梳毛'
                                  : action.description}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="border border-[#2a170b] bg-[#ffe4e6] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#9f1239]">
                              +{effectiveXp} XP
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 border border-[#2a170b] px-1.5 py-0.5 text-[10px] font-black leading-none ${
                                action.cost === 0
                                  ? 'bg-[#dcfce7] text-[#166534]'
                                  : canAfford
                                    ? 'bg-[#fae094] text-[#381e0c]'
                                    : 'bg-[#ffe4e6] text-[#9f1239]'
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
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kitchen -> Pet Homemade Dish Feeding Cross-Link */}
              <div className="px-card p-2 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1.5 flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PixelUiIcon name="honey" size={14} />
                    <h3 className="truncate text-xs font-black text-[#3b210e] sm:text-sm">
                      投喂亲手料理
                    </h3>
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      像素厨房联动
                    </span>
                  </div>
                  {homemadeCooldownSec > 0 ? (
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      <PixelUiIcon name="clock" size={11} />
                      <span>消化中 · {homemadeCooldownSec}s</span>
                    </span>
                  ) : recentCookedDishes.length > 0 ? (
                    <span className="truncate text-[10px] font-bold text-[#754a26]">
                      免费爱心加餐 · 最近 {recentCookedDishes.length} 道拿手菜
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-bold text-[#754a26]">
                      尚未解锁厨房料理
                    </span>
                  )}
                </div>

                {recentCookedDishes.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {recentCookedDishes.map((dish) => {
                      const cookedCount = cookingState.cookedCounts[dish.id] ?? 0;
                      const perfectCount = cookingState.perfectCounts[dish.id] ?? 0;
                      const xpReward = getHomemadeDishXp(dish, perfectCount);
                      const rarityMeta = TOWN_RARITY_META[dish.rarity];
                      const coolingDown = homemadeCooldownSec > 0;

                      return (
                        <button
                          key={dish.id}
                          type="button"
                          onClick={() => handleFeedHomemadeDish(dish)}
                          className={`px-card group flex flex-col justify-between p-2 text-left transition-transform ${
                            coolingDown
                              ? 'cursor-not-allowed !bg-[#e9ce9c] opacity-75'
                              : 'cursor-pointer hover:-translate-y-0.5 hover:!bg-[#fff2cc] active:translate-y-0.5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-black text-[#2a170b]">
                              {dish.name}
                            </span>
                            <span
                              className="shrink-0 border px-1 py-0.5 text-[9px] font-black leading-none"
                              style={{
                                backgroundColor: rarityMeta.bgColor,
                                borderColor: '#2a170b',
                                color: rarityMeta.textColor,
                              }}
                            >
                              {rarityMeta.label}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#754a26]">
                            <span>已做 ×{cookedCount}</span>
                            {perfectCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-black text-[#b45309]">
                                <span>·</span>
                                <PixelUiIcon name="star" size={10} />
                                <span>×{perfectCount}</span>
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-[#ba8447] pt-1 text-[10px] font-black">
                            <span className="text-[#9f1239]">+{xpReward} XP</span>
                            <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#dcfce7] px-1.5 py-0.5 leading-none text-[#166534]">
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
                  <div className="flex items-center gap-2 border-2 border-dashed border-[#6b3d1e] bg-[#f6e6c4] px-2.5 py-2 text-[11px] font-semibold text-[#593318]">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094]">
                      <PixelUiIcon name="firework" size={15} />
                    </span>
                    <p className="leading-snug">
                      先去{EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的{' '}
                      <strong className="font-black text-[#9a3412]">
                        「像素烹饪厨房」
                      </strong>{' '}
                      掌勺解锁任意暖炉菜谱，即可在此免费投喂给 {pet.name} 品尝！
                    </p>
                  </div>
                )}
              </div>

              {/* Bond Title Roadmap */}
              <div className="px-card !bg-[#ebd1a1] px-2.5 py-1.5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px] font-black text-[#3b210e]">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="trophy" size={13} />
                    <span>亲密度称号成长路线</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#754a26]">
                    每升 1 级 +2% 全镇幸运 · 必送蜜罐币礼盒
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PET_TITLE_TIERS.map((tier) => {
                    const unlocked = levelInfo.level >= tier.minLevel;
                    const isCurrent =
                      levelInfo.level >= tier.minLevel &&
                      levelInfo.level <= tier.maxLevel;
                    return (
                      <span
                        key={tier.title}
                        className={`inline-flex items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-bold ${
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
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[#2a170b] bg-[#e9ce9c] px-3.5 py-1.5 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPetStudio ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenPetStudio();
                }}
                className="px-btn px-btn-accent px-3 py-1.5 text-xs"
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
            <span className="hidden text-[11px] font-bold text-[#754a26] sm:inline">
              梳毛 {bondState.brushesCount} · 投喂 {bondState.feedsCount} · 逗玩 {bondState.playsCount}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-3.5 py-1.5 text-xs"
          >
            稍后再陪它
          </button>
        </div>
      </div>
    </div>
  );
}
