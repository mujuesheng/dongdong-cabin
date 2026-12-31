import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import { EDITION } from '../lib/editionConfig';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import {
  createCompanionFollowMemory,
  stepCompanionPetFollow,
} from '../lib/companionFollow';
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
  tryAddTownHoneyCoins,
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
  getPlayerEmoteIconName,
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
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { disposeFoliageCache } from '../lib/pixelFoliageEngine';
import {
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
} from '../lib/pixelcoreLighting2D';
import { getActiveStoryCutscene } from '../lib/storyArcs/worldOverlayHelper';

const LANDMARK_STORY_BOOKS: Record<StoryLandmarkZone, StoryBookDef> = {
  school: GAOKAO_STORY_BOOK,
  zhaosheng: ZHENJIA_STORY_BOOK,
  fortress: MOSHI_STORY_BOOK,
};

function getLandmarkInitialSpawn(
  zone: StoryLandmarkZone,
  spawnFromZone?: WorldZone
): {
  x: number;
  y: number;
  petX: number;
  petY: number;
} {
  const col = STORY_LANDMARK_COLLISIONS[zone];
  let rawX: number;
  let rawY: number;
  let rawPetX: number;
  let rawPetY: number;

  if (zone === 'school' && spawnFromZone === 'school_interior') {
    rawX = 320;
    rawY = 288;
    rawPetX = 294;
    rawPetY = 292;
  } else if (zone === 'zhaosheng' && spawnFromZone === 'zhaosheng_interior') {
    rawX = 336;
    rawY = 290;
    rawPetX = 362;
    rawPetY = 294;
  } else if (zone === 'fortress' && spawnFromZone === 'fortress_interior') {
    rawX = 286;
    rawY = 288;
    rawPetX = 260;
    rawPetY = 292;
  } else if (zone === 'school') {
    // Nudge school spawn slightly right/up away from the bottom-left 「系统设置」 HUD button
    rawX = 186;
    rawY = 286;
    rawPetX = 158;
    rawPetY = 290;
  } else {
    const m = STORY_LANDMARK_META[zone];
    rawX = m.spawnX;
    rawY = m.spawnY;
    rawPetX = m.petSpawnX;
    rawPetY = m.petSpawnY;
  }

  const safeAv = isPositionWalkable(rawX, rawY, col)
    ? { x: rawX, y: rawY }
    : findNearestWalkable(rawX, rawY, col, 120) ?? { x: rawX, y: rawY };
  const safePet = isPositionWalkable(rawPetX, rawPetY, col)
    ? { x: rawPetX, y: rawPetY }
    : findNearestWalkable(rawPetX, rawPetY, col, 120) ??
      findNearestWalkable(safeAv.x, safeAv.y, col, 120) ?? { x: safeAv.x, y: safeAv.y };
  return { x: safeAv.x, y: safeAv.y, petX: safePet.x, petY: safePet.y };
}

const HUB_EXPLORE_KEY = 'dongdong_outer_explore_hub_v1';

const LANDMARK_EXPLORE_SPOTS: Readonly<
  Record<StoryLandmarkZone, ReadonlyArray<{ readonly id: string; readonly label: string }>>
> = {
  school: [
    { id: 'countdown_board', label: '高考倒计时牌' },
    { id: 'honor_roll', label: '学园光荣榜' },
    { id: 'campusBell', label: '学园黄铜钟亭' },
    { id: 'story_npc', label: '苏晴·剧情副本' },
    { id: 'campusBench', label: '校园樱花长椅' },
  ],
  zhaosheng: [
    { id: 'plazaBench', label: '大理石广场长椅' },
    { id: 'tower_lobby', label: '昭盛股权公示屏' },
    { id: 'fountain', label: '昭盛星晶喷泉' },
    { id: 'story_npc', label: '沈昭宁·剧情副本' },
    { id: 'luxury_car', label: '星穹总裁专车' },
  ],
  fortress: [
    { id: 'gate_barricade', label: '焊死钢铁大门' },
    { id: 'supply_crates', label: '72小时物资囤积箱' },
    { id: 'solar_garden', label: '屋顶太阳能菜园' },
    { id: 'story_npc', label: '林越与爷爷' },
    { id: 'fortressCampfire', label: '户外铁桶篝火' },
  ],
};

interface HubZoneExploreEntry {
  visited: string[];
  rewarded: boolean;
}

type HubExploreState = Record<StoryLandmarkZone, HubZoneExploreEntry>;

function createEmptyHubExploreState(): HubExploreState {
  return {
    school: { visited: [], rewarded: false },
    zhaosheng: { visited: [], rewarded: false },
    fortress: { visited: [], rewarded: false },
  };
}

function loadHubExploreState(): HubExploreState {
  const base = createEmptyHubExploreState();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(HUB_EXPLORE_KEY);
    if (!raw) return base;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return base;
    }
    const parsedRecord = parsed as Record<string, unknown>;
    for (const z of ['school', 'zhaosheng', 'fortress'] as const) {
      if (!Object.prototype.hasOwnProperty.call(parsedRecord, z)) continue;
      const allowed = new Set(LANDMARK_EXPLORE_SPOTS[z].map((s) => s.id));
      const entry = parsedRecord[z];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const entryObj = entry as Record<string, unknown>;
        const visited = Array.isArray(entryObj.visited)
          ? Array.from(
              new Set(entryObj.visited.filter((id): id is string => typeof id === 'string' && allowed.has(id)))
            )
          : [];
        const rewarded =
          Object.prototype.hasOwnProperty.call(entryObj, 'rewarded') && entryObj.rewarded === true;
        base[z] = { visited, rewarded };
      }
    }
    return base;
  } catch {
    return base;
  }
}

function saveHubExploreState(state: HubExploreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(HUB_EXPLORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // ignore storage quota / private mode
    return false;
  }
}

export type { StoryLandmarkZone };

export interface PixelStoryLandmarkHubProps {
  landmark: StoryLandmarkZone;
  /** Immediate zone the player came from so returning from interiors aligns at the matching doorstep. */
  spawnFromZone?: WorldZone;
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
  onOpenJukebox?: () => void;
  onTakePhoto?: TakePhoto;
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
  '「星穹好运降临：今日签下的每一份约定，都会变成翻倍的惊喜回报」',
];

const FORTRESS_SUPPLY_REPORTS = [
  '清点完成：午餐肉罐头 ×208、饮用纯净水 ×36箱、急救医疗包 ×12、柴犬特供牛肉干 ×15袋！',
  '清点完成：屋顶水培奶油白菜长势喜人，备用柴油满箱，净水滤芯与电池储备可撑过整整三年！',
  '清点完成：爷爷刚补焊完三根防盗工字钢，壁炉松木干柴堆得像小山一样高！',
  '清点完成：发现一箱林越偷偷藏起来的黄桃罐头与蜂蜜小饼干，全员士气 +50%！',
];

