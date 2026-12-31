import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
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
  CORAL_COCONUT_MENU,
  CORAL_COLLISION,
  CORAL_H,
  CORAL_HOTSPOTS,
  CORAL_NPCS,
  CORAL_PEARL_BLESSINGS,
  CORAL_SHIPWRIGHT_CRAFTS,
  CORAL_W,
  disposeCoralIslandSceneCaches,
  drawCoralBambooStool,
  drawCoralBeachBench,
  drawNPC_TurtleShipwright,
  renderCoralForegroundParticles,
  renderCoralIslandScene,
  renderCoralLightingPass,
  type CoralBurstPetal,
  type CoralCoconutDrink,
  type CoralHotspotDef,
  type CoralNpcProfile,
  type CoralShipwrightCraft,
} from '../lib/coralIslandScene';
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
import { isGhostShipCleared } from '../lib/ghostShipScript';
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { drawNb3Sprite, preloadNb3Sprites } from '../lib/nb3SpriteEngine';
import { getPantryDishList } from '../lib/townGameplayLoop';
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

export interface PixelCoralIslandProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  spawnFromZone?: WorldZone;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnSeaside: () => void;
  onOpenGhostShip: () => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
  onTakePhoto?: TakePhoto;
}

type ActiveCoralPanel =
  | null
  | 'coconut_bar_menu'
  | 'ghost_ship_entrance'
  | 'dock_confirm'
  | 'npc_turtle'
  | 'npc_dolphin';

const CORAL_PEARL_DAILY_KEY = 'dongdong_daily_easter_coral_pearl_v1';
const CORAL_EXPLORE_STORAGE_KEY = 'dongdong_outer_explore_coral_v1';

interface CoralOuterExploreState {
  discoveredIds: string[];
  completedRewardClaimed?: boolean;
}

const CORAL_EXPLORE_SPOTS: readonly { id: string; label: string }[] = [
  ...CORAL_HOTSPOTS.map((sp) => ({
    id: sp.id,
    label: sp.id === 'ghostShipPier' ? '星潮幽灵帆船栈桥' : sp.label,
  })),
  { id: 'npc_turtle', label: '海龟老船匠 · 青壳' },
  { id: 'npc_dolphin', label: '珊瑚海豚向导 · 泡泡' },
];
const CORAL_EXPLORE_VALID_IDS = new Set(CORAL_EXPLORE_SPOTS.map((s) => s.id));

function loadCoralExploreState(): CoralOuterExploreState {
  if (typeof window === 'undefined') return { discoveredIds: [] };
  try {
    const raw = window.localStorage.getItem(CORAL_EXPLORE_STORAGE_KEY);
    if (!raw) return { discoveredIds: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { discoveredIds: [] };
    }
    const rec = parsed as Partial<CoralOuterExploreState>;
    const ids = Array.isArray(rec.discoveredIds)
      ? Array.from(
          new Set(
            rec.discoveredIds.filter(
              (id): id is string => typeof id === 'string' && CORAL_EXPLORE_VALID_IDS.has(id)
            )
          )
        )
      : [];
    return {
      discoveredIds: ids,
      completedRewardClaimed: rec.completedRewardClaimed === true,
    };
  } catch {
    return { discoveredIds: [] };
  }
}

function saveCoralExploreState(state: CoralOuterExploreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(CORAL_EXPLORE_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(MAIN_STORY_CHANGED_EVENT));
    return true;
  } catch {
    // Ignore storage errors gracefully
    return false;
  }
}

function getCoralTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function claimDailyCoralPearlGift(): {
  status: 'claimed' | 'already' | 'failed';
  rollback: () => void;
} {
  if (typeof window === 'undefined') return { status: 'failed', rollback: () => {} };
  try {
    const today = getCoralTodayKey();
    const prev = window.localStorage.getItem(CORAL_PEARL_DAILY_KEY);
    if (typeof prev === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev >= today) {
      return { status: 'already', rollback: () => {} };
    }
    window.localStorage.setItem(CORAL_PEARL_DAILY_KEY, today);
    return {
      status: 'claimed',
      rollback: () => {
        try {
          if (prev === null) {
            window.localStorage.removeItem(CORAL_PEARL_DAILY_KEY);
          } else {
            window.localStorage.setItem(CORAL_PEARL_DAILY_KEY, prev);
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

function sanitizeCoralTagText(text: string): string {
  return text.replace(/\u{1F36F}/gu, ' 蜜罐币').replace(/\u2728/g, '✦');
}

const PET_CORAL_LINES = [
  '哇～泡泡跃出翡翠海面溅起好多亮晶晶的水花！',
  '彩羽调的冰镇青椰奶盖香香甜甜的，我也想喝一口',
  '夜晚潮水里飘着会发光的青蓝色小星星，好浪漫呀',
  '青壳老爷爷的小木槌哒哒响，修过的栈桥稳稳当当',
  '巨型珍珠贝壳里面藏着彩虹一样的光芒呢',
  '扶桑花瓣被海风吹在鼻尖上软乎乎的',
];

const HIBISCUS_SHOWER_PALETTE: readonly [string, string][] = [
  ['#f472b6', '#fbcfe8'],
  ['#fb7185', '#ffe4e6'],
  ['#ec4899', '#f9a8d4'],
  ['#fbbf24', '#fef08a'],
  ['#38bdf8', '#e0f2fe'],
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

interface CoralCameoSpot {
  readonly id: FriendCameoId;
  readonly spriteId: string;
  readonly altSpriteId?: string;
  readonly altSpecies?: CharacterConfig['species'];
  readonly altName?: string;
  readonly species: CharacterConfig['species'];
  readonly keepWhenSameSpecies?: boolean;
  readonly name: string;
  readonly accent: string;
  readonly x: number;
  readonly y: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly facing: 'left' | 'right';
}

const CORAL_CAMEOS: readonly CoralCameoSpot[] = [
  {
    id: 'coral_cuicuisha_shells',
    spriteId: 'town_cuicuisha',
    altSpriteId: 'town_lingxun',
    altSpecies: 'lingxun',
    altName: '凌巽',
    species: 'cuicuisha',
    keepWhenSameSpecies: true,
    name: '脆脆鲨',
    accent: '#38bdf8',
    x: 342,
    y: 306,
    walkX: 326,
    walkY: 306,
    facing: 'left',
  },
  {
    id: 'coral_dongdong_waves',
    spriteId: 'town_dongdong',
    altSpriteId: 'town_lingxun',
    altSpecies: 'lingxun',
    altName: '凌巽',
    species: 'dongdong',
    keepWhenSameSpecies: true,
    name: '东东',
    accent: '#f59e0b',
    x: 526,
    y: 312,
    walkX: 508,
    walkY: 312,
    facing: 'left',
  },
  {
    id: 'coral_twilight_arcade_bet',
    spriteId: 'town_rf_cuimingzhe',
    altSpriteId: 'town_lingxun',
    altSpecies: 'lingxun',
    altName: '凌巽',
    species: 'rf_cui',
    keepWhenSameSpecies: true,
    name: '漂流瓶谜约',
    accent: '#a78bfa',
    x: 166,
    y: 314,
    walkX: 184,
    walkY: 314,
    facing: 'right',
  },
];

function isCoralCameoVisible(
  cameo: CoralCameoSpot,
  playerSpecies: CharacterConfig['species']
): boolean {
  return Boolean(cameo.keepWhenSameSpecies) || playerSpecies !== cameo.species;
}

function resolveCoralCameoName(
  cameo: CoralCameoSpot,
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

function drawCoralCameoNamePill(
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
      ctx.fillStyle = '#041826';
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

    ctx.fillStyle = 'rgba(4, 24, 38, 0.72)';
    ctx.fillRect(bx + 1, by + 1, pillW, pillH);

    ctx.fillStyle = 'rgba(11, 40, 59, 0.95)';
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

    ctx.fillStyle = '#f0fdfa';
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

export function PixelCoralIsland({
  character,
  pet,
  skyMode,
  spawnFromZone,
  onCycleSky,
  onOpenMap,
  onReturnSeaside,
  onOpenGhostShip,
  onOpenArcade: _onOpenArcade,
  onOpenPhoto,
  onTakePhoto,
}: PixelCoralIslandProps) {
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
    visMax: CORAL_W,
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
    max: CORAL_W,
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
  const [ghostShipCleared, setGhostShipCleared] = useState<boolean>(() => isGhostShipCleared());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveCoralPanel>(null);
  const [selectedDrink, setSelectedDrink] = useState<CoralCoconutDrink | null>(null);
  const [selectedCraft, setSelectedCraft] = useState<CoralShipwrightCraft | null>(
    CORAL_SHIPWRIGHT_CRAFTS[0]
  );
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [cameoResult, setCameoResult] = useState<TriggerCameoResult | null>(null);
  const [exploreState, setExploreState] = useState<CoralOuterExploreState>(() =>
    loadCoralExploreState()
  );

  // Smart spawn point based on where the player arrived from
  const initialSpawn =
    spawnFromZone === 'ghost_ship'
      ? { x: 554, y: 282, facing: 'left' as const, petX: 528, petY: 286 }
      : { x: 106, y: 294, facing: 'right' as const, petX: 80, petY: 300 };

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
  const pendingHotspotRef = useRef<CoralHotspotDef | null>(null);
  const pendingNpcRef = useRef<'turtle' | 'dolphin' | null>(null);
  const pendingCameoRef = useRef<CoralCameoSpot | null>(null);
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
  const pearlGlowAtRef = useRef<number | null>(null);
  const burstPetalsRef = useRef<CoralBurstPetal[]>([]);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);
  const weatherParticlesEnabledRef = useRef<boolean>(loadGameSettings().weatherParticlesEnabled);

  const hoveredIdRef = useRef<string | null>(null);
  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const activePanelRef = useRef<ActiveCoralPanel>(null);
  const cameoResultRef = useRef<TriggerCameoResult | null>(null);
  const cameoDiscoveredRef = useRef<Record<string, boolean>>({
    coral_cuicuisha_shells: isFriendCameoDiscovered('coral_cuicuisha_shells'),
    coral_dongdong_waves: isFriendCameoDiscovered('coral_dongdong_waves'),
    coral_twilight_arcade_bet: isFriendCameoDiscovered('coral_twilight_arcade_bet'),
  });
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const ghostShipClearedRef = useRef<boolean>(ghostShipCleared);

  hoveredIdRef.current = hoveredId;
  activePanelRef.current = activePanel;
  emoteBarOpenRef.current = emoteBarOpen;
  cameoResultRef.current = cameoResult;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  ghostShipClearedRef.current = ghostShipCleared;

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

  const exploreStateRef = useRef<CoralOuterExploreState>(exploreState);
  exploreStateRef.current = exploreState;

  const markCoralSpotDiscovered = useCallback(
    (spotId: string) => {
      if (!CORAL_EXPLORE_VALID_IDS.has(spotId)) return;
      const prev = exploreStateRef.current;
      if (prev.discoveredIds.includes(spotId)) return;
      const nextIds = [...prev.discoveredIds, spotId];
      const justCompleted =
        nextIds.length >= CORAL_EXPLORE_SPOTS.length && !prev.completedRewardClaimed;
      const next: CoralOuterExploreState = {
        discoveredIds: nextIds,
        completedRewardClaimed: prev.completedRewardClaimed || justCompleted,
      };
      if (!saveCoralExploreState(next)) {
        exploreStateRef.current = prev;
        setExploreState(prev);
        if (justCompleted) {
          soundEngine.playHurt();
          showToast('本地存储空间不足，珊瑚岛探索圆满奖励未能写入存档，请先清理浏览器存储后重试。');
        }
        return;
      }
      exploreStateRef.current = next;
      setExploreState(next);

      if (justCompleted) {
        const credit = tryAddTownHoneyCoins(20, { skipArcadeMultiplier: true });
        if (!credit.ok) {
          exploreStateRef.current = prev;
          setExploreState(prev);
          saveCoralExploreState(prev);
          setCoins(credit.coins);
          soundEngine.playHurt();
          showToast('本地存储空间不足，珊瑚岛探索圆满 +20 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
          return;
        }
        setCoins(credit.coins);
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.25, 36);
        showToast(
          `★ 探索圆满！已踏遍珊瑚珍珠岛全部 ${CORAL_EXPLORE_SPOTS.length} 处景点，获赠 +20 蜜罐币！`
        );
      }
    },
    [showToast]
  );

  /** Spawn crisp layered pink hibiscus petals & golden sparkles from coconut palm shake! */
  const spawnHibiscusShower = useCallback((originX: number, originY: number, count: number) => {
    const arr = burstPetalsRef.current;
    for (let i = 0; i < count; i++) {
      const [color, hiColor] = HIBISCUS_SHOWER_PALETTE[i % HIBISCUS_SHOWER_PALETTE.length];
      const isSparkle = i % 3 === 0;
      arr.push({
        x: originX + (Math.random() - 0.5) * 76,
        y: originY - 26 + (Math.random() - 0.5) * 26,
        vx: -18 + Math.random() * 36,
        vy: 12 + Math.random() * 18,
        life: 0,
        maxLife: 1.85 + Math.random() * 1.15,
        color: isSparkle ? '#fde047' : color,
        hiColor,
        phase: Math.random() * Math.PI * 2,
        size: i % 4 === 0 ? 1.8 : 1.35,
        isSparkle,
      });
    }
    if (arr.length > 96) {
      arr.splice(0, arr.length - 96);
    }
  }, []);

  /** Anti-Stuck Safe Exit: always restore player to verified walkable coral beach ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, CORAL_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, CORAL_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, CORAL_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = 106;
        av.y = 294;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, CORAL_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, CORAL_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: 106, y: 294 };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Preload NB3 cameo friend sprites & sync discovery state
  useEffect(() => {
    preloadNb3Sprites(['town_cuicuisha', 'town_dongdong', 'town_rf_cuimingzhe', 'town_lingxun']);
    const syncCameos = () => {
      cameoDiscoveredRef.current = {
        coral_cuicuisha_shells: isFriendCameoDiscovered('coral_cuicuisha_shells'),
        coral_dongdong_waves: isFriendCameoDiscovered('coral_dongdong_waves'),
        coral_twilight_arcade_bet: isFriendCameoDiscovered('coral_twilight_arcade_bet'),
      };
    };
    syncCameos();
    window.addEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
    return () => window.removeEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
  }, []);

  const triggerCoralCameo = useCallback((cameo: CoralCameoSpot) => {
    const secretConditionMet =
      cameo.id === 'coral_cuicuisha_shells'
        ? characterRef.current.outfitStyle === 'none' || getPantryDishList().length > 0
        : cameo.id === 'coral_twilight_arcade_bet'
          ? skyModeRef.current === 'night' || ghostShipClearedRef.current
          : false;
    const result = triggerFriendCameo(cameo.id, { secretConditionMet });
    cameoDiscoveredRef.current[cameo.id] = true;
    setCoins(getTownHoneyCoins());
    vfxRef.current.spawnSparkBurst(cameo.x, cameo.y - 24, cameo.accent, 12);
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(cameo.x / CORAL_W, (cameo.y - 20) / CORAL_H, '#fde047', {
        count: 22,
        withPaw: true,
      });
    }
    setCameoResult(result);
  }, []);

  const triggerCoralCameoRef = useRef(triggerCoralCameo);
  triggerCoralCameoRef.current = triggerCoralCameo;

  // Subscribe to BGM status, unified Honey Coin updates & ghost_ship purification status
  useEffect(() => {
    setGhostShipCleared(isGhostShipCleared());
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setGhostShipCleared(isGhostShipCleared());
      const nextExplore = loadCoralExploreState();
      exploreStateRef.current = nextExplore;
      setExploreState((prev) =>
        prev.completedRewardClaimed === nextExplore.completedRewardClaimed &&
        prev.discoveredIds.length === nextExplore.discoveredIds.length &&
        prev.discoveredIds.every((id, idx) => id === nextExplore.discoveredIds[idx])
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
        coral_cuicuisha_shells: isFriendCameoDiscovered('coral_cuicuisha_shells'),
        coral_dongdong_waves: isFriendCameoDiscovered('coral_dongdong_waves'),
        coral_twilight_arcade_bet: isFriendCameoDiscovered('coral_twilight_arcade_bet'),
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
      pearlGlowAtRef.current = null;
      burstPetalsRef.current = [];
      vfxRef.current.clear();
      clearPlayerActionRef.current();
      setToastMsg(null);
      setActivePanel(null);
      setEmoteBarOpen(false);
      setSelectedDrink(null);
      setSelectedCraft(CORAL_SHIPWRIGHT_CRAFTS[0]);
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
        key === CORAL_EXPLORE_STORAGE_KEY ||
        key === 'dongdong_ghost_ship_v1'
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
      disposeCoralIslandSceneCaches();
    };
  }, []);

  const dockConfirmReturnFocusRef = useRef<HTMLElement | null>(null);
  const dockConfirmDefaultBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDockConfirmOpen = activePanel === 'dock_confirm';
  useEffect(() => {
    if (!isDockConfirmOpen || typeof document === 'undefined') return;
    dockConfirmReturnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      dockConfirmDefaultBtnRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      const returnEl = dockConfirmReturnFocusRef.current;
      dockConfirmReturnFocusRef.current = null;
      if (returnEl && returnEl.isConnected) {
        returnEl.focus({ preventScroll: true });
      }
    };
  }, [isDockConfirmOpen]);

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

  const syncCoralViewport = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== CORAL_W) {
        m.visMin = 0;
        m.visMax = CORAL_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== CORAL_W
            ? { min: 0, max: CORAL_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * CORAL_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * CORAL_W) * 2) / 2;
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
              syncCoralViewportRef.current(true);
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
        (avatarRef.current.x / CORAL_W) * m.scrollW - m.clientW / 2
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
    syncCoralViewport(true);
  }, [measureScrollMetrics, refreshStageSvgRect, syncCoralViewport]);

  const syncCoralViewportRef = useRef(syncCoralViewport);
  syncCoralViewportRef.current = syncCoralViewport;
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
        syncCoralViewport(true);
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
      syncCoralViewport(true);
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
      syncCoralViewport(false);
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
  }, [centerCameraOnPlayer, measureScrollMetrics, refreshStageSvgRect, syncCoralViewport]);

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
    (spot: CoralHotspotDef) => {
      setEmoteBarOpen(false);
      const now = performance.now();

      try {
        if (spot.id === 'coralDock') {
          soundEngine.playClick();
          setActivePanel('dock_confirm');
          return;
        }

        if (spot.id === 'coconutBar') {
          // 彩羽椰汁吧: sit on bamboo barstool, sip chilled tropical coconut juice + daily +10 蜜罐币!
          const reward = claimDailyActivityReward('coral_coconut' as DailyCozyActivityId, 10, 2);
          setCoins(reward.coinsTotal);

          startPlayerAction({
            kind: 'sip_tea',
            x: 214,
            y: 272,
            facing: 'left',
            startedAt: now,
            cupColor: '#38bdf8',
            label: '品尝冰镇海风椰汁中',
            secondaryLabel: '和彩羽聊聊',
            propId: 'coconutBar',
          });

          if (reward.granted) {
            soundEngine.playSecretUnlock();
            vfxRef.current.spawnFeedbackPill(214, 224, `冰镇海风椰汁！+${reward.coinsEarned} 蜜罐币`, '#fde047');
            koiRef.current?.burst(0.33, 0.72, '#38bdf8', { count: 22, withPaw: true });
            showToast(
              `彩羽摇出一杯冰爽青椰特调！获得 +${reward.coinsEarned} 蜜罐币（今日海岛补贴 ${reward.usedToday}/${reward.dailyLimit}）`
            );
          } else if (reward.remainingToday > 0) {
            soundEngine.playHurt();
            showToast(
              '本地存储空间不足，今日海岛椰汁补贴 +10 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。'
            );
          } else {
            soundEngine.playHeal();
            vfxRef.current.spawnFeedbackPill(214, 224, '现开冰镇青椰，清甜透凉～', '#67e8f9');
            koiRef.current?.burst(0.33, 0.72, '#fb923c', { count: 14 });
            showToast('彩羽：“嘎哈！再来一杯海风青椰特调解解暑吧～（今日海岛蜜罐币补贴已领完）”');
          }
          return;
        }

        if (spot.id === 'beachBench') {
          // 棕榈沙滩椅: sit under swaying coconut palms overlooking the turquoise lagoon!
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 266,
            y: 314,
            facing: 'right',
            startedAt: now,
            label: '椰林听涛小憩',
            secondaryLabel: '轻摇椰子树',
            propId: 'beachBench',
          });
          vfxRef.current.spawnFeedbackPill(266, 272, '棕榈树荫下听涛吹风～', '#fde047');
          return;
        }

        if (spot.id === 'pearlArch') {
          // 巨型珍珠贝壳拱门: bell_ring + iridescent pearl shimmer burst + once-per-day +8 蜜罐币 pearl tide gift!
          pearlGlowAtRef.current = now;
          const dailyClaim = claimDailyCoralPearlGift();
          startPlayerAction({
            kind: 'bell_ring',
            x: 384,
            y: 276,
            facing: 'right',
            startedAt: now,
            durationMs: 920,
            label: '聆听珍珠贝壳星海回音',
            propId: 'pearlArch',
          });
          const blessing =
            CORAL_PEARL_BLESSINGS[Math.floor(Math.random() * CORAL_PEARL_BLESSINGS.length)];
          if (dailyClaim.status === 'claimed') {
            const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
            if (!credit.ok) {
              dailyClaim.rollback();
              setCoins(credit.coins);
              soundEngine.playHurt();
              showToast('本地存储空间不足，今日珍珠潮汐赠礼 +8 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
              return;
            }
            soundEngine.playMagicSparkle();
            setCoins(credit.coins);
            vfxRef.current.spawnBellWave(384, 208, '珍珠贝壳洒下星海微光！');
            vfxRef.current.spawnSparkBurst(384, 206, '#f472b6', 18);
            vfxRef.current.spawnFeedbackPill(384, 188, '珍珠潮汐赠礼 +8 蜜罐币！', '#fde047');
            koiRef.current?.burst(0.6, 0.56, '#fde047', { count: 28, withPaw: true });
            showToast(`✦ ${blessing}（今日珍珠潮汐赠礼 +8 蜜罐币！）`);
          } else if (dailyClaim.status === 'failed') {
            soundEngine.playHurt();
            showToast('本地存储空间不足，无法记录今日珍珠潮汐赠礼状态，请先清理浏览器存储后重试。');
          } else {
            soundEngine.playMagicSparkle();
            vfxRef.current.spawnBellWave(384, 208, '珍珠贝壳洒下星海微光！');
            vfxRef.current.spawnSparkBurst(384, 206, '#f472b6', 18);
            koiRef.current?.burst(0.6, 0.56, '#fde047', { count: 24 });
            showToast(`✦ ${blessing}`);
          }
          return;
        }

        if (spot.id === 'ghostShipPier') {
          // 星潮幽灵帆船栈桥: sleek non-spoiler entrance card
          soundEngine.playClick();
          vfxRef.current.spawnSparkBurst(
            558,
            208,
            ghostShipClearedRef.current ? '#fde047' : '#22d3ee',
            16,
            ghostShipClearedRef.current
              ? '星潮黄金帆船金光轻漾…'
              : '幽灵帆船青光轻漾…'
          );
          setActivePanel('ghost_ship_entrance');
        }
      } finally {
        markCoralSpotDiscovered(spot.id);
      }
    },
    [markCoralSpotDiscovered, showToast, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'coconutBar') {
      soundEngine.playClick();
      setSelectedDrink(CORAL_COCONUT_MENU[0]);
      setActivePanel('coconut_bar_menu');
    } else if (act.propId === 'beachBench') {
      soundEngine.playSecretUnlock();
      spawnHibiscusShower(266, 250, 26);
      vfxRef.current.spawnSparkBurst(266, 246,'#fde047', 12,'扶桑花瓣与星光纷纷飘落！');
      koiRef.current?.burst(0.42, 0.72, '#f472b6', { count: 24, withPaw: true });
      showToast('你轻摇棕榈树干，粉红扶桑花瓣与金色海岛微光纷纷扬扬洒满沙滩！');
    }
  }, [showToast, spawnHibiscusShower]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openTurtleDialog = useCallback(() => {
    try {
      const storyHit = matchActiveMainStoryNpc('coral_island', 'npc_turtle');
      if (storyHit && storyHit.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return;
      }
      soundEngine.playClick();
      setNpcQuoteIdx(0);
      vfxRef.current.spawnSparkBurst(472, 238, '#34d399', 12, '青壳：慢工出细活，海潮正佳～');
      setActivePanel('npc_turtle');
    } finally {
      markCoralSpotDiscovered('npc_turtle');
    }
  }, [markCoralSpotDiscovered]);

  const openDolphinDialog = useCallback(() => {
    try {
      const storyHit = matchActiveMainStoryNpc('coral_island', 'npc_dolphin');
      if (storyHit && storyHit.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return;
      }
      soundEngine.playSecretUnlock();
      setNpcQuoteIdx(0);
      vfxRef.current.spawnTideSplash(318, 224, '泡泡跃起溅起晶莹浪花！');
      koiRef.current?.burst(0.5, 0.6, '#38bdf8', { count: 18 });
      setActivePanel('npc_dolphin');
    } finally {
      markCoralSpotDiscovered('npc_dolphin');
    }
  }, [markCoralSpotDiscovered]);

  const openTurtleDialogRef = useRef(openTurtleDialog);
  openTurtleDialogRef.current = openTurtleDialog;
  const openDolphinDialogRef = useRef(openDolphinDialog);
  openDolphinDialogRef.current = openDolphinDialog;

  const hasExternalModalOpen = () => hasVisibleDialog();

  const isSceneClickBlocked = () =>
    activePanel !== null ||
    Boolean(cameoResult) ||
    emoteBarOpen ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    hasExternalModalOpen() ||
    getActiveStoryCutscene().active;

  const handleHotspotClick = (spot: CoralHotspotDef, immediate = false) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const aliasId =
      spot.id === 'coconutBar'
        ? 'bar'
        : spot.id.toLowerCase().includes('ship')
          ? 'ship'
          : spot.id;
    const storyHit = matchActiveMainStoryNpc('coral_island', aliasId);
    if (storyHit && storyHit.gateSatisfied) {
      markCoralSpotDiscovered(spot.id);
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
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, CORAL_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    pendingCameoRef.current = null;
    soundEngine.playClick();
  };

  const handleNpcClick = (npc: 'turtle' | 'dolphin') => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    const tx = npc === 'turtle' ? 472 : 318;
    const ty = npc === 'turtle' ? 282 : 280;
    if (Math.hypot(av.x - tx, av.y - ty) < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      if (npc === 'turtle') openTurtleDialog();
      else openDolphinDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, tx, ty, CORAL_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: tx, y: ty }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = npc;
    pendingCameoRef.current = null;
    soundEngine.playClick();
  };

  const handleCameoClick = (cameo: CoralCameoSpot) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      pendingCameoRef.current = null;
      triggerCoralCameo(cameo);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, cameo.walkX, cameo.walkY, CORAL_COLLISION, 8);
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
    if (tryInteractZoneStoryOrLore('coral_island', av.x, av.y, 2.0)) {
      lastInteractAtRef.current = now;
      return true;
    }
    let closestCameo: CoralCameoSpot | null = null;
    let bestCameo = 66;
    for (const cm of CORAL_CAMEOS) {
      if (!isCoralCameoVisible(cm, characterRef.current.species)) continue;
      const d = Math.hypot(av.x - cm.x, av.y - cm.y);
      if (d < bestCameo) {
        bestCameo = d;
        closestCameo = cm;
      }
    }
    let closest: CoralHotspotDef | null = null;
    let closestNpc: 'turtle' | 'dolphin' | null = null;
    let best = 66;
    for (const sp of CORAL_HOTSPOTS) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
        closestNpc = null;
      }
    }
    const dTurtle = Math.hypot(av.x - 472, av.y - 282);
    if (dTurtle < best) {
      best = dTurtle;
      closest = null;
      closestNpc = 'turtle';
    }
    const dDolphin = Math.hypot(av.x - 318, av.y - 280);
    if (dDolphin < best) {
      best = dDolphin;
      closest = null;
      closestNpc = 'dolphin';
    }
    if (closestCameo && bestCameo <= best) {
      lastInteractAtRef.current = now;
      triggerCoralCameoRef.current(closestCameo);
      return true;
    }
    if (closestNpc === 'turtle') {
      lastInteractAtRef.current = now;
      openTurtleDialogRef.current();
      return true;
    }
    if (closestNpc === 'dolphin') {
      lastInteractAtRef.current = now;
      openDolphinDialogRef.current();
      return true;
    }
    if (closest) {
      lastInteractAtRef.current = now;
      const aliasId =
        closest.id === 'coconutBar'
          ? 'bar'
          : closest.id === 'ghostShipPier' || closest.id.toLowerCase().includes('ship')
            ? 'ship'
            : closest.id;
      const storyHit = matchActiveMainStoryNpc('coral_island', aliasId);
      if (storyHit && storyHit.gateSatisfied) {
        markCoralSpotDiscovered(closest.id);
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return true;
      }
      activateHotspotRef.current(closest);
      return true;
    }
    return false;
  }, [markCoralSpotDiscovered]);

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

  // Keyboard movement + E/Enter/Space interact + external-modal-isolated Escape stand-up/close
  useEffect(() => {
    const hasOtherExternalDialog = () =>
      hasVisibleDialog('[data-coral-inline-dialog="true"], [data-cameo-dialog="true"]');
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
        '[data-coral-inline-dialog="true"] .px-modal[data-px-fullscreen="true"]'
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
          '[data-coral-inline-dialog="true"], [data-coral-inline-dialog="true"] *, [data-cameo-dialog="true"], [data-cameo-dialog="true"] *',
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

  // Main 60fps Coral Pearl Island canvas loop (1280x720 native HiDPI pixel art)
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
          '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-coral-inline-dialog="true"]',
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

      // Expire timed physical actions (pearl arch chime) with safe-exit verification!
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
        if (activeCutscene.zone === 'coral_island' && Math.abs(activeCutscene.triggerX - av.x) > 3) {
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
            CORAL_COLLISION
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
              } else if (pendingNpcRef.current === 'turtle') {
                pendingNpcRef.current = null;
                openTurtleDialogRef.current();
              } else if (pendingNpcRef.current === 'dolphin') {
                pendingNpcRef.current = null;
                openDolphinDialogRef.current();
              } else if (pendingCameoRef.current) {
                const cameo = pendingCameoRef.current;
                pendingCameoRef.current = null;
                triggerCoralCameoRef.current(cameo);
              }
            }
          } else {
            const speed = Math.min(dist, 134 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              CORAL_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, CORAL_COLLISION, 8)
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
                  } else if (pendingNpcRef.current === 'turtle') {
                    pendingNpcRef.current = null;
                    if (Math.hypot(av.x - 472, av.y - 282) < 95) {
                      openTurtleDialogRef.current();
                    }
                  } else if (pendingNpcRef.current === 'dolphin') {
                    pendingNpcRef.current = null;
                    if (Math.hypot(av.x - 318, av.y - 280) < 95) {
                      openDolphinDialogRef.current();
                    }
                  } else if (pendingCameoRef.current) {
                    const cameo = pendingCameoRef.current;
                    pendingCameoRef.current = null;
                    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 95) {
                      triggerCoralCameoRef.current(cameo);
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
            syncCoralViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / CORAL_W) * m.scrollW - m.clientW / 2)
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
            syncCoralViewportRef.current(false);
          }
        }
        soundEngine.playFootstep('sand');
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // Collision-aware companion pet beach follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 86 },
        CORAL_COLLISION,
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

      // Update palm-shake hibiscus petal & sparkle shower particles
      const petals = burstPetalsRef.current;
      for (let i = petals.length - 1; i >= 0; i--) {
        const bp = petals[i];
        bp.life += dt;
        if (bp.life >= bp.maxLife) {
          petals.splice(i, 1);
          continue;
        }
        bp.x += (bp.vx + Math.sin(bp.life * 4.5 + bp.phase) * 20) * dt;
        bp.y += bp.vy * dt;
        bp.vy += (bp.isSparkle ? 2.0 : 4.2) * dt;
      }

      // Periodic proximity check for tag highlight (including coral NPCs)
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of CORAL_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        const dTurtle = Math.hypot(av.x - 472, av.y - 282);
        if (dTurtle < best) {
          best = dTurtle;
          near = 'npc_turtle';
        }
        const dDolphin = Math.hypot(av.x - 318, av.y - 280);
        if (dDolphin < best) {
          best = dDolphin;
          near = 'npc_dolphin';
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

          const pearlGlowElapsedSec =
            pearlGlowAtRef.current !== null ? (now - pearlGlowAtRef.current) / 1000 : null;

          // 1. Tropical sky, turquoise lagoon + stepped surf (strictly behind boats/palms/buildings), dolphin 「泡泡」, palms & all 5 landmarks
          const reducedMotion = isPixelcoreReducedMotion();
          renderCoralIslandScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            pearlGlowElapsedSec,
            ghostShipCleared: ghostShipClearedRef.current,
            reducedMotion,
            skipLighting: true,
          });

          const tSec = now / 1000;
          const fxSec = reducedMotion ? 0 : tSec;

          // 2. Y-sorted foreground props, Sea-Turtle Shipwright 「青壳」, pet & player!
          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const postActorOverlays: Array<() => void> = [];
          const drawables: Array<{ y: number; draw: () => void }> = [
            // Exclusive NPC #2: 海龟老船匠「青壳」 inspecting the docked clipper pier!
            {
              y: 266,
              draw: () => {
                drawNPC_TurtleShipwright(ctx, 472, 266, fxSec, skyModeRef.current);
              },
            },
            // Bamboo barstool beside 「彩羽椰汁吧」
            {
              y: 272,
              draw: () =>
                drawCoralBambooStool(
                  ctx,
                  hoveredIdRef.current === 'coconutBar' || activeAction?.propId === 'coconutBar'
                ),
            },
            // Cozy striped wooden palm beach bench
            {
              y: 314,
              draw: () =>
                drawCoralBeachBench(
                  ctx,
                  hoveredIdRef.current === 'beachBench' || activeAction?.propId === 'beachBench'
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
                    Math.ceil((m.scrollL / m.scrollW) * CORAL_W) + 4
                  ),
                  maxX: Math.min(
                    CORAL_W - 4,
                    Math.floor(((m.scrollL + m.clientW) / m.scrollW) * CORAL_W) - 4
                  ),
                }
              : { minX: 4, maxX: CORAL_W - 4 };
          for (const cameo of CORAL_CAMEOS) {
            if (!isCoralCameoVisible(cameo, characterRef.current.species)) continue;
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
                const resolvedName = resolveCoralCameoName(cameo, characterRef.current.species);
                drawNb3Sprite(ctx, resolvedSpriteId, cameo.x, cameo.y, {
                  facing,
                  moving: false,
                  timeMs: now,
                  scale: 1,
                  entityKey: `coral_${cameo.id}`,
                  shadowHalfW: 11,
                  isHovered: isHover,
                });
                if (!activeAction) {
                  const isUndiscovered = !cameoDiscoveredRef.current[cameo.id];
                  const highlighted = isHover || isNear;
                  postActorOverlays.push(() =>
                    drawCoralCameoNamePill(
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
            const coralExisting = [
              { id: 'npc_turtle', x: 472, y: 272 },
              { id: 'npc_dolphin', x: 318, y: 272 },
              { id: 'coconut_bar', x: 174, y: 272 },
              ...CORAL_CAMEOS.filter((c) => isCoralCameoVisible(c, characterRef.current.species)).map((c) => ({
                id: c.altSpecies && characterRef.current.species === c.species ? c.altSpecies : c.species,
                x: c.x,
                y: c.y,
              })),
            ];
            for (const extra of buildCutsceneStageEntities({
              colMap: CORAL_COLLISION,
              playerX: av.x,
              playerY: av.y,
              playerSpecies: characterRef.current.species,
              existingActors: coralExisting,
              timeMs: now,
              currentZone: 'coral_island',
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

          // 3. Foreground corner palms (always drawn!) + drifting hibiscus petals & palm-shake shower
          renderCoralForegroundParticles(
            ctx,
            now,
            skyModeRef.current,
            burstPetalsRef.current,
            !reducedMotion && weatherParticlesEnabledRef.current
          );

          // 4. Scene lighting pass AFTER actors & foreground trees so characters are lit at sunset/night
          renderCoralLightingPass(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            pearlGlowElapsedSec,
            ghostShipCleared: ghostShipClearedRef.current,
            reducedMotion,
          });

          // 5. Post-actor overlays (pet speech bubbles, cameo nameplates) + Story/Lore beacons + VFX
          for (const drawOverlay of postActorOverlays) {
            drawOverlay();
          }
              if (!shot) {
                drawZoneStoryAndLoreOverlays(ctx, 'coral_island', tSec, hoverPtRef.current);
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
    const x = ((e.clientX - rect.left) / rect.width) * CORAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * CORAL_H;

    if (tryInteractZoneStoryOrLore('coral_island', x, y)) return;

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_CORAL_LINES[Math.floor(Math.random() * PET_CORAL_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6,'海岛漫步真开心～');
      koiRef.current?.burst(x / CORAL_W, y / CORAL_H, '#38bdf8', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const tx = Math.max(18, Math.min(CORAL_W - 18, x));
    const ty = Math.max(256, Math.min(CORAL_H - 12, y));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    pendingCameoRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, CORAL_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '碧海晴空' : skyMode === 'sunset' ? '珊瑚晚霞' : '荧光星海';

  const exploreTotal = CORAL_EXPLORE_SPOTS.length;
  const exploreCount = exploreState.discoveredIds.length;
  const exploreComplete = exploreCount >= exploreTotal;
  const remainingExploreSpots = CORAL_EXPLORE_SPOTS.filter(
    (sp) => !exploreState.discoveredIds.includes(sp.id)
  ).map((sp) =>
    sp.id === 'ghostShipPier'
      ? ghostShipCleared
        ? '星潮黄金帆船'
        : '星潮幽灵船'
      : sp.label
  );
  const exploreTitle = exploreComplete
    ? `珊瑚珍珠岛全部 ${exploreTotal} 处景点已探索圆满（+20 蜜罐币奖励已领取）`
    : `珊瑚珍珠岛探索进度 ${exploreCount}/${exploreTotal}（全部探索奖励 +20 蜜罐币）\n未探索：${remainingExploreSpots.join('、')}`;

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : CORAL_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: CoralNpcProfile | null =
    activePanel === 'npc_turtle'
      ? CORAL_NPCS.turtle_shipwright
      : activePanel === 'npc_dolphin'
        ? CORAL_NPCS.dolphin_guide
        : null;

  return (
    <div
      data-px-theme="coral"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#041826]"
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-cyan-700/75 md:shadow-[0_0_32px_rgba(0,0,0,0.78)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="coastal_water"
            width={CORAL_W * 2}
            height={CORAL_H * 2}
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
                x: ((e.clientX - rect.left) / rect.width) * CORAL_W,
                y: ((e.clientY - rect.top) / rect.height) * CORAL_H,
              };
            }}
            onMouseLeave={() => {
              hoverPtRef.current = null;
            }}
          >
            {/* Click the Tropical Sky to cycle Day (碧海晴空) / Sunset (珊瑚晚霞) / Night (荧光星海) */}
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

            {/* Walkable coral sand beach, timber boardwalk & pet pat click target */}
            <rect
              x="0"
              y="252"
              width="640"
              height="108"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 5 Interactive Coral Pearl Island Hotspots */}
            {CORAL_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'ghostShipPier'
                  ? ghostShipCleared
                    ? '星潮黄金帆船（已净化）'
                    : '星潮幽灵船（迷雾幽影）'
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

            {/* Dedicated Sea-Turtle Shipwright 「青壳」 direct chat hitbox beside Clipper Pier */}
            <rect
              x="458"
              y="224"
              width="28"
              height="46"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('npc_turtle')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'npc_turtle' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleNpcClick('turtle');
              }}
            >
              <title>海龟老船匠 · 青壳</title>
            </rect>

            {(hoveredId === 'npc_turtle' || nearbyId === 'npc_turtle') &&
              !playerAction &&
              (!visWorldX.clipped || (472 >= visWorldX.min + 4 && 472 <= visWorldX.max - 4)) &&
              (() => {
                const boxW = 54;
                const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                const cxMax = visWorldX.clipped
                  ? visWorldX.max - boxW / 2 - 6
                  : CORAL_W - boxW / 2 - 5;
                const cx =
                  cxMin <= cxMax
                    ? Math.max(cxMin, Math.min(cxMax, 472))
                    : (visWorldX.min + visWorldX.max) / 2;
                return (
                  <g className="pointer-events-none">
                    <rect x={cx - boxW / 2 + 0.9} y="207.1" width={boxW} height="14.5" rx="3" fill="#041826" opacity="0.62" />
                    <rect
                      x={cx - boxW / 2}
                      y="206"
                      width={boxW}
                      height="14.5"
                      rx="3"
                      fill="#0b283b"
                      fillOpacity="0.96"
                      stroke="#34d399"
                      strokeWidth="1"
                    />
                    <polygon points={`${cx - 2.3},220.5 ${cx + 2.3},220.5 ${cx},223.2`} fill="#34d399" />
                    <text
                      x={cx}
                      y="215.2"
                      textAnchor="middle"
                      fontSize="5.4"
                      fontWeight="800"
                      fill="#f0fdfa"
                      style={{ userSelect: 'none' }}
                    >
                      青壳 · 对话
                    </text>
                  </g>
                );
              })()}

            {/* Dedicated Coral Dolphin Guide 「泡泡」 direct splash & chat hitbox in Turquoise Lagoon */}
            <rect
              x="292"
              y="188"
              width="52"
              height="48"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('npc_dolphin')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'npc_dolphin' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleNpcClick('dolphin');
              }}
            >
              <title>珊瑚小海豚 · 泡泡</title>
            </rect>

            {(hoveredId === 'npc_dolphin' || nearbyId === 'npc_dolphin') &&
              !playerAction &&
              (!visWorldX.clipped || (318 >= visWorldX.min + 4 && 318 <= visWorldX.max - 4)) &&
              (() => {
                const boxW = 54;
                const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                const cxMax = visWorldX.clipped
                  ? visWorldX.max - boxW / 2 - 6
                  : CORAL_W - boxW / 2 - 5;
                const cx =
                  cxMin <= cxMax
                    ? Math.max(cxMin, Math.min(cxMax, 318))
                    : (visWorldX.min + visWorldX.max) / 2;
                return (
                  <g className="pointer-events-none">
                    <rect x={cx - boxW / 2 + 0.9} y="171.1" width={boxW} height="14.5" rx="3" fill="#041826" opacity="0.62" />
                    <rect
                      x={cx - boxW / 2}
                      y="170"
                      width={boxW}
                      height="14.5"
                      rx="3"
                      fill="#0b283b"
                      fillOpacity="0.96"
                      stroke="#38bdf8"
                      strokeWidth="1"
                    />
                    <polygon points={`${cx - 2.3},184.5 ${cx + 2.3},184.5 ${cx},187.2`} fill="#38bdf8" />
                    <text
                      x={cx}
                      y="179.2"
                      textAnchor="middle"
                      fontSize="5.4"
                      fontWeight="800"
                      fill="#f0fdfa"
                      style={{ userSelect: 'none' }}
                    >
                      泡泡 · 互动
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
              const isShip = sp.id === 'ghostShipPier';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedLabel = isShip
                ? ghostShipCleared
                  ? '星潮黄金帆船（已净化）'
                  : '星潮幽灵船（迷雾幽影）'
                : sp.label;
              const resolvedShortLabel = isShip
                ? ghostShipCleared
                  ? '星潮黄金帆船（已净化）'
                  : '星潮幽灵船（迷雾幽影）'
                : sp.shortLabel;
              const resolvedSubLabel = isShip
                ? ghostShipCleared
                  ? '已净化 · 重温《星潮幽灵船》'
                  : '迷雾幽影 · 登船《星潮幽灵船》'
                : sanitizeCoralTagText(sp.subLabel);
              const resolvedAccent = isShip
                ? ghostShipCleared
                  ? '#fbbf24'
                  : '#38e8d2'
                : sp.accent;
              const titleText = useDetail ? resolvedLabel : resolvedShortLabel;
              const hintText = isNear ? '按 E / 点击互动' : resolvedSubLabel;

              const titleFs = useDetail ? 6.0 : isShip ? 5.0 : 5.4;
              const hintFs = 4.5;
              const boxW = Math.min(
                useDetail ? 122 : isShip ? 96 : 64,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : CORAL_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
              const ty = Math.max(6, Math.min(CORAL_H - boxH - 6, sp.tagY));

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
                    fill="#041826"
                    opacity="0.68"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill={isShip && ghostShipCleared ? '#2d180a' : '#0b283b'}
                    fillOpacity={isFocused ? '0.98' : '0.92'}
                    stroke={isFocused ? resolvedAccent : isShip ? resolvedAccent : '#38bdf8'}
                    strokeWidth={isFocused ? '1.15' : '0.85'}
                  />
                  <rect
                    x={cx - boxW / 2 + 0.8}
                    y={ty + 0.7}
                    width={Math.max(2, boxW - 1.6)}
                    height={0.65}
                    fill="#99f6e4"
                    opacity="0.3"
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? resolvedAccent : isShip ? resolvedAccent : '#38bdf8'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isShip && ghostShipCleared ? '#fef3c7' : '#f0fdfa'}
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
                      fill={isNear ? '#fde047' : '#bae6fd'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Cross-Scene Friend Cameo Hitboxes (1:1 aligned with canvas NB3 sprites) */}
            {CORAL_CAMEOS.filter((cm) => isCoralCameoVisible(cm, character.species)).map((cm) => (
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
                <title>{resolveCoralCameoName(cm, character.species)}</title>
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
            data-coral-inline-dialog="true"
            data-px-theme="coral"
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
              <PixelUiIcon name="summer" size={13} />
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
            data-px-theme="coral"
            role="status"
            aria-live="polite"
            className={`pixel-ui-scope pointer-events-none fixed left-1/2 z-[80] w-[min(calc(100%-1.5rem),460px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
              playerAction
                ? 'bottom-[max(4.5rem,calc(var(--safe-bottom)+3.5rem))] max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))]'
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
              onReturnSeaside();
            }}
            aria-label="乘船返回海滨镇"
            title="乘船返回海滨镇"
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="door" size={14} />
            <span className="hidden min-[390px]:inline">返回</span>
          </button>

          <span className="px-plate min-w-0 overflow-hidden max-sm:gap-1 max-sm:px-1">
            <span className="hidden min-w-0 items-center gap-1 overflow-hidden min-[430px]:inline-flex">
              <PixelUiIcon name="summer" size={13} />
              <span className="min-w-0 truncate">珊瑚岛</span>
            </span>
            <span className="hidden shrink-0 opacity-45 min-[430px]:inline">·</span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{coins}</span>
            </span>
          </span>

          <span
            title={exploreTitle}
            className={`px-plate hidden shrink-0 whitespace-nowrap tabular-nums sm:inline-flex ${
              exploreComplete ? '!border-amber-400 !bg-amber-950/90 !text-amber-200' : ''
            }`}
          >
            <PixelUiIcon name="compass" size={12} />
            <span className="tabular-nums">
              {exploreComplete ? '★ 探索圆满' : `探索 ${exploreCount}/${exploreTotal}`}
            </span>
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
                  photo.request(canvasRef.current, '珊瑚珍珠岛', onTakePhoto);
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

      {/* ========== MODAL 1: 彩羽椰汁吧 · 热带鹦鹉调饮师「彩羽」 ========== */}
      {activePanel === 'coconut_bar_menu' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="彩羽椰汁吧"
            data-coral-inline-dialog="true"
            data-px-theme="coral"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="coral"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="summer" size={15} className="shrink-0" />
                <span className="truncate">彩羽椰汁吧 · 调饮师「彩羽」</span>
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
                <PixelPortrait npcId="parrot_bartender" speakerName="彩羽" size="sm" tone="wood" />
                <p className="text-xs leading-relaxed font-bold">
                  彩羽：{CORAL_NPCS.parrot_bartender.intro}
                </p>
              </div>

              <div className="space-y-2">
                {CORAL_COCONUT_MENU.map((drink) => {
                  const picked = selectedDrink?.id === drink.id;
                  return (
                    <button
                      key={drink.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedDrink(drink);
                        vfxRef.current.spawnFeedbackPill(214, 224, `✦ ${drink.name}！`, '#67e8f9');
                        koiRef.current?.burst(0.5, 0.5, '#38bdf8', { count: 16 });
                      }}
                      className={`px-card flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition hover:brightness-110 ${
                        picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                      }`}
                    >
                      <PixelUiIcon name="summer" size={16} className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-[var(--px-fg)]">{drink.name}</div>
                        <div className="mt-0.5 text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                          {drink.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedDrink && (
                <div className="px-card border-[var(--px-accent)] px-3 py-2 text-xs leading-relaxed font-bold">
                  {selectedDrink.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <span>继续品椰汁</span>
                  <PixelUiIcon name="sparkle" size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 2: 星潮幽灵帆船栈桥 (NON-SPOILER ENTRANCE CARD) ========== */}
      {activePanel === 'ghost_ship_entrance' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="星潮幽灵帆船栈桥"
            data-coral-inline-dialog="true"
            data-px-theme="coral"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="ghostship"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate">
                  {ghostShipCleared
                    ? '星潮黄金帆船（已净化）· 《星潮幽灵船》'
                    : '星潮幽灵船（迷雾幽影）· 《星潮幽灵船》'}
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
                {ghostShipCleared
                  ? '海雾与幽影早已消散，晴朗星辉洒满焕然一新的黄金星潮帆船。洁白风帆缀着鎏金星辰罗盘，暖金船灯随澄澈碧潮轻摇——随时可以再次扬帆，重温那段传奇的海岛航海奇谭。'
                  : '荧光海潮轻拍着饱经风霜的珊瑚栈桥，月色下的古老幽灵帆船正微微鼓起青蓝色光帆，船首提灯在雾中摇曳。甲板上静静放着一只泛着星辉的珍珠罗盘，一段神秘的海岛航海奇谭即将起航……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {ghostShipCleared ? (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>黄金星帆</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="compass" size={13} />
                      <span>星辰罗盘</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="summer" size={13} />
                      <span>碧海重游</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="compass" size={13} />
                      <span>月下古帆</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="star" size={13} />
                      <span>珍珠罗盘</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="treasure" size={13} />
                      <span>星潮探秘</span>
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
                  先逛珊瑚岛
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenGhostShip();
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name={ghostShipCleared ? 'sparkle' : 'door'} size={13} />
                  <span>{ghostShipCleared ? '重登黄金星潮帆船' : '登上幽灵帆船'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 3: 珊瑚帆船码头 RETURN CONFIRMATION ========== */}
      {activePanel === 'dock_confirm' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="珊瑚帆船码头"
            data-coral-inline-dialog="true"
            data-px-theme="coral"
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
                <span className="truncate">珊瑚帆船码头</span>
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
                海风轻拂白帆，珊瑚号小帆船已在木码头备好缆绳，准备扬帆返回明媚的「海滨小镇」吗？
              </p>
              <div className="flex justify-end gap-2">
                <button
                  ref={dockConfirmDefaultBtnRef}
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-3 py-1.5 text-xs"
                >
                  再听海浪
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onReturnSeaside();
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name="door" size={13} />
                  <span>乘船返回</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 4: EXCLUSIVE CORAL ISLAND NPC CHAT (海龟老船匠「青壳」 / 珊瑚海豚向导「泡泡」) ========== */}
      {activeNpcProfile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeNpcProfile.title}「${activeNpcProfile.name}」`}
            data-coral-inline-dialog="true"
            data-px-theme="coral"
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
                <PixelUiIcon name="compass" size={16} className="shrink-0" />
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
                  tone="sky"
                />
                <div className="min-w-0 flex-1">
                  “<PixelTypewriterText
                    text={activeNpcProfile.quotes[npcQuoteIdx % activeNpcProfile.quotes.length] ?? ''}
                    speakerId={activeNpcProfile.id}
                  />”
                </div>
              </div>

              {/* Extra nautical craft showcase when visiting Sea-Turtle Shipwright 「青壳」 */}
              {activeNpcProfile.id === 'turtle_shipwright' && (
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)]">
                    <PixelUiIcon name="compass" size={12} />
                    <span>轻点赏鉴青壳老船匠的手工航海器物：</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {CORAL_SHIPWRIGHT_CRAFTS.map((craft) => {
                      const picked = selectedCraft?.id === craft.id;
                      return (
                        <button
                          key={craft.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedCraft(craft);
                            koiRef.current?.burst(0.55, 0.55, craft.accent, { count: 14 });
                          }}
                          className={`px-card flex cursor-pointer items-start gap-2 px-2.5 py-1.5 text-left transition hover:brightness-110 ${
                            picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                          }`}
                        >
                          <PixelUiIcon name="compass" size={16} className="mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-[var(--px-fg)]">{craft.name}</div>
                            <div className="text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                              {craft.desc}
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
