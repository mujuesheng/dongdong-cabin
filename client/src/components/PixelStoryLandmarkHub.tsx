import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Compass,
  Gamepad2,
  Home,
  Map as MapIcon,
  Menu,
  Moon,
  Music,
  Shield,
  Sparkles,
  Sun,
  Sunset,
  Trophy,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import {
  LANDMARK_H,
  LANDMARK_W,
  STORY_LANDMARK_COLLISIONS,
  STORY_LANDMARK_HOTSPOTS,
  STORY_LANDMARK_META,
  renderStoryLandmarkScene,
  type LandmarkHotspotDef,
  type StoryLandmarkZone,
} from '../lib/storyLandmarkScenes';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import {
  collectAllDeathsFromBook,
  loadStoryTheaterSave,
  type StoryBookDef,
  type StoryTheaterSaveState,
} from '../lib/storyTheaterTypes';
import { GAOKAO_STORY_BOOK } from '../lib/storyGaokaoData';
import { ZHENJIA_STORY_BOOK } from '../lib/storyZhenjiaData';
import { MOSHI_STORY_BOOK } from '../lib/storyMoshiData';
import { StoryTheaterGame } from './StoryTheaterGame';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus, type WorldBgmZone } from '../lib/worldBgm';

const LANDMARK_STORY_BOOKS: Record<StoryLandmarkZone, StoryBookDef> = {
  school: GAOKAO_STORY_BOOK,
  zhaosheng: ZHENJIA_STORY_BOOK,
  fortress: MOSHI_STORY_BOOK,
};

const LANDMARK_BGM_ZONE: Record<StoryLandmarkZone, WorldBgmZone> = {
  school: 'living',
  zhaosheng: 'market',
  fortress: 'station',
};

export type { StoryLandmarkZone };

export interface PixelStoryLandmarkHubProps {
  landmark: StoryLandmarkZone;
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
  onOpenJukebox?: () => void;
  onTakePhoto?: (snapshotDataUrl: string | null, zoneLabel: string) => void;
  equippedTitleLabel?: string;
}

const SCHOOL_MOTIVATION_QUOTES = [
  '「错题本翻烂，723分不是奇迹，是银耳雪狐用无数个深夜换来的底气！」',
  '「距高考仅剩 30 天：每一道解开的压轴题，都在替你撕碎坏剧本！」',
  '「稳住节奏，先易后难——真正的主角从不需要歪门邪道，考场见真章！」',
  '「枫影古巷的晨钟敲响啦！今日复习手感 +100%，数学最后一题秒杀！」',
];

const ZHAOSHENG_FORTUNES = [
  '「星光喷泉映出长红K线：今日洞察力拉满，任何伪造账本都逃不过你的双眼！」',
  '「紫金微光跃上水面：沉住气、握紧筹码，真正的赢家总在股东大会压轴登场！」',
  '「绒海金融港海风和煦：愿你手握 51% 人生控股权，永远从容体面！」',
  '「星穹好运降临：今日签下的每一份约定，都会变成翻倍的惊喜回报✨」',
];