function stripLandmarkUiEmoji(text: string): string {
  return text
    .replace(/\u{1F36F}/gu, '蜜罐币')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getLandmarkHotspotIcon(id: string, landmark: StoryLandmarkZone): PixelUiIconName {
  switch (id) {
    case 'back_map':
      return 'map';
    case 'countdown_board':
      return 'clock';
    case 'honor_roll':
      return 'trophy';
    case 'campusBell':
      return 'musicbox';
    case 'story_npc':
      return landmark === 'school' ? 'book' : landmark === 'zhaosheng' ? 'crown' : 'shield';
    case 'campusBench':
    case 'plazaBench':
      return 'decor';
    case 'tower_lobby':
      return 'hall';
    case 'fountain':
      return 'sparkle';
    case 'luxury_car':
      return 'star';
    case 'gate_barricade':
      return 'door';
    case 'supply_crates':
      return 'chest';
    case 'solar_garden':
      return 'sun';
    case 'fortressCampfire':
      return 'firework';
    default:
      return 'compass';
  }
}

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

function hasVisibleDialog(excludeSelector?: string): boolean {
  const dialogs = getFreshVisibleDialogs(true);
  if (!excludeSelector) return dialogs.length > 0;
  return dialogs.some((el) => !el.closest(excludeSelector));
}

function blurOnMouseClick(e: React.MouseEvent<HTMLButtonElement>): void {
  if (e.detail > 0) {
    e.currentTarget.blur();
  }
}

function blurFocusedSceneButton(root?: HTMLElement | null): void {
  const activeEl = document.activeElement;
  if (!(activeEl instanceof HTMLElement)) return;
  if (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable
  ) {
    return;
  }
  const btn = activeEl.closest('button, [role="button"]');
  if (!(btn instanceof HTMLElement)) return;
  if (!root || root.contains(btn) || btn.closest('.px-hud-bar')) {
    btn.blur();
  }
}

function getLandmarkDoorwayTarget(zone: StoryLandmarkZone): {
  x: number;
  y: number;
  maxDist: number;
  zone: WorldZone;
} {
  if (zone === 'school') {
    return { x: 320, y: 262, maxDist: 22, zone: 'school_interior' };
  }
  if (zone === 'zhaosheng') {
    return { x: 336, y: 264, maxDist: 22, zone: 'zhaosheng_interior' };
  }
  return { x: 286, y: 262, maxDist: 22, zone: 'fortress_interior' };
}

export function PixelStoryLandmarkHub({
  landmark,
  spawnFromZone,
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
  const sceneRootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const needsLandmarkCameraSnapRef = useRef<boolean>(true);
  const wasScrollableRef = useRef(false);
  const [canPan, setCanPan] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [visWorldX, setVisWorldX] = useState<{ min: number; max: number; clipped: boolean }>({
    min: 0,
    max: LANDMARK_W,
    clipped: false,
  });
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const meta = STORY_LANDMARK_META[landmark];
  const hotspots = STORY_LANDMARK_HOTSPOTS[landmark];
  const collisionMap = STORY_LANDMARK_COLLISIONS[landmark];

  // Core world & UI state
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [hubExplore, setHubExplore] = useState<HubExploreState>(() => loadHubExploreState());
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
  const spawnFromZoneRef = useRef<WorldZone | undefined>(spawnFromZone);
  spawnFromZoneRef.current = spawnFromZone;
  const initialSpawn = getLandmarkInitialSpawn(landmark, spawnFromZone);
  const avatarRef = useRef({
    x: initialSpawn.x,
    y: initialSpawn.y,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: initialSpawn.petX,
    y: initialSpawn.petY,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const petFollowMemRef = useRef(createCompanionFollowMemory(-1));
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<LandmarkHotspotDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const gamepadDirsRef = useRef({ left: false, right: false, up: false, down: false, sprint: false });
  const clearGamepadDirs = useCallback(() => {
    const gp = gamepadDirsRef.current;
    if (gp.left) {
      gp.left = false;
      keysRef.current.delete('gp_left');
    }
    if (gp.right) {
      gp.right = false;
      keysRef.current.delete('gp_right');
    }
    if (gp.up) {
      gp.up = false;
      keysRef.current.delete('gp_up');
    }
    if (gp.down) {
      gp.down = false;
      keysRef.current.delete('gp_down');
    }
    if (gp.sprint) {
      gp.sprint = false;
      keysRef.current.delete('gp_sprint');
    }
  }, []);
  const lastInteractAtRef = useRef(0);
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const pendingModalTimerRef = useRef<number | null>(null);
  const fountainPromptTimerRef = useRef<number | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const hubExploreRef = useRef<HubExploreState>(hubExplore);
  const activeModalRef = useRef<string | null>(null);
  const moreMenuOpenRef = useRef<boolean>(false);
  const emoteBarOpenRef = useRef<boolean>(false);
  const theaterOpenRef = useRef<boolean>(false);
  const syncLoopPauseStateRef = useRef<(() => void) | null>(null);
  const fountainWishPromptRef = useRef<boolean>(false);
  const landmarkRef = useRef<StoryLandmarkZone>(landmark);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const seasonRef = useRef<TownSeason>(season);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const gaokaoClearedRef = useRef<boolean>(storySave.clearedBooks.includes('gaokao'));
  const onChangeZoneRef = useRef(onChangeZone);
  const onOpenMapRef = useRef(onOpenMap);
  const toastTimerRef = useRef<number | null>(null);

  hoveredIdRef.current = hoveredId;
  hubExploreRef.current = hubExplore;
  activeModalRef.current = activeModal;
  moreMenuOpenRef.current = moreMenuOpen;
  emoteBarOpenRef.current = emoteBarOpen;
  theaterOpenRef.current = theaterOpen;
  fountainWishPromptRef.current = fountainWishPrompt;
  landmarkRef.current = landmark;
  skyModeRef.current = skyMode;
  seasonRef.current = season;
  characterRef.current = character;
  petConfigRef.current = pet;
  gaokaoClearedRef.current = storySave.clearedBooks.includes('gaokao');
  onChangeZoneRef.current = onChangeZone;
  onOpenMapRef.current = onOpenMap;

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

  const recordHubExploreSpot = useCallback(
    (zone: StoryLandmarkZone, spotId: string) => {
      const zoneSpots = LANDMARK_EXPLORE_SPOTS[zone];
      if (!zoneSpots.some((s) => s.id === spotId)) return;
      const prevAll = hubExploreRef.current;
      const prevZone = prevAll[zone];
      const alreadyVisited = prevZone.visited.includes(spotId);
      if (alreadyVisited && prevZone.rewarded) return;
      const nextVisited = alreadyVisited ? prevZone.visited : [...prevZone.visited, spotId];
      const justCompleted = !prevZone.rewarded && nextVisited.length >= zoneSpots.length;
      const nextAll: HubExploreState = {
        ...prevAll,
        [zone]: {
          visited: nextVisited,
          rewarded: prevZone.rewarded || justCompleted,
        },
      };
      const persisted = saveHubExploreState(nextAll);
      if (!persisted) {
        if (justCompleted) {
          soundEngine.playHurt();
          showToast('存档写入失败，探索奖励暂未发放，请稍后重试。');
        }
        return;
      }
      hubExploreRef.current = nextAll;
      setHubExplore(nextAll);
      if (justCompleted) {
        const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
        if (!credit.ok) {
          hubExploreRef.current = prevAll;
          saveHubExploreState(prevAll);
          setHubExplore(prevAll);
          soundEngine.playHurt();
          showToast('存档写入失败，探索奖励暂未发放，请稍后重试。');
          return;
        }
        setCoins(credit.coins);
        soundEngine.playSecretUnlock();
        const av = avatarRef.current;
        vfxRef.current.spawnFeedbackPill(
          av.x,
          av.y - 34,
          `★ ${STORY_LANDMARK_META[zone].shortName}探索圆满！+${credit.appliedDelta} 蜜罐币`,
          '#fde047'
        );
        koiRef.current?.victoryShower(0.5, 0.25, 32);
        showToast(
          `★ ${STORY_LANDMARK_META[zone].shortName}探索圆满！已走遍全部 ${zoneSpots.length} 处互动点，获赠 +${credit.appliedDelta} 蜜罐币！`
        );
      }
    },
    [showToast]
  );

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
  const lastScrollMetricsRef = useRef({
    scrollW: 0,
    clientW: 0,
    scrollL: 0,
    maxScroll: 0,
    measured: false,
    canPanLeft: false,
    canPanRight: false,
    visMin: 0,
    visMax: LANDMARK_W,
    visClipped: false,
    lastVisCommitAt: 0,
    lastScrollMoveAt: 0,
    visSettleTimer: null as number | null,
  });

  const measureScrollMetrics = useCallback((scrollEl?: HTMLDivElement | null) => {
    const el = scrollEl ?? stageScrollRef.current;
    const m = lastScrollMetricsRef.current;
    if (!el) {
      m.scrollW = 0;
      m.clientW = 0;
      m.scrollL = 0;
      m.maxScroll = 0;
      m.measured = false;
      return m;
    }
    const sw = el.scrollWidth;
    const cw = el.clientWidth;
    m.scrollW = sw;
    m.clientW = cw;
    m.scrollL = el.scrollLeft;
    m.maxScroll = Math.max(0, sw - cw);
    m.measured = sw > 0 && cw > 0;
    return m;
  }, []);

  const syncLandmarkViewport = useCallback((forceCommit = false) => {
    const m = lastScrollMetricsRef.current;
    if (m.scrollW <= m.clientW + 2) {
      if (m.visSettleTimer !== null) {
        window.clearTimeout(m.visSettleTimer);
        m.visSettleTimer = null;
      }
      if (m.canPanLeft || m.canPanRight) {
        m.canPanLeft = false;
        m.canPanRight = false;
        setCanPan({ left: false, right: false });
      }
      if (m.visClipped || m.visMin !== 0 || m.visMax !== LANDMARK_W) {
        m.visMin = 0;
        m.visMax = LANDMARK_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== LANDMARK_W
            ? { min: 0, max: LANDMARK_W, clipped: false }
            : prev
        );
      }
      return;
    }
    const nextLeft = m.scrollL > 12;
    const nextRight = m.scrollL < m.maxScroll - 12;
    if (nextLeft !== m.canPanLeft || nextRight !== m.canPanRight) {
      m.canPanLeft = nextLeft;
      m.canPanRight = nextRight;
      setCanPan({ left: nextLeft, right: nextRight });
    }
    const nextMin = Math.round(((m.scrollL / m.scrollW) * LANDMARK_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * LANDMARK_W) * 2) / 2;
    if (m.visClipped && m.visMin === nextMin && m.visMax === nextMax) {
      return;
    }
    const now =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const clippedFlipped = !m.visClipped;
    const deltaEnough =
      Math.abs(nextMin - m.visMin) >= 10 || Math.abs(nextMax - m.visMax) >= 10;
    const timeReady = now - m.lastVisCommitAt >= 100;
    if (forceCommit || clippedFlipped || (deltaEnough && timeReady)) {
      if (m.visSettleTimer !== null) {
        window.clearTimeout(m.visSettleTimer);
        m.visSettleTimer = null;
      }
      m.visMin = nextMin;
      m.visMax = nextMax;
      m.visClipped = true;
      m.lastVisCommitAt = now;
      setVisWorldX((prev) =>
        prev.clipped && prev.min === nextMin && prev.max === nextMax
          ? prev
          : { min: nextMin, max: nextMax, clipped: true }
      );
    } else {
      m.lastScrollMoveAt = now;
      if (m.visSettleTimer === null) {
        const scheduleSettle = (delayMs: number) => {
          m.visSettleTimer = window.setTimeout(() => {
            m.visSettleTimer = null;
            const tNow =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            const sinceMove = tNow - m.lastScrollMoveAt;
            if (sinceMove < 110) {
              scheduleSettle(Math.max(30, 120 - sinceMove));
            } else {
              syncLandmarkViewportRef.current(true);
            }
          }, delayMs);
        };
        scheduleSettle(140);
      }
    }
  }, []);

  const centerCameraOnPlayer = useCallback(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = measureScrollMetrics(el);
    if (m.scrollW > m.clientW + 2) {
      const targetLeft = Math.round(
        (avatarRef.current.x / LANDMARK_W) * m.scrollW - m.clientW / 2
      );
      const clamped = Math.max(0, Math.min(m.maxScroll, targetLeft));
      try {
        el.scrollTo({ left: clamped, behavior: 'instant' as ScrollBehavior });
      } catch {
        el.scrollLeft = clamped;
      }
      m.scrollL = clamped;
      wasScrollableRef.current = true;
    }
    syncLandmarkViewport(true);
  }, [measureScrollMetrics, syncLandmarkViewport]);

  const syncLandmarkViewportRef = useRef(syncLandmarkViewport);
  syncLandmarkViewportRef.current = syncLandmarkViewport;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panLandmarkBy = useCallback((dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsLandmarkCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }, [measureScrollMetrics]);

  useEffect(() => {
    const scrollEl = stageScrollRef.current;
    const syncViewport = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsLandmarkCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsLandmarkCameraSnapRef.current = false;
        return;
      }
      syncLandmarkViewport(true);
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
      } else {
        m.scrollL = scrollEl.scrollLeft;
      }
      syncLandmarkViewport(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsLandmarkCameraSnapRef.current = false;
      }
    };
    syncViewport();
    let ro: ResizeObserver | null = null;
    if (scrollEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncViewport);
      ro.observe(scrollEl);
      if (scrollEl.firstElementChild) {
        ro.observe(scrollEl.firstElementChild);
      }
    }
    window.addEventListener('resize', syncViewport, { passive: true });
    scrollEl?.addEventListener('scroll', onStageScroll, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncViewport);
      scrollEl?.removeEventListener('scroll', onStageScroll);
      scrollEl?.removeEventListener('pointerdown', cancelPendingSnap);
      scrollEl?.removeEventListener('touchstart', cancelPendingSnap);
      if (lastScrollMetricsRef.current.visSettleTimer !== null) {
        window.clearTimeout(lastScrollMetricsRef.current.visSettleTimer);
        lastScrollMetricsRef.current.visSettleTimer = null;
      }
    };
  }, [centerCameraOnPlayer, measureScrollMetrics, syncLandmarkViewport]);

  // Reset spawn & modals when switching between school / zhaosheng / fortress
  useEffect(() => {
    const nextMeta = STORY_LANDMARK_META[landmark];
    const nextSpawn = getLandmarkInitialSpawn(landmark, spawnFromZoneRef.current);
    avatarRef.current = {
      x: nextSpawn.x,
      y: nextSpawn.y,
      facing: 'right',
      moving: false,
    };
    petRef.current = {
      x: nextSpawn.petX,
      y: nextSpawn.petY,
      facing: 'right',
      state: 'idle',
    };
    petFollowMemRef.current = createCompanionFollowMemory(-1);
    pathQueueRef.current = [];
    pendingHotspotRef.current = null;
    keysRef.current.clear();
    clearGamepadDirs();
    petBubbleRef.current = null;
    clearPendingModalTimer();
    playerActionRef.current = null;
    preActionSafePosRef.current = null;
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

    needsLandmarkCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsLandmarkCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsLandmarkCameraSnapRef.current = false;
        }
      } else {
        syncLandmarkViewport(true);
      }
    };
    trySnap(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        trySnap(true);
      });
    });
    const fallbackTimer = window.setTimeout(() => {
      trySnap(true);
    }, 120);
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
    };
  }, [landmark, showToast, clearPendingModalTimer, centerCameraOnPlayer, syncLandmarkViewport]);

  // Ref-counted external mute while full-screen StoryTheaterGame plays its own soundtrack
  // (prevents autoRealTimeSky 60s ticks from bleeding Town BGM over Story Theater!)
  useEffect(() => {
    if (!theaterOpen) return;
    worldBgmEngine.setExternalMute(true, 'story_theater');
    return () => {
      worldBgmEngine.setExternalMute(false, 'story_theater');
    };
  }, [theaterOpen]);

  // Sync coins, season, BGM & story theater save
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => setCoins(getTownHoneyCoins());
    const onSeasonChanged = () => setSeason(loadTownSeason());
    const onStoryChanged = () => {
      setStorySave(loadStoryTheaterSave());
      setCoins(getTownHoneyCoins());
    };
    const onSaveSlotChanged = () => {
      const nextExplore = loadHubExploreState();
      hubExploreRef.current = nextExplore;
      setHubExplore(nextExplore);
      setStorySave(loadStoryTheaterSave());
      setCoins(getTownHoneyCoins());
      setSeason(loadTownSeason());
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToastMsg(null);
      if (pendingModalTimerRef.current !== null) {
        window.clearTimeout(pendingModalTimerRef.current);
        pendingModalTimerRef.current = null;
      }
      if (fountainPromptTimerRef.current !== null) {
        window.clearTimeout(fountainPromptTimerRef.current);
        fountainPromptTimerRef.current = null;
      }
      setFountainWishPrompt(false);
      clearPlayerActionRef.current();
      petBubbleRef.current = null;
      activeEmoteRef.current = null;
      vfxRef.current.clear();
      setCarHornCount(0);
      setGateKnockCount(0);
      setSolarChecked(false);
      setActiveModal(null);
      setCheckinBanner(null);
      setTheaterOpen(false);
      setMoreMenuOpen(false);
      setEmoteBarOpen(false);
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      const key = ev.key;
      if (
        key === null ||
        key === HUB_EXPLORE_KEY ||
        key === 'furry_town_active_slot_v1'
      ) {
        const nextExplore = loadHubExploreState();
        hubExploreRef.current = nextExplore;
        setHubExplore((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextExplore) ? prev : nextExplore
        );
      }
      if (
        key === null ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        onCoinsChanged();
      }
      if (
        key === null ||
        key === 'dongdong_town_season_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        onSeasonChanged();
      }
      if (
        key === null ||
        key === 'dongdong_story_theater_save_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        onStoryChanged();
      }
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('dongdong:story-theater-changed', onStoryChanged);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onStoryChanged);
    const interval = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') {
        return;
      }
      onCoinsChanged();
    }, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('dongdong:story-theater-changed', onStoryChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onStoryChanged);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (pendingModalTimerRef.current !== null) {
        window.clearTimeout(pendingModalTimerRef.current);
        pendingModalTimerRef.current = null;
      }
      if (fountainPromptTimerRef.current !== null) {
        window.clearTimeout(fountainPromptTimerRef.current);
        fountainPromptTimerRef.current = null;
      }
      vfxRef.current.clear();
      disposeFoliageCache();
      disposePixelcoreLightingResources();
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
      y: 299,
      facing: 'right',
      startedAt: now,
      durationMs: 1100,
      label: '向昭盛星晶喷泉抛许愿币！',
      secondaryLabel: '每日打卡 +10蜜罐币',
      propId: 'plazaFountain',
    });
    vfxRef.current.spawnCoinToss(246, 299, 272, 266);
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
      recordHubExploreSpot(zone, spot.id);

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
            label: '在学园樱花长椅小憩',
            secondaryLabel: '摇樱花树',
            propId: 'campusBench',
          });
          vfxRef.current.spawnFeedbackPill(574, 240, '樱花树下微风习习～', '#fbcfe8');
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
            label: '敲响学园黄铜钟',
            propId: 'campusBell',
          });
          vfxRef.current.spawnBellWave(376, 224, '叮铃铃——下课钟响！');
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
            label: '查看高考倒计时牌',
            propId: 'countdown_board',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 18, '#fb923c', 12, '考前冲刺，干劲满满！');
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
            label: '瞻仰学园光荣榜',
            propId: 'honor_roll',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 18, '#fde047', 12, '绒毛状元荣誉闪耀！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('honor_roll');
          }, 360);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'greet',
            x: 410,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '与苏晴挥手打招呼',
            propId: 'npc_suqing',
          });
          vfxRef.current.spawnHeartBurst(426, 258, 7, '苏晴：一起改写命运吧！');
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
            y: 285,
            facing: 'right',
            startedAt: now,
            label: '广场大理石长椅小坐',
            propId: 'plazaBench',
          });
          vfxRef.current.spawnFeedbackPill(88, 248, '欣赏金融港星光夜景～', '#e2e8f0');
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
            label: '触发星穹专车迎宾双闪！',
            secondaryLabel: '专车档案',
            propId: 'luxury_car',
          });
          vfxRef.current.spawnCarWelcomeLight(532, 290, '滴嘟！星穹迎宾双闪开启');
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
            label: '查看昭盛大堂公示屏',
            propId: 'tower_lobby',
          });
          vfxRef.current.spawnSparkBurst(spot.tagX, spot.y + 22, '#38bdf8', 12, '金融港行情大屏闪烁！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('tower_lobby');
          }, 340);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'greet',
            x: 390,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '与沈昭宁酷飒致意',
            propId: 'npc_shenzhaoning',
          });
          vfxRef.current.spawnSparkBurst(408, 248, '#fde047', 14, '沈昭宁：气场不错');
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
            x: 506,
            y: 294,
            facing: 'right',
            startedAt: now,
            label: '堡垒铁桶篝火烤手中',
            secondaryLabel: '添把柴火',
            propId: 'fortressCampfire',
          });
          vfxRef.current.spawnWarmEmbers(540, 282, 12, '劈啪作响～手心暖呼呼！');
          return;
        }
        if (spot.id === 'solar_garden') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 248,
            y: 270,
            facing: 'left',
            startedAt: now,
            durationMs: 650,
            label: '轻触光伏储能电控箱',
            propId: 'solar_box',
          });
          vfxRef.current.spawnSparkBurst(232, 222, '#38bdf8', 14, '光伏储能电控箱：脉冲充能！');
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
            label: '清点堡垒物资架',
            propId: 'supply_crates',
          });
          vfxRef.current.spawnSparkBurst(154, 260, '#38bdf8', 12, '物资架扫码清点完成！');
          pendingModalTimerRef.current = window.setTimeout(() => {
            pendingModalTimerRef.current = null;
            setActiveModal('supply_crates');
          }, 360);
          return;
        }
        if (spot.id === 'story_npc') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'greet',
            x: 378,
            y: 276,
            facing: 'right',
            startedAt: now,
            durationMs: 800,
            label: '与林越&爷爷挥手致意！',
            propId: 'npc_linyue',
          });
          vfxRef.current.spawnHeartBurst(408, 258, 8, '林越：啪！堡垒战友击掌！');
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
    [clearPendingModalTimer, recordHubExploreSpot, startPlayerAction, triggerFountainCoinToss]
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
        label: '摇晃校园樱花树！',
        propId: 'campusBench_shake',
      });
      vfxRef.current.spawnPetalShower(578, 204, 24, '24片樱花瓣纷纷扬扬落下～');
    } else if (act.propId === 'fortressCampfire') {
      soundEngine.playJump();
      vfxRef.current.spawnWarmEmbers(540, 282, 16, '添把松木柴！篝火更旺啦');
    } else if (act.propId === 'plazaFountain') {
      soundEngine.playClick();
      setFountainWishPrompt(false);
      setActiveModal('fountain');
    } else if (act.propId === 'luxury_car') {
      soundEngine.playClick();
      setActiveModal('luxury_car');
    }
  }, [startPlayerAction]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const hasExternalModalOpen = () => hasVisibleDialog();

  const isSceneClickBlocked = () =>
    activeModal !== null ||
    theaterOpen ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    hasExternalModalOpen() ||
    getActiveStoryCutscene().active;

  const handleHotspotClick = (spot: LandmarkHotspotDef, immediate = false) => {
    if (isSceneClickBlocked()) return;
    blurFocusedSceneButton(sceneRootRef.current);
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

  const interactNearest = useCallback((): boolean => {
    const now = performance.now();
    if (now - lastInteractAtRef.current < 120) return false;
    if (
      playerActionRef.current?.durationMs !== undefined ||
      pendingModalTimerRef.current !== null
    ) {
      return false;
    }
    if (playerActionRef.current?.secondaryLabel) {
      lastInteractAtRef.current = now;
      handleSecondaryActionRef.current();
      return true;
    }
    const av = avatarRef.current;
    const curLandmark = landmarkRef.current;
    const spots = STORY_LANDMARK_HOTSPOTS[curLandmark];
    let closest: LandmarkHotspotDef | null = null;
    let best = 70;
    for (const sp of spots) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
      }
    }
    const doorwayTarget = getLandmarkDoorwayTarget(curLandmark);
    const doorDist = Math.hypot(av.x - doorwayTarget.x, av.y - doorwayTarget.y);
    if (doorDist < doorwayTarget.maxDist && doorDist <= best) {
      lastInteractAtRef.current = now;
      soundEngine.playDoorOpen();
      onChangeZoneRef.current(doorwayTarget.zone);
      return true;
    }
    if (closest) {
      lastInteractAtRef.current = now;
      activateHotspotRef.current(closest);
      return true;
    }
    return false;
  }, []);

  const interactNearestRef = useRef(interactNearest);
  interactNearestRef.current = interactNearest;

  const inlineBackdropDownRef = useRef(false);
  const handleInlineBackdropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    inlineBackdropDownRef.current =
      e.button === 0 &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
  };
  const handleInlineBackdropClick = (
    e: React.MouseEvent<HTMLDivElement>,
    onClose: () => void
  ) => {
    const startedOnBackdrop = inlineBackdropDownRef.current;
    inlineBackdropDownRef.current = false;
    if (
      startedOnBackdrop &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
    ) {
      onClose();
    }
  };

  // Clear held movement keys, stale paths & pending actions/timers whenever an inline modal, drawer, emote picker, or fullscreen theater opens
  useEffect(() => {
    inlineBackdropDownRef.current = false;
    if (activeModal || theaterOpen || moreMenuOpen || emoteBarOpen) {
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      avatarRef.current.moving = false;
      clearPendingModalTimer();
    }
  }, [activeModal, theaterOpen, moreMenuOpen, emoteBarOpen, clearPendingModalTimer, clearGamepadDirs]);

  // Keyboard WASD/Arrows + E/Enter/Space interact + M/T/Q quick navigation + external-modal-isolated Escape
  useEffect(() => {
    const clearHeldKeys = () => {
      keysRef.current.clear();
      clearGamepadDirs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearHeldKeys();
    };
    const hasExternalDialog = () =>
      hasVisibleDialog('[data-landmark-inline-dialog="true"]');

    const isEditableElement = (el: HTMLElement | null): boolean =>
      Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );

    const onEscapeCapture = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.fullscreenElement) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (isEditableElement(e.target as HTMLElement | null)) return;
      if (theaterOpenRef.current) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      if (document.documentElement.dataset.titleScreenOpen === 'true' || hasExternalDialog()) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const fsModal = document.querySelector<HTMLElement>(
        '[data-landmark-inline-dialog="true"] .px-modal[data-px-fullscreen="true"]'
      );
      if (e.repeat) {
        if (
          fsModal ||
          activeModalRef.current ||
          emoteBarOpenRef.current ||
          moreMenuOpenRef.current ||
          playerActionRef.current ||
          fountainWishPromptRef.current
        ) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (fsModal) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        fsModal.removeAttribute('data-px-fullscreen');
        const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      if (activeModalRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setActiveModal(null);
      } else if (emoteBarOpenRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setEmoteBarOpen(false);
      } else if (moreMenuOpenRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setMoreMenuOpen(false);
      } else if (playerActionRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        clearPlayerActionRef.current();
      } else if (fountainWishPromptRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setFountainWishPrompt(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') return;
      const targetEl = e.target as HTMLElement | null;
      if (isEditableElement(targetEl)) {
        return;
      }
      if (theaterOpenRef.current) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.documentElement.dataset.titleScreenOpen === 'true' || hasExternalDialog()) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }

      const k = e.key.toLowerCase();

      if ((k === 'q' || e.code === 'KeyQ') && !e.repeat) {
        if (moreMenuOpenRef.current) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setMoreMenuOpen(false);
          return;
        }
        if (!activeModalRef.current && !emoteBarOpenRef.current) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setMoreMenuOpen(true);
          return;
        }
      }

      if (activeModalRef.current || moreMenuOpenRef.current || emoteBarOpenRef.current) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.add(e.code);
        return;
      }

      if (k === 'm') {
        if (e.defaultPrevented || e.repeat) return;
        e.preventDefault();
        soundEngine.playClick();
        onOpenMapRef.current();
        return;
      }
      if (k === 't') {
        if (e.defaultPrevented || e.repeat) return;
        e.preventDefault();
        soundEngine.playClick();
        setShowAllTags((v) => !v);
        return;
      }

      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        blurFocusedSceneButton(sceneRootRef.current);
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
      } else if (!e.repeat && (k === 'e' || k === 'enter' || k === ' ' || e.code === 'Space')) {
        const focusedInteractive = Boolean(targetEl?.closest('button, a, [role="button"]'));
        if ((k === 'enter' || k === ' ' || e.code === 'Space') && focusedInteractive) return;
        if (interactNearestRef.current()) {
          e.preventDefault();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.delete(e.code);
      }
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onEscapeCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onEscapeCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearGamepadDirs]);

  // Native Gamepad walk, sprint, interact (A) & stand-up / close inline modals (B)
  useEffect(() => {
    const onBlur = () => clearGamepadDirs();
    const onVisibilityChange = () => {
      if (document.hidden) clearGamepadDirs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsubscribe = subscribeGamepadFrame((snap) => {
      if (!snap.connected) {
        clearGamepadDirs();
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        clearGamepadDirs();
        return;
      }

      if (
        theaterOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true'
      ) {
        clearGamepadDirs();
        return;
      }

      const hasExternalDialog = hasCachedVisibleDialog({
        includePxModal: true,
        excludeSelector:
          '[data-landmark-inline-dialog="true"], [data-landmark-inline-dialog="true"] *',
      });
      if (hasExternalDialog) {
        clearGamepadDirs();
        return;
      }

      if (activeModalRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns fullscreen-first B exit + synthetic Escape -> onEscapeCapture
        return;
      }

      if (emoteBarOpenRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns B -> synthetic Escape -> onEscapeCapture
        return;
      }

      if (moreMenuOpenRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns B -> synthetic Escape -> onEscapeCapture
        return;
      }

      if (getActiveStoryCutscene().active) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.cancel && playerActionRef.current) {
        soundEngine.playClick();
        clearPlayerActionRef.current();
        return;
      }

      if (snap.justPressed.confirm) {
        interactNearestRef.current();
      }

      const gp = gamepadDirsRef.current;
      const syncDir = (dir: 'left' | 'right' | 'up' | 'down', key: string, active: boolean) => {
        if (active && !gp[dir]) {
          gp[dir] = true;
          clearPlayerActionRef.current();
          pathQueueRef.current = [];
          pendingHotspotRef.current = null;
          keysRef.current.add(key);
        } else if (!active && gp[dir]) {
          gp[dir] = false;
          keysRef.current.delete(key);
        }
      };

      syncDir('left', 'gp_left', snap.moveX < -0.25);
      syncDir('right', 'gp_right', snap.moveX > 0.25);
      syncDir('up', 'gp_up', snap.moveY < -0.35);
      syncDir('down', 'gp_down', snap.moveY > 0.35);

      const sprintActive = Boolean(snap.held.rt || snap.held.rb || snap.held.lt);
      if (sprintActive && !gp.sprint) {
        gp.sprint = true;
        keysRef.current.add('gp_sprint');
      } else if (!sprintActive && gp.sprint) {
        gp.sprint = false;
        keysRef.current.delete('gp_sprint');
      }
    }, { claimDirectInput: true });

    return () => {
      unsubscribe();
      clearGamepadDirs();
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Main 60fps Koi-Density Story Plaza Canvas Loop
  useEffect(() => {
    let rafId = 0;
    let inTick = false;
    let mounted = true;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        theaterOpenRef.current ||
        hasCachedVisibleDialog({
          excludeSelector:
            '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-landmark-inline-dialog]',
        }) ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
      );
    };

    const loop = (now: number) => {
      rafId = 0;
      if (!mounted || isLoopPaused()) return;
      inTick = true;
      try {
        const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;

      const curZone = landmarkRef.current;
      const curCollision = STORY_LANDMARK_COLLISIONS[curZone];
      const curSpots = STORY_LANDMARK_HOTSPOTS[curZone];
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
            label: '在学园樱花长椅小憩',
            secondaryLabel: '摇樱花树',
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

      const activeCutscene = getActiveStoryCutscene();
      const overlayLocked =
        Boolean(activeModalRef.current) ||
        moreMenuOpenRef.current ||
        emoteBarOpenRef.current ||
        theaterOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog({ includePxModal: true });
      if (overlayLocked || activeCutscene.active) {
        if (keysRef.current.size > 0) {
          keysRef.current.clear();
        }
        clearGamepadDirs();
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        if (pendingModalTimerRef.current !== null) {
          window.clearTimeout(pendingModalTimerRef.current);
          pendingModalTimerRef.current = null;
        }
      }
      // Update player movement when no modal, theater overlay, cutscene, or physical action locks pose
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (activeCutscene.active) {
        av.moving = false;
      } else if (!overlayLocked) {
        let vx = 0;
        let vy = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft') || keys.has('gp_left')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright') || keys.has('gp_right')) vx += 1;
        if (keys.has('w') || keys.has('arrowup') || keys.has('gp_up')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown') || keys.has('gp_down')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const sprintMult =
            keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('gp_sprint') ? 1.45 : 1;
          const speed = 128 * sprintMult * dt;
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
            const speed = Math.min(dist, 134 * dt);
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

      const stageEl = stageScrollRef.current;
      const m = lastScrollMetricsRef.current;
      if (stageEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        const sw = stageEl.scrollWidth;
        const cw = stageEl.clientWidth;
        if (sw > 0 && cw > 0) {
          m.scrollW = sw;
          m.clientW = cw;
          m.scrollL = stageEl.scrollLeft;
          m.maxScroll = Math.max(0, sw - cw);
          m.measured = true;
          const isScrollable = sw > cw + 2;
          const becameScrollable = isScrollable && !wasScrollableRef.current;
          wasScrollableRef.current = isScrollable;
          if (isScrollable && (needsLandmarkCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsLandmarkCameraSnapRef.current = false;
          } else {
            syncLandmarkViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsLandmarkCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / LANDMARK_W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, m.scrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            syncLandmarkViewportRef.current(false);
          }
        }
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsLandmarkCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsLandmarkCameraSnapRef.current = false;
      }

      // Collision-aware companion pet follow with Schmitt-trigger hysteresis & throttled A*
      const petIdleState: 'idle' | 'happy' =
        petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 92 },
        curCollision,
        petFollowMemRef.current,
        {
          offsetX: 26,
          offsetY: 4,
          maxSpeed: 96,
          dtSec: dt,
          nowMs: now,
          idleState: petIdleState,
          usePathfinding: true,
          gridStep: 10,
        }
      );

      // Periodic proximity highlight check (including enterable building doorway!)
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
        const doorwayTarget = getLandmarkDoorwayTarget(curZone);
        const doorDist = Math.hypot(av.x - doorwayTarget.x, av.y - doorwayTarget.y);
        if (doorDist < doorwayTarget.maxDist && doorDist <= best) {
          near = 'door_interior';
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
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const shot = photo.begin(canvas);
          try {
            const ctx = shot?.ctx ?? canvas.getContext('2d');
            if (ctx && ctx.canvas && ctx.canvas.width > 0 && ctx.canvas.height > 0) {
              const reducedMotion = isPixelcoreReducedMotion();
              const fxTimeMs = reducedMotion ? 0 : now;
              ctx.setTransform(2, 0, 0, 2, 0, 0);
              renderStoryLandmarkScene(ctx, {
                landmark: curZone,
                timeMs: fxTimeMs,
                skyMode: skyModeRef.current,
                season: seasonRef.current,
                playerX: shot ? -200 : av.x,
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
                activeEmote: shot ? null : activeEmoteRef.current,
                hoveredId: hoveredIdRef.current,
                gaokaoCleared: gaokaoClearedRef.current,
                playerAction: shot ? null : activeAction,
              });
              ctx.save();
              try {
                ctx.imageSmoothingEnabled = false;
                vfxRef.current.render(ctx, fxTimeMs / 1000);
              } finally {
                ctx.restore();
              }
            }
          } finally {
            shot?.finish();
          }
        }
      }
      } finally {
        inTick = false;
      }

      if (mounted && !isLoopPaused() && !rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const syncLoopPauseState = () => {
      if (!mounted) return;
      if (isLoopPaused()) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingHotspotRef.current) pendingHotspotRef.current = null;
        clearPendingModalTimer();
        avatarRef.current.moving = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!inTick && !rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    };

    syncLoopPauseStateRef.current = syncLoopPauseState;
    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      rafId = window.requestAnimationFrame(loop);
    }
    return () => {
      mounted = false;
      syncLoopPauseStateRef.current = null;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, []);

  useEffect(() => {
    theaterOpenRef.current = theaterOpen;
    syncLoopPauseStateRef.current?.();
  }, [theaterOpen]);

  // Ground click-to-walk & pet pat handler
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (isSceneClickBlocked()) return;
    blurFocusedSceneButton(sceneRootRef.current);
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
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
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '摸摸头～');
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
    photo.request(canvasRef.current, meta.name, onTakePhoto);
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
  const zhenjiaAllDeaths = useMemo(() => collectAllDeathsFromBook(ZHENJIA_STORY_BOOK), []);
  const moshiAllDeaths = useMemo(() => collectAllDeathsFromBook(MOSHI_STORY_BOOK), []);
  const gaokaoCleared = storySave.clearedBooks.includes('gaokao');
  const gaokaoDeathsCount = storySave.discoveredDeaths.gaokao?.length ?? 0;
  const gaokaoCheckpoint = storySave.checkpointAct.gaokao ?? 0;
  const zhenjiaCleared = storySave.clearedBooks.includes('zhenjiaqianjin');
  const zhenjiaDeathsCount = storySave.discoveredDeaths.zhenjiaqianjin?.length ?? 0;
  const zhenjiaCheckpoint = storySave.checkpointAct.zhenjiaqianjin ?? 0;
  const moshiCleared = storySave.clearedBooks.includes('moshi');
  const moshiDeathsCount = storySave.discoveredDeaths.moshi?.length ?? 0;
  const moshiCheckpoint = storySave.checkpointAct.moshi ?? 0;

  const interiorEntryMeta: { zone: WorldZone; label: string } =
    landmark === 'school'
      ? { zone: 'school_interior', label: '进教学楼' }
      : landmark === 'zhaosheng'
        ? { zone: 'zhaosheng_interior', label: '晶辉大堂' }
        : { zone: 'fortress_interior', label: '安全屋内部' };

  const seasonMeta = getTownSeasonMeta(season);
  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '落日' : '星夜';
  const curZoneExplore = hubExplore[landmark];
  const curZoneSpots = LANDMARK_EXPLORE_SPOTS[landmark];
  const exploreCount = curZoneExplore.visited.length;
  const exploreTotal = curZoneSpots.length;
  const exploreComplete = exploreCount >= exploreTotal;
  const exploreRemainingLabels = curZoneSpots
    .filter((s) => !curZoneExplore.visited.includes(s.id))
    .map((s) => s.label)
    .join('、');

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
      ref={sceneRootRef}
      data-px-theme={landmark}
      className="game-no-select relative h-full w-full overflow-hidden"
      style={{ backgroundColor: meta.bgHex }}
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES!) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className={`world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y ${meta.borderClass} md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]`}
        >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="vivid_outdoor"
            width={LANDMARK_W * 2}
            height={LANDMARK_H * 2}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            onContextMenu={(e) => e.preventDefault()}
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
                if (isSceneClickBlocked()) return;
                blurFocusedSceneButton(sceneRootRef.current);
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
              // Hide prop tag while actively interacting with it (sit/sip_tea/warm_hands/bell_ring/luxury_car) so nothing overlaps!
              if (
                playerAction &&
                (playerAction.propId === sp.id ||
                  (playerAction.propId === 'solar_box' && sp.id === 'solar_garden')) &&
                (playerAction.kind === 'sit' ||
                  playerAction.kind === 'sip_tea' ||
                  playerAction.kind === 'warm_hands' ||
                  playerAction.kind === 'bell_ring' ||
                  sp.id === 'luxury_car')
              ) {
                return null;
              }
              if (
                visWorldX.clipped &&
                (sp.tagX < visWorldX.min + 4 || sp.tagX > visWorldX.max - 4)
              ) {
                return null;
              }
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const useDetail = isFocused && !showAllTags;
              const titleText = stripLandmarkUiEmoji(useDetail ? sp.label : sp.shortLabel);
              const hintText = isNear ? '按 E / 点击互动' : stripLandmarkUiEmoji(sp.subLabel);

              const titleFs = useDetail ? 6.2 : 5.4;
              const hintFs = 4.6;
              const boxW = Math.min(
                useDetail ? 116 : 70,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs) + 6,
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : LANDMARK_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
              const ty = Math.max(6, Math.min(LANDMARK_H - boxH - 6, sp.tagY));
              const dX = cx - boxW / 2 + 5.2;
              const dY = ty + (useDetail ? 5.6 : 5.6);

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
                  <polygon
                    points={`${dX},${dY - 2} ${dX + 2},${dY} ${dX},${dY + 2} ${dX - 2},${dY}`}
                    fill={isFocused ? sp.accent : meta.accentHex}
                  />
                  <text
                    x={cx + 2.8}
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

            {/* Direct Enterable Building Doorways: School Classroom Building, Zhaosheng Grand Lobby & Fortress Safe-House */}
            {landmark === 'school' && (
              <g
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId('door_interior')}
                onMouseLeave={() => setHoveredId((prev) => (prev === 'door_interior' ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSceneClickBlocked()) return;
                  blurFocusedSceneButton(sceneRootRef.current);
                  soundEngine.playDoorOpen();
                  onChangeZone('school_interior');
                }}
              >
                <title>进入教学楼教室（可按 E）</title>
                <rect x="284" y="156" width="72" height="42" rx="4" fill="transparent" />
                {(showAllTags || hoveredId === 'door_interior' || nearbyId === 'door_interior') &&
                  (() => {
                    const anchorX = 320;
                    if (
                      visWorldX.clipped &&
                      (anchorX < visWorldX.min + 6 || anchorX > visWorldX.max - 6)
                    ) {
                      return null;
                    }
                    const boxW = 68;
                    const baseRectX = 286;
                    const rectX = visWorldX.clipped
                      ? Math.max(visWorldX.min + 4, Math.min(visWorldX.max - boxW - 4, baseRectX))
                      : baseRectX;
                    return (
                      <>
                        <rect
                          x={rectX}
                          y="150"
                          width={boxW}
                          height="11.5"
                          rx="3"
                          fill="#1e3a8a"
                          fillOpacity="0.93"
                          stroke={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '#fef08a' : '#93c5fd'}
                          strokeWidth={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '1.05' : '0.8'}
                        />
                        <polygon
                          points={`${rectX + 7},153.8 ${rectX + 9},155.8 ${rectX + 7},157.8 ${rectX + 5},155.8`}
                          fill="#93c5fd"
                        />
                        <text
                          x={rectX + 37}
                          y="157.6"
                          textAnchor="middle"
                          fontSize="5.3"
                          fontWeight="800"
                          fill="#fef9c3"
                          style={{ userSelect: 'none' }}
                        >
                          {nearbyId === 'door_interior' ? '[E] 进教学楼' : '进教学楼教室'}
                        </text>
                      </>
                    );
                  })()}
              </g>
            )}
            {landmark === 'zhaosheng' && (
              <g
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId('door_interior')}
                onMouseLeave={() => setHoveredId((prev) => (prev === 'door_interior' ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSceneClickBlocked()) return;
                  blurFocusedSceneButton(sceneRootRef.current);
                  soundEngine.playDoorOpen();
                  onChangeZone('zhaosheng_interior');
                }}
              >
                <title>步入晶辉大堂（可按 E）</title>
                <rect x="282" y="168" width="76" height="58" rx="4" fill="transparent" />
                {(showAllTags || hoveredId === 'door_interior' || nearbyId === 'door_interior') &&
                  (() => {
                    const anchorX = 320;
                    if (
                      visWorldX.clipped &&
                      (anchorX < visWorldX.min + 6 || anchorX > visWorldX.max - 6)
                    ) {
                      return null;
                    }
                    const boxW = 72;
                    const baseRectX = 284;
                    const rectX = visWorldX.clipped
                      ? Math.max(visWorldX.min + 4, Math.min(visWorldX.max - boxW - 4, baseRectX))
                      : baseRectX;
                    return (
                      <>
                        <rect
                          x={rectX}
                          y="186"
                          width={boxW}
                          height="11.5"
                          rx="3"
                          fill="#312e81"
                          fillOpacity="0.94"
                          stroke={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '#fef08a' : '#fbbf24'}
                          strokeWidth={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '1.05' : '0.8'}
                        />
                        <polygon
                          points={`${rectX + 7},189.8 ${rectX + 9},191.8 ${rectX + 7},193.8 ${rectX + 5},191.8`}
                          fill="#fbbf24"
                        />
                        <text
                          x={rectX + 39}
                          y="193.6"
                          textAnchor="middle"
                          fontSize="5.3"
                          fontWeight="800"
                          fill="#fef08a"
                          style={{ userSelect: 'none' }}
                        >
                          {nearbyId === 'door_interior' ? '[E] 晶辉大堂' : '步入晶辉大堂'}
                        </text>
                      </>
                    );
                  })()}
              </g>
            )}
            {landmark === 'fortress' && (
              <g
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId('door_interior')}
                onMouseLeave={() => setHoveredId((prev) => (prev === 'door_interior' ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSceneClickBlocked()) return;
                  blurFocusedSceneButton(sceneRootRef.current);
                  soundEngine.playDoorOpen();
                  onChangeZone('fortress_interior');
                }}
              >
                <title>进入安全屋内部（可按 E）</title>
                <rect x="264" y="186" width="52" height="58" rx="4" fill="transparent" />
                {(showAllTags || hoveredId === 'door_interior' || nearbyId === 'door_interior') &&
                  (() => {
                    const anchorX = 290;
                    if (
                      visWorldX.clipped &&
                      (anchorX < visWorldX.min + 6 || anchorX > visWorldX.max - 6)
                    ) {
                      return null;
                    }
                    const boxW = 68;
                    const baseRectX = 256;
                    const rectX = visWorldX.clipped
                      ? Math.max(visWorldX.min + 4, Math.min(visWorldX.max - boxW - 4, baseRectX))
                      : baseRectX;
                    return (
                      <>
                        <rect
                          x={rectX}
                          y="172"
                          width={boxW}
                          height="11.5"
                          rx="3"
                          fill="#064e3b"
                          fillOpacity="0.94"
                          stroke={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '#fef08a' : '#34d399'}
                          strokeWidth={hoveredId === 'door_interior' || nearbyId === 'door_interior' ? '1.05' : '0.8'}
                        />
                        <polygon
                          points={`${rectX + 7},175.8 ${rectX + 9},177.8 ${rectX + 7},179.8 ${rectX + 5},177.8`}
                          fill="#34d399"
                        />
                        <text
                          x={rectX + 37}
                          y="179.6"
                          textAnchor="middle"
                          fontSize="5.3"
                          fontWeight="800"
                          fill="#d1fae5"
                          style={{ userSelect: 'none' }}
                        >
                          {nearbyId === 'door_interior' ? '[E] 进安全屋' : '进安全屋内部'}
                        </text>
                      </>
                    );
                  })()}
              </g>
            )}
          </svg>

          {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
          <KoiParticleOverlay ref={koiRef} zIndexClass="z-10" />
        </div>
      </div>

      {/* ========== PORTRAIT-MOBILE EDGE PAN CHEVRONS ========== */}
      {!theaterOpen && !activeModal && canPan.left && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
            soundEngine.playClick();
            panLandmarkBy(-1);
          }}
          aria-label="向左滑动查看场景"
          className="px-btn fixed bottom-[calc(4.25rem+var(--safe-bottom))] left-[max(0.35rem,var(--safe-left))] z-20 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {!theaterOpen && !activeModal && canPan.right && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
            soundEngine.playClick();
            panLandmarkBy(1);
          }}
          aria-label="向右滑动查看场景"
          className="px-btn fixed bottom-[calc(4.25rem+var(--safe-bottom))] right-[max(0.35rem,var(--safe-right))] z-20 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ›
        </button>
      )}

      {/* ========== BOTTOM-RIGHT ACTION / INTERACT CONTROL BAR ========== */}
      {!theaterOpen && !activeModal && (
        <div className="px-hud-bar fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.75rem,var(--safe-bottom))] z-20 inline-flex [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))] [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))]">
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              setMoreMenuOpen(false);
              setEmoteBarOpen((v) => !v);
            }}
            data-active={emoteBarOpen ? 'true' : undefined}
            title="角色动作 & 表情 (1-7)"
            aria-label="角色动作与表情"
            aria-expanded={emoteBarOpen}
            className="px-btn gap-1 px-2 max-md:!min-h-[34px]"
          >
            <PixelUiIcon name="emote" size={14} />
            <span className="text-[11px] font-black">动作</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              interactNearestRef.current();
            }}
            className="px-btn !min-h-[34px] px-3 md:!hidden"
          >
            <span>互动</span>
          </button>
        </div>
      )}

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {!theaterOpen && !activeModal && (playerAction || (landmark === 'zhaosheng' && fountainWishPrompt)) && (
        <div className="pointer-events-none fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 items-center justify-center max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <div className="px-hud-bar pointer-events-auto max-w-full min-w-0 flex-wrap justify-center gap-1.5 px-3 py-1.5">
            <span className="inline-flex max-w-full min-w-0 items-center gap-1 text-xs font-black whitespace-nowrap text-[var(--px-fg)]">
              <PixelUiIcon name="sparkle" size={13} />
              <span className="min-w-0 truncate">{playerAction ? stripLandmarkUiEmoji(playerAction.label) : '昭盛星晶喷泉许愿涌动中'}</span>
            </span>
            {playerAction?.secondaryLabel && (
              <button
                type="button"
                onClick={(e) => {
                  blurOnMouseClick(e);
                  handleSecondaryAction();
                }}
                className="px-btn px-btn-accent inline-flex items-center gap-1"
              >
                <PixelUiIcon name="sparkle" size={12} />
                <span>{stripLandmarkUiEmoji(playerAction.secondaryLabel)}</span>
              </button>
            )}
            {!playerAction && landmark === 'zhaosheng' && fountainWishPrompt && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnMouseClick(e);
                    triggerFountainCoinToss();
                  }}
                  className="px-btn inline-flex items-center gap-1"
                >
                  <PixelUiIcon name="coin" size={13} />
                  <span>再抛许愿币</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnMouseClick(e);
                    soundEngine.playClick();
                    setFountainWishPrompt(false);
                    setActiveModal('fountain');
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 tabular-nums"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>每日打卡 +10</span>
                  <PixelUiIcon name="honey" size={12} />
                </button>
              </>
            )}
            {playerAction && playerAction.durationMs === undefined && (
              <button
                type="button"
                onClick={(e) => {
                  blurOnMouseClick(e);
                  soundEngine.playClick();
                  clearPlayerAction();
                }}
                className="px-btn"
              >
                起身
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========== FLOATING TOAST BANNER ========== */}
      {toastMsg && !theaterOpen && (
        <div
          className={`pointer-events-none fixed left-1/2 z-30 w-[min(calc(100%-1.5rem),460px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
            !activeModal && (playerAction || (landmark === 'zhaosheng' && fountainWishPrompt))
              ? 'bottom-[max(4.25rem,calc(var(--safe-bottom)+3.4rem))] max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))]'
              : 'bottom-[max(1rem,var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))]'
          }`}
        >
          <div className="px-hud-bar w-full justify-center gap-1.5 px-3.5 py-2 text-center text-xs font-black text-[var(--px-fg)] [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[11px]">
            <PixelUiIcon name="sparkle" size={13} />
            <span>{stripLandmarkUiEmoji(toastMsg)}</span>
          </div>
        </div>
      )}

      {/* ========== SLIM SINGLE-ROW TOP HUD (MOBILE & DESKTOP) ========== */}
      <div className="pointer-events-none fixed top-[max(0.5rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1 sm:gap-1.5 md:top-[max(0.75rem,var(--safe-top))] md:right-[max(0.75rem,var(--safe-right))] md:left-[max(0.75rem,var(--safe-left))] [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar pointer-events-auto min-w-0 flex-nowrap overflow-hidden max-sm:gap-0.5 max-sm:px-1">
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              onOpenMap();
            }}
            title="世界地图 (M)"
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="map" size={14} />
            <span>地图</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playDoorOpen();
              onChangeZone('yard');
            }}
            aria-label={EDITION.isPureGame ? '返回福瑞小镇' : '返回东东的小屋'}
            title={EDITION.isPureGame ? '返回福瑞小镇' : '返回东东的小屋'}
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="door" size={14} />
            <span className="hidden min-[390px]:inline">回小屋</span>
          </button>

          <span
            title={`当前位置：${meta.regionName} · 称号：${equippedTitleLabel || '星海旅人'}`}
            className="px-plate min-w-0 overflow-hidden max-sm:gap-1 max-sm:px-1"
          >
            <span className="hidden min-w-0 items-center gap-1 overflow-hidden min-[430px]:inline-flex">
              <PixelUiIcon
                name={landmark === 'school' ? 'books' : landmark === 'zhaosheng' ? 'crown' : 'shield'}
                size={13}
              />
              <span className="min-w-0 truncate">{meta.shortName}</span>
            </span>
            <span className="hidden shrink-0 opacity-45 min-[430px]:inline">·</span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span>{coins}</span>
            </span>
          </span>

          <span
            title={
              exploreComplete
                ? `${meta.shortName}全部互动点已探索圆满！`
                : `${meta.shortName}探索进度 ${exploreCount}/${exploreTotal}（全部探索额外 +15 蜜罐币）· 未访：${exploreRemainingLabels}`
            }
            className={
              exploreComplete
                ? 'px-plate hidden shrink-0 border-amber-400 bg-amber-950/90 text-amber-200 tabular-nums sm:inline-flex'
                : 'px-plate hidden shrink-0 tabular-nums sm:inline-flex'
            }
          >
            <PixelUiIcon name={exploreComplete ? 'star' : 'compass'} size={12} />
            <span>{exploreComplete ? `★ ${exploreCount}/${exploreTotal} 圆满` : `探索 ${exploreCount}/${exploreTotal}`}</span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto shrink-0 flex-nowrap max-sm:gap-1 max-sm:px-1">
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              onCycleSky();
            }}
            title={`切换天色（当前：${skyLabel}）`}
            aria-label={`切换天色（当前：${skyLabel}）`}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon
              name={skyMode === 'day' ? 'sun' : skyMode === 'sunset' ? 'sunset' : 'star'}
              size={14}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            data-active={showAllTags ? 'true' : undefined}
            aria-pressed={showAllTags}
            title={showAllTags ? '隐藏广场标签 (T)' : '显示广场标签 (T)'}
            aria-label={showAllTags ? '隐藏广场标签 (T)' : '显示广场标签 (T)'}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon name="compass" size={14} />
          </button>

          <button
            type="button"
            data-bgm-mute-toggle={!onOpenJukebox ? 'true' : undefined}
            onClick={(e) => {
              blurOnMouseClick(e);
              if (onOpenJukebox) {
                worldBgmEngine.unlock();
                soundEngine.playClick();
                onOpenJukebox();
              } else if (!bgmStatus.muted && bgmStatus.paused) {
                worldBgmEngine.unlock();
                worldBgmEngine.resume();
              } else {
                const nextMuted = worldBgmEngine.toggleMute();
                if (!nextMuted) {
                  worldBgmEngine.unlock();
                  if (worldBgmEngine.isPaused()) {
                    worldBgmEngine.resume();
                  }
                }
              }
            }}
            data-active={musicOn ? 'true' : undefined}
            aria-pressed={musicOn}
            title={`黑胶点唱机：${bgmStatus.title}`}
            aria-label="切换背景音乐或点唱机"
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon
              name={musicOn ? 'music' : 'mute'}
              size={14}
              className={musicOn ? '' : 'opacity-75'}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              setEmoteBarOpen(false);
              setMoreMenuOpen((v) => !v);
            }}
            data-active={moreMenuOpen ? 'true' : undefined}
            aria-expanded={moreMenuOpen}
            title={moreMenuOpen ? '收起菜单 (Q)' : '更多工具与快捷传送 (Q)'}
            aria-label={moreMenuOpen ? '收起菜单 (Q)' : '更多工具与快捷传送 (Q)'}
            className="px-btn px-btn-icon"
          >
            {moreMenuOpen ? <X className="h-3.5 w-3.5" /> : <PixelUiIcon name="menu" size={14} />}
          </button>
        </div>
      </div>

      {/* ========== QUICK EMOTE PICKER POPOVER ========== */}
      {emoteBarOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="角色气泡表情"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/35 md:items-start md:justify-end md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))]"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) =>
              handleInlineBackdropClick(e, () => {
                soundEngine.playClick();
                setEmoteBarOpen(false);
              })
            }
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-[96%] w-full max-w-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
                <h3 className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="emote" size={14} className="shrink-0" />
                  <span className="truncate whitespace-nowrap">角色气泡表情</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEmoteBarOpen(false)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 flex flex-wrap gap-1.5 overflow-y-auto p-2.5">
                {PLAYER_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => triggerEmote(em.id)}
                    className="px-btn gap-1"
                  >
                    <PixelUiIcon name={getPlayerEmoteIconName(em.id)} size={13} />
                    <span>{em.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ========== UNIFIED "更多" COLLAPSED DRAWER ========== */}
      {moreMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${meta.name} 快捷工具与地标传送`}
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/60 md:items-start md:justify-end md:bg-black/30 md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) =>
              handleInlineBackdropClick(e, () => {
                soundEngine.playClick();
                setMoreMenuOpen(false);
              })
            }
          >
          <div
            data-no-fullscreen="true"
            className="px-modal safe-pb max-h-[96%] w-full max-w-sm [@media(max-height:520px)]:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">{meta.name} · 快捷工具</span>
              </h3>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-1.5 overflow-y-auto p-2.5 [@media(max-height:520px)_and_(min-width:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:p-2">
              {hotspots.map((sp) => (
                <button
                  key={`quick-${sp.id}`}
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    activateHotspot(sp);
                  }}
                  className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
                >
                  <PixelUiIcon name={getLandmarkHotspotIcon(sp.id, landmark)} size={15} />
                  <span className="max-w-full truncate">{stripLandmarkUiEmoji(sp.shortLabel)}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  const next = cycleTownSeason();
                  setSeason(next);
                  showToast(`已切换广场季节：${getTownSeasonMeta(next).label}`);
                }}
                className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
              >
                <PixelUiIcon name={season} size={15} />
                <span>季节：{seasonMeta.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setEmoteBarOpen(true);
                }}
                className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
              >
                <PixelUiIcon name="emote" size={15} />
                <span>快捷表情</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  onOpenStudio('character');
                }}
                className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
              >
                <PixelUiIcon name="dressup" size={15} />
                <span>角色换装</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playCatMeow();
                  onOpenStudio('pet');
                }}
                className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
              >
                <PixelUiIcon name="pet" size={15} />
                <span>萌宠装扮</span>
              </button>

              {onTakePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleSnapshot();
                  }}
                  className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
                >
                  <PixelUiIcon name="camera" size={15} />
                  <span>地标留影</span>
                </button>
              )}

              {onOpenArcade && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenArcade();
                  }}
                  className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
                >
                  <PixelUiIcon name="arcade" size={15} />
                  <span>游艺厅</span>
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
                  className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
                >
                  <PixelUiIcon name="jukebox" size={15} />
                  <span>点唱机</span>
                </button>
              )}

              {/* Direct Interior Entry + Quick Travel between the 3 Story Landmarks */}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playDoorOpen();
                  onChangeZone(interiorEntryMeta.zone);
                }}
                className="px-btn px-btn-accent flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
              >
                <PixelUiIcon name="door" size={15} />
                <span className="max-w-full truncate">{interiorEntryMeta.label}</span>
              </button>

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
                      className="px-btn flex min-h-[48px] flex-col gap-0.5 px-2 py-1.5"
                    >
                      <PixelUiIcon
                        name={z === 'school' ? 'books' : z === 'zhaosheng' ? 'crown' : 'shield'}
                        size={15}
                      />
                      <span>去{target.shortName}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* =====================================================================
          INTERACTIVE HOTSPOT MODALS
         ===================================================================== */}

      {/* ---------- SCHOOL: 苏晴 · 《重启高三》入口对话 ---------- */}
      {landmark === 'school' &&
        activeModal === 'story_npc' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="苏晴 · 《重启高三》"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            className="px-modal flex max-h-[96%] w-full max-w-xl flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="book" size={16} className="shrink-0" />
                <h3 className="truncate whitespace-nowrap text-sm font-black">苏晴 · 《重启高三》</h3>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name={gaokaoCleared ? 'trophy' : 'sparkle'} size={11} className="shrink-0" />
                  <span>
                    {gaokaoCleared
                      ? '已通关'
                      : gaokaoCheckpoint > 0
                        ? `第 ${Math.min(GAOKAO_STORY_BOOK.acts.length, gaokaoCheckpoint + 1)}/${GAOKAO_STORY_BOOK.acts.length} 幕`
                        : `${GAOKAO_STORY_BOOK.acts.length} 幕`}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card px-3 py-2.5 leading-relaxed font-bold">
                「你也能看见我身旁这道蓝光书页裂隙吗？离高考只剩最后十四天了……上一世我莫名其妙遭遇的离奇变故，至今仍像迷雾一样笼罩在心头。这一次，要和我一起走进考前之夜、揭开真相吗？」
              </div>

              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="star" size={12} />
                  <span>主要出场人物</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>苏晴（主角）</span>
                    </div>
                    <div className="text-[10px] font-bold text-[var(--px-accent)]">银耳雪狐 · 年级第一</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      冷静细腻的学霸少女，带着前世疑惑重返高三
                    </div>
                  </div>
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>苏母</span>
                    </div>
                    <div className="text-[10px] font-bold text-[var(--px-accent)]">银霜狐夫人 · 苏晴母亲</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      操劳顾家的优雅母亲，似乎对身边人存有偏见
                    </div>
                  </div>
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>唐心</span>
                    </div>
                    <div className="text-[10px] font-bold text-[var(--px-accent)]">折耳猫 · 继妹</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      人前乖巧柔弱的继妹，深夜走廊里却藏着秘密
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-card grid grid-cols-3 gap-2 px-2.5 py-2 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">通关状态</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-[var(--px-accent)]">
                    <PixelUiIcon name={gaokaoCleared ? 'trophy' : 'book'} size={12} />
                    <span>{gaokaoCleared ? '已通关' : '待改写'}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">沙雕死法图鉴</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-rose-300 tabular-nums">
                    <PixelUiIcon name="skull" size={12} />
                    <span>
                      {gaokaoDeathsCount} / {gaokaoAllDeaths.length}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">最高幕数</div>
                  <div className="text-xs font-black text-sky-300 tabular-nums">
                    第 {Math.min(GAOKAO_STORY_BOOK.acts.length, gaokaoCheckpoint + 1)} / {GAOKAO_STORY_BOOK.acts.length} 幕
                  </div>
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t-2 border-[var(--px-ink)]/35 bg-[var(--px-bg-2)] px-3 py-2.5">
              <button
                type="button"
                onClick={handleLaunchGaokaoTheater}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-sm"
              >
                <PixelUiIcon name="book" size={14} />
                <span>
                  {gaokaoCleared ? '重温《重启高三》剧情副本' : '开启《重启高三》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- SCHOOL: 高考倒计时牌 ---------- */}
      {landmark === 'school' &&
        activeModal === 'countdown_board' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="绒谷第一学园 · 高考倒计时牌"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black tabular-nums">
                <PixelUiIcon name="notes" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">绒谷第一学园 · 距高考仅剩 30 天</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card p-3 text-center">
                <div className="text-[11px] font-bold tracking-widest text-rose-300">COUNTDOWN TO GAOKAO</div>
                <div className="my-1 font-mono text-3xl font-black text-[var(--px-accent)] tabular-nums">30 DAYS</div>
                <div className="text-[11px] text-[var(--px-muted)]">「乾坤未定，你我皆是绒毛状元！」</div>
              </div>

              {checkinBanner && (
                <div className="px-card border-[var(--px-accent)] p-2.5 text-center">
                  <div className="font-bold text-[var(--px-fg)]">{checkinBanner.message}</div>
                  <div className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] font-black text-emerald-300 tabular-nums">
                    {checkinBanner.rewarded ? (
                      <>
                        <PixelUiIcon name="firework" size={12} />
                        <span>每日学园励志打卡成功！获得 +{checkinBanner.coinsEarned}</span>
                        <PixelUiIcon name="honey" size={12} />
                        <span>蜜罐币！</span>
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>今日励志打卡奖励已领取，干劲再次充满！</span>
                      </>
                    )}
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
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1 py-2 text-xs tabular-nums"
              >
                <PixelUiIcon name="firework" size={13} />
                <span>每日励志打卡（每日首签 +8</span>
                <PixelUiIcon name="honey" size={12} />
                <span>）</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- SCHOOL: 学园光荣榜 ---------- */}
      {landmark === 'school' &&
        activeModal === 'honor_roll' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="学园光荣榜 · 荣誉展示柜"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <PixelUiIcon name="trophy" size={15} className="shrink-0" />
                <h3 className="truncate whitespace-nowrap text-sm font-black">学园光荣榜 · 荣誉展示柜</h3>
                <span className="px-plate shrink-0 text-[10px]">
                  {gaokaoCleared ? '已点亮' : '待解锁'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              {gaokaoCleared ? (
                <div className="px-card border-[var(--px-accent)] p-3 text-center">
                  <div className="flex justify-center">
                    <PixelUiIcon name="trophy" size={26} />
                  </div>
                  <div className="mt-1 text-base font-black text-[var(--px-accent)] tabular-nums">《723分反杀状元匾》</div>
                  <div className="mt-0.5 text-[11px] font-bold text-[var(--px-fg)]">
                    全校总分第一名 · 银耳雪狐「苏晴」 · 已点亮金匾！
                  </div>
                  <div className="px-plate mt-2 inline-flex items-center gap-1 tabular-nums">
                    <PixelUiIcon name="skull" size={12} />
                    <span>
                      沙雕死法图鉴：{gaokaoDeathsCount} / {gaokaoAllDeaths.length}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-card p-3 text-center">
                  <div className="flex justify-center opacity-75">
                    <PixelUiIcon name="lock" size={26} />
                  </div>
                  <div className="mt-1 text-sm font-black text-[var(--px-accent)] tabular-nums">《723分反杀状元匾》待解锁</div>
                  <div className="mt-1 text-[11px] text-[var(--px-muted)]">
                    前往广场右侧与银耳雪狐「苏晴」对话，通关《重启高三》11幕剧情剧场后，这里将高悬你的金字状元匾！
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleLaunchGaokaoTheater}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                <PixelUiIcon name="book" size={14} />
                <span>{gaokaoCleared ? '再次挑战收集全死法图鉴' : '立即开启《重启高三》摘取状元匾！'}</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- SCHOOL: 校门公交站牌 ---------- */}
      {landmark === 'school' &&
        activeModal === 'back_map' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="校门 404 路公交站牌"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black tabular-nums">
                <PixelUiIcon name="compass" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">校门 404 路公交站牌</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs font-black text-[var(--px-fg)]">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playClick();
                  onOpenMap();
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2"
              >
                <PixelUiIcon name="map" size={14} />
                <span>打开绒谷大世界地图</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  onChangeZone('yard');
                }}
                className="px-btn inline-flex w-full items-center justify-center gap-1.5 py-2"
              >
                <PixelUiIcon name="door" size={14} />
                <span>{EDITION.isPureGame ? '乘班车回福瑞小镇' : '乘班车回东东的小屋'}</span>
              </button>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    soundEngine.playDoorOpen();
                    onChangeZone('zhaosheng' as WorldZone);
                  }}
                  className="px-btn inline-flex items-center justify-center gap-1 py-2"
                >
                  <PixelUiIcon name="crown" size={13} />
                  <span>昭盛集团</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    soundEngine.playDoorOpen();
                    onChangeZone('fortress' as WorldZone);
                  }}
                  className="px-btn inline-flex items-center justify-center gap-1 py-2"
                >
                  <PixelUiIcon name="shield" size={13} />
                  <span>雾岭堡垒</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- ZHAOSHENG: 沈昭宁 · 《真假千金》剧情副本档案 ---------- */}
      {landmark === 'zhaosheng' &&
        activeModal === 'story_npc' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="沈昭宁 · 《真假千金》"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            className="px-modal flex max-h-[96%] w-full max-w-xl flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="crown" size={16} className="shrink-0" />
                <h3 className="truncate whitespace-nowrap text-sm font-black">沈昭宁 · 《真假千金》</h3>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name={zhenjiaCleared ? 'crown' : 'sparkle'} size={11} className="shrink-0" />
                  <span>
                    {zhenjiaCleared
                      ? '已通关'
                      : zhenjiaCheckpoint > 0
                        ? `第 ${Math.min(ZHENJIA_STORY_BOOK.acts.length, zhenjiaCheckpoint + 1)}/${ZHENJIA_STORY_BOOK.acts.length} 幕`
                        : `${ZHENJIA_STORY_BOOK.acts.length} 幕`}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card px-3 py-2 leading-relaxed font-bold">
                「你好，旅人。我是沈昭宁。流落在外二十年后，我终于重新站在这座昭盛大楼与沈宅门前。灯光璀璨的豪门背后究竟藏着什么风波——要随我一起踏入这场迷局吗？」
              </div>

              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="star" size={12} />
                  <span>主要出场人物</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>沈昭宁</span>
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-accent)]">曜石黑豹 · 归来真千金</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      阔别二十年重返沈家的黑豹少女，沉着寡言，眉眼间藏着不为人知的底气。
                    </p>
                  </div>
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>沈建国</span>
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-accent)]">威严云豹 · 昭盛掌门</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      商海沉浮数十年的沈家当家，外表严厉而心思深沉，举手投足皆是筹谋。
                    </p>
                  </div>
                  <div className="px-card p-2">
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>沈蔓</span>
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-accent)]">安哥拉白兔 · 沈家千金</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      在沈家众星捧月长大的柔弱白兔，面对归来的姐姐总带着恰到好处的泪光。
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-card grid grid-cols-3 gap-2 px-2.5 py-2 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">通关状态</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-[var(--px-accent)]">
                    <PixelUiIcon name={zhenjiaCleared ? 'crown' : 'book'} size={12} />
                    <span>{zhenjiaCleared ? '已通关' : '待揭晓'}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">沙雕死法图鉴</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-rose-300 tabular-nums">
                    <PixelUiIcon name="skull" size={12} />
                    <span>
                      {zhenjiaDeathsCount} / {zhenjiaAllDeaths.length}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">首通奖励</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                    <span>+150</span>
                    <PixelUiIcon name="honey" size={12} />
                  </div>
                </div>
              </div>

              <div className="px-card px-3 py-2">
                <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-accent)]">
                  <PixelUiIcon name="book" size={12} />
                  <span>副本序幕导览</span>
                </div>
                <ul className="space-y-1 text-[11px] leading-relaxed font-bold break-words text-[var(--px-muted)]">
                  <li>◆ 步入冷清与华丽交织的沈家豪宅，亲历归家第一夜的暗流涌动；</li>
                  <li>◆ 在关键时刻自由走位探索并作出抉择，一步步揭开豪门与资本的真相；</li>
                  <li className="flex flex-wrap items-center gap-1">
                    <span>◆ 11 幕高能像素小剧场 + {zhenjiaAllDeaths.length} 种沙雕死法图鉴，通关赢专属荣誉金印与 +150</span>
                    <PixelUiIcon name="honey" size={11} />
                    <span>！</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="shrink-0 border-t-2 border-[var(--px-ink)]/35 bg-[var(--px-bg-2)] px-3 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  setTheaterOpen(true);
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-sm"
              >
                <PixelUiIcon name="crown" size={14} />
                <span>
                  {zhenjiaCleared ? '重温《真假千金》11幕剧场' : '开启《真假千金》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- ZHAOSHENG: 星光许愿喷泉 ---------- */}
      {landmark === 'zhaosheng' &&
        activeModal === 'fountain' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="昭盛星光许愿喷泉"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">昭盛星光许愿喷泉</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <p className="px-card p-3 leading-relaxed font-bold">
                层叠大理石喷泉在星辉下泛起碎钻般的水弧。据说在绒海金融港抛下一枚好运签，今日眼光都会像黑豹总裁一样精准！
              </p>
              {checkinBanner && (
                <div className="px-card border-[var(--px-accent)] p-2.5 text-center">
                  <div className="font-bold text-[var(--px-fg)]">{checkinBanner.message}</div>
                  <div className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] font-black text-emerald-300 tabular-nums">
                    {checkinBanner.rewarded ? (
                      <>
                        <PixelUiIcon name="firework" size={12} />
                        <span>金融港每日打卡成功！获得 +{checkinBanner.coinsEarned}</span>
                        <PixelUiIcon name="honey" size={12} />
                        <span>蜜罐币！</span>
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>今日星光打卡奖励已领取，水花依旧为你闪耀！</span>
                      </>
                    )}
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
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1 py-2 text-xs tabular-nums"
              >
                <PixelUiIcon name="sparkle" size={13} />
                <span>金融港每日许愿打卡（首签 +10</span>
                <PixelUiIcon name="honey" size={12} />
                <span>）</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- ZHAOSHENG: 星穹总裁专车 ---------- */}
      {landmark === 'zhaosheng' &&
        activeModal === 'luxury_car' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="星穹紫金总裁专车 · Z-404"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black tabular-nums">
                <PixelUiIcon name="star" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">星穹紫金总裁专车 · Z-404</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card p-3">
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--px-accent)] tabular-nums">
                  <span>ZHAOSHENG STARLIGHT V12</span>
                  <span>PLATE: Z-404</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--px-muted)]">
                  定制曜石紫金双拼漆面、车载全息股权雷达与防偷拍隐私玻璃。后座还放着一份尚未拆封的《昭盛董事局紧急议案》！
                </p>
              </div>
              {carHornCount > 0 && (
                <div className="px-card inline-flex w-full items-center justify-center gap-1.5 border-[var(--px-accent)] px-3 py-2 text-center font-black text-[var(--px-accent)] tabular-nums">
                  <PixelUiIcon name="music" size={13} />
                  <span>滴嘟——星穹和弦礼宾灯闪烁！（已测试 {carHornCount} 次，保安大叔敬了个礼）</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  setCarHornCount((c) => c + 1);
                  koiRef.current?.burst(0.84, 0.78, '#fbbf24', { count: 20 });
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                <PixelUiIcon name="sparkle" size={13} />
                <span>轻触车标 · 触发星穹迎宾灯效</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- ZHAOSHENG: 昭盛大厅股权公示屏 ---------- */}
      {landmark === 'zhaosheng' &&
        activeModal === 'tower_lobby' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="昭盛大厅 · 实时股权与商战线索"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black">
                <PixelUiIcon name="news" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">昭盛大厅 · 实时股权与商战线索</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card p-2.5 font-mono text-[11px] text-emerald-300">
                <div>ZHAOSHENG 昭盛绒光 ▲ 今日领涨绒海金融港</div>
                <div className="mt-1 text-[var(--px-accent)]">STATUS: 年度股东盛典筹备中 · 敬请期待</div>
              </div>
              <div className="px-card space-y-1.5 p-2.5 text-[11px] font-bold">
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-[var(--px-muted)]">
                    <PixelUiIcon name="hall" size={12} />
                    <span>集团总部</span>
                  </span>
                  <span className="font-black text-[var(--px-fg)]">绒海市金融港核心区</span>
                </div>
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-[var(--px-muted)]">
                    <PixelUiIcon name="crown" size={12} />
                    <span>现任掌门</span>
                  </span>
                  <span className="font-black text-[var(--px-accent)]">沈建国（云豹董事长）</span>
                </div>
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-[var(--px-muted)]">
                    <PixelUiIcon name="lock" size={12} />
                    <span>机密档案室</span>
                  </span>
                  <span className="font-black text-[var(--px-fg)]">仅限剧情副本内亲自探索</span>
                </div>
              </div>
              <p className="flex items-start gap-1.5 text-[11px] font-bold text-[var(--px-muted)]">
                <PixelUiIcon name="guide" size={12} className="mt-0.5 shrink-0" />
                <span>提示：前往广场右侧与黑豹少女「沈昭宁」对话，亲身走进《真假千金》11 幕商战迷局吧！</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  onChangeZone('zhaosheng_interior');
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                <PixelUiIcon name="door" size={14} />
                <span>步入晶辉大堂内部</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- FORTRESS: 林越与爷爷 · 《末世重生》剧情副本档案 ---------- */}
      {landmark === 'fortress' &&
        activeModal === 'story_npc' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="林越与爷爷 · 《末世重生》"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            className="px-modal max-h-[96%] w-full max-w-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap [@media(min-height:521px)_and_(max-height:660px)]:!py-1.5 [@media(max-height:520px)]:!py-1">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="shield" size={16} className="shrink-0" />
                <h3 className="truncate whitespace-nowrap text-sm font-black">林越与爷爷 · 《末世重生》</h3>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name={moshiCleared ? 'shield' : 'sparkle'} size={11} className="shrink-0" />
                  <span>
                    {moshiCleared
                      ? '已通关'
                      : moshiCheckpoint > 0
                        ? `第 ${Math.min(MOSHI_STORY_BOOK.acts.length, moshiCheckpoint + 1)}/${MOSHI_STORY_BOOK.acts.length} 幕`
                        : `${MOSHI_STORY_BOOK.acts.length} 幕`}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs text-[var(--px-fg)] [@media(max-height:600px)]:space-y-1.5 [@media(max-height:600px)]:p-2">
              <div className="px-card px-2.5 py-1.5 leading-snug font-bold">
                「林越：手机日历跳回了灾变降临前的整整 72 小时……趁现在天色还亮、街道尚且平静，我必须立刻赶回雾岭老宅陪伴爷爷！你愿意陪我一起度过这惊心动魄的三天倒计时吗？」
              </div>

              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="star" size={12} />
                  <span>主要出场人物</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <div className="px-card p-1.5 sm:p-2">
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>林越（主角）</span>
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-accent)]">热血柴犬 · 重返灾前72小时</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      带着前世记忆醒来的柴犬青年，行动力拉满，一心只想护住相依为命的爷爷。
                    </p>
                  </div>
                  <div className="px-card p-1.5 sm:p-2">
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="paw" size={12} />
                      <span>林爷爷</span>
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-accent)]">白眉老柴犬 · 退伍老工兵</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                      守着雾岭三层老宅半辈子的硬朗老爷子，手艺精湛，满心疼爱相依为命的孙子。
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-card grid grid-cols-3 gap-2 px-2 py-1.5 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">通关状态</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-[var(--px-accent)]">
                    <PixelUiIcon name={moshiCleared ? 'shield' : 'book'} size={12} />
                    <span>{moshiCleared ? '已通关' : '待固守'}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">沙雕死法图鉴</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-rose-300 tabular-nums">
                    <PixelUiIcon name="skull" size={12} />
                    <span>
                      {moshiDeathsCount} / {moshiAllDeaths.length}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">首通奖励</div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                    <span>+150</span>
                    <PixelUiIcon name="honey" size={12} />
                  </div>
                </div>
              </div>

              <div className="px-card px-2.5 py-1.5">
                <div className="mb-0.5 inline-flex items-center gap-1 text-[10.5px] font-black text-[var(--px-accent)]">
                  <PixelUiIcon name="chest" size={11} />
                  <span>副本序幕导览</span>
                </div>
                <ul className="space-y-0.5 text-[10.5px] leading-snug font-bold break-words text-[var(--px-muted)]">
                  <li>◆ 灾前 72 小时争分夺秒：规划物资筹备与老宅防线；</li>
                  <li>◆ 灾变危机接踵而至，每次取舍都将改写爷孙命运；</li>
                  <li className="flex flex-wrap items-center gap-1">
                    <span>◆ 11 幕像素求生 + {moshiAllDeaths.length} 种死法图鉴，通关赢</span>
                    <PixelUiIcon name="shield" size={11} />
                    <span>曙光钢铁盾 &amp; +150</span>
                    <PixelUiIcon name="honey" size={11} />
                    <span>！</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="shrink-0 border-t-2 border-[var(--px-ink)]/35 bg-[var(--px-bg-2)] px-3 py-2 [@media(max-height:600px)]:px-2.5 [@media(max-height:600px)]:py-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  soundEngine.playDoorOpen();
                  setTheaterOpen(true);
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-1.5 text-sm [@media(max-height:600px)]:py-1 [@media(max-height:600px)]:text-xs"
              >
                <PixelUiIcon name="shield" size={14} />
                <span>
                  {moshiCleared ? '重温《末世重生》11幕剧场' : '开启《末世重生》剧情副本'}
                </span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- FORTRESS: 72小时物资囤积箱 ---------- */}
      {landmark === 'fortress' &&
        activeModal === 'supply_crates' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="72小时物资囤积箱"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black tabular-nums">
                <PixelUiIcon name="chest" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">72小时物资囤积箱</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <p className="px-card p-3 leading-relaxed font-bold">
                院子里码得整整齐齐的军绿木箱、成排矿泉水、红十字急救箱和午餐肉罐头山——强迫症看了都极度舒适！
              </p>
              {checkinBanner && (
                <div className="px-card border-[var(--px-accent)] p-2.5 text-center">
                  <div className="font-bold text-[var(--px-fg)]">{checkinBanner.message}</div>
                  <div className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] font-black text-emerald-300 tabular-nums">
                    {checkinBanner.rewarded ? (
                      <>
                        <PixelUiIcon name="firework" size={12} />
                        <span>每日清点物资完成！获得 +{checkinBanner.coinsEarned}</span>
                        <PixelUiIcon name="honey" size={12} />
                        <span>蜜罐币！</span>
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>今日清点奖励已领取，所有物资完好无损！</span>
                      </>
                    )}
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
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1 py-2 text-xs tabular-nums"
              >
                <PixelUiIcon name="notes" size={13} />
                <span>帮林越每日清点物资（首签 +10</span>
                <PixelUiIcon name="honey" size={12} />
                <span>）</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- FORTRESS: 屋顶太阳能菜园 ---------- */}
      {landmark === 'fortress' &&
        activeModal === 'solar_garden' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="屋顶太阳能菜园监控终端"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black">
                <PixelUiIcon name="spring" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">屋顶太阳能菜园监控终端</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card grid grid-cols-2 gap-2 p-2.5">
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">光伏储能电量</div>
                  <div className="inline-flex items-center gap-1 font-mono text-base font-black text-[var(--px-accent)] tabular-nums">
                    <PixelUiIcon name="sparkle" size={14} />
                    <span>{solarPowerPct}%</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--px-muted)]">温室恒温状态</div>
                  <div className="text-xs font-black text-emerald-300 tabular-nums">{solarTempC}</div>
                </div>
              </div>
              <div className="px-card flex items-start gap-1.5 p-2.5 text-[11px] font-bold">
                <PixelUiIcon name="spring" size={12} className="mt-0.5 shrink-0" />
                <span>在培作物：雾岭小番茄（即将挂果）、水培奶油白菜（鲜嫩可摘）、清香薄荷草。</span>
              </div>
              {solarChecked && (
                <div className="px-card inline-flex w-full items-center justify-center gap-1.5 border-emerald-400 px-3 py-2 text-center font-black text-emerald-300">
                  <PixelUiIcon name="sun" size={13} />
                  <span>已帮爷爷拂去光伏板上的灰尘与落叶，发电效率瞬间拉满！</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playHeal();
                  setSolarChecked(true);
                  vfxRef.current.spawnSparkBurst(232, 222, '#38bdf8', 14, '光伏电控箱效率 100%！');
                  koiRef.current?.burst(0.45, 0.25, '#4ade80', { count: 22 });
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                <PixelUiIcon name="sparkle" size={13} />
                <span>清理屋顶光伏板并给小番茄浇水</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ---------- FORTRESS: 焊死钢铁大门 ---------- */}
      {landmark === 'fortress' &&
        activeModal === 'gate_barricade' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="焊死钢铁大门 · 堡垒防御读数"
            data-landmark-inline-dialog="true"
            data-px-theme={landmark}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleInlineBackdropMouseDown}
            onClick={(e) => handleInlineBackdropClick(e, () => setActiveModal(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
              <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-black">
                <PixelUiIcon name="shield" size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">焊死钢铁大门 · 堡垒防御读数</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs text-[var(--px-fg)] [@media(max-height:660px)]:space-y-2 [@media(max-height:660px)]:p-2.5">
              <div className="px-card space-y-1.5 p-2.5 font-mono text-[11px] tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--px-muted)]">主门防御评级</span>
                  <span className="font-black text-emerald-400">998 / 1000（SSS级）</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--px-muted)]">焊接工艺</span>
                  <span className="text-sky-300">老柴爷爷双层工字钢满焊</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--px-muted)]">防尸抗冲击</span>
                  <span className="text-[var(--px-accent)]">尸潮狂撞纹丝不动</span>
                </div>
              </div>
              {gateKnockCount > 0 && (
                <div className="px-card inline-flex w-full items-center justify-center gap-1.5 border-[var(--px-accent)] px-3 py-2 text-center font-black text-[var(--px-accent)] tabular-nums">
                  <PixelUiIcon name="shield" size={13} />
                  <span>咚！咚！纹丝不动！（已敲击测试 {gateKnockCount} 次，手稍微有点震麻哈哈）</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playJump();
                  setGateKnockCount((c) => c + 1);
                  koiRef.current?.burst(0.1, 0.7, '#facc15', { count: 16 });
                }}
                className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                <PixelUiIcon name="shield" size={13} />
                <span>敲击测试双层焊死钢板</span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== FULLSCREEN STORY THEATER OVERLAY (ALL 3 PLAYABLE 11-ACT STORY DUNGEONS!) ========== */}
      {theaterOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={LANDMARK_STORY_BOOKS[landmark].title}
            data-gamepad-scope="modal"
            className="fixed inset-0 z-[70] bg-black"
          >
            <StoryTheaterGame
              key={LANDMARK_STORY_BOOKS[landmark].id}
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
          </div>,
          document.body
        )}
    </div>
  );
}
