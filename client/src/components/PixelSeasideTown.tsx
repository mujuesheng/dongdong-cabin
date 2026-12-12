import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Gamepad2,
  Map as MapIcon,
  Menu,
  Moon,
  Music,
  Sparkles,
  Sun,
  Sunset,
  TrainFront,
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
  SEASIDE_CAFE_MAX_REWARDED_PER_DAY,
  SEASIDE_COLLISION,
  SEASIDE_DISHES,
  SEASIDE_FISH,
  SEASIDE_H,
  SEASIDE_HOTSPOTS,
  SEASIDE_TIDE_POOLS,
  SEASIDE_TREASURES,
  SEASIDE_W,
  SEASIDE_WISH_FORTUNES,
  getSeasideTodayKey,
  loadSeasideSave,
  recordBeachcombFind,
  recordCafeTreat,
  recordDailySeasideWish,
  recordSeasideFishCatch,
  renderScenicTrainWindow,
  renderSeasideTownScene,
  rollFishSizeCm,
  rollSeasideFish,
  rollSeasideTreasure,
  type SeasideDishDef,
  type SeasideFishDef,
  type SeasideHotspotDef,
  type SeasideSaveState,
  type SeasideTreasureDef,
} from '../lib/seasideScene';
import {
  TOWN_RARITY_META,
  addTownHoneyCoins,
  getTownHoneyCoins,
} from '../lib/townEconomy';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  drawInteractiveWorldCharacter,
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { K404LuxuryLoungeModal } from './K404LuxuryLoungeModal';
import {
  getEquippedTrainSkin,
  isRailwayUnlocked,
  setEquippedTrainSkin,
  type TrainSkinId,
} from '../lib/anomalyTrainData';
import { isLighthouseMysteryCleared } from '../lib/lighthouseStoryScript';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';

export interface PixelSeasideTownProps {
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  /** Play the scenic train window arrival cutscene ONLY when arriving by train (from station/train), NOT when stepping out of a local building! */
  playArrivalCutscene?: boolean;
  /** Immediate zone the player came from so we spawn right outside the matching door/pier/station. */
  spawnFromZone?: WorldZone;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenStudio: (tab: 'character' | 'pet') => void;
  onOpenJukebox?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenGuide?: () => void;
  onTakePhoto?: (dataUrl: string | null, locationLabel: string) => void;
  equippedTitleLabel?: string;
}

type ActivePanel = null | 'beachcomb' | 'fishing' | 'lighthouse' | 'cafe' | 'station_confirm';
type TrainCutsceneMode = null | 'arrival' | 'departure';
type FishingPhase = 'idle' | 'waiting' | 'bite' | 'caught' | 'missed';

const PET_SEASIDE_LINES = [
  '海风咸咸的，好舒服呀～',
  '潮池里有蓝纹小螃蟹在挥钳子！',
  '灯塔转呀转，像海上大星星✨',
  '海獭阿浪烤的扇贝好香呀！',
  '听说栈桥下面有传说小白鲸🐳',
  '呜呼～踩浪花啦！',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

/** Crisp zero-blur pixel boardwalk café chair beside Sea-Otter 阿浪's barrel table (x=548, y=264). */
function drawBoardwalkCafeChair(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const x = 548;
  const y = 264;
  // Subtle patio shadow
  ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
  ctx.fillRect(x - 7, y + 3, 14, 3);
  // Sturdy wooden legs
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x - 5, y, 2, 5);
  ctx.fillRect(x + 3, y, 2, 5);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x - 4, y + 2, 8, 1);
  // Cozy round driftwood seat + warm sea-salt latte cushion
  ctx.fillStyle = highlighted ? '#fef08a' : '#291508';
  ctx.fillRect(x - 7, y - 3, 14, 4);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x - 6, y - 2, 12, 2);
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(x - 5, y - 3, 10, 2);
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(x - 4, y - 3, 6, 1);
}

/** Crisp zero-blur coastal brass bell mounted on a timber post below the tidal lighthouse (cx=581, baseY=256). */
function drawCoastalBrassBell(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  ringing: boolean,
  highlighted: boolean
) {
  const cx = 581;
  const baseY = 256;
  const swing = ringing
    ? Math.sin(timeMs * 0.028) * 3.4
    : Math.sin(timeMs * 0.0022) * 0.5;
  // Subtle ground shadow
  ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
  ctx.fillRect(cx - 8, baseY - 1, 16, 3);
  // Timber bell arch posts & top crossbar
  ctx.fillStyle = '#291508';
  ctx.fillRect(cx - 8, baseY - 21, 3, 21);
  ctx.fillRect(cx + 5, baseY - 21, 3, 21);
  ctx.fillRect(cx - 10, baseY - 23, 20, 4);
  ctx.fillStyle = highlighted ? '#fef08a' : '#92400e';
  ctx.fillRect(cx - 7, baseY - 20, 1, 19);
  ctx.fillRect(cx + 6, baseY - 20, 1, 19);
  ctx.fillRect(cx - 9, baseY - 22, 18, 2);
  // Hanging gleaming brass bell
  const bx = Math.round(cx + swing);
  const by = baseY - 16;
  ctx.fillStyle = '#475569';
  ctx.fillRect(cx - 1, baseY - 20, 2, 4);
  if (ringing || highlighted) {
    // Layered translucent alpha glow (strictly zero shadowBlur!)
    for (let i = 3; i >= 1; i--) {
      ctx.fillStyle = `rgba(253, 224, 71, ${(ringing ? 0.14 : 0.08) * (4 - i)})`;
      ctx.beginPath();
      ctx.arc(bx, by + 4, 4 + i * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#451a03';
  ctx.fillRect(bx - 4, by, 8, 7);
  ctx.fillRect(bx - 5, by + 5, 10, 3);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(bx - 3, by + 1, 6, 5);
  ctx.fillRect(bx - 4, by + 5, 8, 2);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(bx - 2, by + 1, 2, 4);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bx - 1 + Math.round(swing * 0.4), by + 7, 2, 2);
  // Coastal pull lanyard
  ctx.fillStyle = '#e7c589';
  ctx.fillRect(cx + 3, by + 2, 1, 11);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(cx + 2, by + 12, 3, 2);
}

function playGentleRailRhythm() {
  if (typeof window === 'undefined') return;
  const vol = soundEngine.getSfxVolume();
  if (vol <= 0.01) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Soft vintage rail "da-dum, da-dum" wooden track rhythm + gentle chime
    const beats = [0.05, 0.22, 0.65, 0.82, 1.25, 1.42, 1.85, 2.02];
    for (const offset of beats) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(offset % 0.6 < 0.15 ? 112 : 88, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.032 * vol, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.095);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 2600);
  } catch {
    // Ignore autoplay-blocked audio context gracefully
  }
}

