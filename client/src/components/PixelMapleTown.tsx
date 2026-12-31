import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import { PixelPortrait, PixelTypewriterText, StorySpeakerPortrait } from './PixelPortrait';
import { DEFAULT_CHARACTER_NAMES, type CharacterConfig, type PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import { createCompanionFollowMemory, stepCompanionPetFollow } from '../lib/companionFollow';
import {
  MAPLE_COLLISION,
  MAPLE_EMA_WISHES,
  MAPLE_H,
  MAPLE_HOTSPOTS,
  MAPLE_NPCS,
  MAPLE_TAIYAKI_MENU,
  MAPLE_UMBRELLA_WORKS,
  MAPLE_W,
  disposeMapleTownSceneCaches,
  drawMapleBridgeFrontRail,
  drawMapleTaiyakiStool,
  drawMapleViewingBench,
  drawNPC_FoxMiko,
  drawNPC_RaccoonArtisan,
  renderMapleForegroundParticles,
  renderMapleLightingPass,
  renderMapleTownScene,
  type MapleBurstLeaf,
  type MapleHotspotDef,
  type MapleNpcProfile,
  type MapleTaiyakiTreat,
  type MapleUmbrellaArt,
} from '../lib/mapleTownScene';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  drawInteractiveWorldCharacter,
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  getPlayerEmoteIconName,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { GAME_SETTINGS_CHANGED_EVENT, loadGameSettings } from '../lib/gameSettings';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { isMapleParadeCleared } from '../lib/mapleParadeScript';
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { drawNb3Sprite, preloadNb3Sprites } from '../lib/nb3SpriteEngine';
import { getFriendBondInfo } from '../lib/friendBonding';
import {
  FRIEND_CAMEO_CHANGED_EVENT,
  isFriendCameoDiscovered,
  triggerFriendCameo,
  type FriendCameoId,
  type TriggerCameoResult,
} from '../lib/friendCameoEvents';
import { FriendCameoDialogCard } from './FriendCameoDialogCard';
import {
  MAIN_STORY_CHANGED_EVENT,
  matchActiveMainStoryNpc,
  openMainStoryNode,
} from '../lib/mainStoryScript';
import {
  drawZoneStoryAndLoreOverlays,
  getActiveStoryCutscene,
  tryInteractZoneStoryOrLore,
} from '../lib/storyArcs/worldOverlayHelper';
import { buildCutsceneStageEntities } from '../lib/storyArcs/cutsceneActorRenderer';

export interface PixelMapleTownProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  spawnFromZone?: WorldZone;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnStation: () => void;
  onOpenMapleParade: () => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
  onTakePhoto?: TakePhoto;
}

type ActiveMaplePanel =
  | null
  | 'taiyaki_menu'
  | 'parade_entrance'
  | 'station_confirm'
  | 'npc_fox_miko'
  | 'npc_raccoon';

const MAPLE_SHRINE_DAILY_KEY = 'dongdong_daily_easter_maple_shrine_v1';
const MAPLE_EXPLORE_KEY = 'dongdong_outer_explore_maple_v1';

const MAPLE_EXPLORE_SPOTS: ReadonlyArray<{ readonly id: string; readonly label: string }> = [
  { id: 'taiyakiStall', label: '鲷鱼烧抹茶摊' },
  { id: 'mapleBench', label: '红叶茶亭长椅' },
  { id: 'umbrellaStall', label: '油纸伞工坊' },
  { id: 'emaRack', label: '古社绘马架' },
  { id: 'lanternParadeGate', label: '赤枫鸟居门' },
  { id: 'fox_miko', label: '赤狐巫女·绯樱' },
];
const MAPLE_EXPLORE_ID_SET = new Set(MAPLE_EXPLORE_SPOTS.map((s) => s.id));

interface MapleExploreState {
  visited: string[];
  rewarded: boolean;
}

function loadMapleExploreState(): MapleExploreState {
  if (typeof window === 'undefined') return { visited: [], rewarded: false };
  try {
    const raw = window.localStorage.getItem(MAPLE_EXPLORE_KEY);
    if (!raw) return { visited: [], rewarded: false };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { visited: [], rewarded: false };
    }
    const rec = parsed as Partial<MapleExploreState>;
    const visited = Array.isArray(rec.visited)
      ? Array.from(new Set(rec.visited.filter((id): id is string => typeof id === 'string' && MAPLE_EXPLORE_ID_SET.has(id))))
      : [];
    return { visited, rewarded: rec.rewarded === true };
  } catch {
    return { visited: [], rewarded: false };
  }
}

function saveMapleExploreState(state: MapleExploreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(MAPLE_EXPLORE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(MAIN_STORY_CHANGED_EVENT));
    return true;
  } catch {
    // ignore storage quota / private mode
    return false;
  }
}

function getMapleTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function claimDailyMapleShrineGift(): {
  status: 'claimed' | 'already' | 'failed';
  rollback: () => void;
} {
  if (typeof window === 'undefined') return { status: 'failed', rollback: () => {} };
  try {
    const today = getMapleTodayKey();
    const prev = window.localStorage.getItem(MAPLE_SHRINE_DAILY_KEY);
    if (typeof prev === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev >= today) {
      return { status: 'already', rollback: () => {} };
    }
    window.localStorage.setItem(MAPLE_SHRINE_DAILY_KEY, today);
    return {
      status: 'claimed',
      rollback: () => {
        try {
          if (prev === null) {
            window.localStorage.removeItem(MAPLE_SHRINE_DAILY_KEY);
          } else {
            window.localStorage.setItem(MAPLE_SHRINE_DAILY_KEY, prev);
          }
        } catch {
          // ignore storage cleanup errors
        }
      },
    };
  } catch {
    return { status: 'failed', rollback: () => {} };
  }
}

function sanitizeMapleTagText(text: string): string {
  return text.replace(/\u{1F36F}/gu, ' 蜜罐币').replace(/\u2728/g, '✦');
}

const PET_MAPLE_LINES = [
  '哇～朱红拱桥下面有橙金小锦鲤在吐泡泡呢！',
  '团子丸烤的红豆鲷鱼烧香喷喷的，口水要流下来啦',
  '天灯飘到月亮旁边，像一盏盏会飞的小太阳',
  '绯樱姐姐的金铃叮当作响，真好听呀',
  '油纸君画的红枫油纸伞转起来像盛开的大红花',
  '飘落的红枫叶落在鼻尖上暖融融的',
];

const BURST_LEAF_PALETTE: readonly [string, string][] = [
  ['#dc2626', '#fca5a5'],
  ['#ef4444', '#fed7aa'],
  ['#ea580c', '#fdba74'],
  ['#f59e0b', '#fef08a'],
  ['#b91c1c', '#f87171'],
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

interface MapleCameoSpot {
  readonly id: FriendCameoId;
  readonly spriteId: string;
  readonly altSpriteId?: string;
  readonly altSpecies?: CharacterConfig['species'];
  readonly altName?: string;
  readonly species: CharacterConfig['species'];
  readonly keepWhenSameSpecies: boolean;
  readonly name: string;
  readonly accent: string;
  readonly x: number;
  readonly y: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly facing: 'left' | 'right';
}

const MAPLE_CAMEOS: readonly MapleCameoSpot[] = [
  {
    id: 'maple_mingsu_cap',
    spriteId: 'town_mingsu',
    altSpriteId: 'town_dongdong',
    altSpecies: 'dongdong',
    altName: '东东',
    species: 'mingsu',
    keepWhenSameSpecies: true,
    name: '溟溯',
    accent: '#facc15',
    x: 182,
    y: 306,
    walkX: 168,
    walkY: 306,
    facing: 'right',
  },
  {
    id: 'maple_rfcui_lantern',
    spriteId: 'town_rf_cuimingzhe',
    altSpriteId: 'town_dongdong',
    altSpecies: 'dongdong',
    altName: '东东',
    species: 'rf_cui',
    keepWhenSameSpecies: true,
    name: '崔铭哲',
    accent: '#60a5fa',
    x: 392,
    y: 314,
    walkX: 376,
    walkY: 314,
    facing: 'left',
  },
  {
    id: 'maple_shrine_lantern_tea',
    spriteId: 'town_xiaoyu',
    altSpriteId: 'town_lingxun',
    altSpecies: 'lingxun',
    altName: '凌巽',
    species: 'xiaoyu',
    keepWhenSameSpecies: true,
    name: '灯下茗谈',
    accent: '#fb923c',
    x: 498,
    y: 326,
    walkX: 482,
    walkY: 326,
    facing: 'left',
  },
];

function isMapleCameoVisible(cameo: MapleCameoSpot, playerSpecies: CharacterConfig['species']): boolean {
  return cameo.keepWhenSameSpecies || playerSpecies !== cameo.species;
}

function resolveMapleCameoName(
  cameo: MapleCameoSpot,
  playerSpecies: CharacterConfig['species']
): string {
  if (cameo.altSpriteId && playerSpecies === cameo.species) {
    return (
      cameo.altName ??
      (cameo.altSpecies ? DEFAULT_CHARACTER_NAMES[cameo.altSpecies] : cameo.name)
    );
  }
  return cameo.name;
}

function drawMapleCameoNamePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  accent: string,
  undiscovered: boolean,
  timeMs: number,
  showFullPill: boolean,
  visBounds?: { minX: number; maxX: number }
) {
  const cx = Math.round(x);
  const topY = Math.round(y - 52);

  if (!showFullPill) {
    if (!undiscovered) return;
    const pulse = Math.floor(timeMs / 280) % 2;
    const sy = topY - (pulse === 0 ? 1 : 0);
    ctx.save();
    try {
      ctx.fillStyle = '#2b1014';
      ctx.fillRect(cx - 2, sy - 2, 5, 5);
      ctx.fillStyle = pulse === 0 ? '#fde047' : '#fbbf24';
      ctx.fillRect(cx - 1, sy - 2, 3, 5);
      ctx.fillRect(cx - 2, sy - 1, 5, 3);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(cx, sy, 1, 1);
    } finally {
      ctx.restore();
    }
    return;
  }

  const minBound = visBounds ? visBounds.minX : 4;
  const maxBound = visBounds ? visBounds.maxX : 636;
  if (visBounds && (cx < minBound - 16 || cx > maxBound + 16)) {
    return;
  }

  ctx.save();
  try {
    ctx.font = 'bold 10px "FurryPixel", monospace';
    const textW = Math.ceil(ctx.measureText(label).width);
    const diamondW = 6;
    const sparkW = undiscovered ? 7 : 0;
    const padX = 5;
    const pillW = Math.max(36, padX * 2 + diamondW + textW + sparkW);
    const pillH = 15;
    const rawBx = Math.round(cx - pillW / 2);
    const bx =
      minBound <= maxBound - pillW
        ? Math.max(minBound, Math.min(maxBound - pillW, rawBx))
        : Math.round((minBound + maxBound - pillW) / 2);
    const by = Math.round(y - 67);

    ctx.fillStyle = 'rgba(24, 8, 10, 0.72)';
    ctx.fillRect(bx + 1, by + 1, pillW, pillH);

    ctx.fillStyle = 'rgba(43, 16, 20, 0.95)';
    ctx.fillRect(bx, by, pillW, pillH);

    const borderColor = undiscovered ? '#fde047' : accent;
    ctx.fillStyle = borderColor;
    ctx.fillRect(bx, by, pillW, 1);
    ctx.fillRect(bx, by + pillH - 1, pillW, 1);
    ctx.fillRect(bx, by, 1, pillH);
    ctx.fillRect(bx + pillW - 1, by, 1, pillH);

    const notchX = Math.round(Math.max(bx + 6, Math.min(bx + pillW - 6, cx)));
    ctx.fillRect(notchX - 1, by + pillH, 3, 1);
    ctx.fillRect(notchX, by + pillH + 1, 1, 1);

    // Crisp 4x4 pixel diamond
    const dx = bx + padX;
    const dy = by + 5;
    ctx.fillStyle = accent;
    ctx.fillRect(dx + 1, dy, 2, 1);
    ctx.fillRect(dx, dy + 1, 4, 2);
    ctx.fillRect(dx + 1, dy + 3, 2, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(dx + 1, dy + 1, 1, 1);

    ctx.fillStyle = '#fff7ed';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, dx + diamondW, by + 8);

    if (undiscovered) {
      const sx = bx + pillW - padX - 2;
      const sy = by + 7;
      const pulse = Math.floor(timeMs / 240) % 2;
      ctx.fillStyle = pulse === 0 ? '#fde047' : '#f59e0b';
      ctx.fillRect(sx - 1, sy, 3, 1);
      ctx.fillRect(sx, sy - 1, 1, 3);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(sx, sy, 1, 1);
    }
  } finally {
    ctx.restore();
  }
}