const FORTRESS_SUPPLY_REPORTS = [
  '清点完成：午餐肉罐头 ×208、饮用纯净水 ×36箱、急救医疗包 ×12、柴犬特供牛肉干 ×15袋！',
  '清点完成：屋顶水培奶油白菜长势喜人，备用柴油满箱，净水滤芯与电池储备可撑过整整三年！',
  '清点完成：爷爷刚补焊完三根防盗工字钢，壁炉松木干柴堆得像小山一样高！',
  '清点完成：发现一箱林越偷偷藏起来的黄桃罐头与蜂蜜小饼干，全员士气 +50%！',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

export function PixelStoryLandmarkHub({
  landmark,
  skyMode,
  character,
  pet,
  onCycleSky,
  onChangeZone,
  onOpenMap,
  onOpenArcade,
  onOpenStudio,
  onOpenJukebox,
  onTakePhoto,
  equippedTitleLabel,
}: PixelStoryLandmarkHubProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const meta = STORY_LANDMARK_META[landmark];
  const hotspots = STORY_LANDMARK_HOTSPOTS[landmark];
  const collisionMap = STORY_LANDMARK_COLLISIONS[landmark];

  // Core world & UI state
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [storySave, setStorySave] = useState<StoryTheaterSaveState>(() => loadStoryTheaterSave());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Fun interactive modal sub-state
  const [checkinBanner, setCheckinBanner] = useState<{
    message: string;
    rewarded: boolean;
    coinsEarned: number;
  } | null>(null);
  const [carHornCount, setCarHornCount] = useState(0);
  const [gateKnockCount, setGateKnockCount] = useState(0);
  const [solarChecked, setSolarChecked] = useState(false);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [fountainWishPrompt, setFountainWishPrompt] = useState(false);

  // Mutable animation refs for 60fps loop
  const avatarRef = useRef({
    x: meta.spawnX,
    y: meta.spawnY,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: meta.petSpawnX,
    y: meta.petSpawnY,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<LandmarkHotspotDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const pendingModalTimerRef = useRef<number | null>(null);
  const fountainPromptTimerRef = useRef<number | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const activeModalRef = useRef<string | null>(null);
  const theaterOpenRef = useRef<boolean>(false);
  const landmarkRef = useRef<StoryLandmarkZone>(landmark);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const seasonRef = useRef<TownSeason>(season);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const gaokaoClearedRef = useRef<boolean>(storySave.clearedBooks.includes('gaokao'));
  const toastTimerRef = useRef<number | null>(null);

  hoveredIdRef.current = hoveredId;
  activeModalRef.current = activeModal;
  theaterOpenRef.current = theaterOpen;
  landmarkRef.current = landmark;
  skyModeRef.current = skyMode;
  seasonRef.current = season;
  characterRef.current = character;
  petConfigRef.current = pet;
  gaokaoClearedRef.current = storySave.clearedBooks.includes('gaokao');

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const clearPendingModalTimer = useCallback(() => {
    if (pendingModalTimerRef.current !== null) {
      window.clearTimeout(pendingModalTimerRef.current);
      pendingModalTimerRef.current = null;
    }
  }, []);

  const clearPlayerAction = useCallback(() => {
    clearPendingModalTimer();
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    // Always guarantee avatar stands up on verified walkable ground (never trapped inside a bench/prop!)
    const col = STORY_LANDMARK_COLLISIONS[landmarkRef.current];
    const av = avatarRef.current;
    if (!isPositionWalkable(av.x, av.y, col)) {
      const saved = preActionSafePosRef.current;
      if (saved && isPositionWalkable(saved.x, saved.y, col)) {
        av.x = saved.x;
        av.y = saved.y;
      } else {
        const safe = findNearestWalkable(av.x, av.y, col, 120);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        }
      }
    }
    preActionSafePosRef.current = null;
  }, [clearPendingModalTimer]);

  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const col = STORY_LANDMARK_COLLISIONS[landmarkRef.current];
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, col)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, col, 120);
      if (safe) preActionSafePosRef.current = safe;
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Reset spawn & modals when switching between school / zhaosheng / fortress
  useEffect(() => {
    const nextMeta = STORY_LANDMARK_META[landmark];
    avatarRef.current = {
      x: nextMeta.spawnX,
      y: nextMeta.spawnY,
      facing: 'right',
      moving: false,
    };
    petRef.current = {
      x: nextMeta.petSpawnX,
      y: nextMeta.petSpawnY,
      facing: 'right',
      state: 'idle',
    };
    pathQueueRef.current = [];
    pendingHotspotRef.current = null;
    keysRef.current.clear();
    petBubbleRef.current = null;
    clearPendingModalTimer();
    playerActionRef.current = null;
    setPlayerAction(null);
    setFountainWishPrompt(false);
    if (fountainPromptTimerRef.current !== null) {
      window.clearTimeout(fountainPromptTimerRef.current);
      fountainPromptTimerRef.current = null;
    }
    vfxRef.current.clear();
    setActiveModal(null);
    setCheckinBanner(null);
    setHoveredId(null);
    setNearbyId(null);
    setMoreMenuOpen(false);
    setEmoteBarOpen(false);
    setCarHornCount(0);
    setGateKnockCount(0);
    setSolarChecked(false);
    setTheaterOpen(false);
    showToast(nextMeta.welcomeToast);

    const el = stageScrollRef.current;
    if (el) {
      const raf = window.requestAnimationFrame(() => {
        if (el.scrollWidth > el.clientWidth) {
          el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.32);
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [landmark, showToast, clearPendingModalTimer]);

  // Pause overworld BGM while full-screen StoryTheaterGame plays its own dramatic soundtrack (zero BGM overlap!)
  useEffect(() => {
    if (theaterOpen) {
      worldBgmEngine.stop(0.25);
    } else if (!worldBgmEngine.getStatus().muted) {
      worldBgmEngine.playZone(LANDMARK_BGM_ZONE[landmark]);
    }
  }, [theaterOpen, landmark]);

  // Sync coins, season, BGM & story theater save
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => setCoins(getTownHoneyCoins());
    const onSeasonChanged = () => setSeason(loadTownSeason());
    const onStoryChanged = () => {
      setStorySave(loadStoryTheaterSave());
      setCoins(getTownHoneyCoins());
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('dongdong:story-theater-changed', onStoryChanged);
    window.addEventListener('focus', onStoryChanged);
    const interval = window.setInterval(onCoinsChanged, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('dongdong:story-theater-changed', onStoryChanged);
      window.removeEventListener('focus', onStoryChanged);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (pendingModalTimerRef.current !== null) window.clearTimeout(pendingModalTimerRef.current);
      if (fountainPromptTimerRef.current !== null) window.clearTimeout(fountainPromptTimerRef.current);
    };
  }, []);

  // Trigger golden coin toss into Zhaosheng Star-Crystal Fountain
  const triggerFountainCoinToss = useCallback(() => {
    const now = performance.now();
    clearPendingModalTimer();
    soundEngine.playJump();
    startPlayerAction({
      kind: 'coin_toss',
      x: 246,
      y: 294,
      facing: 'right',
      startedAt: now,
      durationMs: 1100,
      label: '🪙 向昭盛星晶喷泉抛许愿币！',
      secondaryLabel: '✨ 每日打卡 +10🍯',
      propId: 'plazaFountain',
    });
    vfxRef.current.spawnCoinToss(246, 294, 272, 266);
    setFountainWishPrompt(true);
    if (fountainPromptTimerRef.current !== null) {
      window.clearTimeout(fountainPromptTimerRef.current);
    }
    fountainPromptTimerRef.current = window.setTimeout(() => {
      setFountainWishPrompt(false);
      fountainPromptTimerRef.current = null;
    }, 4200);
  }, [clearPendingModalTimer, startPlayerAction]);

  // Hotspot activation (physical character actions + VFX + modals)
  const activateHotspot = useCallback(
    (spot: LandmarkHotspotDef) => {
      setMoreMenuOpen(false);
      setEmoteBarOpen(false);
      setCheckinBanner(null);
      clearPendingModalTimer();
      const zone = landmarkRef.current;
      const now = performance.now();

      // ---- 1. SCHOOL (绒谷第一学园) Physical Interactions ----
      if (zone === 'school') {
        if (spot.id === 'campusBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 574,
            y: 278,
            facing: 'left',
            startedAt: now,
            label: '🪑 在学园樱花长椅小憩',
            secondaryLabel: '🌸 摇樱花树',
            propId: 'campusBench',
          });
          vfxRef.current.spawnFeedbackPill(574, 240, '🌸 樱花树下微风习习～', '#fbcfe8');
          return;
        }
        if (spot.id === 'campusBell') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 376,
            y: 262,
            facing: 'right',
            startedAt: now,
            durationMs: 900,
            label: '🔔 敲响学园黄铜钟',
            propId: 'campusBell',
          });
          vfxRef.current.spawnBellWave(376, 224, '🔔 叮铃铃——下课钟响！');
          return;
        }
        if (spot.id === 'countdown_board') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'telescope_peek',
            x: spot.walkX,
            y: spot.walkY,
            facing: 'left',
            startedAt: now,
            durationMs: 700,
            label: '📋 查看高考倒计时牌',
            propId: 'countdown_board',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 18, '#fb923c', 12, '🔥 考前冲刺，干劲满满！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('countdown_board');
          }, 360);
          return;
        }
        if (spot.id === 'honor_roll') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'telescope_peek',
            x: spot.walkX,
            y: spot.walkY,
            facing: 'right',
            startedAt: now,
            durationMs: 700,
            label: '🏆 瞻仰学园光荣榜',
            propId: 'honor_roll',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 18, '#fde047', 12, '🏆 绒毛状元荣誉闪耀！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('honor_roll');
          }, 360);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 410,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '🦊 与苏晴击掌打招呼',
            propId: 'npc_suqing',
          });
          vfxRef.current.spawnHeartBurst(426, 258, 7, '🦊 苏晴：一起改写命运吧！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('story_npc');
          }, 420);
          return;
        }
      }

      // ---- 2. ZHAOSHENG (昭盛绒光集团大楼) Physical Interactions ----
      if (zone === 'zhaosheng') {
        if (spot.id === 'fountain') {
          triggerFountainCoinToss();
          return;
        }
        if (spot.id === 'plazaBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 88,
            y: 277,
            facing: 'right',
            startedAt: now,
            label: '🪑 广场大理石长椅小坐',
            propId: 'plazaBench',
          });
          vfxRef.current.spawnFeedbackPill(88, 240, '🪑 欣赏金融港星光夜景～', '#e2e8f0');
          return;
        }
        if (spot.id === 'luxury_car') {
          soundEngine.playSecretUnlock();
          setCarHornCount((c) => c + 1);
          startPlayerAction({
            kind: 'bell_ring',
            x: spot.walkX,
            y: spot.walkY,
            facing: 'right',
            startedAt: now,
            durationMs: 1350,
            label: '🚗 触发星穹专车迎宾双闪！',
            secondaryLabel: '📋 专车档案',
            propId: 'luxury_car',
          });
          vfxRef.current.spawnCarWelcomeLight(532, 290, '🚗 滴嘟！星穹迎宾双闪开启✨');
          koiRef.current?.burst(0.83, 0.78, '#fbbf24', { count: 16 });
          return;
        }
        if (spot.id === 'tower_lobby') {
          soundEngine.playDoorOpen();
          startPlayerAction({
            kind: 'telescope_peek',
            x: spot.walkX,
            y: spot.walkY,
            facing: 'right',
            startedAt: now,
            durationMs: 650,
            label: '🏢 查看昭盛大堂公示屏',
            propId: 'tower_lobby',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 22, '#38bdf8', 12, '📊 金融港行情大屏闪烁！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('tower_lobby');
          }, 340);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 398,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '🐆 与沈昭宁酷飒致意',
            propId: 'npc_shenzhaoning',
          });
          vfxRef.current.spawnSparkBurst(424, 248, '#fde047', 14, '🐆 沈昭宁：气场不错✨');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('story_npc');
          }, 420);
          return;
        }
      }

      // ---- 3. FORTRESS (雾岭三层老宅堡垒) Physical Interactions ----
      if (zone === 'fortress') {
        if (spot.id === 'fortressCampfire') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'warm_hands',
            x: 516,
            y: 294,
            facing: 'right',
            startedAt: now,
            label: '🔥 堡垒铁桶篝火烤手中',
            secondaryLabel: '🪵 添把柴火',
            propId: 'fortressCampfire',
          });
          vfxRef.current.spawnWarmEmbers(540, 282, 12, '🔥 劈啪作响～手心暖呼呼！');
          return;
        }
        if (spot.id === 'solar_garden') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 244,
            y: 262,
            facing: 'left',
            startedAt: now,
            durationMs: 650,
            label: '⚡ 轻触光伏储能电控箱',
            propId: 'solar_box',
          });
          vfxRef.current.spawnSparkBurst(232, 222, '#38bdf8', 14, '⚡ 光伏储能电控箱：脉冲充能！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('solar_garden');
          }, 380);
          return;
        }
        if (spot.id === 'supply_crates') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 196,
            y: 290,
            facing: 'left',
            startedAt: now,
            durationMs: 650,
            label: '📦 清点堡垒物资架',
            propId: 'supply_crates',
          });
          vfxRef.current.spawnSparkBurst(154, 260, '#38bdf8', 12, '⚡ 物资架扫码清点完成！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('supply_crates');
          }, 360);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 378,
            y: 276,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '🐕 与林越&爷爷热血击掌！',
            propId: 'npc_linyue',
          });
          vfxRef.current.spawnHeartBurst(408, 258, 8, '🐕 林越：啪！堡垒战友击掌！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('story_npc');
          }, 420);
          return;
        }
      }

      soundEngine.playClick();
      setActiveModal(spot.id);
    },
    [clearPendingModalTimer, startPlayerAction, triggerFountainCoinToss]
  );

  // Secondary action button handler on the bottom-center action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    const now = performance.now();
    if (act.propId === 'campusBench') {
      soundEngine.playJump();
      startPlayerAction({
        kind: 'shake_tree',
        x: 562,
        y: 278,
        facing: 'right',
        startedAt: now,
        durationMs: 850,
        label: '🌸 摇晃校园樱花树！',
        propId: 'campusBench_shake',
      });
      vfxRef.current.spawnPetalShower(578, 204, 24, '🌸 24片樱花瓣纷纷扬扬落下～');
    } else if (act.propId === 'fortressCampfire') {
      soundEngine.playJump();
      vfxRef.current.spawnWarmEmbers(540, 282, 16, '🪵 添把松木柴！篝火更旺啦🔥');
    } else if (act.propId === 'plazaFountain') {
      soundEngine.playClick();
      setFountainWishPrompt(false);
      setActiveModal('fountain');
    } else if (act.propId === 'luxury_car') {
      soundEngine.playClick();
      setActiveModal('luxury_car');
    }
  }, [startPlayerAction]);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const handleHotspotClick = (spot: LandmarkHotspotDef, immediate = false) => {
    if (theaterOpen) return;
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, collisionMap, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    soundEngine.playClick();
  };

  // Keyboard WASD/Arrows + E/Enter interact + Escape close/stand-up
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (theaterOpenRef.current) return;

      if (e.key === 'Escape') {
        if (activeModalRef.current) {
          setActiveModal(null);
        } else if (playerActionRef.current) {
          soundEngine.playClick();
          clearPlayerActionRef.current();
        } else {
          setMoreMenuOpen(false);
          setEmoteBarOpen(false);
        }
        return;
      }

      if (activeModalRef.current) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
      } else if (k === 'e' || k === 'enter') {
        const av = avatarRef.current;
        const spots = STORY_LANDMARK_HOTSPOTS[landmarkRef.current];
        let closest: LandmarkHotspotDef | null = null;
        let best = 70;
        for (const sp of spots) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            closest = sp;
          }
        }
        if (closest) {
          e.preventDefault();
          activateHotspotRef.current(closest);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60fps Koi-Density Story Plaza Canvas Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const curZone = landmarkRef.current;
      const curCollision = STORY_LANDMARK_COLLISIONS[curZone];
      const curSpots = STORY_LANDMARK_HOTSPOTS[curZone];
      const curMeta = STORY_LANDMARK_META[curZone];
      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (e.g. bell_ring, coin_toss, shake_tree, pet_cuddle)
      const curAction = playerActionRef.current;
      if (curAction?.durationMs !== undefined && now - curAction.startedAt >= curAction.durationMs) {
        if (curAction.propId === 'campusBench_shake') {
          const backToSit: WorldPlayerActionState = {
            kind: 'sit',
            x: 574,
            y: 278,
            facing: 'left',
            startedAt: now,
            label: '🪑 在学园樱花长椅小憩',
            secondaryLabel: '🌸 摇樱花树',
            propId: 'campusBench',
          };
          playerActionRef.current = backToSit;
          setPlayerAction(backToSit);
        } else {
          playerActionRef.current = null;
          setPlayerAction(null);
          if (!isPositionWalkable(av.x, av.y, curCollision)) {
            const saved = preActionSafePosRef.current;
            if (saved && isPositionWalkable(saved.x, saved.y, curCollision)) {
              av.x = saved.x;
              av.y = saved.y;
            } else {
              const safe = findNearestWalkable(av.x, av.y, curCollision, 120);
              if (safe) {
                av.x = safe.x;
                av.y = safe.y;
              }
            }
          }
          preActionSafePosRef.current = null;
        }
      }
      const activeAction = playerActionRef.current;

      // Update player movement when no modal, theater overlay, or physical action locks pose
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (!activeModalRef.current && !theaterOpenRef.current) {
        let vx = 0;
        let vy = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const speed = 118 * dt;
          const moved = moveWithCollision(av.x, av.y, (vx / len) * speed, (vy / len) * speed, curCollision);
          av.x = moved.x;
          av.y = moved.y;
          av.moving = moved.moved;
          if (vx < 0) av.facing = 'left';
          if (vx > 0) av.facing = 'right';
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0];
          const dx = wp.x - av.x;
          const dy = wp.y - av.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
            if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
              const spot = pendingHotspotRef.current;
              pendingHotspotRef.current = null;
              activateHotspotRef.current(spot);
            }
          } else {
            const speed = Math.min(dist, 130 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              curCollision
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, curCollision, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
                if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
                  const spot = pendingHotspotRef.current;
                  pendingHotspotRef.current = null;
                  if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 96) {
                    activateHotspotRef.current(spot);
                  }
                }
              }
            }
          }
        } else {
          av.moving = false;
        }
      } else {
        av.moving = false;
      }

      // Smooth companion pet follow
      const desiredPetX = av.x + (av.facing === 'right' ? -26 : 26);
      const desiredPetY = av.y + 4;
      const pdx = desiredPetX - pt.x;
      const pdy = desiredPetY - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 10) {
        const pStep = Math.min(pdist, 94 * dt);
        pt.x = Math.max(20, Math.min(LANDMARK_W - 20, pt.x + (pdx / pdist) * pStep));
        pt.y = Math.max(curMeta.walkFloorMinY, Math.min(LANDMARK_H - 12, pt.y + (pdy / pdist) * pStep));
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = 'walking';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Periodic proximity highlight check
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 66;
        for (const sp of curSpots) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      if (activeEmoteRef.current && now >= activeEmoteRef.current.expiresAt) {
        activeEmoteRef.current = null;
      }
      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      // Render 2x native 1280x720 koi-density story landmark plaza (paused while fullscreen theater is open)
      if (!theaterOpenRef.current) {
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            renderStoryLandmarkScene(ctx, {
              landmark: curZone,
              timeMs: now,
              skyMode: skyModeRef.current,
              season: seasonRef.current,
              playerX: av.x,
              playerY: av.y,
              playerFacing: av.facing,
              playerMoving: av.moving,
              character: characterRef.current,
              petX: pt.x,
              petY: pt.y,
              petFacing: pt.facing,
              petState: pt.state,
              pet: petConfigRef.current,
              petBubbleText: bubbleText,
              activeEmote: activeEmoteRef.current,
              hoveredId: hoveredIdRef.current,
              gaokaoCleared: gaokaoClearedRef.current,
              playerAction: activeAction,
            });
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            vfxRef.current.render(ctx, now / 1000);
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Ground click-to-walk & pet pat handler
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (activeModal || theaterOpen) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LANDMARK_W;
    const y = ((e.clientY - rect.top) / rect.height) * LANDMARK_H;

    // Pat companion pet!
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      const lines = meta.petLines;
      petBubbleRef.current = {
        text: lines[Math.floor(Math.random() * lines.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '💕 摸摸头～');
      koiRef.current?.burst(x / LANDMARK_W, y / LANDMARK_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    // Auto stand-up on empty-floor click!
    clearPlayerAction();
    setFountainWishPrompt(false);
    const tx = Math.max(22, Math.min(LANDMARK_W - 22, x));
    const ty = Math.max(meta.walkFloorMinY, Math.min(LANDMARK_H - 14, y));
    pendingHotspotRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, collisionMap, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  // Daily Plaza Check-in Claim via claimDailyActivityReward
  const handleDailyPlazaCheckin = (
    activityKey: string,
    rewardCoins: number,
    quotes: readonly string[],
    fxColor: string,
    useSplash = false
  ) => {
    const res = claimDailyActivityReward(activityKey as DailyCozyActivityId, rewardCoins, 1);
    setCoins(res.coinsTotal);
    const quote = quotes[Math.floor(Math.random() * quotes.length)];
    if (res.granted) {
      soundEngine.playSecretUnlock();
      if (useSplash) {
        koiRef.current?.splash(0.5, 0.55, '#67e8f9', 26);
      }
      koiRef.current?.victoryShower(0.5, 0.3, 34);
    } else {
      soundEngine.playHeal();
      koiRef.current?.burst(0.5, 0.45, fxColor, { count: 18, withPaw: true });
    }
    setCheckinBanner({
      message: quote,
      rewarded: res.granted,
      coinsEarned: res.coinsEarned,
    });
  };

  const handleSnapshot = () => {
    if (!onTakePhoto) return;
    soundEngine.playClick();
    const dataUrl = canvasRef.current?.toDataURL('image/png') ?? null;
    onTakePhoto(dataUrl, `${meta.emoji} ${meta.name}`);
  };

  const triggerEmote = (id: PlayerEmoteId) => {
    soundEngine.playClick();
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    setEmoteBarOpen(false);
  };

  const handleLaunchGaokaoTheater = () => {
    soundEngine.playSecretUnlock();
    setActiveModal(null);
    setMoreMenuOpen(false);
    setTheaterOpen(true);
  };

  const gaokaoAllDeaths = useMemo(() => collectAllDeathsFromBook(GAOKAO_STORY_BOOK), []);
  const gaokaoCleared = storySave.clearedBooks.includes('gaokao');
  const gaokaoDeathsCount = storySave.discoveredDeaths.gaokao?.length ?? 0;
  const gaokaoCheckpoint = storySave.checkpointAct.gaokao ?? 0;

  const seasonMeta = getTownSeasonMeta(season);
  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '落日' : '星夜';

  const visibleTags = hotspots.filter(
    (sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id
  );

  // Solar garden dynamic readout
  const solarPowerPct =
    skyMode === 'day' ? (season === 'winter' ? 84 : 98) : skyMode === 'sunset' ? 76 : 68;
  const solarTempC =
    season === 'winter' ? '21.5°C（光伏恒温）' : season === 'summer' ? '24.0°C（遮阳通风）' : '22.8°C（最佳生长）';

  return (
    <div
      className="game-no-select relative h-full w-full overflow-hidden"
      style={{ backgroundColor: meta.bgHex }}
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES!) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className={`relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y ${meta.borderClass} md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]`}
        >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="vivid_outdoor"
            width={LANDMARK_W * 2}
            height={LANDMARK_H * 2}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Sky sun/moon click to cycle sky */}
            <rect
              x="440"
              y="10"
              width="160"
              height="100"
              fill="transparent"
              className="cursor-pointer"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
            />

            {/* Walkable courtyard ground + pet pat target */}
            <rect
              x="0"
              y="224"
              width="640"
              height="136"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* Landmark Hotspot Hitboxes */}
            {hotspots.map((sp) => (
              <rect
                key={sp.id}
                x={sp.x}
                y={sp.y}
                width={sp.w}
                height={sp.h}
                rx="4"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(sp.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  handleHotspotClick(sp);
                }}
              />
            ))}

            {/* Compact Arcade-Hall-Style Floating SVG Tags */}
            {visibleTags.map((sp) => {
              // Hide prop tag while actively sitting/sipping or triggering car lightshow so nothing overlaps!
              if (
                playerAction?.propId === sp.id &&
                (playerAction.kind === 'sit' ||
                  playerAction.kind === 'sip_tea' ||
                  sp.id === 'luxury_car')
              ) {
                return null;
              }
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const useDetail = isFocused && !showAllTags;
              const titleText = useDetail ? `${sp.emoji} ${sp.label}` : `${sp.emoji}${sp.shortLabel}`;
              const hintText = isNear ? '按 E / 点击互动' : sp.subLabel;

              const titleFs = useDetail ? 6.2 : 5.4;
              const hintFs = 4.6;
              const boxW = Math.min(
                useDetail ? 112 : 66,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(boxW / 2 + 5, Math.min(LANDMARK_W - boxW / 2 - 5, sp.tagX));
              const ty = Math.max(6, Math.min(LANDMARK_H - boxH - 6, sp.tagY));

              return (
                <g
                  key={`tag-${sp.id}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(sp.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleHotspotClick(sp, true);
                  }}
                >
                  <rect
                    x={cx - boxW / 2 + 0.9}
                    y={ty + 1.1}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#080c18"
                    opacity="0.58"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#14182b"
                    fillOpacity={isFocused ? '0.96' : '0.86'}
                    stroke={isFocused ? sp.accent : meta.accentHex}
                    strokeWidth={isFocused ? '1.05' : '0.65'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? sp.accent : meta.accentHex}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill="#fef9c3"
                    style={{ userSelect: 'none' }}
                  >
                    {titleText}
                  </text>
                  {useDetail && (
                    <text
                      x={cx}
                      y={ty + 14.3}
                      textAnchor="middle"
                      fontSize={hintFs}
                      fontWeight="700"
                      fill={isNear ? '#67e8f9' : '#cbd5e1'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Direct Enterable Building Doorways: School Classroom Building & Zhaosheng Grand Lobby */}
            {landmark === 'school' && (
              <g
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playDoorOpen();
                  onChangeZone('school_interior');
                }}
              >
                <rect x="284" y="166" width="72" height="64" rx="4" fill="transparent" />
                {showAllTags && (
                  <>
                    <rect x="286" y="154" width="68" height="11.5" rx="3" fill="#1e3a8a" fillOpacity="0.93" stroke="#93c5fd" strokeWidth="0.8" />
                    <text x="320" y="161.6" textAnchor="middle" fontSize="5.3" fontWeight="800" fill="#fef9c3" style={{ userSelect: 'none' }}>
                      🚪 进教学楼教室
                    </text>
                  </>
                )}
              </g>
            )}
            {landmark === 'zhaosheng' && (
              <g
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playDoorOpen();
                  onChangeZone('zhaosheng_interior');
                }}
              >
                <rect x="282" y="162" width="76" height="62" rx="4" fill="transparent" />
                {showAllTags && (
                  <>
                    <rect x="284" y="150" width="72" height="11.5" rx="3" fill="#312e81" fillOpacity="0.94" stroke="#fbbf24" strokeWidth="0.8" />
                    <text x="320" y="157.6" textAnchor="middle" fontSize="5.3" fontWeight="800" fill="#fef08a" style={{ userSelect: 'none' }}>
                      🏢 步入晶辉大堂
                    </text>
                  </>
                )}
              </g>
            )}
            {landmark === 'fortress' && (
              <g
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playDoorOpen();
                  onChangeZone('fortress_interior');
                }}
              >
                <rect x="284" y="172" width="72" height="58" rx="4" fill="transparent" />
                {showAllTags && (
                  <>
                    <rect x="284" y="160" width="72" height="11.5" rx="3" fill="#064e3b" fillOpacity="0.94" stroke="#34d399" strokeWidth="0.8" />
                    <text x="320" y="167.6" textAnchor="middle" fontSize="5.3" fontWeight="800" fill="#d1fae5" style={{ userSelect: 'none' }}>
                      🛡️ 进安全屋内部
                    </text>
                  </>
                )}
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
      <KoiParticleOverlay ref={koiRef} zIndexClass="z-40" />

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {!theaterOpen && !activeModal && (playerAction || (landmark === 'zhaosheng' && fountainWishPrompt)) && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 items-center justify-center">
          <div className="stardew-wood pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-1.5 shadow-2xl">
            <span className="text-xs font-black whitespace-nowrap text-[#3d2210]">
              {playerAction ? playerAction.label : '⛲ 昭盛星晶喷泉许愿涌动中'}
            </span>
            {playerAction?.secondaryLabel && (
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
              >
                {playerAction.secondaryLabel}
              </button>
            )}
            {!playerAction && landmark === 'zhaosheng' && fountainWishPrompt && (
              <>
                <button
                  type="button"
                  onClick={triggerFountainCoinToss}
                  className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
                >
                  🪙 再抛金币
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setFountainWishPrompt(false);
                    setActiveModal('fountain');
                  }}
                  className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
                >
                  ✨ 每日打卡 +10🍯
                </button>
              </>
            )}
            {playerAction && playerAction.durationMs === undefined && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  clearPlayerAction();
                }}
                className="rounded-lg border border-amber-800/40 bg-[#451a03]/15 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-[#3d2210] transition hover:bg-[#451a03]/25"
              >
                起身
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========== FLOATING TOAST BANNER ========== */}
      {toastMsg && !theaterOpen && !playerAction && !(landmark === 'zhaosheng' && fountainWishPrompt) && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 w-[min(92vw,460px)] -translate-x-1/2">
          <div className="stardew-wood rounded-xl px-3.5 py-2 text-center text-xs font-black text-[#3d2210] shadow-xl">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ========== MOBILE COMPACT TOP HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2 left-2 z-20 flex flex-col gap-1.5 md:hidden">
        <div className="stardew-wood flex items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>地图</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playDoorOpen();
                onChangeZone('yard');
              }}
              className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <Home className="h-3.5 w-3.5 shrink-0 text-emerald-800" />
              <span>回小屋</span>
            </button>

            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
              >
                <span>🕹️</span>
                <span>游艺厅</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMoreMenuOpen((v) => !v);
            }}
            aria-label="展开更多功能"
            className="stardew-btn inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            {moreMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>更多</span>
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between gap-1.5 px-0.5">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-amber-300/60 bg-[#14172b]/92 px-2.5 py-0.5 text-[11px] font-black text-amber-200 shadow-sm">
            <span>
              {meta.emoji} {meta.shortName}
            </span>
            <span className="opacity-40">|</span>
            <span>🍯 {coins}</span>
          </div>
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
              className="stardew-btn inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black"
            >
              {skyMode === 'day' ? (
                <Sun className="h-3 w-3 text-amber-600" />
              ) : skyMode === 'sunset' ? (
                <Sunset className="h-3 w-3 text-orange-600" />
              ) : (
                <Moon className="h-3 w-3 text-indigo-700" />
              )}
              <span>{skyLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowAllTags((v) => !v);
              }}
              className={`stardew-btn inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black ${
                showAllTags ? 'ring-2 ring-amber-600' : ''
              }`}
            >
              <Compass className="h-3 w-3" />
              <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========== DESKTOP COMPACT TOP-LEFT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2 py-1.5 md:flex">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
        >
          <MapIcon className="h-3.5 w-3.5 text-amber-800" />
          <span>世界地图</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playDoorOpen();
            onChangeZone('yard');
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
        >
          <Home className="h-3.5 w-3.5 text-emerald-800" />
          <span>回小屋</span>
        </button>

        {onOpenArcade && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenArcade();
            }}
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
          >
            <Gamepad2 className="h-3.5 w-3.5 text-fuchsia-800" />
            <span>游艺厅</span>
          </button>
        )}

        <span
          title={`当前位置：${meta.regionName} · 称号：${equippedTitleLabel || '星海旅人'}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-[#451a03]/10 px-2 py-1 text-xs font-black whitespace-nowrap text-[#3d2210]"
        >
          <span>
            {meta.emoji} {meta.name}
          </span>
          <span className="opacity-35">|</span>
          <span className="text-amber-900">🍯 {coins}</span>
        </span>
      </div>

      {/* ========== DESKTOP COMPACT TOP-RIGHT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2 py-1.5 md:flex">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏广场互动标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black ${
            showAllTags ? 'ring-2 ring-amber-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-amber-800" />
          <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title="切换晴昼 / 落日 / 星夜天色"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
        >
          {skyMode === 'day' ? (
            <Sun className="h-3.5 w-3.5 text-amber-600" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-3.5 w-3.5 text-orange-600" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-indigo-800" />
          )}
          <span>{skyLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            worldBgmEngine.unlock();
            if (onOpenJukebox) {
              soundEngine.playClick();
              onOpenJukebox();
            } else {
              worldBgmEngine.toggleMute();
            }
          }}
          title={`黑胶点唱机：${bgmStatus.title}`}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          {musicOn ? (
            <Music className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 opacity-70" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMoreMenuOpen((v) => !v);
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black"
        >
          {moreMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          <span>{moreMenuOpen ? '收起' : '更多'}</span>
        </button>
      </div>

      {/* ========== QUICK EMOTE PICKER POPOVER ========== */}
      {emoteBarOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-3 md:items-start md:justify-end md:pt-16 md:pr-4"
          onClick={() => setEmoteBarOpen(false)}
        >
          <div
            className="stardew-wood rounded-2xl p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 text-xs font-black text-[#3d2210]">🎭 角色气泡表情</div>
            <div className="flex flex-wrap gap-1.5">
              {PLAYER_EMOTES.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => triggerEmote(em.id)}
                  className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
                >
                  <span>{em.emoji}</span>
                  <span>{em.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========== UNIFIED "更多" COLLAPSED DRAWER ========== */}
      {moreMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-2.5 backdrop-blur-xs md:items-start md:justify-end md:bg-black/25 md:pt-16 md:pr-4 md:backdrop-blur-[1px] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:p-2"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="stardew-wood safe-pb flex max-h-[calc(100dvh-16px)] w-full max-w-sm flex-col overflow-hidden rounded-2xl shadow-2xl [@media(max-height:520px)]:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <Sparkles className="h-4 w-4 text-amber-700" />
                <span>
                  {meta.emoji} {meta.name} · 快捷工具
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto p-3 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:p-2">
              {hotspots.map((sp) => (
                <button
                  key={`quick-${sp.id}`}
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    activateHotspot(sp);
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{sp.emoji}</span>
                  <span className="truncate max-w-full">{sp.shortLabel}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  const next = cycleTownSeason();
                  setSeason(next);
                  showToast(`已切换广场季节：${getTownSeasonMeta(next).emoji} ${getTownSeasonMeta(next).label}`);
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">{seasonMeta.emoji}</span>
                <span>季节：{seasonMeta.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setEmoteBarOpen(true);
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🎭</span>
                <span>快捷表情</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  onOpenStudio('character');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">✨</span>
                <span>角色换装</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playCatMeow();
                  onOpenStudio('pet');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🐾</span>
                <span>萌宠装扮</span>
              </button>

              {onTakePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleSnapshot();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <Camera className="h-4 w-4 text-sky-700" />
                  <span>地标留影</span>
                </button>
              )}

              {onOpenJukebox && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenJukebox();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🎵</span>
                  <span>点唱机</span>
                </button>
              )}

              {/* Quick Travel between the 3 Story Landmarks */}
              {(['school', 'zhaosheng', 'fortress'] as const)
                .filter((z) => z !== landmark)
                .map((z) => {
                  const target = STORY_LANDMARK_META[z];
                  return (
                    <button
                      key={`jump-${z}`}
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        soundEngine.playDoorOpen();
                        onChangeZone(z as WorldZone);
                      }}
                      className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                    >
                      <span className="text-base">{target.emoji}</span>
                      <span>去{target.shortName}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          INTERACTIVE HOTSPOT MODALS
         ===================================================================== */}

      {/* ---------- SCHOOL: 🦊 苏晴 · 《重启高三》入口对话 ---------- */}
      {landmark === 'school' && activeModal === 'story_npc' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-gradient-to-r from-[#dbeafe] via-[#eff6ff] to-[#fef3c7] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-sky-500 bg-sky-100 text-2xl shadow-inner">
                  🦊
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-black text-[#1e3a5f]">
                    <span>苏晴 · 银耳雪狐</span>
                    <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-black text-white">
                      可游玩 11 幕
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">
                    📘 《重启高三 · 绒毛状元反杀录》 · 11幕剧情演绎副本
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl border-2 border-sky-300/80 bg-[#f0f9ff] p-3 leading-relaxed font-bold text-slate-800">
                「你也能看见我身旁这道蓝光书页裂隙吗？离高考只剩最后十四天了……上一世我莫名其妙遭遇的离奇变故，至今仍像迷雾一样笼罩在心头。这一次，要和我一起走进考前之夜、揭开真相吗？」
              </div>

              {/* Biological-Species-Consistent Cast Strip (Zero Spoilers!) */}
              <div>
                <div className="mb-1.5 text-[11px] font-black text-[#6b3a19]">🎭 主要出场角色（血缘同族设定）</div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-sky-300/70 bg-white/85 p-2">
                    <div className="font-black text-sky-900">🦊 苏晴（主角）</div>
                    <div className="text-[10px] font-bold text-sky-700">银耳雪狐 · 年级第一</div>
                    <div className="mt-0.5 text-[10px] text-slate-600">冷静细腻的学霸少女，带着前世疑惑重返高三</div>
                  </div>
                  <div className="rounded-xl border border-indigo-300/70 bg-white/85 p-2">
                    <div className="font-black text-indigo-900">🦊 苏母（亲生母亲）</div>
                    <div className="text-[10px] font-bold text-indigo-700">银霜狐夫人 · 同为狐族母女</div>
                    <div className="mt-0.5 text-[10px] text-slate-600">操劳顾家的优雅母亲，似乎对身边人存有偏见</div>
                  </div>
                  <div className="rounded-xl border border-rose-300/70 bg-white/85 p-2">
                    <div className="font-black text-rose-900">🐱 唐心（继妹 · 非亲生）</div>
                    <div className="text-[10px] font-bold text-rose-700">折耳猫</div>
                    <div className="mt-0.5 text-[10px] text-slate-600">人前乖巧柔弱的继妹，深夜走廊里却藏着秘密</div>
                  </div>
                </div>
              </div>

              {/* Progress Badges */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#c89454]/60 bg-[#fff7e2] p-2.5 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[#7c4d24]">通关状态</div>
                  <div className={`text-xs font-black ${gaokaoCleared ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {gaokaoCleared ? '🏆 已通关' : '📘 待改写'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[#7c4d24]">沙雕死法图鉴</div>
                  <div className="text-xs font-black text-rose-700">
                    💀 {gaokaoDeathsCount} / {gaokaoAllDeaths.length}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[#7c4d24]">最高幕数</div>
                  <div className="text-xs font-black text-sky-800">
                    第 {Math.min(GAOKAO_STORY_BOOK.acts.length, gaokaoCheckpoint + 1)} / {GAOKAO_STORY_BOOK.acts.length} 幕
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLaunchGaokaoTheater}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-sky-900 bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-3 text-sm font-black text-white shadow-lg transition hover:brightness-110 active:scale-[0.99]"
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  {gaokaoCleared
                    ? '📘 重温《重启高三》剧情副本'
                    : '📘 开启《重启高三》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- SCHOOL: 📋 高考倒计时牌 ---------- */}
      {landmark === 'school' && activeModal === 'countdown_board' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#fee2e2] px-4 py-3">
              <div className="text-sm font-black text-[#7f1d1d]">📋 绒谷第一学园 · 距高考仅剩 30 天</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-300 bg-white text-red-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl border-2 border-red-800/30 bg-[#1e293b] p-3.5 text-center text-amber-100">
                <div className="text-[11px] font-bold tracking-widest text-rose-300">COUNTDOWN TO GAOKAO</div>
                <div className="my-1 font-mono text-3xl font-black text-amber-300">30 DAYS</div>
                <div className="text-[11px] text-slate-300">「乾坤未定，你我皆是绒毛状元！」</div>
              </div>

              {checkinBanner && (
                <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-center">
                  <div className="font-bold text-amber-950">{checkinBanner.message}</div>
                  <div className="mt-1 text-[11px] font-black text-emerald-700">
                    {checkinBanner.rewarded
                      ? `🎉 每日学园励志打卡成功！获得 +${checkinBanner.coinsEarned} 🍯 蜜罐币！`
                      : '✨ 今日励志打卡奖励已领取，干劲再次充满！'}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  handleDailyPlazaCheckin(
                    'story_school_checkin',
                    8,
                    SCHOOL_MOTIVATION_QUOTES,
                    '#fb923c'
                  )
                }
                className="stardew-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black"
              >
                <span>🔥 每日励志打卡（每日首签 +8 🍯）</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- SCHOOL: 🏆 学园光荣榜 ---------- */}
      {landmark === 'school' && activeModal === 'honor_roll' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#fef3c7] px-4 py-3">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#78350f]">
                <Trophy className="h-4 w-4 text-amber-600" />
                <span>学园光荣榜 · 荣誉展示柜</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400 bg-white text-amber-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              {gaokaoCleared ? (
                <div className="rounded-xl border-2 border-amber-500 bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100 p-4 text-center shadow-inner">
                  <div className="text-3xl">🏅</div>
                  <div className="mt-1 text-base font-black text-amber-950">《723分反杀状元匾》</div>
                  <div className="mt-0.5 text-[11px] font-bold text-amber-800">
                    全校总分第一名 · 银耳雪狐「苏晴」 · 已点亮金匾！
                  </div>
                  <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-amber-900/10 px-3 py-1 text-[11px] font-black text-amber-900">
                    <span>💀 沙雕死法图鉴：{gaokaoDeathsCount} / {gaokaoAllDeaths.length}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-amber-600/50 bg-[#fffbeb] p-4 text-center">
                  <div className="text-3xl opacity-60">🔒</div>
                  <div className="mt-1 text-sm font-black text-amber-900">《723分反杀状元匾》待解锁</div>
                  <div className="mt-1 text-[11px] text-amber-800/85">
                    前往广场右侧与银耳雪狐「苏晴」对话，通关《重启高三》11幕剧情剧场后，这里将高悬你的金字状元匾！
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleLaunchGaokaoTheater}
                className="stardew-btn flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black"
              >
                <BookOpen className="h-3.5 w-3.5 text-sky-800" />
                <span>{gaokaoCleared ? '再次挑战收集全死法图鉴' : '立即开启《重启高三》摘取状元匾！'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- SCHOOL: 🚏 校门公交站牌 ---------- */}
      {landmark === 'school' && activeModal === 'back_map' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-sm overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#e0f2fe] px-4 py-3">
              <div className="text-sm font-black text-[#0c4a6e]">🚏 校门 404 路公交站牌</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-300 bg-white text-sky-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 p-4 text-xs font-black text-[#3d2210]">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playClick();
                  onOpenMap();
                }}
                className="stardew-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5"
              >
                <MapIcon className="h-4 w-4 text-amber-800" />
                <span>🗺️ 打开绒谷大世界地图</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  onChangeZone('yard');
                }}
                className="stardew-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5"
              >
                <Home className="h-4 w-4 text-emerald-800" />
                <span>🏡 乘坐班车回东东的小屋</span>
              </button>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    soundEngine.playDoorOpen();
                    onChangeZone('zhaosheng' as WorldZone);
                  }}
                  className="stardew-btn rounded-xl py-2 text-[11px]"
                >
                  🏢 昭盛集团大楼
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    soundEngine.playDoorOpen();
                    onChangeZone('fortress' as WorldZone);
                  }}
                  className="stardew-btn rounded-xl py-2 text-[11px]"
                >
                  🏚️ 雾岭老宅堡垒
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- ZHAOSHENG: 🐆 沈昭宁 · 《真假千金》剧情副本档案 ---------- */}
      {landmark === 'zhaosheng' && activeModal === 'story_npc' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-gradient-to-r from-[#2e1065] via-[#4c1d95] to-[#78350f] px-4 py-3 text-amber-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-400 bg-violet-950 text-2xl shadow-inner">
                  🐆
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-black text-amber-200">
                    <span>《真假千金 · 昭盛股权大翻盘》</span>
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-violet-950">
                      {storySave.clearedBooks.includes('zhenjiaqianjin') ? '👑 已通关' : '✨ 11幕可玩'}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-violet-200">
                    👑 11幕剧情演绎副本 · 死亡图鉴 {(storySave.discoveredDeaths.zhenjiaqianjin ?? []).length}/{collectAllDeathsFromBook(ZHENJIA_STORY_BOOK).length} · 首通 +150 🍯
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/40 bg-black/30 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl border-2 border-violet-300 bg-violet-50 p-3 leading-relaxed font-bold text-violet-950">
                「你好，旅人。我是沈昭宁。流落在外二十年后，我终于重新站在这座昭盛大楼与沈宅门前。灯光璀璨的豪门背后究竟藏着什么风波——要随我一起踏入这场迷局吗？」
              </div>

              {/* Biological-Species-Consistent Family Cast Cards (Zero Spoilers!) */}
              <div>
                <div className="mb-1.5 text-[11px] font-black text-[#581c87]">
                  🎭 核心角色设定（严格血缘同族）
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border-2 border-violet-300 bg-white p-2.5">
                    <div className="text-sm font-black text-violet-950">🐆 沈昭宁</div>
                    <div className="text-[10px] font-black text-violet-700">曜石黑豹 · 归来真千金</div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-600">
                      阔别二十年重返沈家的黑豹少女，沉着寡言，眉眼间藏着不为人知的底气。
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-amber-300 bg-white p-2.5">
                    <div className="text-sm font-black text-amber-950">🐆 沈建国</div>
                    <div className="text-[10px] font-black text-amber-700">威严云豹/金钱豹 · 亲生父亲</div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-600">
                      同为豹族父女！昭盛集团掌门人，商海沉浮多年，外表严厉而难以捉摸。
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-pink-300 bg-white p-2.5">
                    <div className="text-sm font-black text-rose-950">🐰 沈蔓</div>
                    <div className="text-[10px] font-black text-rose-700">安哥拉白兔 · 沈家千金（非亲生）</div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-600">
                      在沈家众星捧月长大的柔弱白兔，面对归来的姐姐总带着恰到好处的泪光。
                    </p>
                  </div>
                </div>
              </div>

              {/* Non-Spoiler Story Hook */}
              <div className="rounded-xl border border-amber-400/70 bg-[#fffbeb] p-3">
                <div className="mb-1 text-[11px] font-black text-amber-950">🎬 副本序幕导览</div>
                <ul className="space-y-1 text-[11px] font-bold text-amber-900">
                  <li>• 步入冷清与华丽交织的沈家豪宅，亲历归家第一夜的暗流涌动；</li>
                  <li>• 在关键时刻自由走位探索并作出抉择，一步步揭开豪门与资本的真相；</li>
                  <li>• 11 幕高能像素小剧场 + 14 种沙雕死法图鉴，通关赢专属荣誉金印与 +150 🍯！</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  setTheaterOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-violet-700 via-fuchsia-600 to-amber-500 px-4 py-3 text-xs font-black text-white shadow-lg transition hover:brightness-110 active:scale-[0.99]"
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  {storySave.clearedBooks.includes('zhenjiaqianjin')
                    ? '👑 重温《真假千金》11幕剧场 · 收集全死亡图鉴'
                    : '👑 开启《真假千金》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- ZHAOSHENG: ⛲ 星光许愿喷泉 ---------- */}
      {landmark === 'zhaosheng' && activeModal === 'fountain' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#e0f2fe] px-4 py-3">
              <div className="text-sm font-black text-[#0c4a6e]">⛲ 昭盛星光许愿喷泉</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-300 bg-white text-sky-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <p className="leading-relaxed font-bold">
                层叠大理石喷泉在星辉下泛起碎钻般的水弧。据说在绒海金融港抛下一枚好运签，今日眼光都会像黑豹总裁一样精准！
              </p>
              {checkinBanner && (
                <div className="rounded-xl border-2 border-cyan-400 bg-cyan-50 p-3 text-center">
                  <div className="font-bold text-cyan-950">{checkinBanner.message}</div>
                  <div className="mt-1 text-[11px] font-black text-emerald-700">
                    {checkinBanner.rewarded
                      ? `🎉 金融港每日打卡成功！获得 +${checkinBanner.coinsEarned} 🍯 蜜罐币！`
                      : '✨ 今日星光打卡奖励已领取，水花依旧为你闪耀！'}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  vfxRef.current.spawnCoinToss(246, 294, 272, 266);
                  handleDailyPlazaCheckin(
                    'story_zhaosheng_checkin',
                    10,
                    ZHAOSHENG_FORTUNES,
                    '#67e8f9',
                    true
                  );
                }}
                className="stardew-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black"
              >
                <span>✨ 金融港每日许愿打卡（每日首签 +10 🍯）</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- ZHAOSHENG: 🚗 星穹总裁专车 ---------- */}
      {landmark === 'zhaosheng' && activeModal === 'luxury_car' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f3e8ff] px-4 py-3">
              <div className="text-sm font-black text-[#4c1d95]">🚗 星穹紫金总裁专车 · 车牌 Z-404</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-300 bg-white text-violet-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl border border-violet-300 bg-[#1e1038] p-3 text-amber-100">
                <div className="flex items-center justify-between font-mono text-[11px] text-amber-300">
                  <span>ZHAOSHENG STARLIGHT V12</span>
                  <span>PLATE: Z-404</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-violet-100">
                  定制曜石紫金双拼漆面、车载全息股权雷达与防偷拍隐私玻璃。后座还放着一份尚未拆封的《昭盛董事局紧急议案》！
                </p>
              </div>
              {carHornCount > 0 && (
                <div className="rounded-lg bg-amber-100 px-3 py-2 text-center font-black text-amber-900">
                  🎶 滴嘟——星穹和弦礼宾灯闪烁！（已测试 {carHornCount} 次，保安大叔敬了个礼🫡）
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  setCarHornCount((c) => c + 1);
                  koiRef.current?.burst(0.84, 0.78, '#fbbf24', { count: 20 });
                }}
                className="stardew-btn w-full rounded-xl py-2.5 text-xs font-black"
              >
                ✨ 轻触车标 · 触发星穹迎宾灯效
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- ZHAOSHENG: 📊 昭盛大厅股权公示屏 ---------- */}
      {landmark === 'zhaosheng' && activeModal === 'tower_lobby' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#0f172a] px-4 py-3 text-sky-200">
              <div className="text-sm font-black">📊 昭盛大厅 · 实时股权与商战线索</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-400/40 bg-slate-800 text-sky-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl bg-[#090d1f] p-3 font-mono text-[11px] text-emerald-300">
                <div>ZHAOSHENG 昭盛绒光  ▲ 今日领涨绒海金融港</div>
                <div className="mt-1 text-amber-300">STATUS: 年度股东盛典筹备中 · 敬请期待</div>
              </div>
              <div className="space-y-1.5 rounded-xl border border-amber-300 bg-[#fffbeb] p-3 text-[11px] font-bold">
                <div className="flex justify-between">
                  <span>🏢 集团总部</span>
                  <span className="font-black text-violet-800">绒海市金融港核心区</span>
                </div>
                <div className="flex justify-between">
                  <span>🐆 现任掌门</span>
                  <span className="font-black text-amber-800">沈建国（云豹董事长）</span>
                </div>
                <div className="flex justify-between">
                  <span>🔒 机密档案室</span>
                  <span className="font-black text-slate-700">仅限剧情副本内亲自探索</span>
                </div>
              </div>
              <p className="text-[11px] font-bold text-slate-700">
                💡 提示：前往广场右侧与黑豹少女「沈昭宁」对话，亲身走进《真假千金》11 幕商战迷局吧！
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  onChangeZone('zhaosheng_interior');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-400 bg-gradient-to-r from-indigo-900 via-violet-800 to-indigo-900 px-4 py-2.5 text-xs font-black text-amber-100 shadow-lg transition hover:brightness-110"
              >
                <span>🏢 步入昭盛集团·晶辉大堂内部</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- FORTRESS: 🐕 林越与爷爷 · 《末世重生》剧情副本档案 ---------- */}
      {landmark === 'fortress' && activeModal === 'story_npc' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-gradient-to-r from-[#78350f] via-[#92400e] to-[#365314] px-4 py-3 text-amber-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-300 bg-amber-950 text-2xl shadow-inner">
                  🐕
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-black text-amber-200">
                    <span>《末世重生 · 72小时坚果堡垒》</span>
                    <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-emerald-950">
                      {storySave.clearedBooks.includes('moshi') ? '🛡️ 已通关' : '✨ 11幕可玩'}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-amber-100/90">
                    🛡️ 11幕剧情演绎副本 · 死亡图鉴 {(storySave.discoveredDeaths.moshi ?? []).length}/{collectAllDeathsFromBook(MOSHI_STORY_BOOK).length} · 首通 +150 🍯
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/40 bg-black/30 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-xs text-[#3d2210]">
              <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 leading-relaxed font-bold text-amber-950">
                「林越：手机日历跳回了灾变降临前的整整 72 小时……趁现在天色还亮、街道尚且平静，我必须立刻赶回雾岭老宅陪伴爷爷！你愿意陪我一起度过这惊心动魄的三天倒计时吗？」
              </div>

              {/* Biological-Species-Consistent Family Cast Cards (Zero Spoilers!) */}
              <div>
                <div className="mb-1.5 text-[11px] font-black text-[#78350f]">
                  🎭 核心角色设定（严格血缘同族）
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border-2 border-amber-400 bg-white p-2.5">
                    <div className="text-sm font-black text-amber-950">🐕 林越（主角）</div>
                    <div className="text-[10px] font-black text-amber-700">热血柴犬 · 重返灾前72小时</div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-600">
                      带着前世残酷记忆醒来的柴犬青年，行动力拉满，一心只想护住相依为命的爷爷。
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-orange-300 bg-white p-2.5">
                    <div className="text-sm font-black text-orange-950">🐕 林爷爷（亲生祖父）</div>
                    <div className="text-[10px] font-black text-orange-700">白眉老柴犬 · 同为柴犬爷孙</div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-600">
                      退伍老工兵，守着雾岭三层老宅半辈子，手艺精湛、硬朗又疼爱孙子。
                    </p>
                  </div>
                </div>
              </div>

              {/* Non-Spoiler Survival Hook */}
              <div className="rounded-xl border border-emerald-400/70 bg-emerald-50 p-3">
                <div className="mb-1 text-[11px] font-black text-emerald-950">📦 副本序幕导览</div>
                <ul className="space-y-1 text-[11px] font-bold text-emerald-900">
                  <li>• 灾前 72 小时争分夺秒：从零规划物资筹备与老宅防线；</li>
                  <li>• 当丧尸灾变与危机接踵而至，每一次取舍都将改写爷孙俩的命运；</li>
                  <li>• 11 幕像素求生演出 + 14 种沙雕死法图鉴，通关赢 🛡️ 曙光钢铁盾 & +150 🍯！</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  setTheaterOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-600 via-orange-600 to-emerald-600 px-4 py-3 text-xs font-black text-white shadow-lg transition hover:brightness-110 active:scale-[0.99]"
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  {storySave.clearedBooks.includes('moshi')
                    ? '🛡️ 重温《末世重生》11幕剧场 · 收集全死亡图鉴'
                    : '🛡️ 开启《末世重生》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- FORTRESS: 📦 72小时物资囤积箱 ---------- */}
      {landmark === 'fortress' && activeModal === 'supply_crates' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#fef3c7] px-4 py-3">
              <div className="text-sm font-black text-[#78350f]">📦 72小时物资囤积箱</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400 bg-white text-amber-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <p className="leading-relaxed font-bold">
                院子里码得整整齐齐的军绿木箱、成排矿泉水、红十字急救箱和午餐肉罐头山——强迫症看了都极度舒适！
              </p>
              {checkinBanner && (
                <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-center">
                  <div className="font-bold text-amber-950">{checkinBanner.message}</div>
                  <div className="mt-1 text-[11px] font-black text-emerald-700">
                    {checkinBanner.rewarded
                      ? `🎉 每日清点物资完成！获得 +${checkinBanner.coinsEarned} 🍯 蜜罐币！`
                      : '✨ 今日清点奖励已领取，所有物资完好无损！'}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  handleDailyPlazaCheckin(
                    'story_fortress_checkin',
                    10,
                    FORTRESS_SUPPLY_REPORTS,
                    '#f59e0b'
                  )
                }
                className="stardew-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black"
              >
                <span>📋 帮林越每日清点物资（每日首签 +10 🍯）</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- FORTRESS: 🌱 屋顶太阳能菜园 ---------- */}
      {landmark === 'fortress' && activeModal === 'solar_garden' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#dcfce7] px-4 py-3">
              <div className="text-sm font-black text-[#14532d]">🌱 屋顶太阳能菜园监控终端</div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400 bg-white text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                <div>
                  <div className="text-[10px] font-bold text-emerald-700">光伏储能电量</div>
                  <div className="font-mono text-base font-black text-emerald-950">⚡ {solarPowerPct}%</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-emerald-700">温室恒温状态</div>
                  <div className="text-xs font-black text-emerald-950">{solarTempC}</div>
                </div>
              </div>
              <div className="rounded-xl border border-[#c89454]/60 bg-[#fff7e2] p-3 text-[11px] font-bold">
                🍅 在培作物：雾岭小番茄（即将挂果）、水培奶油白菜（鲜嫩可摘）、清香薄荷草。
              </div>
              {solarChecked && (
                <div className="rounded-lg bg-emerald-100 px-3 py-2 text-center font-black text-emerald-900">
                  ☀️ 已帮爷爷拂去光伏板上的灰尘与落叶，发电效率瞬间拉满！
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playHeal();
                  setSolarChecked(true);
                  vfxRef.current.spawnSparkBurst(232, 222, '#38bdf8', 14, '⚡ 光伏电控箱效率 100%！');
                  koiRef.current?.burst(0.45, 0.25, '#4ade80', { count: 22 });
                }}
                className="stardew-btn w-full rounded-xl py-2.5 text-xs font-black"
              >
                🧹 清理屋顶光伏板并给小番茄浇水
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- FORTRESS: 🚪 焊死钢铁大门 ---------- */}
      {landmark === 'fortress' && activeModal === 'gate_barricade' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#e2e8f0] px-4 py-3">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#0f172a]">
                <Shield className="h-4 w-4 text-slate-700" />
                <span>焊死钢铁大门 · 堡垒防御读数</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-400 bg-white text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-[#3d2210]">
              <div className="space-y-1.5 rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-amber-200">
                <div className="flex justify-between">
                  <span>主门防御评级</span>
                  <span className="font-black text-emerald-400">998 / 1000（SSS级）</span>
                </div>
                <div className="flex justify-between">
                  <span>焊接工艺</span>
                  <span className="text-sky-300">老柴爷爷双层工字钢满焊</span>
                </div>
                <div className="flex justify-between">
                  <span>防尸抗冲击</span>
                  <span className="text-amber-300">尸潮狂撞纹丝不动</span>
                </div>
              </div>
              {gateKnockCount > 0 && (
                <div className="rounded-lg bg-slate-100 px-3 py-2 text-center font-black text-slate-800">
                  🔨 咚！咚！纹丝不动！（已敲击测试 {gateKnockCount} 次，手稍微有点震麻哈哈）
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playJump();
                  setGateKnockCount((c) => c + 1);
                  koiRef.current?.burst(0.1, 0.7, '#facc15', { count: 16 });
                }}
                className="stardew-btn w-full rounded-xl py-2.5 text-xs font-black"
              >
                🔨 敲击测试双层焊死钢板
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========== FULLSCREEN STORY THEATER OVERLAY (ALL 3 PLAYABLE 11-ACT STORY DUNGEONS!) ========== */}
      {theaterOpen && (
        <div className="fixed inset-0 z-[70] bg-black">
          <StoryTheaterGame
            book={LANDMARK_STORY_BOOKS[landmark]}
            onExit={() => {
              setTheaterOpen(false);
              setStorySave(loadStoryTheaterSave());
              setCoins(getTownHoneyCoins());
            }}
            onOpenMap={() => {
              setTheaterOpen(false);
              onOpenMap();
            }}
          />
        </div>
      )}
    </div>
  );
}