export function PixelSeasideTown({
  skyMode,
  character,
  pet,
  playArrivalCutscene = false,
  spawnFromZone,
  onCycleSky,
  onChangeZone,
  onOpenMap,
  onOpenArcade,
  onOpenStudio,
  onOpenJukebox,
  onOpenTrophyHall,
  onOpenGuide,
  onTakePhoto,
  equippedTitleLabel,
}: PixelSeasideTownProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Core world & UI state
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [seasideSave, setSeasideSave] = useState<SeasideSaveState>(() => loadSeasideSave());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [railwayUnlocked, setRailwayUnlocked] = useState<boolean>(() => isRailwayUnlocked());
  const [lighthouseCleared, setLighthouseCleared] = useState<boolean>(() => isLighthouseMysteryCleared());
  const [trainSkin, setTrainSkin] = useState<TrainSkinId>(() => getEquippedTrainSkin());
  const [k404LoungeOpen, setK404LoungeOpen] = useState(false);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);

  // Scenic train cutscene ONLY when arriving directly from station/train (never when exiting a seaside building!)
  const [trainCutscene, setTrainCutscene] = useState<TrainCutsceneMode>(() =>
    playArrivalCutscene ? 'arrival' : null
  );
  const [trainProgress, setTrainProgress] = useState(0);

  // Beachcombing state
  const [diggingPool, setDiggingPool] = useState<number | null>(null);
  const [lastTreasure, setLastTreasure] = useState<{
    item: SeasideTreasureDef;
    isNew: boolean;
    coinsEarned: number;
  } | null>(null);

  // Deep-sea Pier Fishing mini-game state
  const [fishPhase, setFishPhase] = useState<FishingPhase>('idle');
  const [fishTab, setFishTab] = useState<'play' | 'codex'>('play');
  const [hookedFish, setHookedFish] = useState<SeasideFishDef | null>(null);
  const [barCursor, setBarCursor] = useState(50);
  const [sweetZone, setSweetZone] = useState<{ start: number; width: number }>({ start: 38, width: 24 });
  const [lastCatch, setLastCatch] = useState<{
    fish: SeasideFishDef;
    sizeCm: number;
    isNew: boolean;
    isRecord: boolean;
  } | null>(null);

  // Café state
  const [selectedDish, setSelectedDish] = useState<{
    dish: SeasideDishDef;
    rewarded: boolean;
  } | null>(null);

  // Lighthouse starry wish state
  const [wishBanner, setWishBanner] = useState<{
    fortune: string;
    rewarded: boolean;
  } | null>(null);

  // Smart spawn point based on where the player came from (doorstep when exiting café/lighthouse, pier from coral island, station otherwise)
  const initialSpawn =
    spawnFromZone === 'seaside_cafe'
      ? { x: 526, y: 268, facing: 'left' as const }
      : spawnFromZone === 'lighthouse_interior' || spawnFromZone === 'lighthouse_mystery'
        ? { x: 570, y: 274, facing: 'left' as const }
        : spawnFromZone === 'coral_island'
          ? { x: 408, y: 266, facing: 'right' as const }
          : { x: 102, y: 282, facing: 'right' as const };

  // Mutable animation refs for 60fps canvas loop
  const avatarRef = useRef({
    x: initialSpawn.x,
    y: initialSpawn.y,
    facing: initialSpawn.facing as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: Math.max(36, initialSpawn.x - 24),
    y: initialSpawn.y + 6,
    facing: initialSpawn.facing as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<SeasideHotspotDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const pendingPanelTimerRef = useRef<number | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const diggingPoolRef = useRef<number | null>(null);
  const activePanelRef = useRef<ActivePanel>(null);
  const k404LoungeOpenRef = useRef<boolean>(false);
  const trainCutsceneRef = useRef<TrainCutsceneMode>(playArrivalCutscene ? 'arrival' : null);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const seasonRef = useRef<TownSeason>(season);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const lighthouseClearedRef = useRef<boolean>(lighthouseCleared);

  hoveredIdRef.current = hoveredId;
  diggingPoolRef.current = diggingPool;
  activePanelRef.current = activePanel;
  k404LoungeOpenRef.current = k404LoungeOpen;
  trainCutsceneRef.current = trainCutscene;
  skyModeRef.current = skyMode;
  seasonRef.current = season;
  characterRef.current = character;
  petConfigRef.current = pet;
  lighthouseClearedRef.current = lighthouseCleared;

  // Refs for fishing RAF loop
  const barCursorRef = useRef(50);
  const barDirRef = useRef(1);
  const biteTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const clearPendingPanelTimer = useCallback(() => {
    if (pendingPanelTimerRef.current !== null) {
      window.clearTimeout(pendingPanelTimerRef.current);
      pendingPanelTimerRef.current = null;
    }
  }, []);

  const clearPlayerAction = useCallback(() => {
    clearPendingPanelTimer();
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    if (!isPositionWalkable(av.x, av.y, SEASIDE_COLLISION)) {
      const saved = preActionSafePosRef.current;
      if (saved && isPositionWalkable(saved.x, saved.y, SEASIDE_COLLISION)) {
        av.x = saved.x;
        av.y = saved.y;
      } else {
        const safe = findNearestWalkable(av.x, av.y, SEASIDE_COLLISION, 120);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        }
      }
    }
    preActionSafePosRef.current = null;
  }, [clearPendingPanelTimer]);

  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, SEASIDE_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, SEASIDE_COLLISION, 120);
      if (safe) preActionSafePosRef.current = safe;
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Refresh lighthouse purification status on mount & whenever returning from lighthouse_mystery
  useEffect(() => {
    setLighthouseCleared(isLighthouseMysteryCleared());
  }, [spawnFromZone]);

  // Subscribe to BGM, season & coin sync
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setRailwayUnlocked(isRailwayUnlocked());
      setTrainSkin(getEquippedTrainSkin());
      setLighthouseCleared(isLighthouseMysteryCleared());
    };
    const onSeasonChanged = () => setSeason(loadTownSeason());
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('focus', onCoinsChanged);
    const interval = window.setInterval(onCoinsChanged, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('focus', onCoinsChanged);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (biteTimerRef.current !== null) window.clearTimeout(biteTimerRef.current);
      if (pendingPanelTimerRef.current !== null) window.clearTimeout(pendingPanelTimerRef.current);
    };
  }, []);

  // Center horizontal panoramic viewport on mobile mount
  useEffect(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.25);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Scenic Express Train Window Cutscene loop (2.4s arrival / 2.0s departure)
  useEffect(() => {
    if (!trainCutscene) return;
    const toSeaside = trainCutscene === 'arrival';
    const durationMs = toSeaside ? 2400 : 2000;
    playGentleRailRhythm();
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      setTrainProgress(p);
      const canvas = trainCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          renderScenicTrainWindow(ctx, p, toSeaside, skyModeRef.current);
        }
      }
      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        if (toSeaside) {
          soundEngine.playDoorOpen();
          setTrainCutscene(null);
          showToast('🌊 欢迎抵达「潮汐灯塔海滨镇」！去赶海、垂钓或拜访海獭阿浪吧～');
        } else {
          soundEngine.playDoorOpen();
          setTrainCutscene(null);
          onChangeZone('station');
        }
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [trainCutscene, onChangeZone, showToast]);

  // Dig a tide pool (usable both inside beachcomb modal and from scene)
  const triggerPoolDig = useCallback(
    (poolIndex: number) => {
      if (diggingPoolRef.current !== null) return;
      soundEngine.playJump();
      setDiggingPool(poolIndex);
      const pool = SEASIDE_TIDE_POOLS[poolIndex] ?? SEASIDE_TIDE_POOLS[1];
      vfxRef.current.spawnTideSplash(pool.cx, pool.cy, '🦀 浪花溅起！小珊瑚蟹蹦出来啦！');
      window.setTimeout(() => {
        const found = rollSeasideTreasure();
        const { save, isNew } = recordBeachcombFind(found.id);
        setSeasideSave(save);
        const nextCoins = addTownHoneyCoins(found.coins);
        setCoins(nextCoins);
        setLastTreasure({ item: found, isNew, coinsEarned: found.coins });
        setDiggingPool(null);

        soundEngine.playSecretUnlock();
        const normX = poolIndex === 0 ? 0.34 : poolIndex === 1 ? 0.5 : 0.66;
        koiRef.current?.splash(normX, 0.56, '#38bdf8', 20);
        koiRef.current?.burst(normX, 0.52, found.accent, { count: 24, withPaw: isNew });
        if (found.rarity === 'epic' || found.rarity === 'legendary') {
          koiRef.current?.victoryShower(0.5, 0.32, 34);
        }
      }, 420);
    },
    []
  );

  // Execute hotspot interaction with authentic physical character actions & VFX
  const activateHotspot = useCallback(
    (spot: SeasideHotspotDef) => {
      setMoreMenuOpen(false);
      setEmoteBarOpen(false);
      clearPendingPanelTimer();
      const now = performance.now();

      if (spot.action === 'station') {
        soundEngine.playClick();
        setRailwayUnlocked(isRailwayUnlocked());
        setTrainSkin(getEquippedTrainSkin());
        setActivePanel('station_confirm');
      } else if (spot.action === 'beachcomb') {
        // 潮汐赶海滩: Physically crouch & splash in crystalline tide pool + jumping coral crab!
        const poolIdx = typeof spot.poolIndex === 'number' ? spot.poolIndex : 1;
        const pool = SEASIDE_TIDE_POOLS[poolIdx] ?? SEASIDE_TIDE_POOLS[1];
        startPlayerAction({
          kind: 'splash_tide',
          x: spot.walkX,
          y: spot.walkY,
          facing: pool.cx >= spot.walkX ? 'right' : 'left',
          startedAt: now,
          durationMs: 950,
          label: '💦 潮汐赶海滩踏浪寻宝中',
          propId: 'tide_cove',
        });
        triggerPoolDig(poolIdx);
        pendingPanelTimerRef.current = window.setTimeout(() => {
          pendingPanelTimerRef.current = null;
          setActivePanel('beachcomb');
        }, 700);
      } else if (spot.action === 'fishing') {
        // 栈桥深海钓台: Sit on wooden pier edge dangling legs above ocean waves!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: 416,
          y: 250,
          facing: 'left',
          startedAt: now,
          label: '🪑 栈桥垂足听海浪',
          secondaryLabel: '🪨 打水漂',
          propId: 'fishing_pier',
        });
        vfxRef.current.spawnFeedbackPill(416, 214, '🌊 栈桥吹海风，听浪花拍岸～', '#7dd3fc');
      } else if (spot.action === 'lighthouse') {
        // 星穹古灯塔: Physically ring the coastal brass bell + golden soundwaves + beacon sparkle burst!
        soundEngine.playSecretUnlock();
        startPlayerAction({
          kind: 'bell_ring',
          x: 582,
          y: 272,
          facing: 'right',
          startedAt: now,
          durationMs: 900,
          label: '🔔 敲响星穹灯塔海滨铜钟',
          propId: 'lighthouse',
        });
        vfxRef.current.spawnBellWave(581, 244, '🔔 叮当——星穹铜钟响彻海湾！');
        vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 14);
        pendingPanelTimerRef.current = window.setTimeout(() => {
          pendingPanelTimerRef.current = null;
          setActivePanel('lighthouse');
        }, 760);
      } else if (spot.action === 'cafe') {
        // 海獭阿浪咖啡馆露天座: Sit on boardwalk café chair sipping sea-salt caramel latte!
        soundEngine.playHeal();
        startPlayerAction({
          kind: 'sip_tea',
          x: 548,
          y: 266,
          facing: 'right',
          startedAt: now,
          cupColor: '#fed7aa',
          label: '☕ 吹海风喝海盐拿铁中',
          secondaryLabel: '🍰 点单对话',
          propId: 'otter_cafe',
        });
        vfxRef.current.spawnFeedbackPill(548, 224, '☕ 海盐焦糖拿铁配海风，超治愈～', '#fed7aa');
      }
    },
    [clearPendingPanelTimer, startPlayerAction, triggerPoolDig]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    const now = performance.now();
    if (act.propId === 'otter_cafe') {
      soundEngine.playClick();
      setActivePanel('cafe');
    } else if (act.propId === 'fishing_pier') {
      soundEngine.playJump();
      startPlayerAction({
        kind: 'skip_stone',
        x: 416,
        y: 250,
        facing: 'left',
        startedAt: now,
        durationMs: 950,
        label: '🪨 栈桥打水漂中！',
        propId: 'fishing_pier_skip',
      });
      vfxRef.current.spawnSkipStone(406, 218, -1);
    }
  }, [startPlayerAction]);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const handleHotspotClick = (spot: SeasideHotspotDef, immediate = false) => {
    if (trainCutscene) return;
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, SEASIDE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    soundEngine.playClick();
  };

  // Keyboard movement + E/Enter interact + Escape stand-up/close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (k404LoungeOpenRef.current) {
          setK404LoungeOpen(false);
        } else if (trainCutsceneRef.current === 'arrival') {
          setTrainCutscene(null);
        } else if (activePanelRef.current) {
          setActivePanel(null);
        } else if (playerActionRef.current) {
          soundEngine.playClick();
          clearPlayerActionRef.current();
        } else {
          setMoreMenuOpen(false);
          setEmoteBarOpen(false);
        }
        return;
      }

      if (activePanelRef.current || k404LoungeOpenRef.current || trainCutsceneRef.current) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
      } else if (k === 'e' || k === 'enter') {
        const av = avatarRef.current;
        let closest: SeasideHotspotDef | null = null;
        let best = 66;
        for (const sp of SEASIDE_HOTSPOTS) {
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

  // Main 60fps Seaside Town canvas loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (splash_tide, skip_stone, bell_ring)
      const curAction = playerActionRef.current;
      if (curAction?.durationMs !== undefined && now - curAction.startedAt >= curAction.durationMs) {
        if (curAction.propId === 'fishing_pier_skip') {
          const backToPierSit: WorldPlayerActionState = {
            kind: 'sit',
            x: 416,
            y: 250,
            facing: 'left',
            startedAt: now,
            label: '🪑 栈桥垂足听海浪',
            secondaryLabel: '🪨 打水漂',
            propId: 'fishing_pier',
          };
          playerActionRef.current = backToPierSit;
          setPlayerAction(backToPierSit);
        } else {
          playerActionRef.current = null;
          setPlayerAction(null);
        }
      }
      const activeAction = playerActionRef.current;

      // Update player movement when no modal/cutscene/action locks pose
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (!activePanelRef.current && !k404LoungeOpenRef.current && !trainCutsceneRef.current) {
        let vx = 0;
        let vy = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const speed = 116 * dt;
          const moved = moveWithCollision(av.x, av.y, (vx / len) * speed, (vy / len) * speed, SEASIDE_COLLISION);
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
            const speed = Math.min(dist, 128 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              SEASIDE_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, SEASIDE_COLLISION, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
                if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
                  const spot = pendingHotspotRef.current;
                  pendingHotspotRef.current = null;
                  if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 95) {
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
        const pStep = Math.min(pdist, 92 * dt);
        const nx = pt.x + (pdx / pdist) * pStep;
        const ny = pt.y + (pdy / pdist) * pStep;
        pt.x = Math.max(18, Math.min(SEASIDE_W - 18, nx));
        pt.y = Math.max(232, Math.min(SEASIDE_H - 12, ny));
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = 'walking';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Periodic proximity check for tag highlight
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of SEASIDE_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      // Expire temporary player emote & pet speech bubble
      if (activeEmoteRef.current && now >= activeEmoteRef.current.expiresAt) {
        activeEmoteRef.current = null;
      }
      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      // Render 2x native 1280x720 koi-density seaside scene + Y-sorted interactive props, character & VFX
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          renderSeasideTownScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            season: seasonRef.current,
            // Hide default standing player & pet inside renderSeasideTownScene so we Y-sort
            // drawInteractiveWorldCharacter, companion pet & boardwalk café/bell props seamlessly!
            playerX: -200,
            playerY: -200,
            playerFacing: av.facing,
            playerMoving: av.moving,
            character: characterRef.current,
            petX: -200,
            petY: -200,
            petFacing: pt.facing,
            petState: pt.state,
            pet: petConfigRef.current,
            petBubbleText: null,
            activeEmote: null,
            hoveredId: hoveredIdRef.current,
            diggingPoolIndex: diggingPoolRef.current,
            lighthouseCleared: lighthouseClearedRef.current,
          });

          ctx.save();
          ctx.imageSmoothingEnabled = false;
          const playerSortY = activeAction ? activeAction.y : av.y;
          const overlayDrawables: Array<{ y: number; draw: () => void }> = [
            {
              y: 256,
              draw: () =>
                drawCoastalBrassBell(
                  ctx,
                  now,
                  activeAction?.propId === 'lighthouse',
                  hoveredIdRef.current === 'lighthouse'
                ),
            },
            {
              y: 264,
              draw: () =>
                drawBoardwalkCafeChair(
                  ctx,
                  hoveredIdRef.current === 'cafe' || activeAction?.propId === 'otter_cafe'
                ),
            },
            {
              y: pt.y,
              draw: () => {
                drawWorldPet(ctx, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
                if (bubbleText) {
                  drawPetSpeechBubble(ctx, pt.x, pt.y - 26, bubbleText, now);
                }
              },
            },
            {
              y: playerSortY,
              draw: () => {
                drawInteractiveWorldCharacter(
                  ctx,
                  av.x,
                  av.y,
                  characterRef.current,
                  av.facing,
                  av.moving,
                  now,
                  activeAction
                );
                if (activeEmoteRef.current) {
                  const ex = activeAction ? activeAction.x : av.x;
                  const ey = activeAction ? activeAction.y : av.y;
                  drawPlayerEmote(ctx, ex, ey - 46, activeEmoteRef.current, now);
                }
              },
            },
          ];
          overlayDrawables.sort((a, b) => a.y - b.y);
          for (const item of overlayDrawables) {
            item.draw();
          }
          vfxRef.current.render(ctx, now / 1000);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Deep-Sea Pier Fishing Timing-Bar Loop
  useEffect(() => {
    if (activePanel !== 'fishing' || fishPhase !== 'bite' || !hookedFish) return;
    let rafId = 0;
    let last = performance.now();
    // Speed scales gently with fish difficulty (fair & fun on mobile + desktop)
    const speedPerSec = 54 + hookedFish.difficulty * 15;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = barCursorRef.current + barDirRef.current * speedPerSec * dt;
      if (next >= 98) {
        next = 98;
        barDirRef.current = -1;
      } else if (next <= 2) {
        next = 2;
        barDirRef.current = 1;
      }
      barCursorRef.current = next;
      setBarCursor(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activePanel, fishPhase, hookedFish]);

  const handleCastFishingLine = useCallback(() => {
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    soundEngine.playJump();
    setLastCatch(null);
    setFishPhase('waiting');
    const fish = rollSeasideFish();
    setHookedFish(fish);
    const delay = 650 + Math.random() * 750;
    biteTimerRef.current = window.setTimeout(() => {
      const width = Math.max(16, 36 - fish.difficulty * 3.8);
      const start = 14 + Math.random() * (72 - width);
      setSweetZone({ start, width });
      barCursorRef.current = Math.random() > 0.5 ? 6 : 94;
      barDirRef.current = barCursorRef.current < 50 ? 1 : -1;
      setBarCursor(barCursorRef.current);
      setFishPhase('bite');
      soundEngine.playClick();
      biteTimerRef.current = null;
    }, delay);
  }, []);

  const handleReelIn = useCallback(() => {
    if (fishPhase !== 'bite' || !hookedFish) return;
    const pos = barCursorRef.current;
    const hit = pos >= sweetZone.start - 2.5 && pos <= sweetZone.start + sweetZone.width + 2.5;
    if (hit) {
      const sizeCm = rollFishSizeCm(hookedFish);
      const { save, isNew, isRecord } = recordSeasideFishCatch(hookedFish.id, sizeCm);
      setSeasideSave(save);
      const nextCoins = addTownHoneyCoins(hookedFish.coins);
      setCoins(nextCoins);
      setLastCatch({ fish: hookedFish, sizeCm, isNew, isRecord });
      setFishPhase('caught');
      soundEngine.playSecretUnlock();
      koiRef.current?.splash(0.5, 0.55, '#38bdf8', 24);
      koiRef.current?.burst(0.5, 0.45, hookedFish.bodyColor, { count: 26, withPaw: isNew });
      if (hookedFish.rarity !== 'common') {
        koiRef.current?.victoryShower(0.5, 0.3, 36);
      }
    } else {
      soundEngine.playHurt();
      setFishPhase('missed');
    }
  }, [fishPhase, hookedFish, sweetZone]);

  // Allow Space/Enter to cast or reel inside fishing modal
  useEffect(() => {
    if (activePanel !== 'fishing' || fishTab !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (fishPhase === 'bite') {
          handleReelIn();
        } else if (fishPhase === 'idle' || fishPhase === 'caught' || fishPhase === 'missed') {
          handleCastFishingLine();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePanel, fishTab, fishPhase, handleCastFishingLine, handleReelIn]);

  // Handle clicking walkable ground or pet on SVG
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (trainCutscene || activePanel) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SEASIDE_W;
    const y = ((e.clientY - rect.top) / rect.height) * SEASIDE_H;

    // Check pet patting click
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_SEASIDE_LINES[Math.floor(Math.random() * PET_SEASIDE_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '💕 摸摸头～');
      koiRef.current?.burst(x / SEASIDE_W, y / SEASIDE_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    // Auto stand-up on empty-floor click!
    clearPlayerAction();
    // Compute obstacle-avoiding A* path to clicked point or nearest walkable shore/pier spot
    const tx = Math.max(22, Math.min(SEASIDE_W - 22, x));
    const ty = Math.max(232, Math.min(SEASIDE_H - 14, y));
    pendingHotspotRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, SEASIDE_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  // Lighthouse daily starry wish
  const handleMakeSeasideWish = () => {
    const fortune =
      SEASIDE_WISH_FORTUNES[Math.floor(Math.random() * SEASIDE_WISH_FORTUNES.length)];
    const { save, rewarded } = recordDailySeasideWish(fortune);
    setSeasideSave(save);
    vfxRef.current.spawnBellWave(581, 244, '✨ 星愿随灯塔光束起航！');
    vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 16);
    if (rewarded) {
      const nextCoins = addTownHoneyCoins(15);
      setCoins(nextCoins);
      soundEngine.playSecretUnlock();
      koiRef.current?.victoryShower(0.5, 0.28, 38);
    } else {
      soundEngine.playHeal();
      koiRef.current?.burst(0.5, 0.35, '#fef08a', { count: 22 });
    }
    setWishBanner({ fortune, rewarded });
  };

  // Sea-Otter Chef 阿浪 café dish tasting
  const handleTasteDish = (dish: SeasideDishDef) => {
    const { save, rewarded } = recordCafeTreat(dish.id);
    setSeasideSave(save);
    if (rewarded) {
      const nextCoins = addTownHoneyCoins(10);
      setCoins(nextCoins);
      soundEngine.playSecretUnlock();
      koiRef.current?.burst(0.5, 0.45, dish.accent, { count: 24, withPaw: true });
    } else {
      soundEngine.playHeal();
      koiRef.current?.burst(0.5, 0.45, dish.accent, { count: 14 });
    }
    setSelectedDish({ dish, rewarded });
  };

  // Take photo snapshot
  const handleSnapshot = () => {
    if (!onTakePhoto) return;
    soundEngine.playClick();
    const dataUrl = canvasRef.current?.toDataURL('image/png') ?? null;
    onTakePhoto(dataUrl, '🌊 潮汐灯塔海滨镇');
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

  const handleToggleTrainSkin = useCallback(() => {
    if (!isRailwayUnlocked()) return;
    const nextSkin: TrainSkinId = trainSkin === 'k404_express' ? 'normal' : 'k404_express';
    const updated = setEquippedTrainSkin(nextSkin);
    setTrainSkin(updated.equippedTrainSkin);
    if (updated.equippedTrainSkin === 'k404_express') {
      soundEngine.playSecretUnlock();
      koiRef.current?.burst(0.22, 0.52, '#c084fc', { count: 26, withPaw: true });
      koiRef.current?.burst(0.22, 0.52, '#fef08a', { count: 18 });
      showToast('⚡ 已换装【K404 星穹幻影专列】涂装！观景车窗与站台专列已同步升级✨');
    } else {
      soundEngine.playClick();
      koiRef.current?.burst(0.22, 0.52, '#38bdf8', { count: 18 });
      showToast('🚂 已切换回经典【普通观海列车】蓝白涂装！');
    }
  }, [trainSkin, showToast]);

  const handleReturnToStation = (scenic = true) => {
    setActivePanel(null);
    setMoreMenuOpen(false);
    if (scenic) {
      soundEngine.playClick();
      setTrainProgress(0);
      setTrainCutscene('departure');
    } else {
      soundEngine.playDoorOpen();
      onChangeZone('station');
    }
  };

  const todayKey = getSeasideTodayKey();
  const wishedToday = seasideSave.lastWishDate === todayKey;
  const cafeRewardsLeft = Math.max(
    0,
    SEASIDE_CAFE_MAX_REWARDED_PER_DAY -
      (seasideSave.cafeTreatDate === todayKey ? seasideSave.cafeTreatCountToday : 0)
  );
  const discoveredTreasureCount = Object.keys(seasideSave.treasures).length;
  const caughtFishSpeciesCount = Object.keys(seasideSave.caughtFish).length;
  const seasonMeta = getTownSeasonMeta(season);
  const musicOn = !bgmStatus.muted && bgmStatus.playing;

  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '落日' : '星夜';

  // Determine which floating SVG tags to show (Arcade-Hall compact style)
  const visibleTags = SEASIDE_HOTSPOTS.filter(
    (sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id
  );

  return (
    <div className="game-no-select relative h-full w-full overflow-hidden bg-[#0c1d30]">
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES!) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-sky-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="coastal_water"
            width={SEASIDE_W * 2}
            height={SEASIDE_H * 2}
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
              x="276"
              y="18"
              width="172"
              height="128"
              fill="transparent"
              className="cursor-pointer"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
            />

            {/* Walkable ground + pet pat click target */}
            <rect
              x="0"
              y="224"
              width="640"
              height="136"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 7 Interactive Seaside Hotspot Hitboxes */}
            {SEASIDE_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'lighthouse'
                  ? lighthouseCleared
                    ? '✨ 星光灯塔（已净化）'
                    : '🗼 雾海灯塔（迷雾异象）'
                  : `${sp.emoji} ${sp.label}`;
              return (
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
                >
                  <title>{tooltipText}</title>
                </rect>
              );
            })}

            {/* Outdoor boardwalk café chair & barrel table quick-sit hitbox */}
            <rect
              x="538"
              y="246"
              width="36"
              height="30"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('cafe')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'cafe' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                const cafeSpot = SEASIDE_HOTSPOTS.find((s) => s.id === 'cafe');
                if (cafeSpot) handleHotspotClick(cafeSpot);
              }}
            />

            {/* Coastal lighthouse brass bell quick-ring hitbox */}
            <rect
              x="568"
              y="230"
              width="28"
              height="34"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('lighthouse')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'lighthouse' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                const lhSpot = SEASIDE_HOTSPOTS.find((s) => s.id === 'lighthouse');
                if (lhSpot) handleHotspotClick(lhSpot);
              }}
            />

            {/* Compact Arcade-Hall-Style Floating Tags */}
            {visibleTags.map((sp) => {
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const isLh = sp.id === 'lighthouse';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedEmoji = isLh ? (lighthouseCleared ? '✨' : '🗼') : sp.emoji;
              const resolvedLabel = isLh
                ? lighthouseCleared
                  ? '星光灯塔（已净化）'
                  : '雾海灯塔（迷雾异象）'
                : sp.label;
              const resolvedShortLabel = isLh
                ? lighthouseCleared
                  ? '星光灯塔（已净化）'
                  : '雾海灯塔（迷雾异象）'
                : sp.shortLabel;
              const resolvedSubLabel = isLh
                ? lighthouseCleared
                  ? '已净化 · 每日海风星愿 +15🍯'
                  : '1998 失落17分钟 · 每日星愿 +15🍯'
                : sp.subLabel;
              const resolvedAccent = isLh
                ? lighthouseCleared
                  ? '#fde047'
                  : '#5eead4'
                : sp.accent;
              const titleText = useDetail
                ? `${resolvedEmoji} ${resolvedLabel}`
                : isLh
                  ? `${resolvedEmoji} ${resolvedShortLabel}`
                  : `${resolvedEmoji}${resolvedShortLabel}`;
              const hintText = isNear ? '按 E / 点击互动' : resolvedSubLabel;

              const titleFs = useDetail ? 6.0 : isLh ? 5.1 : 5.4;
              const hintFs = 4.5;
              const boxW = Math.min(
                useDetail ? 116 : isLh ? 88 : 58,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(boxW / 2 + 5, Math.min(SEASIDE_W - boxW / 2 - 5, sp.tagX));
              const ty = Math.max(6, Math.min(SEASIDE_H - boxH - 6, sp.tagY));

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
                  <title>{`${resolvedEmoji} ${resolvedLabel}`}</title>
                  <rect
                    x={cx - boxW / 2 + 0.9}
                    y={ty + 1.1}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#081424"
                    opacity="0.55"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill={isLh && !lighthouseCleared ? '#0b1e28' : '#0e2238'}
                    fillOpacity={isFocused ? '0.95' : '0.86'}
                    stroke={isFocused ? resolvedAccent : isLh ? resolvedAccent : '#38bdf8'}
                    strokeWidth={isFocused ? '1.05' : '0.68'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? resolvedAccent : isLh ? resolvedAccent : '#38bdf8'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isLh && !lighthouseCleared ? '#ccfbf1' : '#fef9c3'}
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

            {/* Direct Enterable Doorways for Seaside Café Interior & Ancient Lighthouse Interior */}
            <g
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playDoorOpen();
                onChangeZone('seaside_cafe');
              }}
            >
              <rect x="526" y="222" width="24" height="36" rx="3" fill="transparent" />
              {showAllTags && (
                <>
                  <rect x="498" y="213" width="52" height="11" rx="3" fill="#451a03" fillOpacity="0.92" stroke="#f59e0b" strokeWidth="0.75" />
                  <text x="524" y="220.4" textAnchor="middle" fontSize="5.2" fontWeight="800" fill="#fef3c7" style={{ userSelect: 'none' }}>
                    ☕ 进小馆内
                  </text>
                </>
              )}
            </g>
            <g
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playDoorOpen();
                onChangeZone('lighthouse_interior');
              }}
            >
              <rect x="568" y="162" width="28" height="32" rx="3" fill="transparent" />
              {showAllTags && (
                <>
                  <rect
                    x="553"
                    y="151"
                    width="62"
                    height="11"
                    rx="3"
                    fill={lighthouseCleared ? '#1e1b4b' : '#0b222a'}
                    fillOpacity="0.92"
                    stroke={lighthouseCleared ? '#fde047' : '#5eead4'}
                    strokeWidth="0.75"
                  />
                  <text
                    x="584"
                    y="158.4"
                    textAnchor="middle"
                    fontSize="5.2"
                    fontWeight="800"
                    fill={lighthouseCleared ? '#fef08a' : '#ccfbf1'}
                    style={{ userSelect: 'none' }}
                  >
                    {lighthouseCleared ? '✨ 进星光灯塔' : '🗼 进雾海灯塔'}
                  </text>
                </>
              )}
            </g>
          </svg>
        </div>
      </div>

      {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
      <KoiParticleOverlay ref={koiRef} zIndexClass="z-40" />

      {/* ========== SCENIC COASTAL EXPRESS TRAIN WINDOW CUTSCENE ========== */}
      {trainCutscene && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#120906]">
          <div className="relative aspect-video w-[min(100vw,calc(100dvh*16/9))] overflow-hidden">
            <canvas
              ref={trainCanvasRef}
              width={SEASIDE_W * 2}
              height={SEASIDE_H * 2}
              className="pixel-art block h-full w-full"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center gap-1.5 px-2.5 sm:bottom-5 sm:gap-2 sm:px-4">
              <div className="stardew-wood pointer-events-auto flex max-w-full items-center gap-2 rounded-xl px-2.5 py-1.5 shadow-2xl sm:gap-3 sm:px-4 sm:py-2">
                <span className="shrink-0 text-sm sm:text-base">{trainSkin === 'k404_express' ? '⚡' : '🚂'}</span>
                <div className="min-w-0 text-[11px] leading-snug font-black text-[#3d2210] sm:text-xs md:text-sm">
                  {trainSkin === 'k404_express'
                    ? trainCutscene === 'arrival'
                      ? 'K404 星穹幻影专列巡航中 · 正在穿越星海极光驶向潮汐灯塔海滨镇…'
                      : 'K404 星穹幻影专列返程中 · 正在沿着星辉海岸线驶回森林车站…'
                    : trainCutscene === 'arrival'
                      ? '东东观海专列行驶中 · 正在穿越松林驶向潮汐灯塔海滨镇…'
                      : '东东观海专列返程中 · 正在沿着海岸线驶回森林车站…'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    if (trainCutscene === 'arrival') {
                      setTrainCutscene(null);
                    } else {
                      setTrainCutscene(null);
                      onChangeZone('station');
                    }
                  }}
                  className="stardew-btn shrink-0 rounded-lg px-2 py-1 text-[11px] font-black whitespace-nowrap sm:px-2.5 sm:text-xs"
                >
                  {trainCutscene === 'arrival' ? '跳过 ⏭️' : '立即返回 ⏭️'}
                </button>
              </div>
              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-black/50 sm:w-48">
                <div
                  className="h-full rounded-full bg-amber-300 transition-[width] duration-75"
                  style={{ width: `${Math.round(trainProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {playerAction && !trainCutscene && !activePanel && !k404LoungeOpen && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 items-center justify-center">
          <div className="stardew-wood pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-1.5 shadow-2xl">
            <span className="text-xs font-black whitespace-nowrap text-[#3d2210]">
              {playerAction.label}
            </span>
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
              >
                {playerAction.secondaryLabel}
              </button>
            )}
            {(playerAction.propId === 'fishing_pier' || playerAction.propId === 'fishing_pier_skip') && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFishTab('play');
                  setActivePanel('fishing');
                }}
                className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
              >
                🎣 深海垂钓
              </button>
            )}
            {playerAction.durationMs === undefined && (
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
      {toastMsg && !trainCutscene && !playerAction && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 w-[min(92vw,440px)] -translate-x-1/2">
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
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>地图</span>
            </button>

            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
              >
                <span>🕹️</span>
                <span>游艺厅</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleReturnToStation(true)}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <TrainFront className="h-3.5 w-3.5 shrink-0 text-sky-800" />
              <span>回车站</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMoreMenuOpen((v) => !v);
            }}
            aria-label="展开更多功能"
            className="stardew-btn inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            {moreMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>更多</span>
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between gap-1.5 px-0.5">
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-sky-300/60 bg-[#0d2238]/92 px-2.5 py-0.5 text-[11px] font-black text-amber-200 shadow-sm">
            <span className="truncate">🌊 海滨镇</span>
            <span className="shrink-0 opacity-40">|</span>
            <span className="shrink-0">🍯 {coins}</span>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
              className="stardew-btn inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap"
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
              className={`stardew-btn inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap ${
                showAllTags ? 'ring-2 ring-amber-600' : ''
              }`}
            >
              <Compass className="h-3 w-3" />
              <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========== DESKTOP COMPACT TOP-LEFT HUD (>= 768px — tuned for zero collision on 768x1024 & 844x390!) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:left-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span><span className="hidden lg:inline">世界</span>地图</span>
        </button>

        {onOpenArcade && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenArcade();
            }}
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-fuchsia-800" />
            <span>游艺厅</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleReturnToStation(true)}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
        >
          <TrainFront className="h-3.5 w-3.5 shrink-0 text-sky-800" />
          <span className="hidden lg:inline">回森林车站</span>
          <span className="lg:hidden">回车站</span>
        </button>

        <span
          title={`当前位置 · 称号：${equippedTitleLabel || '海滨旅人'}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-[#451a03]/10 px-2 py-1 text-xs font-black whitespace-nowrap text-[#3d2210] [@media(max-height:460px)]:py-0.5"
        >
          <span className="hidden lg:inline">🌊 潮汐灯塔镇</span>
          <span className="lg:hidden">🌊 海滨镇</span>
          <span className="opacity-35">|</span>
          <span className="text-amber-900">🍯 {coins}</span>
        </span>
      </div>

      {/* ========== DESKTOP COMPACT TOP-RIGHT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏海滨镇互动标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 ${
            showAllTags ? 'ring-2 ring-amber-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span className="hidden lg:inline">{showAllTags ? '隐藏标签' : '显示标签'}</span>
          <span className="lg:hidden">{showAllTags ? '隐标' : '标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title="切换晴昼 / 落日 / 星夜天色"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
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
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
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
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap lg:gap-1.5 lg:px-2.5 [@media(max-height:460px)]:h-7"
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
                <Sparkles className="h-4 w-4 text-sky-700" />
                <span>🌊 潮汐灯塔海滨镇 · 快捷工具</span>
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
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setActivePanel('beachcomb');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🦀</span>
                <span>赶海寻宝 ({discoveredTreasureCount}/12)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setFishTab('play');
                  setActivePanel('fishing');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🎣</span>
                <span>栈桥垂钓 ({caughtFishSpeciesCount}/10)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setActivePanel('lighthouse');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🗼</span>
                <span>灯塔星愿</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setActivePanel('cafe');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">☕</span>
                <span>海獭小馆</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  const next = cycleTownSeason();
                  setSeason(next);
                  showToast(`已切换海滨季节：${getTownSeasonMeta(next).emoji} ${getTownSeasonMeta(next).label}`);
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
                  <span>海滨留影</span>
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

              {onOpenTrophyHall && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenTrophyHall();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🏆</span>
                  <span>成就殿堂</span>
                </button>
              )}

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenGuide();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">📖</span>
                  <span>玩法指南</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MINI-PANEL 1: 🦀 赶海寻宝 & 12种海岸贝壳图鉴
         ======================================================================== */}
      {activePanel === 'beachcomb' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood game-no-select flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-lg">🦀</span>
                <div>
                  <div className="text-sm font-black text-[#3d2210]">潮汐赶海滩 · 贝壳寻宝图鉴</div>
                  <div className="text-[11px] font-bold text-[#7c4d24]">
                    已收集 {discoveredTreasureCount} / {SEASIDE_TREASURES.length} 种 · 累计赶海 {seasideSave.totalBeachcombs} 次 · 🍯 {coins}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
              {/* 3 Interactive Shimmering Tide Pools (1-col tappable cards on narrow phones, 3-col on >= sm) */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { idx: 0, title: '西侧寄居蟹潮池', emoji: '🦀', desc: '礁石微浪 · 沙蟹藏身' },
                  { idx: 1, title: '中央星砂珍珠池', emoji: '🐚', desc: '晶亮潮水 · 珠光闪烁' },
                  { idx: 2, title: '东侧珊瑚海玻璃池', emoji: '⭐', desc: '海草轻摇 · 漂流宝藏' },
                ].map((pool) => {
                  const isDigging = diggingPool === pool.idx;
                  return (
                    <button
                      key={pool.idx}
                      type="button"
                      disabled={diggingPool !== null}
                      onClick={() => triggerPoolDig(pool.idx)}
                      className={`rounded-xl border-2 p-2.5 text-left transition ${
                        isDigging
                          ? 'border-amber-400 bg-sky-900/90 text-amber-100'
                          : 'border-sky-700/40 bg-gradient-to-b from-sky-950/90 to-cyan-950/90 text-sky-100 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xl">{pool.emoji}</span>
                        <span className="shrink-0 rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap text-amber-200">
                          {isDigging ? '翻找中…' : '点击挖掘'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-black text-white">{pool.title}</div>
                      <div className="text-[10px] font-semibold text-cyan-200/80">{pool.desc}</div>
                    </button>
                  );
                })}
              </div>

              {/* Latest Treasure Showcase */}
              {lastTreasure && (
                <div className="rounded-xl border-2 border-amber-500/70 bg-[#fff8e6] p-3 shadow-inner">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400 bg-sky-950 text-2xl">
                      {lastTreasure.item.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-[#3d2210]">{lastTreasure.item.name}</span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: TOWN_RARITY_META[lastTreasure.item.rarity].bgColor,
                            color: TOWN_RARITY_META[lastTreasure.item.rarity].textColor,
                          }}
                        >
                          {TOWN_RARITY_META[lastTreasure.item.rarity].label}
                        </span>
                        {lastTreasure.isNew && (
                          <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                            NEW 新发现!
                          </span>
                        )}
                        <span className="ml-auto text-xs font-black text-amber-700">
                          +{lastTreasure.coinsEarned} 🍯
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#5c391a]">{lastTreasure.item.lore}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* 12-Item Shell & Treasure Collection Book */}
              <div>
                <div className="mb-1.5 text-xs font-black text-[#4a2b13]">
                  📖 海滨潮汐珍藏册 ({discoveredTreasureCount}/{SEASIDE_TREASURES.length})
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SEASIDE_TREASURES.map((item) => {
                    const count = seasideSave.treasures[item.id] ?? 0;
                    const owned = count > 0;
                    const meta = TOWN_RARITY_META[item.rarity];
                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-2 ${
                          owned
                            ? 'border-[#c89454] bg-[#fff9ec]'
                            : 'border-[#c89454]/40 bg-[#eed7ad]/55 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-base">{owned ? item.emoji : '❔'}</span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-black"
                            style={{ backgroundColor: meta.bgColor, color: meta.textColor }}
                          >
                            {meta.label} · {item.coins}🍯
                          </span>
                        </div>
                        <div className="mt-1 truncate text-xs font-black text-[#3d2210]">
                          {owned ? item.name : '未发现宝藏'}
                        </div>
                        <div className="line-clamp-2 text-[10px] font-medium text-[#6e4624]">
                          {owned ? item.lore : '去潮池中多翻找几次就会遇见它～'}
                        </div>
                        {owned && (
                          <div className="mt-1 text-[10px] font-black text-sky-800">已拾取 ×{count}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MINI-PANEL 2: 🎣 深海栈桥垂钓 (Interactive 1-Button Timing-Bar + Codex)
         ======================================================================== */}
      {activePanel === 'fishing' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood game-no-select flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#c89454] bg-[#f7e1b5] px-3 py-2.5 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-lg">🎣</span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[#3d2210]">深海灯塔栈桥 · 海钓挑战</div>
                  <div className="truncate text-[11px] font-bold text-[#7c4d24]">
                    图鉴 {caughtFishSpeciesCount}/{SEASIDE_FISH.length} · 渔获 {seasideSave.totalCatches} · 🍯 {coins}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setFishTab((t) => (t === 'play' ? 'codex' : 'play'));
                  }}
                  className="stardew-btn rounded-lg px-2 py-1 text-xs font-black whitespace-nowrap sm:px-2.5"
                >
                  {fishTab === 'play' ? (
                    <>
                      <span className="hidden sm:inline">📖 鱼类图鉴 ({caughtFishSpeciesCount}/10)</span>
                      <span className="sm:hidden">📖 图鉴 ({caughtFishSpeciesCount}/10)</span>
                    </>
                  ) : (
                    '🎣 返回垂钓'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActivePanel(null);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              {fishTab === 'play' ? (
                <div className="space-y-3">
                  {/* Ocean Pier Timing Arena */}
                  <div className="rounded-2xl border-2 border-sky-700/60 bg-gradient-to-b from-[#0b2a4a] via-[#0e426b] to-[#0a233d] p-4 text-center text-sky-100">
                    <div className="text-xs font-black text-cyan-200">
                      {fishPhase === 'idle' && '🌊 海面波光粼粼，抛下浮标等待深海大鱼吧！'}
                      {fishPhase === 'waiting' && '⏳ 浮标随浪轻晃……屏住呼吸等待咬钩信号！'}
                      {fishPhase === 'bite' && '❗ 鱼咬钩啦！趁浮标经过金色捕捞区立刻拉杆！（空格 / 点击）'}
                      {fishPhase === 'caught' && '🎉 漂亮拉杆！成功钓起深海渔获！'}
                      {fishPhase === 'missed' && '💦 差一点点！鱼儿摆摆尾巴溜回海浪里了，再来一竿！'}
                    </div>

                    {/* Visual Timing Bar */}
                    <div className="relative mx-auto mt-4 h-10 w-full max-w-md overflow-hidden rounded-xl border-2 border-sky-300/60 bg-[#07182b]">
                      {/* Wave tick marks */}
                      <div className="absolute inset-0 flex justify-between px-3 opacity-25">
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                          <div key={i} className="h-full w-px bg-sky-200" />
                        ))}
                      </div>

                      {/* Golden Sweet-Spot Catch Zone */}
                      {fishPhase === 'bite' && (
                        <div
                          className="absolute top-1 bottom-1 rounded-lg border-2 border-amber-300 bg-amber-400/35"
                          style={{
                            left: `${sweetZone.start}%`,
                            width: `${sweetZone.width}%`,
                          }}
                        />
                      )}

                      {/* Moving Bobber Indicator */}
                      {fishPhase === 'bite' && (
                        <div
                          className="absolute top-0.5 bottom-0.5 w-3 -translate-x-1/2 rounded-md border border-white bg-rose-500"
                          style={{ left: `${barCursor}%` }}
                        />
                      )}

                      {fishPhase === 'waiting' && (
                        <div className="flex h-full items-center justify-center gap-2 text-xs font-black text-cyan-200 animate-pulse">
                          <span>🔴</span>
                          <span>浮标感应中……</span>
                        </div>
                      )}
                      {fishPhase === 'idle' && (
                        <div className="flex h-full items-center justify-center text-xs font-bold text-sky-200/80">
                          点击下方「抛竿垂钓」开始深海海钓
                        </div>
                      )}
                      {fishPhase === 'caught' && lastCatch && (
                        <div className="flex h-full items-center justify-center gap-2 text-sm font-black text-amber-200">
                          <span>{lastCatch.fish.emoji}</span>
                          <span>
                            {lastCatch.fish.name} · {lastCatch.sizeCm} cm · +{lastCatch.fish.coins} 🍯
                          </span>
                        </div>
                      )}
                      {fishPhase === 'missed' && (
                        <div className="flex h-full items-center justify-center text-xs font-black text-rose-300">
                          鱼线松脱！瞄准金色区域再试一次
                        </div>
                      )}
                    </div>

                    {/* Primary Action Button */}
                    <div className="mt-4 flex justify-center">
                      {fishPhase === 'bite' ? (
                        <button
                          type="button"
                          onClick={handleReelIn}
                          className="rounded-xl border-2 border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 px-8 py-2.5 text-sm font-black text-[#2b1204] shadow-lg active:scale-95"
                        >
                          ⚡ 立刻拉杆收线！
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={fishPhase === 'waiting'}
                          onClick={handleCastFishingLine}
                          className="stardew-btn rounded-xl px-7 py-2.5 text-sm font-black disabled:opacity-55"
                        >
                          {fishPhase === 'waiting'
                            ? '🌊 等待鱼儿咬钩…'
                            : fishPhase === 'idle'
                              ? '🎣 抛竿垂钓'
                              : '🎣 再抛一竿'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Caught Fish Detail Card */}
                  {lastCatch && (
                    <div className="rounded-xl border-2 border-amber-500/70 bg-[#fff8e6] p-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-sky-400 bg-sky-950 text-2xl">
                          {lastCatch.fish.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-[#3d2210]">{lastCatch.fish.name}</span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{
                                backgroundColor: TOWN_RARITY_META[lastCatch.fish.rarity].bgColor,
                                color: TOWN_RARITY_META[lastCatch.fish.rarity].textColor,
                              }}
                            >
                              {TOWN_RARITY_META[lastCatch.fish.rarity].label}
                            </span>
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-black text-sky-900">
                              📏 {lastCatch.sizeCm} cm
                            </span>
                            {lastCatch.isNew && (
                              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                                NEW 图鉴解锁!
                              </span>
                            )}
                            {!lastCatch.isNew && lastCatch.isRecord && (
                              <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                                🏆 破纪录!
                              </span>
                            )}
                            <span className="ml-auto text-xs font-black text-amber-700">
                              +{lastCatch.fish.coins} 🍯
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-[#5c391a]">{lastCatch.fish.lore}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* 10-Species Deep-Sea Fish Encyclopedia */
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SEASIDE_FISH.map((fish) => {
                    const rec = seasideSave.caughtFish[fish.id];
                    const owned = Boolean(rec);
                    const meta = TOWN_RARITY_META[fish.rarity];
                    return (
                      <div
                        key={fish.id}
                        className={`rounded-xl border p-2.5 ${
                          owned
                            ? 'border-[#c89454] bg-[#fff9ec]'
                            : 'border-[#c89454]/40 bg-[#eed7ad]/55 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{owned ? fish.emoji : '❔'}</span>
                            <div>
                              <div className="text-xs font-black text-[#3d2210]">
                                {owned ? fish.name : '未知深海鱼种'}
                              </div>
                              <div className="text-[10px] font-bold text-[#7c4d24]">
                                难度 {'★'.repeat(fish.difficulty)} · {fish.coins} 🍯
                              </div>
                            </div>
                          </div>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-black"
                            style={{ backgroundColor: meta.bgColor, color: meta.textColor }}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] font-medium text-[#5c391a]">
                          {owned ? fish.lore : '在深海栈桥继续抛竿就有机会遇见它！'}
                        </p>
                        {rec && (
                          <div className="mt-1 flex items-center gap-3 text-[10px] font-black text-sky-800">
                            <span>已钓起 ×{rec.count}</span>
                            <span>最大纪录：{rec.bestCm} cm</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MINI-PANEL 3: 🗼 潮汐灯塔观星台 (Panoramic Sky Switch + Daily 海风星愿)
         ======================================================================== */}
      {activePanel === 'lighthouse' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood game-no-select flex max-h-[calc(100dvh-16px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-lg">{lighthouseCleared ? '✨' : '🗼'}</span>
                <div>
                  <div className="text-sm font-black text-[#3d2210]">
                    {lighthouseCleared ? '星光灯塔（已净化）· 顶层观景台' : '雾海灯塔（迷雾异象）· 顶层观景台'}
                  </div>
                  <div className="text-[11px] font-bold text-[#7c4d24]">
                    {lighthouseCleared
                      ? '温暖菲涅耳金光俯瞰晴朗海湾 · 每日星愿 +15 🍯'
                      : '迷雾笼罩的古老灯塔 · 每日星愿 +15 🍯'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
              {/* Atmospheric Panoramic Sky Deck Card */}
              <div
                className={`rounded-2xl border-2 p-4 text-center ${
                  skyMode === 'night'
                    ? 'border-indigo-400/70 bg-gradient-to-b from-[#08132e] via-[#132c59] to-[#19406e] text-sky-100'
                    : skyMode === 'sunset'
                      ? 'border-amber-300/80 bg-gradient-to-b from-[#4a2b69] via-[#c4566a] to-[#f4a259] text-amber-50'
                      : 'border-sky-300/80 bg-gradient-to-b from-[#1e78c8] via-[#4cb2e8] to-[#9de0fa] text-slate-900'
                }`}
              >
                <div className="text-2xl">
                  {skyMode === 'night' ? '🌌🗼✨' : skyMode === 'sunset' ? '🌇🗼🌊' : '☀️🗼🕊️'}
                </div>
                <div className="mt-1 text-sm font-black">
                  {skyMode === 'night'
                    ? '星夜灯塔时刻 · 银河倒映深海栈桥'
                    : skyMode === 'sunset'
                      ? '熔金落日时刻 · 晚霞点亮红白塔尖'
                      : '晴昼海风时刻 · 海鸥掠过蔚蓝海岸'}
                </div>
                <p className="mt-1 text-xs font-semibold opacity-90">
                  {skyMode === 'night'
                    ? '灯塔光束正缓缓扫过静谧潮汐海面，流星偶尔从北侧天际划过。'
                    : skyMode === 'sunset'
                      ? '橘金海面与温柔暖光交织，灯塔菲涅耳透镜刚刚点亮今晚的第一束光。'
                      : '海面闪烁细碎银光，从观景栏杆可以一眼望见东东观海车站与赶海潮池。'}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onCycleSky();
                    }}
                    className="stardew-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black"
                  >
                    {skyMode === 'day' ? (
                      <Sunset className="h-3.5 w-3.5 text-orange-700" />
                    ) : skyMode === 'sunset' ? (
                      <Moon className="h-3.5 w-3.5 text-indigo-800" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    <span>切换天色观赏光束（当前：{skyLabel}）</span>
                  </button>
                </div>
              </div>

              {/* Daily Sea-Breeze Starry Wish */}
              <div className="rounded-xl border-2 border-[#c89454] bg-[#fff8e6] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-[#3d2210]">✨ 每日海风星愿</div>
                    <div className="text-[11px] font-bold text-[#7c4d24]">
                      {wishedToday
                        ? '今日星愿奖励已领取（+15 🍯），仍可随时向海风许愿'
                        : '对着灯塔光束许下今日心愿，领取 +15 🍯 海滨星愿礼！'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleMakeSeasideWish}
                    className="stardew-btn shrink-0 rounded-xl px-3.5 py-2 text-xs font-black"
                  >
                    {wishedToday ? '🌠 再许一愿' : '✨ 许愿 +15🍯'}
                  </button>
                </div>

                {(wishBanner || seasideSave.lastWishFortune) && (
                  <div className="mt-2.5 rounded-xl border border-amber-400/70 bg-amber-50/90 p-2.5 text-xs font-bold text-[#4a2b13]">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-black text-amber-800">
                      <span>📜 灯塔海风签诗</span>
                      {wishBanner?.rewarded && <span>🎉 首次许愿 +15 🍯</span>}
                    </div>
                    <p className="leading-relaxed">
                      「{wishBanner?.fortune ?? seasideSave.lastWishFortune}」
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MINI-PANEL 4: ☕ 浪花海鲜小馆 (Furry Sea-Otter Chef 阿浪)
         ======================================================================== */}
      {activePanel === 'cafe' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood game-no-select flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xl">🦦</span>
                <div>
                  <div className="text-sm font-black text-[#3d2210]">浪花海鲜小馆 · 海獭店长阿浪</div>
                  <div className="text-[11px] font-bold text-[#7c4d24]">
                    今日迎客赠币剩余 {cafeRewardsLeft} / {SEASIDE_CAFE_MAX_REWARDED_PER_DAY} 次（每次 +10 🍯 · 之后仍可免费无限品尝！）
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
              {/* Sea-Otter Chef 阿浪 Speech Box */}
              <div className="rounded-xl border-2 border-sky-600/40 bg-[#eef8ff] p-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-sky-400 bg-sky-900 text-2xl">
                    🦦
                  </div>
                  <div className="text-xs font-bold leading-relaxed text-[#153652]">
                    <div className="mb-0.5 text-xs font-black text-sky-900">海獭大厨 · 阿浪</div>
                    {selectedDish ? (
                      <>
                        <p>{selectedDish.dish.otterQuote}</p>
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          {selectedDish.dish.emoji} {selectedDish.dish.name}：{selectedDish.dish.tasteNote}
                          {selectedDish.rewarded ? '（🎉 获得阿浪迎客赠礼 +10 🍯！）' : '（😋 美味满满，欢迎常来！）'}
                        </p>
                      </>
                    ) : (
                      <p>
                        “欢迎光临浪花海鲜小馆！吹完海风坐木桶桌歇歇脚吧～挑一道今天的海滨招牌料理尝尝，前两次品尝我还送你 10 枚闪亮蜜罐币哦！”
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 4 Coastal Café Dishes */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SEASIDE_DISHES.map((dish) => {
                  const tasted = seasideSave.tastedDishes[dish.id] ?? 0;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => handleTasteDish(dish)}
                      className="group flex flex-col justify-between rounded-xl border-2 border-[#c89454] bg-[#fff9ec] p-3 text-left transition hover:border-sky-500 hover:bg-white active:scale-[0.99]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/70 bg-amber-100/80 text-xl">
                              {dish.emoji}
                            </span>
                            <div>
                              <div className="text-xs font-black text-[#3d2210] group-hover:text-sky-800">
                                {dish.name}
                              </div>
                              <div className="text-[10px] font-bold text-[#8a5a2b]">{dish.tagline}</div>
                            </div>
                          </div>
                          <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-black text-sky-900">
                            {cafeRewardsLeft > 0 ? '品尝 +10🍯' : '免费品尝'}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] font-medium text-[#5c391a]">{dish.tasteNote}</p>
                      </div>
                      {tasted > 0 && (
                        <div className="mt-1.5 text-[10px] font-black text-amber-800">
                          已品尝 ×{tasted}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MINI-PANEL 5: 🚉 东东观海车站 · 返程专列确认 + K404 涂装 & 豪华观景车厢
         ======================================================================== */}
      {activePanel === 'station_confirm' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood game-no-select flex max-h-[calc(100dvh-16px)] w-full max-w-md flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🚉</span>
                <span>东东观海车站 · 专列时刻表</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {/* Current Train Skin Status Banner */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 ${
                  trainSkin === 'k404_express'
                    ? 'border-amber-400/80 bg-gradient-to-r from-[#1c1138] via-[#2b1754] to-[#190f30] text-amber-100'
                    : 'border-sky-600/40 bg-[#eef8ff] text-[#153652]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold opacity-80">当前停靠专列涂装</div>
                  <div className="truncate text-xs font-black">
                    {trainSkin === 'k404_express' ? '⚡ K404 星穹幻影专列' : '🚂 普通观海列车'}
                  </div>
                </div>
                {railwayUnlocked && (
                  <button
                    type="button"
                    onClick={handleToggleTrainSkin}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-black transition active:scale-95 ${
                      trainSkin === 'k404_express'
                        ? 'border-amber-300/70 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30'
                        : 'border-purple-500/60 bg-purple-900 text-amber-200 hover:bg-purple-800'
                    }`}
                  >
                    {trainSkin === 'k404_express' ? '🚂 切回普通' : '⚡ 换装 K404 星穹幻影'}
                  </button>
                )}
              </div>

              <p className="text-xs font-bold leading-relaxed text-[#4a2b13]">
                {trainSkin === 'k404_express'
                  ? '净化后的 K404 星穹幻影专列已在站台就绪！黑曜紫金装甲与极光观景车窗随时为你启程～'
                  : '蓝白观海特快专列已在站台就绪！随时可以乘车返回森林车站，也可以随时再坐专列回到「潮汐灯塔海滨镇」继续赶海与海钓～'}
              </p>

              {/* Unlocked VIP Interior Scene Entry */}
              {railwayUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    setK404LoungeOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-[#2e1659] via-[#4c1d95] to-[#31155e] px-3.5 py-2.5 text-xs font-black text-amber-200 shadow-lg transition hover:brightness-110 active:scale-[0.99]"
                >
                  <span>✨ 进入【K404 豪华观景车厢】</span>
                </button>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleReturnToStation(true)}
                  className="stardew-btn flex-1 rounded-xl px-3 py-2 text-xs font-black"
                >
                  {trainSkin === 'k404_express'
                    ? '⚡ 乘 K404 专列回森林车站'
                    : '🚂 乘观景专列回森林车站'}
                </button>
                <button
                  type="button"
                  onClick={() => handleReturnToStation(false)}
                  className="stardew-btn rounded-xl px-3 py-2 text-xs font-black"
                >
                  ⚡ 瞬时返回
                </button>
              </div>

              {/* Direct Federation Railway Transfers from Seaside Station */}
              <div className="rounded-xl border border-[#c89454]/60 bg-[#fff9eb] p-2.5">
                <div className="mb-1.5 text-[10px] font-black text-[#6b3f19]">
                  🚆 联运直达其他小镇站点（免费换乘）
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setActivePanel(null);
                      onChangeZone('aurora');
                    }}
                    className="rounded-lg border border-sky-400/70 bg-sky-50 px-2.5 py-1.5 text-left text-[11px] font-black text-sky-900 transition hover:bg-sky-100"
                  >
                    ❄️ 极光雪松镇
                    <div className="text-[9px] font-bold text-sky-700/80">北境雪国 · 暴风雪山庄</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setActivePanel(null);
                      onChangeZone('maple_town');
                    }}
                    className="rounded-lg border border-orange-400/70 bg-orange-50 px-2.5 py-1.5 text-left text-[11px] font-black text-orange-950 transition hover:bg-orange-100"
                  >
                    🍁 赤枫古镇
                    <div className="text-[9px] font-bold text-orange-800/80">丹枫红灯 · 百鬼夜行</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setActivePanel(null);
                      onChangeZone('coral_island');
                    }}
                    className="rounded-lg border border-teal-400/70 bg-teal-50 px-2.5 py-1.5 text-left text-[11px] font-black text-teal-950 transition hover:bg-teal-100"
                  >
                    🏝️ 珊瑚珍珠岛
                    <div className="text-[9px] font-bold text-teal-800/80">跨海联运 · 星潮幽灵船</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setActivePanel(null);
                      onChangeZone('train');
                    }}
                    className="rounded-lg border border-rose-400/70 bg-rose-50 px-2.5 py-1.5 text-left text-[11px] font-black text-rose-950 transition hover:bg-rose-100"
                  >
                    🚂 K404 午夜列车
                    <div className="text-[9px] font-bold text-rose-800/80">规则怪谈支线</div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          EXTRA INTERIOR SCENE: ✨ K404 星穹豪华观景车厢 (VIP Starlight Lounge)
         ======================================================================== */}
      <K404LuxuryLoungeModal
        open={k404LoungeOpen}
        character={character}
        pet={pet}
        currentZone="seaside"
        onClose={() => {
          setK404LoungeOpen(false);
          setCoins(getTownHoneyCoins());
        }}
        onTravelTo={(zone) => {
          setK404LoungeOpen(false);
          if (zone === 'station') {
            handleReturnToStation(true);
          }
        }}
      />
    </div>
  );
}