function hasVisibleDialog(excludeSelector?: string): boolean {
  const dialogs = getFreshVisibleDialogs(true);
  if (!excludeSelector) return dialogs.length > 0;
  return dialogs.some((el) => !el.closest(excludeSelector));
}

function blurFocusedButtonElement(): void {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (
    active.tagName === 'INPUT' ||
    active.tagName === 'TEXTAREA' ||
    active.tagName === 'SELECT' ||
    active.isContentEditable
  ) {
    return;
  }
  if (active.matches('button, [role="button"]') || active.closest('button, [role="button"]')) {
    active.blur();
  }
}

export function PixelMapleTown({
  character,
  pet,
  skyMode,
  spawnFromZone,
  onCycleSky,
  onOpenMap,
  onReturnStation,
  onOpenMapleParade,
  onOpenArcade: _onOpenArcade,
  onOpenPhoto,
  onTakePhoto,
}: PixelMapleTownProps) {
  // Reserved for future hub-level arcade shortcut; Photo studio is wired in the top-right HUD.
  void _onOpenArcade;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const needsCameraSnapRef = useRef<boolean>(true);
  const wasScrollableRef = useRef(false);
  const lastScrollMetricsRef = useRef({
    scrollW: 0,
    clientW: 0,
    scrollL: 0,
    maxScroll: 0,
    measured: false,
    canPanLeft: false,
    canPanRight: false,
    visMin: 0,
    visMax: MAPLE_W,
    visClipped: false,
    lastVisCommitAt: 0,
    lastScrollMoveAt: 0,
    visSettleTimer: null as number | null,
  });
  const [canPan, setCanPan] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [visWorldX, setVisWorldX] = useState<{ min: number; max: number; clipped: boolean }>({
    min: 0,
    max: MAPLE_W,
    clipped: false,
  });
  const stageSvgRef = useRef<SVGSVGElement | null>(null);
  const stageSvgRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  const refreshStageSvgRect = useCallback((svgEl?: SVGSVGElement | null) => {
    const target = svgEl ?? stageSvgRef.current;
    if (!target) return stageSvgRectRef.current;
    const r = target.getBoundingClientRect();
    const next = { left: r.left, top: r.top, width: r.width, height: r.height };
    stageSvgRectRef.current = next;
    return next;
  }, []);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Core UI & HUD state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [exploreState, setExploreState] = useState<MapleExploreState>(() => loadMapleExploreState());
  const [mapleParadeCleared, setMapleParadeCleared] = useState<boolean>(() => isMapleParadeCleared());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveMaplePanel>(null);
  const [selectedTaiyaki, setSelectedTaiyaki] = useState<MapleTaiyakiTreat | null>(null);
  const [selectedUmbrella, setSelectedUmbrella] = useState<MapleUmbrellaArt | null>(
    MAPLE_UMBRELLA_WORKS[0]
  );
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [cameoResult, setCameoResult] = useState<TriggerCameoResult | null>(null);

  // Smart spawn point based on where the player arrived from
  const initialSpawn =
    spawnFromZone === 'maple_parade'
      ? { x: 568, y: 282, facing: 'left' as const, petX: 542, petY: 286 }
      : { x: 108, y: 294, facing: 'right' as const, petX: 80, petY: 300 };

  // Mutable animation refs for silky 60fps loop
  const avatarRef = useRef({
    x: initialSpawn.x,
    y: initialSpawn.y,
    facing: initialSpawn.facing as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: initialSpawn.petX,
    y: initialSpawn.petY,
    facing: initialSpawn.facing as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<MapleHotspotDef | null>(null);
  const pendingNpcRef = useRef<'fox_miko' | null>(null);
  const pendingCameoRef = useRef<MapleCameoSpot | null>(null);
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
  const emoteBarOpenRef = useRef<boolean>(false);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const emaWishAtRef = useRef<number | null>(null);
  const burstLeavesRef = useRef<MapleBurstLeaf[]>([]);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);
  const weatherParticlesEnabledRef = useRef<boolean>(loadGameSettings().weatherParticlesEnabled);

  const hoveredIdRef = useRef<string | null>(null);
  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const exploreStateRef = useRef<MapleExploreState>(exploreState);
  const activePanelRef = useRef<ActiveMaplePanel>(null);
  const cameoResultRef = useRef<TriggerCameoResult | null>(null);
  const cameoDiscoveredRef = useRef<Record<string, boolean>>({
    maple_mingsu_cap: isFriendCameoDiscovered('maple_mingsu_cap'),
    maple_rfcui_lantern: isFriendCameoDiscovered('maple_rfcui_lantern'),
    maple_shrine_lantern_tea: isFriendCameoDiscovered('maple_shrine_lantern_tea'),
  });
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const mapleParadeClearedRef = useRef<boolean>(mapleParadeCleared);

  hoveredIdRef.current = hoveredId;
  exploreStateRef.current = exploreState;
  activePanelRef.current = activePanel;
  emoteBarOpenRef.current = emoteBarOpen;
  cameoResultRef.current = cameoResult;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  mapleParadeClearedRef.current = mapleParadeCleared;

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

  const recordMapleExploreSpot = useCallback(
    (spotId: string) => {
      if (!MAPLE_EXPLORE_ID_SET.has(spotId)) return;
      const prev = exploreStateRef.current;
      const alreadyVisited = prev.visited.includes(spotId);
      if (alreadyVisited && prev.rewarded) return;
      const nextVisited = alreadyVisited ? prev.visited : [...prev.visited, spotId];
      const justCompleted = !prev.rewarded && nextVisited.length >= MAPLE_EXPLORE_SPOTS.length;
      const nextState: MapleExploreState = {
        visited: nextVisited,
        rewarded: prev.rewarded || justCompleted,
      };
      if (!saveMapleExploreState(nextState)) {
        exploreStateRef.current = prev;
        setExploreState(prev);
        if (justCompleted) {
          soundEngine.playHurt();
          showToast('本地存储空间不足，赤枫镇探索圆满奖励未能写入存档，请先清理浏览器存储后重试。');
        }
        return;
      }
      exploreStateRef.current = nextState;
      setExploreState(nextState);
      if (justCompleted) {
        const credit = tryAddTownHoneyCoins(20, { skipArcadeMultiplier: true });
        if (!credit.ok) {
          exploreStateRef.current = prev;
          setExploreState(prev);
          saveMapleExploreState(prev);
          setCoins(credit.coins);
          soundEngine.playHurt();
          showToast('本地存储空间不足，赤枫镇探索圆满 +20 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
          return;
        }
        setCoins(credit.coins);
        soundEngine.playSecretUnlock();
        const av = avatarRef.current;
        vfxRef.current.spawnFeedbackPill(av.x, av.y - 34, '★ 赤枫镇探索圆满！+20 蜜罐币', '#fde047');
        koiRef.current?.victoryShower(0.5, 0.25, 34);
        showToast(
          `★ 赤枫镇探索圆满！已走遍全部 ${MAPLE_EXPLORE_SPOTS.length} 处秋日风物，获赠 +20 蜜罐币！`
        );
      }
    },
    [showToast]
  );

  /** Spawn crisp layered crimson & gold maple leaf shower particles! */
  const spawnMapleLeafShower = useCallback((originX: number, originY: number, count: number) => {
    const arr = burstLeavesRef.current;
    for (let i = 0; i < count; i++) {
      const [color, hiColor] = BURST_LEAF_PALETTE[i % BURST_LEAF_PALETTE.length];
      arr.push({
        x: originX + (Math.random() - 0.5) * 68,
        y: originY - 24 + (Math.random() - 0.5) * 24,
        vx: -18 + Math.random() * 36,
        vy: 14 + Math.random() * 20,
        life: 0,
        maxLife: 1.9 + Math.random() * 1.1,
        color,
        hiColor,
        phase: Math.random() * Math.PI * 2,
        size: i % 3 === 0 ? 1.8 : 1.3,
      });
    }
    if (arr.length > 96) {
      arr.splice(0, arr.length - 96);
    }
  }, []);

  /** Anti-Stuck Safe Exit: always restore player to verified walkable flagstone ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, MAPLE_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, MAPLE_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, MAPLE_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = 108;
        av.y = 294;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, MAPLE_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, MAPLE_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: 108, y: 294 };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Preload NB3 cameo friend sprites & sync discovery markers
  useEffect(() => {
    preloadNb3Sprites(['town_mingsu', 'town_rf_cuimingzhe', 'town_xiaoyu', 'town_lingxun', 'town_dongdong']);
    const syncCameos = () => {
      cameoDiscoveredRef.current = {
        maple_mingsu_cap: isFriendCameoDiscovered('maple_mingsu_cap'),
        maple_rfcui_lantern: isFriendCameoDiscovered('maple_rfcui_lantern'),
        maple_shrine_lantern_tea: isFriendCameoDiscovered('maple_shrine_lantern_tea'),
      };
    };
    syncCameos();
    window.addEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
    return () => window.removeEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
  }, []);

  const triggerMapleCameo = useCallback((cameo: MapleCameoSpot) => {
    const secretConditionMet =
      cameo.id === 'maple_mingsu_cap'
        ? characterRef.current.species === 'mingsu' || getFriendBondInfo('mingsu').isMax
        : cameo.id === 'maple_shrine_lantern_tea'
          ? skyModeRef.current === 'night' || mapleParadeClearedRef.current
          : false;
    const result = triggerFriendCameo(cameo.id, { secretConditionMet });
    cameoDiscoveredRef.current[cameo.id] = true;
    setCoins(getTownHoneyCoins());
    vfxRef.current.spawnSparkBurst(cameo.x, cameo.y - 24, cameo.accent, 12);
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(cameo.x / MAPLE_W, (cameo.y - 20) / MAPLE_H, '#fde047', {
        count: 22,
        withPaw: true,
      });
    }
    setCameoResult(result);
  }, []);

  const triggerMapleCameoRef = useRef(triggerMapleCameo);
  triggerMapleCameoRef.current = triggerMapleCameo;

  // Subscribe to BGM status, unified Honey Coin updates & maple_parade purification status
  useEffect(() => {
    setMapleParadeCleared(isMapleParadeCleared());
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setMapleParadeCleared(isMapleParadeCleared());
      const nextExplore = loadMapleExploreState();
      exploreStateRef.current = nextExplore;
      setExploreState((prev) =>
        prev.rewarded === nextExplore.rewarded &&
        prev.visited.length === nextExplore.visited.length &&
        prev.visited.every((id, idx) => id === nextExplore.visited[idx])
          ? prev
          : nextExplore
      );
    };
    const syncGameSettings = () => {
      weatherParticlesEnabledRef.current = loadGameSettings().weatherParticlesEnabled;
    };
    const onSlotChanged = () => {
      onCoinsChanged();
      syncGameSettings();
      cameoDiscoveredRef.current = {
        maple_mingsu_cap: isFriendCameoDiscovered('maple_mingsu_cap'),
        maple_rfcui_lantern: isFriendCameoDiscovered('maple_rfcui_lantern'),
        maple_shrine_lantern_tea: isFriendCameoDiscovered('maple_shrine_lantern_tea'),
      };
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      keysRef.current.clear();
      clearGamepadDirs();
      petBubbleRef.current = null;
      activeEmoteRef.current = null;
      emaWishAtRef.current = null;
      burstLeavesRef.current = [];
      vfxRef.current.clear();
      clearPlayerActionRef.current();
      setToastMsg(null);
      setActivePanel(null);
      setEmoteBarOpen(false);
      setSelectedTaiyaki(null);
      setSelectedUmbrella(MAPLE_UMBRELLA_WORKS[0]);
      setNpcQuoteIdx(0);
      setCameoResult(null);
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
        key === 'furry_town_settings_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncGameSettings();
      }
      if (
        key === null ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_active_slot_v1' ||
        key === MAPLE_EXPLORE_KEY ||
        key === 'dongdong_maple_parade_v1'
      ) {
        onCoinsChanged();
      }
    };
    syncGameSettings();
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, syncGameSettings);
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    window.addEventListener('focus', onCoinsChanged);
    window.addEventListener('storage', onStorage);
    const interval = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      onCoinsChanged();
    }, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, syncGameSettings);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      window.removeEventListener('focus', onCoinsChanged);
      window.removeEventListener('storage', onStorage);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      disposeMapleTownSceneCaches();
    };
  }, []);

  const stationConfirmReturnFocusRef = useRef<HTMLElement | null>(null);
  const stationConfirmDefaultBtnRef = useRef<HTMLButtonElement | null>(null);
  const isStationConfirmOpen = activePanel === 'station_confirm';
  useEffect(() => {
    if (!isStationConfirmOpen || typeof document === 'undefined') return;
    stationConfirmReturnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      stationConfirmDefaultBtnRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      const returnEl = stationConfirmReturnFocusRef.current;
      stationConfirmReturnFocusRef.current = null;
      if (returnEl && returnEl.isConnected) {
        returnEl.focus({ preventScroll: true });
      }
    };
  }, [isStationConfirmOpen]);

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

  const syncMapleViewport = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== MAPLE_W) {
        m.visMin = 0;
        m.visMax = MAPLE_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== MAPLE_W
            ? { min: 0, max: MAPLE_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * MAPLE_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * MAPLE_W) * 2) / 2;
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
              syncMapleViewportRef.current(true);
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
        (avatarRef.current.x / MAPLE_W) * m.scrollW - m.clientW / 2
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
    refreshStageSvgRect();
    syncMapleViewport(true);
  }, [measureScrollMetrics, refreshStageSvgRect, syncMapleViewport]);

  const syncMapleViewportRef = useRef(syncMapleViewport);
  syncMapleViewportRef.current = syncMapleViewport;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panBy = useCallback((dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }, [measureScrollMetrics]);

  // Center panoramic viewport on player + keep SVG rect & visWorldX synced across resize/scroll (zero 60Hz DOM layout thrashing)
  useEffect(() => {
    const svgEl = stageSvgRef.current;
    const scrollEl = stageScrollRef.current;
    needsCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsCameraSnapRef.current = false;
        }
      } else {
        refreshStageSvgRect(svgEl);
        syncMapleViewport(true);
      }
    };
    const syncViewport = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsCameraSnapRef.current = false;
        return;
      }
      refreshStageSvgRect(svgEl);
      syncMapleViewport(true);
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      const prevScrollL = m.scrollL;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
        refreshStageSvgRect(svgEl);
      } else {
        const nextScrollL = scrollEl.scrollLeft;
        m.scrollL = nextScrollL;
        if (Math.abs(nextScrollL - prevScrollL) > 1.5) {
          refreshStageSvgRect(svgEl);
        } else if (stageSvgRectRef.current.width > 0) {
          stageSvgRectRef.current.left -= nextScrollL - prevScrollL;
        }
      }
      syncMapleViewport(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsCameraSnapRef.current = false;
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
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncViewport);
      if (scrollEl) {
        ro.observe(scrollEl);
        if (scrollEl.firstElementChild) {
          ro.observe(scrollEl.firstElementChild);
        }
      }
      if (svgEl) ro.observe(svgEl);
    }
    window.addEventListener('resize', syncViewport, { passive: true });
    scrollEl?.addEventListener('scroll', onStageScroll, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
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
  }, [centerCameraOnPlayer, measureScrollMetrics, refreshStageSvgRect, syncMapleViewport]);

  const triggerEmote = useCallback((emoteId: PlayerEmoteId) => {
    soundEngine.playClick();
    activeEmoteRef.current = {
      id: emoteId,
      startedAt: performance.now(),
      expiresAt: performance.now() + PLAYER_EMOTE_DURATION_MS,
    };
    setEmoteBarOpen(false);
  }, []);

  // Execute hotspot interaction with authentic physical poses & rewards
  const activateHotspot = useCallback(
    (spot: MapleHotspotDef) => {
      setEmoteBarOpen(false);
      const now = performance.now();

      if (spot.id === 'mapleStation') {
        soundEngine.playClick();
        setActivePanel('station_confirm');
        return;
      }

      if (spot.id === 'taiyakiStall') {
        // 团子丸鲷鱼烧抹茶摊: sit on wooden stool, sip warm matcha + taiyaki + daily +10 蜜罐币!
        const reward = claimDailyActivityReward('maple_taiyaki' as DailyCozyActivityId, 10, 2);
        setCoins(reward.coinsTotal);

        startPlayerAction({
          kind: 'sip_tea',
          x: 210,
          y: 262,
          facing: 'left',
          startedAt: now,
          cupColor: '#15803d',
          label: '品尝热抹茶与鲷鱼烧中',
          secondaryLabel: '和团子丸聊聊',
          propId: 'taiyakiStall',
        });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnFeedbackPill(210, 226,`热鲷鱼烧配抹茶！+${reward.coinsEarned} 蜜罐币`,'#fde047');
          koiRef.current?.burst(0.33, 0.72, '#f97316', { count: 22, withPaw: true });
          showToast(
            `团子丸递来刚烤好的红豆鲷鱼烧与热抹茶！获得 +${reward.coinsEarned} 蜜罐币（今日秋日补贴 ${reward.usedToday}/${reward.dailyLimit}）`
          );
        } else if (reward.remainingToday > 0) {
          soundEngine.playHurt();
          showToast(
            '本地存储空间不足，今日秋日鲷鱼烧补贴 +10 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。'
          );
        } else {
          soundEngine.playHeal();
          vfxRef.current.spawnFeedbackPill(210, 226,'现点热抹茶与鲷鱼烧，香气四溢～','#86efac');
          koiRef.current?.burst(0.33, 0.72, '#fb923c', { count: 14 });
          showToast('团子丸：“汪！再来一尾酥脆鲷鱼烧配热抹茶吧～（今日秋日蜜罐币补贴已领完）”');
        }
        recordMapleExploreSpot('taiyakiStall');
        return;
      }

      if (spot.id === 'mapleBench') {
        recordMapleExploreSpot('mapleBench');
        // 红叶茶亭木长椅: sit overlooking the Koi Stream & Vermilion Drum Bridge!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: 222,
          y: 316,
          facing: 'right',
          startedAt: now,
          label: '桥畔赏枫听溪',
          secondaryLabel: '轻摇红枫树',
          propId: 'mapleBench',
        });
        vfxRef.current.spawnFeedbackPill(222, 276,'桥畔小坐，静观锦鲤戏溪～','#fbbf24');
        return;
      }

      if (spot.id === 'umbrellaStall') {
        recordMapleExploreSpot('umbrellaStall');
        // 油纸伞小摊 · 浣熊纸伞匠「油纸君」
        const storyHit = matchActiveMainStoryNpc('maple_town', 'npc_raccoon');
        if (storyHit && storyHit.gateSatisfied) {
          soundEngine.playPageTurn();
          openMainStoryNode(storyHit.node.id);
          return;
        }
        soundEngine.playClick();
        spawnMapleLeafShower(402, 240, 14);
        vfxRef.current.spawnPetalShower(402, 248, 12,'油纸君：红枫油纸伞刚上完桐油！');
        koiRef.current?.burst(0.62, 0.65, '#fb7185', { count: 18 });
        setNpcQuoteIdx(0);
        setActivePanel('npc_raccoon');
        return;
      }

      if (spot.id === 'emaRack') {
        // 古社绘马祈愿架: gentle wind-chime SFX + autumn fortune + once-per-day +8 蜜罐币 maple leaf fortune!
        soundEngine.playBellChime();
        emaWishAtRef.current = now;
        const dailyClaim = claimDailyMapleShrineGift();
        startPlayerAction({
          kind: 'bell_ring',
          x: 476,
          y: 276,
          facing: 'right',
          startedAt: now,
          durationMs: 920,
          label: '挂上心愿绘马祈福中',
          propId: 'emaRack',
        });
        const wish = MAPLE_EMA_WISHES[Math.floor(Math.random() * MAPLE_EMA_WISHES.length)];
        if (dailyClaim.status === 'claimed') {
          const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            dailyClaim.rollback();
            setCoins(credit.coins);
            soundEngine.playHurt();
            showToast('本地存储空间不足，今日赤枫落叶签赠礼 +8 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
            recordMapleExploreSpot('emaRack');
            return;
          }
          setCoins(credit.coins);
          vfxRef.current.spawnBellWave(476, 218, '挂上心愿绘马！好运常伴');
          vfxRef.current.spawnSparkBurst(476, 212, '#fde047', 16);
          vfxRef.current.spawnFeedbackPill(476, 196, '赤枫祈愿赠礼 +8 蜜罐币！', '#fde047');
          koiRef.current?.burst(0.74, 0.58, '#fde047', { count: 26, withPaw: true });
          showToast(`✦ ${wish}（今日赤枫落叶签赠礼 +8 蜜罐币！）`);
        } else if (dailyClaim.status === 'failed') {
          soundEngine.playHurt();
          showToast('本地存储空间不足，无法记录今日赤枫落叶签赠礼状态，请先清理浏览器存储后重试。');
        } else {
          vfxRef.current.spawnBellWave(476, 218, '挂上心愿绘马！好运常伴');
          vfxRef.current.spawnSparkBurst(476, 212, '#fde047', 16);
          koiRef.current?.burst(0.74, 0.58, '#fde047', { count: 22 });
          showToast(`✦ ${wish}`);
        }
        recordMapleExploreSpot('emaRack');
        return;
      }

      if (spot.id === 'lanternParadeGate') {
        recordMapleExploreSpot('lanternParadeGate');
        // 赤枫百鬼夜行鸟居门: sleek non-spoiler entrance card
        soundEngine.playClick();
        vfxRef.current.spawnSparkBurst(
          572,
          216,
          mapleParadeClearedRef.current ? '#fde047' : '#fb923c',
          14,
          mapleParadeClearedRef.current
            ?'赤枫祈愿鸟居暖光轻漾…'
            :'朱红鸟居灯火微明…'
        );
        setActivePanel('parade_entrance');
      }
    },
    [recordMapleExploreSpot, showToast, spawnMapleLeafShower, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'taiyakiStall') {
      soundEngine.playClick();
      setSelectedTaiyaki(MAPLE_TAIYAKI_MENU[0]);
      setActivePanel('taiyaki_menu');
    } else if (act.propId === 'mapleBench') {
      soundEngine.playSecretUnlock();
      spawnMapleLeafShower(226, 258, 24);
      vfxRef.current.spawnFeedbackPill(226, 254,'24片赤金红枫纷纷飘落！','#fb923c');
      koiRef.current?.burst(0.35, 0.72, '#ef4444', { count: 24, withPaw: true });
      showToast('你轻摇桥畔红枫枝，漫天赤红与金黄的枫叶旋舞着洒满拱桥与溪面！');
    }
  }, [showToast, spawnMapleLeafShower]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openFoxMikoDialog = useCallback(() => {
    recordMapleExploreSpot('fox_miko');
    const storyHit = matchActiveMainStoryNpc('maple_town', 'npc_fox_miko');
    if (storyHit && storyHit.gateSatisfied) {
      soundEngine.playPageTurn();
      openMainStoryNode(storyHit.node.id);
      return;
    }
    soundEngine.playClick();
    setNpcQuoteIdx(0);
    vfxRef.current.spawnSparkBurst(520, 240,'#fde047', 12,'绯樱：神乐金铃轻响，愿秋安～');
    setActivePanel('npc_fox_miko');
  }, [recordMapleExploreSpot]);

  const openFoxMikoDialogRef = useRef(openFoxMikoDialog);
  openFoxMikoDialogRef.current = openFoxMikoDialog;

  const hasExternalModalOpen = () => hasVisibleDialog();

  const isSceneClickBlocked = () =>
    activePanel !== null ||
    Boolean(cameoResult) ||
    emoteBarOpen ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    hasExternalModalOpen() ||
    getActiveStoryCutscene().active;

  const handleHotspotClick = (spot: MapleHotspotDef, immediate = false) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const aliasId =
      spot.id === 'taiyakiStall'
        ? 'taiyaki'
        : spot.id === 'umbrellaStall'
          ? 'npc_raccoon'
          : spot.id.toLowerCase().includes('torii') || spot.id.toLowerCase().includes('parade')
            ? 'torii'
            : spot.id;
    const storyHit = matchActiveMainStoryNpc('maple_town', aliasId);
    if (storyHit && storyHit.gateSatisfied) {
      recordMapleExploreSpot(spot.id);
      soundEngine.playPageTurn();
      openMainStoryNode(storyHit.node.id);
      return;
    }
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, MAPLE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    pendingCameoRef.current = null;
    soundEngine.playClick();
  };

  const handleFoxMikoClick = () => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    const tx = 518;
    const ty = 282;
    if (Math.hypot(av.x - tx, av.y - ty) < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      openFoxMikoDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, tx, ty, MAPLE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: tx, y: ty }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'fox_miko';
    pendingCameoRef.current = null;
    soundEngine.playClick();
  };

  const handleCameoClick = (cameo: MapleCameoSpot) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      triggerMapleCameo(cameo);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, cameo.walkX, cameo.walkY, MAPLE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: cameo.walkX, y: cameo.walkY }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    pendingCameoRef.current = cameo;
    soundEngine.playClick();
  };

  const interactNearest = useCallback((): boolean => {
    const now = performance.now();
    if (now - lastInteractAtRef.current < 120) return false;
    const activeAct = playerActionRef.current;
    if (activeAct) {
      if (activeAct.durationMs !== undefined) return false;
      lastInteractAtRef.current = now;
      handleSecondaryActionRef.current();
      return true;
    }
    const av = avatarRef.current;

    if (tryInteractZoneStoryOrLore('maple_town', av.x, av.y, 2.0)) {
      lastInteractAtRef.current = now;
      return true;
    }

    let closestCameo: MapleCameoSpot | null = null;
    let bestCameo = 66;
    for (const cm of MAPLE_CAMEOS) {
      if (!isMapleCameoVisible(cm, characterRef.current.species)) continue;
      const d = Math.hypot(av.x - cm.x, av.y - cm.y);
      if (d < bestCameo) {
        bestCameo = d;
        closestCameo = cm;
      }
    }

    let closest: MapleHotspotDef | null = null;
    let closestNpc: 'fox_miko' | null = null;
    let best = 66;
    for (const sp of MAPLE_HOTSPOTS) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
        closestNpc = null;
      }
    }
    const dFoxMiko = Math.hypot(av.x - 518, av.y - 282);
    if (dFoxMiko < best) {
      best = dFoxMiko;
      closest = null;
      closestNpc = 'fox_miko';
    }

    if (closestCameo && bestCameo <= best) {
      lastInteractAtRef.current = now;
      triggerMapleCameoRef.current(closestCameo);
      return true;
    }
    if (closestNpc === 'fox_miko') {
      lastInteractAtRef.current = now;
      openFoxMikoDialogRef.current();
      return true;
    }
    if (closest) {
      lastInteractAtRef.current = now;
      const aliasId =
        closest.id === 'taiyakiStall'
          ? 'taiyaki'
          : closest.id === 'umbrellaStall'
            ? 'npc_raccoon'
            : closest.id.toLowerCase().includes('torii') ||
                closest.id.toLowerCase().includes('parade')
              ? 'torii'
              : closest.id;
      const storyHit = matchActiveMainStoryNpc('maple_town', aliasId);
      if (storyHit && storyHit.gateSatisfied) {
        recordMapleExploreSpot(closest.id);
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return true;
      }
      activateHotspotRef.current(closest);
      return true;
    }
    return false;
  }, [recordMapleExploreSpot]);

  const interactNearestRef = useRef(interactNearest);
  interactNearestRef.current = interactNearest;

  const backdropDownRef = useRef(false);
  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    backdropDownRef.current =
      e.button === 0 &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
  };
  const handleBackdropClick = (
    e: React.MouseEvent<HTMLDivElement>,
    onClose: () => void
  ) => {
    const startedOnBackdrop = backdropDownRef.current;
    backdropDownRef.current = false;
    if (
      startedOnBackdrop &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
    ) {
      onClose();
    }
  };

  // Clear held movement keys, stale paths & pending actions whenever an inline modal or cameo card opens
  useEffect(() => {
    backdropDownRef.current = false;
    if (activePanel || cameoResult || emoteBarOpen) {
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      avatarRef.current.moving = false;
    }
  }, [activePanel, cameoResult, emoteBarOpen, clearGamepadDirs]);

  // Keyboard movement + unified E/Enter/Space interact + external-modal-isolated Escape stand-up/close
  useEffect(() => {
    const hasOtherExternalDialog = () =>
      hasVisibleDialog('[data-maple-inline-dialog="true"], [data-cameo-dialog="true"]');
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
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      if (isEditableElement(e.target as HTMLElement | null)) return;
      if (document.documentElement.dataset.titleScreenOpen === 'true' || hasOtherExternalDialog()) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const fsModal = document.querySelector<HTMLElement>(
        '[data-maple-inline-dialog="true"] .px-modal[data-px-fullscreen="true"]'
      );
      if (e.repeat) {
        if (
          fsModal ||
          cameoResultRef.current ||
          activePanelRef.current ||
          emoteBarOpenRef.current ||
          playerActionRef.current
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
      if (cameoResultRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setCameoResult(null);
      } else if (activePanelRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setActivePanel(null);
      } else if (emoteBarOpenRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setEmoteBarOpen(false);
      } else if (playerActionRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        clearPlayerActionRef.current();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') return;
      if (
        !activePanelRef.current &&
        !cameoResultRef.current &&
        (hasVisibleDialog() || document.documentElement.dataset.titleScreenOpen === 'true')
      ) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (isEditableElement(targetEl)) {
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        activePanelRef.current ||
        cameoResultRef.current ||
        emoteBarOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasVisibleDialog() ||
        getActiveStoryCutscene().active
      ) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.add(e.code);
        return;
      }

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        blurFocusedButtonElement();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        pendingCameoRef.current = null;
      } else if (
        !e.repeat &&
        (k === 'e' || k === ' ' || e.code === 'Space' || k === 'enter')
      ) {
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
    const onBlur = () => {
      keysRef.current.clear();
      clearGamepadDirs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        keysRef.current.clear();
        clearGamepadDirs();
      }
    };

    window.addEventListener('keydown', onEscapeCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onEscapeCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearGamepadDirs]);

  // Native Gamepad walk, sprint, interact (A) & stand-up / close inline panels (B)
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

      if (document.documentElement.dataset.titleScreenOpen === 'true') {
        clearGamepadDirs();
        return;
      }

      const hasOtherExternalDialog = hasCachedVisibleDialog({
        includePxModal: true,
        excludeSelector:
          '[data-maple-inline-dialog="true"], [data-maple-inline-dialog="true"] *, [data-cameo-dialog="true"], [data-cameo-dialog="true"] *',
      });
      if (hasOtherExternalDialog) {
        clearGamepadDirs();
        return;
      }

      if (cameoResultRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns B -> synthetic Escape for FriendCameoDialogCard
        return;
      }

      if (activePanelRef.current || emoteBarOpenRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns fullscreen-first B exit + synthetic Escape -> onEscapeCapture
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
          pendingNpcRef.current = null;
          pendingCameoRef.current = null;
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

  // Main 60fps Maple Lantern Town canvas loop (1280x720 native HiDPI pixel art)
  useEffect(() => {
    let rafId = 0;
    let inTick = false;
    let mounted = true;
    let lastTs = performance.now();
    let nearCheckAccum = 0;
    const petFollowMem = createCompanionFollowMemory(-1);
    const isLoopPaused = () =>
      document.hidden ||
      document.documentElement.dataset.titleScreenOpen === 'true' ||
      hasCachedVisibleDialog({
        excludeSelector:
          '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-maple-inline-dialog="true"]',
      });

    const loop = (now: number) => {
      rafId = 0;
      if (!mounted || isLoopPaused()) return;
      inTick = true;
      try {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (ema wish bell_ring) with safe-exit verification!
      const curAction = playerActionRef.current;
      if (curAction?.durationMs !== undefined && now - curAction.startedAt >= curAction.durationMs) {
        clearPlayerActionRef.current();
      }
      const activeAction = playerActionRef.current;

      const activeCutscene = getActiveStoryCutscene();
      const overlayLocked =
        Boolean(activePanelRef.current) ||
        Boolean(cameoResultRef.current) ||
        emoteBarOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog({ includePxModal: true });
      if (overlayLocked || activeCutscene.active) {
        if (keysRef.current.size > 0) {
          keysRef.current.clear();
        }
        clearGamepadDirs();
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        pendingCameoRef.current = null;
      }
      // Update player position
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (activeCutscene.active) {
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        pendingCameoRef.current = null;
        av.moving = false;
        if (activeCutscene.zone === 'maple_town' && Math.abs(activeCutscene.triggerX - av.x) > 3) {
          av.facing = activeCutscene.triggerX >= av.x ? 'right' : 'left';
        }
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
          const moved = moveWithCollision(
            av.x,
            av.y,
            (vx / len) * speed,
            (vy / len) * speed,
            MAPLE_COLLISION
          );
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
            if (pathQueueRef.current.length === 0) {
              if (pendingHotspotRef.current) {
                const spot = pendingHotspotRef.current;
                pendingHotspotRef.current = null;
                activateHotspotRef.current(spot);
              } else if (pendingNpcRef.current === 'fox_miko') {
                pendingNpcRef.current = null;
                openFoxMikoDialogRef.current();
              } else if (pendingCameoRef.current) {
                const cameo = pendingCameoRef.current;
                pendingCameoRef.current = null;
                triggerMapleCameoRef.current(cameo);
              }
            }
          } else {
            const speed = Math.min(dist, 134 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              MAPLE_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, MAPLE_COLLISION, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
                if (pathQueueRef.current.length === 0) {
                  if (pendingHotspotRef.current) {
                    const spot = pendingHotspotRef.current;
                    pendingHotspotRef.current = null;
                    if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 95) {
                      activateHotspotRef.current(spot);
                    }
                  } else if (pendingNpcRef.current === 'fox_miko') {
                    pendingNpcRef.current = null;
                    if (Math.hypot(av.x - 518, av.y - 282) < 95) {
                      openFoxMikoDialogRef.current();
                    }
                  } else if (pendingCameoRef.current) {
                    const cameo = pendingCameoRef.current;
                    pendingCameoRef.current = null;
                    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 95) {
                      triggerMapleCameoRef.current(cameo);
                    }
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
          if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsCameraSnapRef.current = false;
          } else {
            syncMapleViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / MAPLE_W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const prevScrollL = m.scrollL;
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, prevScrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            if (stageSvgRectRef.current.width > 0) {
              stageSvgRectRef.current.left -= nextScrollL - prevScrollL;
            }
            syncMapleViewportRef.current(false);
          }
        }
        soundEngine.playFootstep('stone');
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // Collision-aware companion pet autumn follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 86 },
        MAPLE_COLLISION,
        petFollowMem,
        {
          offsetX: 24,
          offsetY: 3,
          maxSpeed: 98,
          dtSec: dt,
          nowMs: now,
          idleState: petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle',
          usePathfinding: true,
          gridStep: 10,
        }
      );

      // Update tree-shake maple leaf burst particles
      const leaves = burstLeavesRef.current;
      for (let i = leaves.length - 1; i >= 0; i--) {
        const lf = leaves[i];
        lf.life += dt;
        if (lf.life >= lf.maxLife) {
          leaves.splice(i, 1);
          continue;
        }
        lf.x += (lf.vx + Math.sin(lf.life * 4.5 + lf.phase) * 22) * dt;
        lf.y += lf.vy * dt;
        lf.vy += 4.5 * dt;
      }

      // Periodic proximity check for tag highlight (including Shrine Maiden 「绯樱」)
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of MAPLE_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        const dFoxMiko = Math.hypot(av.x - 518, av.y - 282);
        if (dFoxMiko < best) {
          best = dFoxMiko;
          near = 'fox_miko';
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      if (activeEmoteRef.current && now >= activeEmoteRef.current.expiresAt) {
        activeEmoteRef.current = null;
      }
      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      const canvas = canvasRef.current;
      if (canvas) {
        const shot = photo.begin(canvas);
        try {
          if (canvas.width > 0 && canvas.height > 0) {
            const ctx = shot?.ctx ?? canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(2, 0, 0, 2, 0, 0);
              ctx.imageSmoothingEnabled = false;

          const emaWishElapsedSec =
            emaWishAtRef.current !== null ? (now - emaWishAtRef.current) / 1000 : null;

          // 1. Backdrop autumn sky, rising sky lanterns, hills, koi stream + stepped ripples, drum bridge back & buildings
          const reducedMotion = isPixelcoreReducedMotion();
          const tSec = now / 1000;
          const fxSec = reducedMotion ? 0 : tSec;
          renderMapleTownScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            emaWishElapsedSec,
            mapleParadeCleared: mapleParadeClearedRef.current,
            reducedMotion,
            skipLighting: true,
          });

          // 2. Y-sorted foreground props, exclusive outdoor NPCs, front bridge rail, pet & player!
          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const postActorOverlays: Array<() => void> = [];
          const drawables: Array<{ y: number; draw: () => void }> = [
            // Exclusive NPC #3: 浣熊纸伞匠「油纸君」 painting crimson wagasa near the bridge
            {
              y: 260,
              draw: () => {
                drawNPC_RaccoonArtisan(ctx, 418, 260, fxSec);
              },
            },
            // Exclusive NPC #1: 赤狐巫女「绯樱」 standing beside the Grand Vermilion Torii
            {
              y: 266,
              draw: () => {
                drawNPC_FoxMiko(ctx, 520, 266, fxSec, skyModeRef.current);
              },
            },
            // Wooden stool beside Taiyaki & Matcha Stall
            {
              y: 262,
              draw: () =>
                drawMapleTaiyakiStool(
                  ctx,
                  hoveredIdRef.current === 'taiyakiStall' || activeAction?.propId === 'taiyakiStall'
                ),
            },
            // Front vermilion drum bridge railing (players crossing at y=274..300 stand authentically behind!)
            {
              y: 303,
              draw: () => drawMapleBridgeFrontRail(ctx, fxSec, skyModeRef.current),
            },
            // Red-cloth Chaya Maple Viewing Bench beside the koi bridge
            {
              y: 316,
              draw: () =>
                drawMapleViewingBench(
                  ctx,
                  hoveredIdRef.current === 'mapleBench' || activeAction?.propId === 'mapleBench'
                ),
            },
            // Companion Pet
            {
              y: pt.y,
              draw: () => {
                drawWorldPet(ctx, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
                if (bubbleText) {
                  postActorOverlays.push(() => drawPetSpeechBubble(ctx, pt.x, pt.y, bubbleText, now));
                }
              },
            },
            // Interactive Player Character
            {
              y: playerSortY,
              draw: () => {
                if (shot) return;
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
                  const emote = activeEmoteRef.current;
                  const ex = activeAction ? activeAction.x : av.x;
                  const ey = activeAction ? activeAction.y : av.y;
                  postActorOverlays.push(() => drawPlayerEmote(ctx, ex, ey, emote, now));
                }
              },
            },
          ];

          const cameoVisBounds =
            m.scrollW > m.clientW + 2
              ? {
                  minX: Math.max(
                    4,
                    Math.ceil((m.scrollL / m.scrollW) * MAPLE_W) + 4
                  ),
                  maxX: Math.min(
                    MAPLE_W - 4,
                    Math.floor(((m.scrollL + m.clientW) / m.scrollW) * MAPLE_W) - 4
                  ),
                }
              : { minX: 4, maxX: MAPLE_W - 4 };
          for (const cameo of MAPLE_CAMEOS) {
            if (!isMapleCameoVisible(cameo, characterRef.current.species)) continue;
            drawables.push({
              y: cameo.y,
              draw: () => {
                const dist = Math.hypot(av.x - cameo.x, av.y - cameo.y);
                const facing: 'left' | 'right' =
                  dist < 72 ? (av.x < cameo.x ? 'left' : 'right') : cameo.facing;
                const isHover = hoveredIdRef.current === `cameo_${cameo.id}`;
                const isNear = dist < 66;
                const resolvedSpriteId =
                  cameo.altSpriteId && characterRef.current.species === cameo.species
                    ? cameo.altSpriteId
                    : cameo.spriteId;
                const resolvedName = resolveMapleCameoName(cameo, characterRef.current.species);
                drawNb3Sprite(ctx, resolvedSpriteId, cameo.x, cameo.y, {
                  facing,
                  moving: false,
                  timeMs: now,
                  scale: 1,
                  entityKey: `maple_${cameo.id}`,
                  shadowHalfW: 11,
                  isHovered: isHover,
                });
                if (!activeAction) {
                  const isUndiscovered = !cameoDiscoveredRef.current[cameo.id];
                  const highlighted = isHover || isNear;
                  postActorOverlays.push(() =>
                    drawMapleCameoNamePill(
                      ctx,
                      cameo.x,
                      cameo.y,
                      resolvedName,
                      cameo.accent,
                      isUndiscovered,
                      now,
                      highlighted,
                      cameoVisBounds
                    )
                  );
                }
              },
            });
          }

          if (activeCutscene.active) {
            const mapleExisting = [
              { id: 'npc_fox_miko', x: 520, y: 272 },
              { id: 'npc_raccoon', x: 418, y: 268 },
              { id: 'taiyaki', x: 162, y: 274 },
              ...MAPLE_CAMEOS.filter((c) => isMapleCameoVisible(c, characterRef.current.species)).map((c) => ({
                id: c.altSpecies && characterRef.current.species === c.species ? c.altSpecies : c.species,
                x: c.x,
                y: c.y,
              })),
            ];
            for (const extra of buildCutsceneStageEntities({
              colMap: MAPLE_COLLISION,
              playerX: av.x,
              playerY: av.y,
              playerSpecies: characterRef.current.species,
              existingActors: mapleExisting,
              timeMs: now,
              currentZone: 'maple_town',
            })) {
              drawables.push({
                y: extra.y,
                draw: () => extra.draw(ctx),
              });
            }
          }

          drawables.sort((a, b) => a.y - b.y);
          for (const d of drawables) {
            d.draw();
          }

          // 3. Foreground corner autumn maples (always drawn!) + drifting maple leaves & amber fireflies
          renderMapleForegroundParticles(
            ctx,
            now,
            skyModeRef.current,
            burstLeavesRef.current,
            !reducedMotion && weatherParticlesEnabledRef.current
          );

          // 4. Scene lighting pass AFTER actors & foreground trees so characters are lit at sunset/night
          renderMapleLightingPass(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            mapleParadeCleared: mapleParadeClearedRef.current,
            reducedMotion,
          });

          // 5. Post-actor overlays (pet speech bubbles, cameo nameplates) + Story/Lore beacons + VFX
          for (const drawOverlay of postActorOverlays) {
            drawOverlay();
          }
              if (!shot) {
                drawZoneStoryAndLoreOverlays(ctx, 'maple_town', tSec, hoverPtRef.current);
              }
              vfxRef.current.render(ctx, tSec);
            }
          }
        } finally {
          shot?.finish();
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
        if (pendingNpcRef.current) pendingNpcRef.current = null;
        if (pendingCameoRef.current) pendingCameoRef.current = null;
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

    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      rafId = window.requestAnimationFrame(loop);
    }
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, []);

  // Ground click-to-walk + pet patting + automatic stand-up
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * MAPLE_W;
    const y = ((e.clientY - rect.top) / rect.height) * MAPLE_H;

    if (tryInteractZoneStoryOrLore('maple_town', x, y)) return;

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_MAPLE_LINES[Math.floor(Math.random() * PET_MAPLE_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6,'一起赏红枫～');
      koiRef.current?.burst(x / MAPLE_W, y / MAPLE_H, '#fb923c', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const tx = Math.max(20, Math.min(MAPLE_W - 20, x));
    const ty = Math.max(260, Math.min(MAPLE_H - 12, y));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    pendingCameoRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, MAPLE_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '红叶昼' : skyMode === 'sunset' ? '赤枫暮' : '灯火夜';
  const exploreCount = exploreState.visited.length;
  const exploreTotal = MAPLE_EXPLORE_SPOTS.length;
  const exploreComplete = exploreCount >= exploreTotal;
  const exploreRemainingLabels = MAPLE_EXPLORE_SPOTS.filter(
    (s) => !exploreState.visited.includes(s.id)
  )
    .map((s) => s.label)
    .join('、');

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : MAPLE_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: MapleNpcProfile | null =
    activePanel === 'npc_fox_miko'
      ? MAPLE_NPCS.fox_miko
      : activePanel === 'npc_raccoon'
        ? MAPLE_NPCS.raccoon_artisan
        : null;

  return (
    <div
      data-px-theme="maple"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#160a14]"
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-amber-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.78)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="vivid_outdoor"
            width={MAPLE_W * 2}
            height={MAPLE_H * 2}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            ref={stageSvgRef}
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
            onContextMenu={(e) => e.preventDefault()}
            onMouseEnter={(e) => {
              refreshStageSvgRect(e.currentTarget);
            }}
            onMouseMove={(e) => {
              let rect = stageSvgRectRef.current;
              if (rect.width <= 0 || rect.height <= 0) {
                rect = refreshStageSvgRect(e.currentTarget);
                if (rect.width <= 0 || rect.height <= 0) return;
              }
              hoverPtRef.current = {
                x: ((e.clientX - rect.left) / rect.width) * MAPLE_W,
                y: ((e.clientY - rect.top) / rect.height) * MAPLE_H,
              };
            }}
            onMouseLeave={() => {
              hoverPtRef.current = null;
            }}
          >
            {/* Click the Autumn Lantern Sky to cycle Day / Sunset / Night */}
            <rect
              x="160"
              y="8"
              width="320"
              height="92"
              fill="transparent"
              className="cursor-pointer"
              onClick={() => {
                blurFocusedButtonElement();
                if (isSceneClickBlocked()) return;
                soundEngine.playClick();
                onCycleSky();
              }}
            />

            {/* Walkable autumn stone plaza, drum bridge & pet pat click target */}
            <rect
              x="0"
              y="252"
              width="640"
              height="108"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 6 Interactive Maple Lantern Town Hotspots */}
            {MAPLE_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'lanternParadeGate'
                  ? mapleParadeCleared
                    ? '赤枫祈愿鸟居（已净化）'
                    : '百鬼鸟居（异象封印）'
                  : sp.label;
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

            {/* Dedicated Shrine Maiden Fox 「绯樱」 direct chat hitbox beside the Vermilion Torii */}
            <rect
              x="506"
              y="224"
              width="28"
              height="46"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('fox_miko')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'fox_miko' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleFoxMikoClick();
              }}
            >
              <title>赤狐巫女 · 绯樱</title>
            </rect>

            {(hoveredId === 'fox_miko' || nearbyId === 'fox_miko') &&
              !playerAction &&
              (!visWorldX.clipped || (520 >= visWorldX.min + 4 && 520 <= visWorldX.max - 4)) &&
              (() => {
                const boxW = 54;
                const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                const cxMax = visWorldX.clipped
                  ? visWorldX.max - boxW / 2 - 6
                  : MAPLE_W - boxW / 2 - 5;
                const cx =
                  cxMin <= cxMax
                    ? Math.max(cxMin, Math.min(cxMax, 520))
                    : (visWorldX.min + visWorldX.max) / 2;
                return (
                  <g className="pointer-events-none">
                    <rect x={cx - boxW / 2 + 1.1} y="207.2" width={boxW} height="14.5" rx="0" fill="#18080a" opacity="0.68" />
                    <rect
                      x={cx - boxW / 2}
                      y="206"
                      width={boxW}
                      height="14.5"
                      rx="0"
                      fill="#2b1014"
                      fillOpacity="0.98"
                      stroke="#fb923c"
                      strokeWidth="1.05"
                    />
                    <polygon points={`${cx - 2.3},220.5 ${cx + 2.3},220.5 ${cx},223.2`} fill="#fb923c" />
                    <text
                      x={cx}
                      y="215.2"
                      textAnchor="middle"
                      fontSize="5.4"
                      fontWeight="800"
                      fill="#fff7ed"
                      style={{ userSelect: 'none' }}
                    >
                      绯樱 · 对话
                    </text>
                  </g>
                );
              })()}

            {/* Compact Floating Tags (Hidden automatically while seated/sipping/acting!) */}
            {visibleTags.map((sp) => {
              if (
                visWorldX.clipped &&
                (sp.tagX < visWorldX.min + 4 || sp.tagX > visWorldX.max - 4)
              ) {
                return null;
              }
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const isTorii = sp.id === 'lanternParadeGate';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedLabel = isTorii
                ? mapleParadeCleared
                  ? '赤枫祈愿鸟居（已净化）'
                  : '百鬼鸟居（异象封印）'
                : sp.label;
              const resolvedShortLabel = isTorii
                ? mapleParadeCleared
                  ? '赤枫祈愿鸟居（已净化）'
                  : '百鬼鸟居（异象封印）'
                : sp.shortLabel;
              const resolvedSubLabel = isTorii
                ? mapleParadeCleared
                  ? '已净化 · 重温《赤枫百鬼夜行》'
                  : '异象封印 · 进入《赤枫百鬼夜行》'
                : sanitizeMapleTagText(sp.subLabel);
              const resolvedAccent = isTorii
                ? mapleParadeCleared
                  ? '#fbbf24'
                  : '#ef4444'
                : sp.accent;
              const titleText = useDetail ? resolvedLabel : resolvedShortLabel;
              const hintText = isNear ? '按 E / 点击互动' : resolvedSubLabel;

              const titleFs = useDetail ? 6.0 : isTorii ? 5.0 : 5.4;
              const hintFs = 4.5;
              const boxW = Math.min(
                useDetail ? 122 : isTorii ? 96 : 60,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : MAPLE_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
              const ty = Math.max(6, Math.min(MAPLE_H - boxH - 6, sp.tagY));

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
                  <title>{resolvedLabel}</title>
                  <rect
                    x={cx - boxW / 2 + 1.1}
                    y={ty + 1.2}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#18080a"
                    opacity="0.68"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill={isTorii && !mapleParadeCleared ? '#1e0812' : '#2b1014'}
                    fillOpacity={isFocused ? '0.98' : '0.92'}
                    stroke={isFocused ? resolvedAccent : isTorii ? resolvedAccent : '#f59e0b'}
                    strokeWidth={isFocused ? '1.15' : '0.85'}
                  />
                  <rect
                    x={cx - boxW / 2 + 0.8}
                    y={ty + 0.7}
                    width={Math.max(2, boxW - 1.6)}
                    height={0.65}
                    fill="#fde68a"
                    opacity="0.32"
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? resolvedAccent : isTorii ? resolvedAccent : '#f59e0b'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isTorii && !mapleParadeCleared ? '#fecaca' : '#fff7ed'}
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
                      fill={isNear ? '#fde047' : '#fed7aa'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Cross-Scene Friend Cameo Hitboxes (1:1 aligned with canvas NB3 sprites) */}
            {MAPLE_CAMEOS.filter((cm) => isMapleCameoVisible(cm, character.species)).map((cm) => (
              <rect
                key={cm.id}
                x={cm.x - 17}
                y={cm.y - 48}
                width={34}
                height={50}
                rx="4"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(`cameo_${cm.id}`)}
                onMouseLeave={() =>
                  setHoveredId((prev) => (prev === `cameo_${cm.id}` ? null : prev))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  handleCameoClick(cm);
                }}
              >
                <title>{resolveMapleCameoName(cm, character.species)}</title>
              </rect>
            ))}
          </svg>

          {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
          <KoiParticleOverlay ref={koiRef} zIndexClass="z-10" />
        </div>
      </div>

      {/* ========== PORTRAIT-MOBILE EDGE PAN CHEVRONS ========== */}
      {!activePanel && !cameoResult && canPan.left && (
        <button
          type="button"
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            soundEngine.playClick();
            panBy(-1);
          }}
          aria-label="向左滑动查看场景"
          className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {!activePanel && !cameoResult && canPan.right && (
        <button
          type="button"
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            soundEngine.playClick();
            panBy(1);
          }}
          aria-label="向右滑动查看场景"
          className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ›
        </button>
      )}

      {/* ========== BOTTOM-RIGHT ACTION / INTERACT CONTROL BAR ========== */}
      {!activePanel && !cameoResult && (
        <div className="px-hud-bar fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.75rem,var(--safe-bottom))] z-20 inline-flex [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))] [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))]">
          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              setEmoteBarOpen((v) => !v);
            }}
            data-active={emoteBarOpen ? 'true' : undefined}
            title="角色动作 & 表情"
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
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              interactNearestRef.current();
            }}
            className="px-btn !min-h-[34px] px-3 md:!hidden"
          >
            <span>互动</span>
          </button>
        </div>
      )}

      {/* ========== QUICK EMOTE PICKER POPOVER ========== */}
      {emoteBarOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="角色气泡表情"
            data-maple-inline-dialog="true"
            data-px-theme="maple"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/35 md:items-start md:justify-end md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))]"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setEmoteBarOpen(false))}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-[calc(100%-16px)] w-full max-w-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="emote" size={14} className="shrink-0" />
                  <span className="truncate">角色气泡表情</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEmoteBarOpen(false)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto flex flex-wrap gap-1.5 p-3">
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

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {playerAction && !activePanel && (
        <div className="pointer-events-none fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center justify-center max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <div className="px-hud-bar pointer-events-auto max-w-full min-w-0 flex-wrap justify-center gap-1.5 px-3 py-1.5">
            <span className="inline-flex max-w-full min-w-0 items-center gap-1 text-xs font-black whitespace-nowrap text-[var(--px-fg)]">
              <PixelUiIcon name="autumn" size={13} />
              <span className="min-w-0 truncate">{playerAction.label}</span>
            </span>
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  handleSecondaryAction();
                }}
                className="px-btn px-btn-accent inline-flex items-center gap-1"
              >
                <PixelUiIcon name="sparkle" size={12} />
                <span>{playerAction.secondaryLabel}</span>
              </button>
            )}
            {playerAction.durationMs === undefined && (
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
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
      {toastMsg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="maple"
            role="status"
            aria-live="polite"
            className={`pixel-ui-scope pointer-events-none fixed left-1/2 z-[80] w-[min(calc(100%-1.5rem),460px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
              playerAction && !activePanel
                ? 'bottom-[max(4.25rem,calc(var(--safe-bottom)+3.4rem))] max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))]'
                : 'bottom-[max(1rem,var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))]'
            }`}
          >
            <div className="px-hud-bar w-full justify-center px-3.5 py-2 text-center text-xs font-black text-[var(--px-fg)]">
              {toastMsg}
            </div>
          </div>,
          document.body
        )}

      {/* ========== SLIM SINGLE-ROW TOP HUD (MOBILE & DESKTOP) ========== */}
      <div className="pointer-events-none fixed top-[max(0.5rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1 sm:gap-1.5 md:top-[max(0.75rem,var(--safe-top))] md:right-[max(0.75rem,var(--safe-right))] md:left-[max(0.75rem,var(--safe-left))] [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar pointer-events-auto min-w-0 overflow-hidden max-sm:gap-0.5 max-sm:px-1">
          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              onOpenMap();
            }}
            title="世界地图"
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="map" size={14} />
            <span>地图</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playDoorOpen();
              onReturnStation();
            }}
            aria-label={EDITION.isPureGame ? '乘车返回森林车站' : '乘车返回东东森林车站'}
            title={EDITION.isPureGame ? '乘车返回森林车站' : '乘车返回东东森林车站'}
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="door" size={14} />
            <span className="hidden min-[390px]:inline">返回</span>
          </button>

          <span className="px-plate min-w-0 overflow-hidden max-sm:gap-1 max-sm:px-1">
            <span className="hidden min-w-0 items-center gap-1 overflow-hidden min-[430px]:inline-flex">
              <PixelUiIcon name="autumn" size={13} />
              <span className="min-w-0 truncate">赤枫镇</span>
            </span>
            <span className="hidden shrink-0 opacity-45 min-[430px]:inline">·</span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{coins}</span>
            </span>
          </span>

          <span
            title={
              exploreComplete
                ? '赤枫镇全部风物已探索圆满！'
                : `赤枫镇探索进度 ${exploreCount}/${exploreTotal}（全部探索额外 +20 蜜罐币）· 未访：${exploreRemainingLabels}`
            }
            className={
              exploreComplete
                ? 'px-plate hidden shrink-0 whitespace-nowrap tabular-nums border-amber-400 bg-amber-950/90 text-amber-200 sm:inline-flex'
                : 'px-plate hidden shrink-0 whitespace-nowrap tabular-nums sm:inline-flex'
            }
          >
            <PixelUiIcon name={exploreComplete ? 'star' : 'compass'} size={12} />
            <span className="tabular-nums">{exploreComplete ? '★ 探索圆满' : `探索 ${exploreCount}/${exploreTotal}`}</span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto shrink-0 max-sm:gap-1 max-sm:px-1">
          {(onTakePhoto || onOpenPhoto) && (
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                soundEngine.playClick();
                if (onTakePhoto) {
                  photo.request(canvasRef.current, '赤枫镇', onTakePhoto);
                } else {
                  onOpenPhoto?.();
                }
              }}
              title="小镇拍立得"
              aria-label="小镇拍立得"
              className="px-btn px-btn-icon"
            >
              <PixelUiIcon name="camera" size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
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
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            data-active={showAllTags ? 'true' : undefined}
            title={showAllTags ? '隐藏场景标签' : '显示场景标签'}
            aria-label={showAllTags ? '隐藏场景标签' : '显示场景标签'}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon name="compass" size={14} />
          </button>

          <button
            type="button"
            data-bgm-mute-toggle="true"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              if (!bgmStatus.muted && bgmStatus.paused) {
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
            title={musicOn ? `静音音乐（${bgmStatus.title}）` : '开启背景音乐'}
            aria-label={musicOn ? '静音音乐' : '开启背景音乐'}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon
              name={musicOn ? 'music' : 'mute'}
              size={14}
              className={musicOn ? '' : 'opacity-75'}
            />
          </button>
        </div>
      </div>

      {/* ========== MODAL 1: 团子丸鲷鱼烧抹茶摊 · 柴犬师傅「团子丸」 ========== */}
      {activePanel === 'taiyaki_menu' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="团子丸鲷鱼烧抹茶摊"
            data-maple-inline-dialog="true"
            data-px-theme="maple"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="maple"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="paw" size={15} className="shrink-0" />
                <span className="truncate">团子丸鲷鱼烧抹茶摊 · 「团子丸」</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-[var(--px-fg)]">
              <div className="px-card flex items-start gap-2.5 px-3 py-2.5">
                <PixelPortrait npcId="shiba_chef" speakerName="团子丸" size="sm" tone="wood" />
                <p className="text-xs leading-relaxed font-bold">
                  团子丸：{MAPLE_NPCS.shiba_chef.intro}
                </p>
              </div>

              <div className="space-y-2">
                {MAPLE_TAIYAKI_MENU.map((treat) => {
                  const picked = selectedTaiyaki?.id === treat.id;
                  return (
                    <button
                      key={treat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedTaiyaki(treat);
                        vfxRef.current.spawnFeedbackPill(210, 226, `✦ ${treat.name}！`, '#fdba74');
                        koiRef.current?.burst(0.5, 0.5, '#f97316', { count: 16 });
                      }}
                      className={`px-card flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition hover:brightness-110 ${
                        picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                      }`}
                    >
                      <PixelUiIcon name="autumn" size={16} className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-[var(--px-fg)]">{treat.name}</div>
                        <div className="mt-0.5 text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                          {treat.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedTaiyaki && (
                <div className="px-card border-[var(--px-accent)] px-3 py-2 text-xs leading-relaxed font-bold">
                  {selectedTaiyaki.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <span>继续赏枫品茶</span>
                  <PixelUiIcon name="sparkle" size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 2: 赤枫百鬼夜行鸟居门 (NON-SPOILER ENTRANCE CARD) ========== */}
      {activePanel === 'parade_entrance' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={mapleParadeCleared ? '赤枫祈愿鸟居（已净化）' : '百鬼鸟居（异象封印）'}
            data-maple-inline-dialog="true"
            data-px-theme="maple"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="parade"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate">
                  {mapleParadeCleared
                    ? '赤枫祈愿鸟居（已净化）· 《赤枫百鬼夜行》'
                    : '百鬼鸟居（异象封印）· 《赤枫百鬼夜行》'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto space-y-3.5 p-4 text-[var(--px-fg)]">
              <div className="px-card p-3 text-xs leading-relaxed font-semibold">
                {mapleParadeCleared
                  ? '异象封印早已散去，澄澈秋霞与暖金百灯洒满赤枫石阶。朱红古鸟居下神乐铃声清越，古镇重归温暖与安宁——随时可再访此间，重温那场奇幻的百灯夜行。'
                  : '暮色漫过赤枫山岭，高耸的朱红古鸟居下悬满摇曳红灯笼，点点暖琥珀萤火在石阶间浮沉。一纸泛黄的红灯笼古镇守则静静候在门前，一场东方志怪沉浸式夜行探秘正悄然启幕……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {mapleParadeCleared ? (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>暖灯祈愿</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="autumn" size={13} />
                      <span>澄澈古道</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="paw" size={13} />
                      <span>绯樱守望</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="firework" size={13} />
                      <span>红灯古道</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="notes" size={13} />
                      <span>守则怪谈</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="paw" size={13} />
                      <span>辨明真伪</span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActivePanel(null);
                  }}
                  className="px-btn px-3.5 py-1.5 text-xs"
                >
                  先逛古镇
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenMapleParade();
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name={mapleParadeCleared ? 'sparkle' : 'door'} size={13} />
                  <span>{mapleParadeCleared ? '重温百灯夜行' : '踏入朱红鸟居'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 3: 赤枫古巷车站 RETURN CONFIRMATION ========== */}
      {activePanel === 'station_confirm' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="赤枫古巷车站"
            data-maple-inline-dialog="true"
            data-px-theme="maple"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="compass" size={15} className="shrink-0" />
                <span className="truncate">赤枫古巷车站</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-xs leading-relaxed font-bold text-[var(--px-fg)]">
              <p className="px-card p-3">
                秋枫红金专列已在木质站台鸣笛候发，准备搭乘列车返回温暖的「{EDITION.isPureGame ? '森林车站' : '东东森林车站'}」吗？
              </p>
              <div className="flex justify-end gap-2">
                <button
                  ref={stationConfirmDefaultBtnRef}
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-3 py-1.5 text-xs"
                >
                  再赏红枫
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onReturnStation();
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name="door" size={13} />
                  <span>乘车返回</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 4: EXCLUSIVE AUTUMN NPC CHAT (赤狐巫女「绯樱」 / 浣熊纸伞匠「油纸君」) ========== */}
      {activeNpcProfile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeNpcProfile.title}「${activeNpcProfile.name}」`}
            data-maple-inline-dialog="true"
            data-px-theme="maple"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/60"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="autumn" size={16} className="shrink-0" />
                <span className="truncate">
                  {activeNpcProfile.title}「{activeNpcProfile.name}」
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-[var(--px-fg)]">
              <p className="text-[11px] leading-relaxed font-semibold text-[var(--px-muted)]">
                {activeNpcProfile.intro}
              </p>

              <div className="px-card flex items-start gap-2.5 px-3 py-2.5 text-xs leading-relaxed font-black">
                <StorySpeakerPortrait
                  speakerId={activeNpcProfile.id}
                  speakerName={activeNpcProfile.name}
                  dialogueText={activeNpcProfile.quotes[npcQuoteIdx % activeNpcProfile.quotes.length]}
                  size="sm"
                  tone="amber"
                />
                <div className="min-w-0 flex-1">
                  “<PixelTypewriterText
                    text={activeNpcProfile.quotes[npcQuoteIdx % activeNpcProfile.quotes.length] ?? ''}
                    speakerId={activeNpcProfile.id}
                  />”
                </div>
              </div>

              {/* Extra wagasa showcase cards when visiting Raccoon Artisan 「油纸君」 */}
              {activeNpcProfile.id === 'raccoon_artisan' && (
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)]">
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>轻点赏鉴油纸君的手绘油纸伞：</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {MAPLE_UMBRELLA_WORKS.map((work) => {
                      const picked = selectedUmbrella?.id === work.id;
                      return (
                        <button
                          key={work.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedUmbrella(work);
                            spawnMapleLeafShower(402, 240, 10);
                            koiRef.current?.burst(0.55, 0.55, work.palette, { count: 14 });
                          }}
                          className={`px-card flex cursor-pointer items-start gap-2 px-2.5 py-1.5 text-left transition hover:brightness-110 ${
                            picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                          }`}
                        >
                          <PixelUiIcon name="autumn" size={16} className="mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-[var(--px-fg)]">{work.name}</div>
                            <div className="text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                              {work.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setNpcQuoteIdx((n) => (n + 1) % activeNpcProfile.quotes.length);
                  }}
                  className="px-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <PixelUiIcon name="emote" size={13} />
                  <span>换句聊聊</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <span>挥手告别</span>
                  <PixelUiIcon name="sparkle" size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        createPortal(
          <FriendCameoDialogCard result={cameoResult} onClose={() => setCameoResult(null)} />,
          document.body
        )}
    </div>
  );
}
