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
  AURORA_BELL_BLESSINGS,
  AURORA_COCOA_MENU,
  AURORA_COLLISION,
  AURORA_H,
  AURORA_HOTSPOTS,
  AURORA_NPCS,
  AURORA_W,
  disposeAuroraTownSceneCaches,
  drawAuroraCloudCableStation,
  drawAuroraCocoaStool,
  drawAuroraLakesideBench,
  drawAuroraSnowman,
  drawNPC_PenguinCoach,
  drawNPC_PolarRanger,
  renderAuroraForegroundParticles,
  renderAuroraLightingPass,
  renderAuroraTownScene,
  type AuroraCocoaTreat,
  type AuroraHotspotDef,
  type AuroraNpcProfile,
} from '../lib/auroraTownScene';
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
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { drawNb3Sprite, preloadNb3Sprites } from '../lib/nb3SpriteEngine';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { isSnowstormManorCleared } from '../lib/snowstormManorScript';
import {
  CLOUD_OBSERVATORY_CHANGED_EVENT,
  isCloudObservatoryCleared,
} from '../lib/cloudObservatoryScript';
import { getLivingWorldSnapshot } from '../lib/livingNpcSchedule';
import {
  FRIEND_CAMEO_CHANGED_EVENT,
  isFriendCameoDiscovered,
  triggerFriendCameo,
  type TriggerCameoResult,
} from '../lib/friendCameoEvents';
import { FriendCameoDialogCard } from './FriendCameoDialogCard';
import {
  MAIN_STORY_CHANGED_EVENT,
  getActiveStoryGroundSpotForZone,
  matchActiveMainStoryNpc,
  openMainStoryNode,
} from '../lib/mainStoryScript';
import {
  drawZoneStoryAndLoreOverlays,
  getActiveStoryCutscene,
  STORY_CUTSCENE_CHANGED_EVENT,
  tryInteractZoneStoryOrLore,
} from '../lib/storyArcs/worldOverlayHelper';
import { buildCutsceneStageEntities } from '../lib/storyArcs/cutsceneActorRenderer';

export interface PixelAuroraTownProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  spawnFromZone?: WorldZone;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnStation: () => void;
  onOpenSnowstormManor: () => void;
  onOpenCloudObservatory?: () => void;
  onChangeZone?: (zone: WorldZone) => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
  onTakePhoto?: TakePhoto;
}

type ActiveAuroraPanel =
  | null
  | 'cocoa_menu'
  | 'manor_entrance'
  | 'observatory_entrance'
  | 'station_confirm'
  | 'npc_penguin'
  | 'npc_ranger'
  | 'npc_xiaoyu';

const AURORA_BELL_DAILY_KEY = 'dongdong_daily_easter_aurora_bell_v1';
const AURORA_EXPLORE_KEY = 'dongdong_outer_explore_aurora_v1';

const AURORA_EXPLORE_SPOTS: ReadonlyArray<{ readonly id: string; readonly label: string }> = [
  { id: 'cocoaStall', label: '霜糖热可可木屋' },
  { id: 'snowman', label: '红围巾小雪人' },
  { id: 'frozenLake', label: '星光冰湖·圆滚滚' },
  { id: 'iceBench', label: '冰湖畔极光长椅' },
  { id: 'auroraBell', label: '雪松祈愿钟楼' },
  { id: 'snowstormManor', label: '雪松古堡大门' },
  { id: 'polarRanger', label: '巡林熊·冰岩' },
];
const AURORA_EXPLORE_ID_SET = new Set(AURORA_EXPLORE_SPOTS.map((s) => s.id));

interface AuroraExploreState {
  visited: string[];
  rewarded: boolean;
}

function loadAuroraExploreState(): AuroraExploreState {
  if (typeof window === 'undefined') return { visited: [], rewarded: false };
  try {
    const raw = window.localStorage.getItem(AURORA_EXPLORE_KEY);
    if (!raw) return { visited: [], rewarded: false };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { visited: [], rewarded: false };
    }
    const rec = parsed as Partial<AuroraExploreState>;
    const visited = Array.isArray(rec.visited)
      ? Array.from(
          new Set(
            rec.visited.filter(
              (id): id is string => typeof id === 'string' && AURORA_EXPLORE_ID_SET.has(id)
            )
          )
        )
      : [];
    return { visited, rewarded: rec.rewarded === true };
  } catch {
    return { visited: [], rewarded: false };
  }
}

function saveAuroraExploreState(state: AuroraExploreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(AURORA_EXPLORE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(MAIN_STORY_CHANGED_EVENT));
    return true;
  } catch {
    // ignore storage quota / private mode
    return false;
  }
}

function getMonotonicNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function getAuroraTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function claimDailyAuroraBellGift(): {
  status: 'claimed' | 'already' | 'failed';
  rollback: () => void;
} {
  if (typeof window === 'undefined') return { status: 'failed', rollback: () => {} };
  try {
    const today = getAuroraTodayKey();
    const prev = window.localStorage.getItem(AURORA_BELL_DAILY_KEY);
    if (typeof prev === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev >= today) {
      return { status: 'already', rollback: () => {} };
    }
    window.localStorage.setItem(AURORA_BELL_DAILY_KEY, today);
    return {
      status: 'claimed',
      rollback: () => {
        try {
          if (prev === null) {
            window.localStorage.removeItem(AURORA_BELL_DAILY_KEY);
          } else {
            window.localStorage.setItem(AURORA_BELL_DAILY_KEY, prev);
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

function sanitizeAuroraTagText(text: string): string {
  return text.replace(/\u{1F36F}/gu, ' 蜜罐币').replace(/\u2728/g, '✦');
}

const PET_AURORA_LINES = [
  '哇～天上的翡翠紫极光在跳舞呢！',
  '霜糖煮的热可可好香，棉花糖软乎乎的',
  '圆滚滚在星光冰湖上转圈圈好厉害！',
  '冰岩大叔的黄铜提灯好暖和呀',
  '雪花落在鼻尖上冰冰凉凉的',
  '红围巾小雪人的围巾被风吹起来啦',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

const AURORA_RAMIAN_SPOT = {
  id: 'aurora_ramian_snowbowl' as const,
  spriteId: 'town_ramian_bluepanda',
  altSpriteId: 'town_dongdong',
  altSpecies: 'dongdong' as const,
  altName: '东东',
  species: 'ramian' as const,
  keepWhenSameSpecies: true as const,
  name: '拉面',
  accent: '#38bdf8',
  x: 416,
  y: 316,
  walkX: 398,
  walkY: 316,
  facing: 'left' as const,
};

const AURORA_XIAOYU_CAMEO_SPOT = {
  id: 'aurora_xiaoyu_starlight' as const,
  spriteId: 'town_xiaoyu',
  altSpriteId: 'town_dongdong',
  altSpecies: 'dongdong' as const,
  altName: '东东',
  species: 'xiaoyu' as const,
  keepWhenSameSpecies: true as const,
  name: '萧羽',
  accent: '#7dd3fc',
};

const AURORA_STARGAZE_TRIO_SPOT = {
  id: 'aurora_snow_stargaze_trio' as const,
  spriteId: 'town_lingxun',
  altSpriteId: 'town_dongdong',
  altSpecies: 'dongdong' as const,
  altName: '东东',
  species: 'lingxun' as const,
  keepWhenSameSpecies: true as const,
  name: '守星夜话',
  accent: '#67e8f9',
  x: 484,
  y: 324,
  walkX: 468,
  walkY: 324,
  facing: 'left' as const,
};

function resolveAuroraCameoName(
  cameo: {
    readonly name: string;
    readonly species: CharacterConfig['species'];
    readonly altSpriteId?: string;
    readonly altSpecies?: CharacterConfig['species'];
    readonly altName?: string;
  },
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

/** Crisp integer-pixel warm aurora snow-ramen steaming kettle stand beside Ramian (zero blur). */
function drawAuroraSnowRamenStand(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number) {
  const cx = Math.round(x);
  const by = Math.round(y);
  ctx.save();
  try {
    // Ground snow contact shadow
    ctx.fillStyle = 'rgba(10, 22, 42, 0.34)';
    ctx.fillRect(cx - 10, by - 2, 20, 4);
    // Warm cedar legs & counter frame
    ctx.fillStyle = '#3b1d0b';
    ctx.fillRect(cx - 9, by - 14, 18, 13);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(cx - 8, by - 13, 16, 11);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(cx - 7, by - 12, 14, 3);
    // Snow-dusted top counter ledge
    ctx.fillStyle = '#291508';
    ctx.fillRect(cx - 10, by - 16, 20, 3);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - 9, by - 15, 18, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx - 9, by - 16, 5, 1);
    ctx.fillRect(cx + 5, by - 16, 4, 1);
    // Iron tonkotsu soup pot & glowing amber hearth underneath
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 5, by - 20, 10, 5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 4, by - 19, 8, 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(cx - 3, by - 20, 6, 1);
    const glow = Math.floor(timeMs / 260) % 2;
    ctx.fillStyle = glow === 0 ? '#f97316' : '#fbbf24';
    ctx.fillRect(cx - 4, by - 7, 8, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - 2, by - 6, 4, 1);
    // Rising pixel broth steam puffs
    const step = Math.floor(timeMs / 220) % 4;
    ctx.fillStyle = 'rgba(240, 249, 255, 0.78)';
    ctx.fillRect(cx - 2, by - 23 - step * 2, 2, 2);
    ctx.fillRect(cx + 1, by - 25 - ((step + 2) % 4) * 2, 2, 2);
  } finally {
    ctx.restore();
  }
}

function drawAuroraCameoNamePill(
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
      ctx.fillStyle = '#0b1d36';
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

    ctx.fillStyle = 'rgba(6, 16, 32, 0.72)';
    ctx.fillRect(bx + 1, by + 1, pillW, pillH);

    ctx.fillStyle = 'rgba(11, 29, 54, 0.95)';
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

    ctx.fillStyle = '#ecfeff';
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

export function PixelAuroraTown({
  character,
  pet,
  skyMode,
  spawnFromZone,
  onCycleSky,
  onOpenMap,
  onReturnStation,
  onOpenSnowstormManor,
  onOpenCloudObservatory,
  onChangeZone,
  onOpenArcade: _onOpenArcade,
  onOpenPhoto,
  onTakePhoto,
}: PixelAuroraTownProps) {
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
    visMax: AURORA_W,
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
    max: AURORA_W,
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
  const [exploreState, setExploreState] = useState<AuroraExploreState>(() => loadAuroraExploreState());
  const [manorCleared, setManorCleared] = useState<boolean>(() => isSnowstormManorCleared());
  const [observatoryCleared, setObservatoryCleared] = useState<boolean>(() =>
    isCloudObservatoryCleared()
  );
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveAuroraPanel>(null);
  const [selectedCocoa, setSelectedCocoa] = useState<AuroraCocoaTreat | null>(null);
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [cameoResult, setCameoResult] = useState<TriggerCameoResult | null>(null);

  // Smart spawn point based on where the player arrived from
  const initialSpawn =
    spawnFromZone === 'cloud_observatory'
      ? { x: 536, y: 336, facing: 'left' as const, petX: 510, petY: 338 }
      : spawnFromZone === 'snowstorm_manor'
        ? { x: 556, y: 278, facing: 'left' as const, petX: 530, petY: 288 }
        : { x: 112, y: 292, facing: 'right' as const, petX: 84, petY: 298 };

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
  const pendingHotspotRef = useRef<AuroraHotspotDef | null>(null);
  const pendingNpcRef = useRef<'ranger' | 'ramian' | 'stargaze_trio' | null>(null);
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
  const bellRingAtRef = useRef<number | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);
  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const weatherParticlesEnabledRef = useRef<boolean>(loadGameSettings().weatherParticlesEnabled);

  // Living frost-wing traveler: 萧羽 (XiaoYu) — roams open lakeside snow clear of snowman & stone wall!
  const xiaoyuRef = useRef({
    active: false,
    x: 376,
    y: 294,
    facing: 'left' as 'left' | 'right',
    moving: false,
    targetX: 376,
    targetY: 294,
    pauseUntil: 0,
  });

  const auroraStorySpotRef = useRef<ReturnType<typeof getActiveStoryGroundSpotForZone>>(
    getActiveStoryGroundSpotForZone('aurora')
  );

  useEffect(() => {
    preloadNb3Sprites(['town_xiaoyu', 'town_ramian_bluepanda', 'town_lingxun', 'town_dongdong']);
    const syncXiaoYu = () => {
      auroraStorySpotRef.current = getActiveStoryGroundSpotForZone('aurora');
      const xy = xiaoyuRef.current;
      const scheduledHere = getLivingWorldSnapshot(skyMode).xiaoyuLocation === 'aurora_town';
      const questPinned = Boolean(matchActiveMainStoryNpc('aurora', 'npc_xiaoyu'));
      const cameoPending = !isFriendCameoDiscovered('aurora_xiaoyu_starlight');
      const shouldBeActive =
        (AURORA_XIAOYU_CAMEO_SPOT.keepWhenSameSpecies || character.species !== 'xiaoyu') &&
        (scheduledHere || questPinned || cameoPending);
      if (shouldBeActive) {
        if (!xy.active) {
          const safe = findNearestWalkable(376, 294, AURORA_COLLISION, 80) ?? { x: 376, y: 294 };
          xy.x = safe.x;
          xy.y = safe.y;
          xy.targetX = safe.x;
          xy.targetY = safe.y;
          xy.moving = false;
          xy.pauseUntil = getMonotonicNowMs() + 1200;
        }
        xy.active = true;
      } else {
        xy.active = false;
        xy.moving = false;
        setActivePanel((p) => (p === 'npc_xiaoyu' ? null : p));
        setHoveredId((prev) => (prev === 'cameo_aurora_xiaoyu' ? null : prev));
      }
    };
    const syncCameos = () => {
      cameoDiscoveredRef.current = {
        aurora_ramian_snowbowl: isFriendCameoDiscovered('aurora_ramian_snowbowl'),
        aurora_xiaoyu_starlight: isFriendCameoDiscovered('aurora_xiaoyu_starlight'),
        aurora_snow_stargaze_trio: isFriendCameoDiscovered('aurora_snow_stargaze_trio'),
      };
    };
    syncXiaoYu();
    syncCameos();
    const xiaoyuScheduleTimer = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      syncXiaoYu();
    }, 55000);
    const syncStorySpot = () => {
      auroraStorySpotRef.current = getActiveStoryGroundSpotForZone('aurora');
    };
    const onStoryStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ev.key !== 'furry_town_active_slot_v1' &&
        ev.key !== 'furry_town_main_story_v1' &&
        ev.key !== 'furry_town_side_quests_v1' &&
        ev.key !== 'furry_town_world_lore_v1'
      ) {
        return;
      }
      syncStorySpot();
    };
    window.addEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, syncXiaoYu);
    window.addEventListener(STORY_CUTSCENE_CHANGED_EVENT, syncStorySpot);
    window.addEventListener('furrytown:save-slot-changed', syncXiaoYu);
    window.addEventListener('storage', onStoryStorage);
    return () => {
      window.clearInterval(xiaoyuScheduleTimer);
      window.removeEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, syncXiaoYu);
      window.removeEventListener(STORY_CUTSCENE_CHANGED_EVENT, syncStorySpot);
      window.removeEventListener('furrytown:save-slot-changed', syncXiaoYu);
      window.removeEventListener('storage', onStoryStorage);
    };
  }, [character.species, skyMode]);

  const hoveredIdRef = useRef<string | null>(null);
  const exploreStateRef = useRef<AuroraExploreState>(exploreState);
  const activePanelRef = useRef<ActiveAuroraPanel>(null);
  const cameoResultRef = useRef<TriggerCameoResult | null>(null);
  const cameoDiscoveredRef = useRef<Record<string, boolean>>({
    aurora_ramian_snowbowl: isFriendCameoDiscovered('aurora_ramian_snowbowl'),
    aurora_xiaoyu_starlight: isFriendCameoDiscovered('aurora_xiaoyu_starlight'),
    aurora_snow_stargaze_trio: isFriendCameoDiscovered('aurora_snow_stargaze_trio'),
  });
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const manorClearedRef = useRef<boolean>(manorCleared);
  const observatoryClearedRef = useRef<boolean>(observatoryCleared);

  hoveredIdRef.current = hoveredId;
  exploreStateRef.current = exploreState;
  activePanelRef.current = activePanel;
  emoteBarOpenRef.current = emoteBarOpen;
  cameoResultRef.current = cameoResult;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  manorClearedRef.current = manorCleared;
  observatoryClearedRef.current = observatoryCleared;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const recordAuroraExploreSpot = useCallback(
    (spotId: string) => {
      if (!AURORA_EXPLORE_ID_SET.has(spotId)) return;
      const prev = exploreStateRef.current;
      const alreadyVisited = prev.visited.includes(spotId);
      if (alreadyVisited && prev.rewarded) return;
      const nextVisited = alreadyVisited ? prev.visited : [...prev.visited, spotId];
      const justCompleted = !prev.rewarded && nextVisited.length >= AURORA_EXPLORE_SPOTS.length;
      const nextState: AuroraExploreState = {
        visited: nextVisited,
        rewarded: prev.rewarded || justCompleted,
      };
      if (!saveAuroraExploreState(nextState)) {
        exploreStateRef.current = prev;
        setExploreState(prev);
        if (justCompleted) {
          soundEngine.playHurt();
          showToast('本地存储空间不足，极光雪松镇探索圆满奖励未能写入存档，请先清理浏览器存储后重试。');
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
          saveAuroraExploreState(prev);
          setCoins(credit.coins);
          soundEngine.playHurt();
          showToast('本地存储空间不足，极光雪松镇探索圆满 +20 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
          return;
        }
        setCoins(credit.coins);
        soundEngine.playSecretUnlock();
        const av = avatarRef.current;
        vfxRef.current.spawnFeedbackPill(av.x, av.y - 34, '★ 雪松镇探索圆满！+20 蜜罐币', '#fde047');
        koiRef.current?.victoryShower(0.5, 0.25, 34);
        showToast(
          `★ 极光雪松镇探索圆满！已走遍全部 ${AURORA_EXPLORE_SPOTS.length} 处冬夜风物，获赠 +20 蜜罐币！`
        );
      }
    },
    [showToast]
  );

  /** Anti-Stuck Safe Exit: always restore player to verified walkable snow ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, AURORA_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, AURORA_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, AURORA_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = 112;
        av.y = 292;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, AURORA_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, AURORA_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: 112, y: 292 };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Refresh observatory & manor cleared status on mount & whenever returning from a linked zone
  useEffect(() => {
    setObservatoryCleared(isCloudObservatoryCleared());
    setManorCleared(isSnowstormManorCleared());
  }, [spawnFromZone]);

  // Subscribe to BGM status, unified Honey Coin updates & Snowstorm Manor / Cloud Observatory state
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const syncProgress = () => {
      setCoins(getTownHoneyCoins());
      setManorCleared(isSnowstormManorCleared());
      setObservatoryCleared(isCloudObservatoryCleared());
      const nextExplore = loadAuroraExploreState();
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
    const onVisibility = () => {
      if (!document.hidden) syncProgress();
    };
    const onSlotChanged = () => {
      syncProgress();
      syncGameSettings();
      auroraStorySpotRef.current = getActiveStoryGroundSpotForZone('aurora');
      cameoDiscoveredRef.current = {
        aurora_ramian_snowbowl: isFriendCameoDiscovered('aurora_ramian_snowbowl'),
        aurora_xiaoyu_starlight: isFriendCameoDiscovered('aurora_xiaoyu_starlight'),
        aurora_snow_stargaze_trio: isFriendCameoDiscovered('aurora_snow_stargaze_trio'),
      };
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      keysRef.current.clear();
      clearGamepadDirs();
      petBubbleRef.current = null;
      activeEmoteRef.current = null;
      bellRingAtRef.current = null;
      vfxRef.current.clear();
      clearPlayerActionRef.current();
      setToastMsg(null);
      setActivePanel(null);
      setEmoteBarOpen(false);
      setSelectedCocoa(null);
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
        key === AURORA_EXPLORE_KEY ||
        key === 'dongdong_snowstorm_manor_v1' ||
        key === 'dongdong_cloud_observatory_v1'
      ) {
        syncProgress();
      }
    };
    syncProgress();
    syncGameSettings();
    window.addEventListener('dongdong:coins-changed', syncProgress);
    window.addEventListener('dongdong:snowstorm-manor-changed', syncProgress);
    window.addEventListener(CLOUD_OBSERVATORY_CHANGED_EVENT, syncProgress);
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, syncGameSettings);
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncProgress);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      syncProgress();
    }, 2000);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', syncProgress);
      window.removeEventListener('dongdong:snowstorm-manor-changed', syncProgress);
      window.removeEventListener(CLOUD_OBSERVATORY_CHANGED_EVENT, syncProgress);
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, syncGameSettings);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncProgress);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      disposeAuroraTownSceneCaches();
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

  const syncAuroraViewport = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== AURORA_W) {
        m.visMin = 0;
        m.visMax = AURORA_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== AURORA_W
            ? { min: 0, max: AURORA_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * AURORA_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * AURORA_W) * 2) / 2;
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
              syncAuroraViewportRef.current(true);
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
        (avatarRef.current.x / AURORA_W) * m.scrollW - m.clientW / 2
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
    syncAuroraViewport(true);
  }, [measureScrollMetrics, refreshStageSvgRect, syncAuroraViewport]);

  const syncAuroraViewportRef = useRef(syncAuroraViewport);
  syncAuroraViewportRef.current = syncAuroraViewport;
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
        syncAuroraViewport(true);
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
      syncAuroraViewport(true);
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
      syncAuroraViewport(false);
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
  }, [centerCameraOnPlayer, measureScrollMetrics, refreshStageSvgRect, syncAuroraViewport]);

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
    (spot: AuroraHotspotDef) => {
      setEmoteBarOpen(false);
      const now = performance.now();

      if (spot.id === 'auroraStation') {
        soundEngine.playClick();
        setActivePanel('station_confirm');
        return;
      }

      if (spot.id === 'cocoaStall') {
        // 霜糖热可可木屋: sit on wooden snow-stool, sip warm cocoa + daily +10 蜜罐币!
        const reward = claimDailyActivityReward('aurora_cocoa' as DailyCozyActivityId, 10, 2);
        setCoins(reward.coinsTotal);

        startPlayerAction({
          kind: 'sip_tea',
          x: 216,
          y: 260,
          facing: 'left',
          startedAt: now,
          cupColor: '#7c2d12',
          label: '霜糖热可可木屋暖手中',
          secondaryLabel: '和霜糖聊聊',
          propId: 'cocoaStall',
        });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnFeedbackPill(216, 224,`热可可超暖胃！+${reward.coinsEarned} 蜜罐币`,'#fde047');
          koiRef.current?.burst(0.34, 0.72, '#fb7185', { count: 22, withPaw: true });
          showToast(
            `霜糖端来热腾腾的棉花糖可可！获得 +${reward.coinsEarned} 蜜罐币（今日补贴 ${reward.usedToday}/${reward.dailyLimit}）`
          );
        } else if (reward.remainingToday > 0) {
          soundEngine.playHurt();
          showToast(
            '本地存储空间不足，今日暖心热可可补贴 +10 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。'
          );
        } else {
          soundEngine.playHeal();
          vfxRef.current.spawnFeedbackPill(216, 224,'霜糖特调热可可，暖呼呼的～','#fed7aa');
          koiRef.current?.burst(0.34, 0.72, '#fed7aa', { count: 14 });
          showToast('霜糖：“再来一杯热可可暖暖手吧～（今日暖心蜜罐币补贴已领完）”');
        }
        recordAuroraExploreSpot('cocoaStall');
        return;
      }

      if (spot.id === 'iceBench') {
        // 冰湖畔极光长椅: sit facing the aurora & frozen lake + secondary 堆小雪人!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: 318,
          y: 310,
          facing: 'right',
          startedAt: now,
          label: '冰湖畔赏极光',
          secondaryLabel: '堆小雪人',
          propId: 'iceBench',
        });
        vfxRef.current.spawnFeedbackPill(318, 270,'静坐冰湖畔，仰望翡翠极光～','#67e8f9');
        recordAuroraExploreSpot('iceBench');
        return;
      }

      if (spot.id === 'frozenLake') {
        recordAuroraExploreSpot('frozenLake');
        // 星光冰湖 · 企鹅滑冰教练「圆滚滚」
        const storyHit = matchActiveMainStoryNpc('aurora', 'npc_penguin');
        if (storyHit && storyHit.gateSatisfied) {
          soundEngine.playPageTurn();
          openMainStoryNode(storyHit.node.id);
          return;
        }
        soundEngine.playClick();
        vfxRef.current.spawnSparkBurst(356, 246,'#2dd4bf', 14,'圆滚滚：哔——冰面状态超棒！');
        koiRef.current?.burst(0.55, 0.68, '#2dd4bf', { count: 18 });
        setNpcQuoteIdx(0);
        setActivePanel('npc_penguin');
        return;
      }

      if (spot.id === 'auroraBell') {
        // 雪松祈愿钟楼: starlight bell chime + aurora omen + once-per-day +8 蜜罐币 starlight dust gift!
        bellRingAtRef.current = now;
        const dailyClaim = claimDailyAuroraBellGift();
        startPlayerAction({
          kind: 'bell_ring',
          x: 454,
          y: 274,
          facing: 'right',
          startedAt: now,
          durationMs: 920,
          label: '敲响雪松祈愿铜钟',
          propId: 'auroraBell',
        });
        const blessing =
          AURORA_BELL_BLESSINGS[Math.floor(Math.random() * AURORA_BELL_BLESSINGS.length)];
        if (dailyClaim.status === 'claimed') {
          const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            dailyClaim.rollback();
            setCoins(credit.coins);
            soundEngine.playHurt();
            showToast('本地存储空间不足，今日极光星尘赠礼 +8 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
            recordAuroraExploreSpot('auroraBell');
            return;
          }
          soundEngine.playBellChime();
          soundEngine.playMagicSparkle();
          setCoins(credit.coins);
          vfxRef.current.spawnBellWave(454, 166, '铛——雪松祈愿钟声回荡极光山谷！');
          vfxRef.current.spawnSparkBurst(454, 152, '#e0f2fe', 16);
          vfxRef.current.spawnFeedbackPill(454, 144, '极光星尘赠礼 +8 蜜罐币！', '#fde047');
          koiRef.current?.burst(0.71, 0.45, '#fde047', { count: 26, withPaw: true });
          showToast(`✦ ${blessing}（今日极光星尘赠礼 +8 蜜罐币！）`);
        } else if (dailyClaim.status === 'failed') {
          soundEngine.playHurt();
          showToast('本地存储空间不足，无法记录今日极光星尘赠礼状态，请先清理浏览器存储后重试。');
        } else {
          soundEngine.playBellChime();
          vfxRef.current.spawnBellWave(454, 166, '铛——雪松祈愿钟声回荡极光山谷！');
          vfxRef.current.spawnSparkBurst(454, 152, '#e0f2fe', 16);
          koiRef.current?.burst(0.71, 0.45, '#fde047', { count: 22 });
          showToast(`✦ ${blessing}`);
        }
        recordAuroraExploreSpot('auroraBell');
        return;
      }

      if (spot.id === 'snowman') {
        // 围巾雪人: pet_cuddle + heart & snow sparkle burst!
        soundEngine.playHeal();
        startPlayerAction({
          kind: 'pet_cuddle',
          x: 254,
          y: 330,
          facing: 'right',
          startedAt: now,
          durationMs: 880,
          label: '轻拍红围巾小雪人',
          propId: 'snowman',
        });
        vfxRef.current.spawnHeartBurst(254, 302, 8,'红围巾随风扬起，雪人超开心！');
        vfxRef.current.spawnSparkBurst(254, 298, '#e0f2fe', 14);
        koiRef.current?.burst(0.4, 0.84, '#f472b6', { count: 18, withPaw: true });
        showToast('你轻轻拂去小雪人帽檐的新雪，它的红围巾欢快地飘了起来！');
        recordAuroraExploreSpot('snowman');
        return;
      }

      if (spot.id === 'snowstormManor') {
        // 暴风雪山庄古堡大门 / 雪松暖庄（已净化）
        soundEngine.playClick();
        const clearedNow = isSnowstormManorCleared();
        setManorCleared(clearedNow);
        vfxRef.current.spawnSparkBurst(
          568,
          224,
          clearedNow ? '#fde047' : '#c084fc',
          12,
          clearedNow ?'雪松暖庄的壁炉暖灯正迎接你…':'雪松古堡大门缓缓浮现…'
        );
        setActivePanel('manor_entrance');
        recordAuroraExploreSpot('snowstormManor');
        return;
      }

      if (spot.id === 'cloudObservatory') {
        // 云钟天文馆 · 星轨缆车站
        soundEngine.playClick();
        const clearedNow = isCloudObservatoryCleared();
        setObservatoryCleared(clearedNow);
        vfxRef.current.spawnSparkBurst(
          554,
          304,
          clearedNow ? '#fde047' : '#38bdf8',
          14,
          clearedNow ? '云钟天文馆星轨缆车正鸣响迎接你…' : '星轨缆车站的黄铜齿轮缓缓亮起…'
        );
        setActivePanel('observatory_entrance');
      }
    },
    [recordAuroraExploreSpot, showToast, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'cocoaStall') {
      soundEngine.playClick();
      setSelectedCocoa(AURORA_COCOA_MENU[0]);
      setActivePanel('cocoa_menu');
    } else if (act.propId === 'iceBench') {
      soundEngine.playSecretUnlock();
      vfxRef.current.spawnSparkBurst(336, 310,'#e0f2fe', 18,'堆出了一只迷你极光小雪人！');
      vfxRef.current.spawnHeartBurst(324, 300, 6);
      koiRef.current?.burst(0.52, 0.84, '#67e8f9', { count: 24, withPaw: true });
      showToast('你顺手在湖畔长椅边堆了一只圆滚滚的迷你小雪人，还给它戴上了松果帽！');
    }
  }, [showToast]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openRangerDialog = useCallback(() => {
    recordAuroraExploreSpot('polarRanger');
    const storyHit = matchActiveMainStoryNpc('aurora', 'npc_ranger');
    if (storyHit && storyHit.gateSatisfied) {
      soundEngine.playPageTurn();
      openMainStoryNode(storyHit.node.id);
      return;
    }
    soundEngine.playClick();
    setNpcQuoteIdx(0);
    vfxRef.current.spawnSparkBurst(492, 240,'#fde047', 10,'冰岩：雪夜路滑，提灯照亮！');
    setActivePanel('npc_ranger');
  }, [recordAuroraExploreSpot]);

  const openRangerDialogRef = useRef(openRangerDialog);
  openRangerDialogRef.current = openRangerDialog;

  const triggerRamianCameo = useCallback(() => {
    const result = triggerFriendCameo('aurora_ramian_snowbowl');
    cameoDiscoveredRef.current.aurora_ramian_snowbowl = true;
    setCoins(getTownHoneyCoins());
    vfxRef.current.spawnSparkBurst(
      AURORA_RAMIAN_SPOT.x,
      AURORA_RAMIAN_SPOT.y - 24,
      AURORA_RAMIAN_SPOT.accent,
      12
    );
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(
        AURORA_RAMIAN_SPOT.x / AURORA_W,
        (AURORA_RAMIAN_SPOT.y - 20) / AURORA_H,
        '#fde047',
        { count: 22, withPaw: true }
      );
    }
    setCameoResult(result);
  }, []);

  const triggerRamianCameoRef = useRef(triggerRamianCameo);
  triggerRamianCameoRef.current = triggerRamianCameo;

  const triggerStargazeTrioCameo = useCallback(() => {
    const secretConditionMet = skyModeRef.current === 'night' || manorClearedRef.current;
    const result = triggerFriendCameo('aurora_snow_stargaze_trio', { secretConditionMet });
    cameoDiscoveredRef.current.aurora_snow_stargaze_trio = true;
    setCoins(getTownHoneyCoins());
    vfxRef.current.spawnSparkBurst(
      AURORA_STARGAZE_TRIO_SPOT.x,
      AURORA_STARGAZE_TRIO_SPOT.y - 24,
      AURORA_STARGAZE_TRIO_SPOT.accent,
      14
    );
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(
        AURORA_STARGAZE_TRIO_SPOT.x / AURORA_W,
        (AURORA_STARGAZE_TRIO_SPOT.y - 20) / AURORA_H,
        '#fde047',
        { count: 22, withPaw: true }
      );
    }
    setCameoResult(result);
  }, []);

  const triggerStargazeTrioCameoRef = useRef(triggerStargazeTrioCameo);
  triggerStargazeTrioCameoRef.current = triggerStargazeTrioCameo;

  const triggerXiaoYuStarlightCameo = useCallback(() => {
    const xy = xiaoyuRef.current;
    const result = triggerFriendCameo('aurora_xiaoyu_starlight');
    cameoDiscoveredRef.current.aurora_xiaoyu_starlight = true;
    setCoins(getTownHoneyCoins());
    setActivePanel(null);
    vfxRef.current.spawnSparkBurst(xy.x, xy.y - 24, '#7dd3fc', 14);
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(xy.x / AURORA_W, (xy.y - 20) / AURORA_H, '#fde047', {
        count: 22,
        withPaw: true,
      });
    }
    setCameoResult(result);
  }, []);

  const interactWithXiaoYu = useCallback(() => {
    const xy = xiaoyuRef.current;
    if (!xy.active) return;
    const storyHit = matchActiveMainStoryNpc('aurora', 'npc_xiaoyu');
    if (storyHit && storyHit.gateSatisfied) {
      soundEngine.playPageTurn();
      openMainStoryNode(storyHit.node.id);
      return;
    }
    const av = avatarRef.current;
    xy.facing = av.x < xy.x ? 'left' : 'right';
    xy.moving = false;
    xy.pauseUntil = getMonotonicNowMs() + 8000;
    if (!isFriendCameoDiscovered('aurora_xiaoyu_starlight')) {
      triggerXiaoYuStarlightCameo();
      return;
    }
    soundEngine.playHeal();
    vfxRef.current.spawnHeartBurst(xy.x, xy.y - 18, 7);
    koiRef.current?.burst(xy.x / AURORA_W, xy.y / AURORA_H, '#7dd3fc', { count: 14, withPaw: true });
    setNpcQuoteIdx(0);
    setActivePanel('npc_xiaoyu');
  }, [triggerXiaoYuStarlightCameo]);

  const interactWithXiaoYuRef = useRef(interactWithXiaoYu);
  interactWithXiaoYuRef.current = interactWithXiaoYu;

  const hasExternalModalOpen = () => hasVisibleDialog();

  const isSceneClickBlocked = () =>
    activePanel !== null ||
    Boolean(cameoResult) ||
    emoteBarOpen ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    hasExternalModalOpen() ||
    getActiveStoryCutscene().active;

  const handleHotspotClick = (spot: AuroraHotspotDef, immediate = false) => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const aliasId =
      spot.id === 'cocoaStall'
        ? 'cocoa'
        : spot.id === 'frozenLake'
          ? 'npc_penguin'
          : spot.id.toLowerCase().includes('manor')
            ? 'manor'
            : spot.id;
    const storyHit = matchActiveMainStoryNpc('aurora', aliasId);
    if (storyHit && storyHit.gateSatisfied) {
      recordAuroraExploreSpot(spot.id);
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
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, AURORA_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    soundEngine.playClick();
  };

  const handleRangerClick = () => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    const tx = 482;
    const ty = 278;
    if (Math.hypot(av.x - tx, av.y - ty) < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      openRangerDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, tx, ty, AURORA_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: tx, y: ty }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'ranger';
    soundEngine.playClick();
  };

  const handleRamianClick = () => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    if (Math.hypot(av.x - AURORA_RAMIAN_SPOT.x, av.y - AURORA_RAMIAN_SPOT.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      triggerRamianCameo();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(
      av.x,
      av.y,
      AURORA_RAMIAN_SPOT.walkX,
      AURORA_RAMIAN_SPOT.walkY,
      AURORA_COLLISION,
      8
    );
    pathQueueRef.current =
      path.length > 0 ? path : [{ x: AURORA_RAMIAN_SPOT.walkX, y: AURORA_RAMIAN_SPOT.walkY }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'ramian';
    soundEngine.playClick();
  };

  const handleStargazeTrioClick = () => {
    blurFocusedButtonElement();
    if (isSceneClickBlocked()) return;
    const av = avatarRef.current;
    if (Math.hypot(av.x - AURORA_STARGAZE_TRIO_SPOT.x, av.y - AURORA_STARGAZE_TRIO_SPOT.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      triggerStargazeTrioCameo();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(
      av.x,
      av.y,
      AURORA_STARGAZE_TRIO_SPOT.walkX,
      AURORA_STARGAZE_TRIO_SPOT.walkY,
      AURORA_COLLISION,
      8
    );
    pathQueueRef.current =
      path.length > 0
        ? path
        : [{ x: AURORA_STARGAZE_TRIO_SPOT.walkX, y: AURORA_STARGAZE_TRIO_SPOT.walkY }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'stargaze_trio';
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

    if (tryInteractZoneStoryOrLore('aurora', av.x, av.y, 2.0)) {
      lastInteractAtRef.current = now;
      return true;
    }

    const ramianVisible =
      AURORA_RAMIAN_SPOT.keepWhenSameSpecies ||
      characterRef.current.species !== AURORA_RAMIAN_SPOT.species;
    const ramianDist = ramianVisible
      ? Math.hypot(av.x - AURORA_RAMIAN_SPOT.x, av.y - AURORA_RAMIAN_SPOT.y)
      : Infinity;
    const stargazeDist = Math.hypot(
      av.x - AURORA_STARGAZE_TRIO_SPOT.x,
      av.y - AURORA_STARGAZE_TRIO_SPOT.y
    );
    const xy = xiaoyuRef.current;
    const xiaoyuDist = xy.active ? Math.hypot(av.x - xy.x, av.y - xy.y) : Infinity;

    let closest: AuroraHotspotDef | null = null;
    let best = 66;
    for (const sp of AURORA_HOTSPOTS) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
      }
    }
    const rangerDist = Math.hypot(av.x - 482, av.y - 278);

    if (
      stargazeDist < best &&
      stargazeDist <= ramianDist &&
      stargazeDist <= rangerDist &&
      stargazeDist <= xiaoyuDist
    ) {
      lastInteractAtRef.current = now;
      triggerStargazeTrioCameoRef.current();
      return true;
    }
    if (ramianDist < best && ramianDist <= rangerDist && ramianDist <= xiaoyuDist) {
      lastInteractAtRef.current = now;
      triggerRamianCameoRef.current();
      return true;
    }
    if (xiaoyuDist < best && xiaoyuDist <= rangerDist) {
      lastInteractAtRef.current = now;
      interactWithXiaoYuRef.current();
      return true;
    }
    if (rangerDist < best) {
      lastInteractAtRef.current = now;
      openRangerDialogRef.current();
      return true;
    }
    if (closest) {
      lastInteractAtRef.current = now;
      const aliasId =
        closest.id === 'cocoaStall'
          ? 'cocoa'
          : closest.id === 'frozenLake'
            ? 'npc_penguin'
            : closest.id.toLowerCase().includes('manor')
              ? 'manor'
              : closest.id;
      const storyHit = matchActiveMainStoryNpc('aurora', aliasId);
      if (storyHit && storyHit.gateSatisfied) {
        recordAuroraExploreSpot(closest.id);
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return true;
      }
      activateHotspotRef.current(closest);
      return true;
    }
    return false;
  }, [recordAuroraExploreSpot]);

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
      avatarRef.current.moving = false;
    }
  }, [activePanel, cameoResult, emoteBarOpen, clearGamepadDirs]);

  // Keyboard movement + unified E/Enter/Space interact + external-modal-isolated Escape stand-up/close
  useEffect(() => {
    const hasOtherExternalDialog = () =>
      hasVisibleDialog('[data-aurora-inline-dialog="true"], [data-cameo-dialog="true"]');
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
        '[data-aurora-inline-dialog="true"] .px-modal[data-px-fullscreen="true"]'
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
          '[data-aurora-inline-dialog="true"], [data-aurora-inline-dialog="true"] *, [data-cameo-dialog="true"], [data-cameo-dialog="true"] *',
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

  // Main 60fps Aurora Pine Town canvas loop (1280x720 native HiDPI pixel art)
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
          '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-aurora-inline-dialog="true"]',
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

      // Expire timed physical actions (bell_ring, pet_cuddle) with safe-exit verification!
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
        av.moving = false;
        if (activeCutscene.zone === 'aurora' && Math.abs(activeCutscene.triggerX - av.x) > 3) {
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
            AURORA_COLLISION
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
              } else if (pendingNpcRef.current === 'ranger') {
                pendingNpcRef.current = null;
                openRangerDialogRef.current();
              } else if (pendingNpcRef.current === 'ramian') {
                pendingNpcRef.current = null;
                triggerRamianCameoRef.current();
              } else if (pendingNpcRef.current === 'stargaze_trio') {
                pendingNpcRef.current = null;
                triggerStargazeTrioCameoRef.current();
              }
            }
          } else {
            const speed = Math.min(dist, 134 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              AURORA_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, AURORA_COLLISION, 8)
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
                  } else if (pendingNpcRef.current === 'ranger') {
                    pendingNpcRef.current = null;
                    if (Math.hypot(av.x - 482, av.y - 278) < 95) {
                      openRangerDialogRef.current();
                    }
                  } else if (pendingNpcRef.current === 'ramian') {
                    pendingNpcRef.current = null;
                    if (Math.hypot(av.x - AURORA_RAMIAN_SPOT.x, av.y - AURORA_RAMIAN_SPOT.y) < 95) {
                      triggerRamianCameoRef.current();
                    }
                  } else if (pendingNpcRef.current === 'stargaze_trio') {
                    pendingNpcRef.current = null;
                    if (
                      Math.hypot(
                        av.x - AURORA_STARGAZE_TRIO_SPOT.x,
                        av.y - AURORA_STARGAZE_TRIO_SPOT.y
                      ) < 95
                    ) {
                      triggerStargazeTrioCameoRef.current();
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
            syncAuroraViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / AURORA_W) * m.scrollW - m.clientW / 2)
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
            syncAuroraViewportRef.current(false);
          }
        }
        soundEngine.playFootstep('snow');
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // Collision-aware companion pet snowy follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 84 },
        AURORA_COLLISION,
        petFollowMem,
        {
          offsetX: 26,
          offsetY: 4,
          maxSpeed: 96,
          dtSec: dt,
          nowMs: now,
          idleState: petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle',
          usePathfinding: true,
          gridStep: 10,
        }
      );

      // Organic 2D strolling AI for living traveler 萧羽 when visiting Aurora Snow Town!
      const xy = xiaoyuRef.current;
      if (xy.active) {
        const auroraStorySpot = !activeCutscene.active ? auroraStorySpotRef.current : null;
        const xiaoyuIsQuestTarget = Boolean(
          activeCutscene.active &&
            activeCutscene.zone === 'aurora' &&
            activeCutscene.targetNpcIds.some((id) => id === 'npc_xiaoyu' || id === 'xiaoyu'),
        );
        const xiaoyuPinnedPreTrigger = Boolean(
          !activeCutscene.active &&
            auroraStorySpot &&
            (auroraStorySpot.node.targetNpcIds[0] === 'npc_xiaoyu' ||
              auroraStorySpot.node.targetNpcIds[0] === 'xiaoyu'),
        );

        if (activeCutscene.active) {
          xy.moving = false;
          if (xiaoyuIsQuestTarget) {
            const safeStage = isPositionWalkable(
              activeCutscene.triggerX,
              activeCutscene.triggerY,
              AURORA_COLLISION,
            )
              ? { x: activeCutscene.triggerX, y: activeCutscene.triggerY }
              : findNearestWalkable(
                  activeCutscene.triggerX,
                  activeCutscene.triggerY,
                  AURORA_COLLISION,
                  64,
                );
            if (safeStage) {
              xy.x = safeStage.x;
              xy.y = safeStage.y;
            }
            if (Math.abs(av.x - xy.x) > 3) {
              xy.facing = av.x < xy.x ? 'left' : 'right';
            }
          }
          xy.targetX = xy.x;
          xy.targetY = xy.y;
        } else if (overlayLocked) {
          xy.moving = false;
        } else if (xiaoyuPinnedPreTrigger && auroraStorySpot) {
          const safePin = isPositionWalkable(auroraStorySpot.x, auroraStorySpot.y, AURORA_COLLISION)
            ? { x: auroraStorySpot.x, y: auroraStorySpot.y }
            : findNearestWalkable(auroraStorySpot.x, auroraStorySpot.y, AURORA_COLLISION, 64);
          if (safePin) {
            xy.x = safePin.x;
            xy.y = safePin.y;
          }
          xy.targetX = xy.x;
          xy.targetY = xy.y;
          xy.moving = false;
          if (Math.hypot(av.x - xy.x, av.y - xy.y) <= 150 && Math.abs(av.x - xy.x) > 4) {
            xy.facing = av.x < xy.x ? 'left' : 'right';
          }
        } else {
          const nowMs = getMonotonicNowMs();
          if (!isPositionWalkable(xy.x, xy.y, AURORA_COLLISION)) {
            const safeXy = findNearestWalkable(xy.x, xy.y, AURORA_COLLISION, 72);
            if (safeXy) {
              xy.x = safeXy.x;
              xy.y = safeXy.y;
            }
          }
          if (nowMs < xy.pauseUntil) {
            xy.moving = false;
          } else {
            const xdx = xy.targetX - xy.x;
            const xdy = xy.targetY - xy.y;
            const xdist = Math.hypot(xdx, xdy);
            if (xdist <= 3.5) {
              xy.moving = false;
              xy.pauseUntil = nowMs + 1900 + Math.random() * 2600;
              for (let tries = 0; tries < 12; tries++) {
                // Keep XiaoYu strolling in open lakeside/east snow well clear of snowman (x=254) & stone wall
                const rx = 348 + Math.random() * 144;
                const ry = 286 + Math.random() * 44;
                if (
                  isPositionWalkable(rx, ry, AURORA_COLLISION) &&
                  Math.hypot(rx - 254, ry - 314) >= 42 &&
                  Math.hypot(rx - AURORA_RAMIAN_SPOT.x, ry - AURORA_RAMIAN_SPOT.y) >= 34 &&
                  Math.hypot(
                    rx - AURORA_STARGAZE_TRIO_SPOT.x,
                    ry - AURORA_STARGAZE_TRIO_SPOT.y
                  ) >= 34 &&
                  Math.hypot(rx - xy.x, ry - xy.y) >= 32
                ) {
                  xy.targetX = rx;
                  xy.targetY = ry;
                  break;
                }
              }
            } else {
              const step = 0.78 * dt * 60;
              const xres = moveWithCollision(xy.x, xy.y, (xdx / xdist) * step, (xdy / xdist) * step, AURORA_COLLISION);
              xy.x = xres.x;
              xy.y = xres.y;
              if (Math.abs(xdx) > 0.35) xy.facing = xdx < 0 ? 'left' : 'right';
              xy.moving = xres.moved;
              if (!xres.moved) {
                xy.targetX = xy.x;
                xy.targetY = xy.y;
                xy.pauseUntil = nowMs + 1200;
              }
            }
          }
        }
      }

      // Periodic proximity check for tag highlight
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of AURORA_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        const rangerDist = Math.hypot(av.x - 482, av.y - 278);
        if (rangerDist < best) {
          best = rangerDist;
          near = 'polarRanger';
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

          const bellRingElapsedSec =
            bellRingAtRef.current !== null ? (now - bellRingAtRef.current) / 1000 : null;

          // 1. Backdrop sky, aurora, peaks, frozen lake + stepped ice shimmer, buildings & street lamps
          const reducedMotion = isPixelcoreReducedMotion();
          const tSec = now / 1000;
          const fxSec = reducedMotion ? 0 : tSec;
          renderAuroraTownScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            bellRingElapsedSec,
            manorCleared: manorClearedRef.current,
            reducedMotion,
            skipLighting: true,
          });

          // 2. Y-sorted foreground props, exclusive outdoor NPCs, companion pet & interactive player!
          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const postActorOverlays: Array<() => void> = [];
          const drawables: Array<{ y: number; draw: () => void }> = [
            // Exclusive NPC #3: 企鹅滑冰教练「圆滚滚」 gliding on Starlight Frozen Lake
            {
              y: 252,
              draw: () => {
                drawNPC_PenguinCoach(ctx, 356, 250, fxSec);
              },
            },
            // Exclusive NPC #2: 北极熊守望「冰岩」 guarding Alpine Bell Tower with warm brass lantern
            {
              y: 264,
              draw: () => {
                drawNPC_PolarRanger(ctx, 488, 264, fxSec, skyModeRef.current);
              },
            },
            // Cocoa timber stall wooden snow-stool
            {
              y: 260,
              draw: () =>
                drawAuroraCocoaStool(
                  ctx,
                  hoveredIdRef.current === 'cocoaStall' || activeAction?.propId === 'cocoaStall'
                ),
            },
            // Starlight Lakeside Wooden Bench
            {
              y: 310,
              draw: () =>
                drawAuroraLakesideBench(
                  ctx,
                  hoveredIdRef.current === 'iceBench' || activeAction?.propId === 'iceBench'
                ),
            },
            // Cute fluttering red-scarf Snowman
            {
              y: 314,
              draw: () =>
                drawAuroraSnowman(
                  ctx,
                  fxSec,
                  hoveredIdRef.current === 'snowman' || activeAction?.propId === 'snowman'
                ),
            },
            // East Starlight Ridge: Cloud Observatory Starlight Cable-Car Station
            {
              y: 334,
              draw: () =>
                drawAuroraCloudCableStation(
                  ctx,
                  554,
                  334,
                  fxSec,
                  skyModeRef.current,
                  hoveredIdRef.current === 'cloudObservatory',
                  observatoryClearedRef.current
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
                    Math.ceil((m.scrollL / m.scrollW) * AURORA_W) + 4
                  ),
                  maxX: Math.min(
                    AURORA_W - 4,
                    Math.floor(((m.scrollL + m.clientW) / m.scrollW) * AURORA_W) - 4
                  ),
                }
              : { minX: 4, maxX: AURORA_W - 4 };

          if (
            AURORA_RAMIAN_SPOT.keepWhenSameSpecies ||
            characterRef.current.species !== AURORA_RAMIAN_SPOT.species
          ) {
            drawables.push({
              y: AURORA_RAMIAN_SPOT.y - 0.5,
              draw: () =>
                drawAuroraSnowRamenStand(ctx, AURORA_RAMIAN_SPOT.x + 18, AURORA_RAMIAN_SPOT.y, now),
            });
            drawables.push({
              y: AURORA_RAMIAN_SPOT.y,
              draw: () => {
                const dist = Math.hypot(av.x - AURORA_RAMIAN_SPOT.x, av.y - AURORA_RAMIAN_SPOT.y);
                const facing: 'left' | 'right' =
                  dist < 72
                    ? av.x < AURORA_RAMIAN_SPOT.x
                      ? 'left'
                      : 'right'
                    : AURORA_RAMIAN_SPOT.facing;
                const isHover = hoveredIdRef.current === 'cameo_aurora_ramian_snowbowl';
                const isNear = dist < 66;
                const ramianSpriteId =
                  characterRef.current.species === AURORA_RAMIAN_SPOT.species
                    ? AURORA_RAMIAN_SPOT.altSpriteId
                    : AURORA_RAMIAN_SPOT.spriteId;
                const ramianDisplayName = resolveAuroraCameoName(
                  AURORA_RAMIAN_SPOT,
                  characterRef.current.species
                );
                drawNb3Sprite(
                  ctx,
                  ramianSpriteId,
                  AURORA_RAMIAN_SPOT.x,
                  AURORA_RAMIAN_SPOT.y,
                  {
                    facing,
                    moving: false,
                    timeMs: now,
                    scale: 1,
                    entityKey: 'aurora_ramian_cameo',
                    shadowHalfW: 11,
                    isHovered: isHover,
                  }
                );
                if (!activeAction) {
                  const isUndiscovered = !cameoDiscoveredRef.current.aurora_ramian_snowbowl;
                  const highlighted = isHover || isNear;
                  postActorOverlays.push(() =>
                    drawAuroraCameoNamePill(
                      ctx,
                      AURORA_RAMIAN_SPOT.x,
                      AURORA_RAMIAN_SPOT.y,
                      ramianDisplayName,
                      AURORA_RAMIAN_SPOT.accent,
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

          if (xy.active) {
            drawables.push({
              y: xy.y,
              draw: () => {
                const dist = Math.hypot(av.x - xy.x, av.y - xy.y);
                const isNear = dist < 66;
                const isHover = hoveredIdRef.current === 'cameo_aurora_xiaoyu';
                const xiaoyuSpriteId =
                  characterRef.current.species === AURORA_XIAOYU_CAMEO_SPOT.species
                    ? AURORA_XIAOYU_CAMEO_SPOT.altSpriteId
                    : AURORA_XIAOYU_CAMEO_SPOT.spriteId;
                const xiaoyuDisplayName = resolveAuroraCameoName(
                  AURORA_XIAOYU_CAMEO_SPOT,
                  characterRef.current.species
                );
                drawNb3Sprite(ctx, xiaoyuSpriteId, xy.x, xy.y, {
                  facing: xy.facing,
                  moving: xy.moving,
                  timeMs: now,
                  scale: 1,
                  entityKey: 'aurora_xiaoyu',
                  shadowHalfW: 11,
                  isHovered: isHover,
                });
                if (!activeAction) {
                  const isUndiscovered = !cameoDiscoveredRef.current.aurora_xiaoyu_starlight;
                  const highlighted = isHover || isNear;
                  postActorOverlays.push(() =>
                    drawAuroraCameoNamePill(
                      ctx,
                      xy.x,
                      xy.y,
                      xiaoyuDisplayName,
                      AURORA_XIAOYU_CAMEO_SPOT.accent,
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

          drawables.push({
            y: AURORA_STARGAZE_TRIO_SPOT.y,
            draw: () => {
              const dist = Math.hypot(
                av.x - AURORA_STARGAZE_TRIO_SPOT.x,
                av.y - AURORA_STARGAZE_TRIO_SPOT.y
              );
              const facing: 'left' | 'right' =
                dist < 72
                  ? av.x < AURORA_STARGAZE_TRIO_SPOT.x
                    ? 'left'
                    : 'right'
                  : AURORA_STARGAZE_TRIO_SPOT.facing;
              const isHover = hoveredIdRef.current === 'cameo_aurora_snow_stargaze_trio';
              const isNear = dist < 66;
              const spriteId =
                characterRef.current.species === AURORA_STARGAZE_TRIO_SPOT.species
                  ? AURORA_STARGAZE_TRIO_SPOT.altSpriteId
                  : AURORA_STARGAZE_TRIO_SPOT.spriteId;
              const stargazeDisplayName = resolveAuroraCameoName(
                AURORA_STARGAZE_TRIO_SPOT,
                characterRef.current.species
              );
              drawNb3Sprite(
                ctx,
                spriteId,
                AURORA_STARGAZE_TRIO_SPOT.x,
                AURORA_STARGAZE_TRIO_SPOT.y,
                {
                  facing,
                  moving: false,
                  timeMs: now,
                  scale: 1,
                  entityKey: 'aurora_stargaze_trio_cameo',
                  shadowHalfW: 11,
                  isHovered: isHover,
                }
              );
              if (!activeAction) {
                const isUndiscovered = !cameoDiscoveredRef.current.aurora_snow_stargaze_trio;
                const highlighted = isHover || isNear;
                postActorOverlays.push(() =>
                  drawAuroraCameoNamePill(
                    ctx,
                    AURORA_STARGAZE_TRIO_SPOT.x,
                    AURORA_STARGAZE_TRIO_SPOT.y,
                    stargazeDisplayName,
                    AURORA_STARGAZE_TRIO_SPOT.accent,
                    isUndiscovered,
                    now,
                    highlighted,
                    cameoVisBounds
                  )
                );
              }
            },
          });

          if (activeCutscene.active) {
            const auroraExisting = [
              { id: 'npc_penguin', x: 356, y: 250 },
              { id: 'npc_ranger', x: 488, y: 264 },
              { id: 'cocoa_bar', x: 148, y: 272 },
              {
                id: characterRef.current.species === AURORA_STARGAZE_TRIO_SPOT.species ? 'dongdong' : 'lingxun',
                x: AURORA_STARGAZE_TRIO_SPOT.x,
                y: AURORA_STARGAZE_TRIO_SPOT.y,
              },
              ...(AURORA_RAMIAN_SPOT.keepWhenSameSpecies ||
              characterRef.current.species !== AURORA_RAMIAN_SPOT.species
                ? [
                    {
                      id:
                        characterRef.current.species === AURORA_RAMIAN_SPOT.species
                          ? AURORA_RAMIAN_SPOT.altSpecies
                          : AURORA_RAMIAN_SPOT.species,
                      x: AURORA_RAMIAN_SPOT.x,
                      y: AURORA_RAMIAN_SPOT.y,
                    },
                  ]
                : []),
              ...(xy.active
                ? [
                    {
                      id:
                        characterRef.current.species === AURORA_XIAOYU_CAMEO_SPOT.species
                          ? AURORA_XIAOYU_CAMEO_SPOT.altSpecies
                          : 'npc_xiaoyu',
                      x: xy.x,
                      y: xy.y,
                    },
                  ]
                : []),
            ];
            for (const extra of buildCutsceneStageEntities({
              colMap: AURORA_COLLISION,
              playerX: av.x,
              playerY: av.y,
              playerSpecies: characterRef.current.species,
              existingActors: auroraExisting,
              timeMs: now,
              currentZone: 'aurora',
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

          // 3. Foreground corner trees (always drawn!) + falling snowflakes & glittering frost dust
          renderAuroraForegroundParticles(
            ctx,
            now,
            skyModeRef.current,
            !reducedMotion && weatherParticlesEnabledRef.current
          );

          // 4. Scene lighting pass AFTER actors & foreground trees so characters are lit at sunset/night
          renderAuroraLightingPass(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            manorCleared: manorClearedRef.current,
            reducedMotion,
          });

          // 5. Post-actor overlays (pet speech bubbles, cameo nameplates) + Story/Lore beacons + VFX
          for (const drawOverlay of postActorOverlays) {
            drawOverlay();
          }
              if (!shot) {
                drawZoneStoryAndLoreOverlays(ctx, 'aurora', tSec, hoverPtRef.current);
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
    const x = ((e.clientX - rect.left) / rect.width) * AURORA_W;
    const y = ((e.clientY - rect.top) / rect.height) * AURORA_H;

    if (tryInteractZoneStoryOrLore('aurora', x, y)) return;

    // Living traveler 萧羽 click check!
    const xy = xiaoyuRef.current;
    if (xy.active && Math.hypot(x - xy.x, y - (xy.y - 22)) < 28) {
      interactWithXiaoYu();
      return;
    }

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_AURORA_LINES[Math.floor(Math.random() * PET_AURORA_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6,'贴贴取暖～');
      koiRef.current?.burst(x / AURORA_W, y / AURORA_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const tx = Math.max(20, Math.min(AURORA_W - 20, x));
    const ty = Math.max(258, Math.min(AURORA_H - 12, y));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, AURORA_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '极光暮' : '极光夜';
  const exploreCount = exploreState.visited.length;
  const exploreTotal = AURORA_EXPLORE_SPOTS.length;
  const exploreComplete = exploreCount >= exploreTotal;
  const exploreRemainingLabels = AURORA_EXPLORE_SPOTS.filter(
    (s) => !exploreState.visited.includes(s.id)
  )
    .map((s) => s.label)
    .join('、');

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : AURORA_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: AuroraNpcProfile | null =
    activePanel === 'npc_penguin'
      ? AURORA_NPCS.penguin_coach
      : activePanel === 'npc_ranger'
        ? AURORA_NPCS.polar_ranger
        : activePanel === 'npc_xiaoyu'
          ? AURORA_NPCS.xiaoyu
          : null;

  return (
    <div
      data-px-theme="aurora"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#071124]"
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-cyan-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.75)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="vivid_outdoor"
            width={AURORA_W * 2}
            height={AURORA_H * 2}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            ref={stageSvgRef}
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className={`game-no-select absolute inset-0 h-full w-full ${hoveredId === 'cameo_aurora_xiaoyu' ? 'cursor-pointer' : ''}`}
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
              const mx = ((e.clientX - rect.left) / rect.width) * AURORA_W;
              const my = ((e.clientY - rect.top) / rect.height) * AURORA_H;
              hoverPtRef.current = { x: mx, y: my };
              const xy = xiaoyuRef.current;
              if (xy.active) {
                const hit = Math.hypot(mx - xy.x, my - (xy.y - 22)) < 28;
                if (hit && hoveredIdRef.current !== 'cameo_aurora_xiaoyu') {
                  setHoveredId('cameo_aurora_xiaoyu');
                } else if (!hit && hoveredIdRef.current === 'cameo_aurora_xiaoyu') {
                  setHoveredId(null);
                }
              }
            }}
            onClickCapture={(e) => {
              const targetEl = e.target as Element | null;
              if (targetEl?.closest?.('[data-aurora-tag="true"]')) return;
              if (isSceneClickBlocked()) return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const mx = ((e.clientX - rect.left) / rect.width) * AURORA_W;
              const my = ((e.clientY - rect.top) / rect.height) * AURORA_H;
              if (tryInteractZoneStoryOrLore('aurora', mx, my)) {
                blurFocusedButtonElement();
                e.stopPropagation();
                e.preventDefault();
                return;
              }
              const xy = xiaoyuRef.current;
              if (xy.active && Math.hypot(mx - xy.x, my - (xy.y - 22)) <= 28) {
                blurFocusedButtonElement();
                e.stopPropagation();
                e.preventDefault();
                interactWithXiaoYu();
              }
            }}
            onMouseLeave={() => {
              hoverPtRef.current = null;
              setHoveredId((prev) => (prev === 'cameo_aurora_xiaoyu' ? null : prev));
            }}
          >
            {/* Click the Aurora Sky to cycle Day / Sunset / Night */}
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

            {/* Walkable snow ground & pet pat click target */}
            <rect
              x="0"
              y="248"
              width="640"
              height="112"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* Interactive Aurora Pine Town Hotspots */}
            {AURORA_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'snowstormManor' && manorCleared
                  ? '雪松暖庄（已净化）'
                  : sp.id === 'cloudObservatory'
                    ? observatoryCleared
                      ? '云钟天文馆（已重鸣）'
                      : '云钟天文馆 · 缆车站'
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

            {/* Dedicated Polar Bear Ranger 「冰岩」 direct chat hitbox */}
            <rect
              x="474"
              y="224"
              width="32"
              height="44"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('polarRanger')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'polarRanger' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                handleRangerClick();
              }}
            >
              <title>巡林熊 · 冰岩（按 E / 点击对话）</title>
            </rect>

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
              const useDetail = isHover || (isFocused && !showAllTags);
              const isPurifiedManor = sp.id === 'snowstormManor' && manorCleared;
              const isObservatory = sp.id === 'cloudObservatory';
              const tagLabel = isPurifiedManor
                ? '雪松暖庄（已净化）'
                : isObservatory
                  ? observatoryCleared
                    ? '云钟天文馆（已重鸣）'
                    : '云钟天文馆 · 缆车站'
                  : sp.label;
              const tagShort = isPurifiedManor
                ? '雪松暖庄（已净化）'
                : isObservatory
                  ? observatoryCleared
                    ? '云钟天文馆（已重鸣）'
                    : '云钟天文馆 · 缆车站'
                  : sp.shortLabel;
              const tagSub = isPurifiedManor
                ? '重温《雪松古堡密室录》'
                : isObservatory
                  ? observatoryCleared
                    ? '重温《停摆的云钟天文馆》'
                    : '搭乘星轨缆车直上云端'
                  : sanitizeAuroraTagText(sp.subLabel);
              const tagAccent = isPurifiedManor
                ? '#fbbf24'
                : isObservatory
                  ? observatoryCleared
                    ? '#fde047'
                    : '#38bdf8'
                  : sp.accent;

              const titleText = useDetail ? tagLabel : tagShort;
              const hintText = isNear ? '按 E / 点击互动' : tagSub;

              const titleFs = useDetail ? 6.2 : 5.4;
              const hintFs = 4.6;
              const maxCompactW = isPurifiedManor ? 82 : isObservatory ? 86 : 60;
              const boxW = Math.min(
                useDetail ? 114 : maxCompactW,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : AURORA_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
              const ty = Math.max(6, Math.min(AURORA_H - boxH - 6, sp.tagY));
              const tagStroke = isFocused
                ? tagAccent
                : isPurifiedManor
                  ? '#fbbf24'
                  : isObservatory
                    ? observatoryCleared
                      ? '#fbbf24'
                      : '#38bdf8'
                    : '#34d399';

              return (
                <g
                  key={`tag-${sp.id}`}
                  data-aurora-tag="true"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(sp.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleHotspotClick(sp, true);
                  }}
                >
                  <title>{tagLabel}</title>
                  <rect
                    x={cx - boxW / 2 + 1.1}
                    y={ty + 1.2}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#061020"
                    opacity="0.65"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill={
                      isPurifiedManor
                        ? '#33200c'
                        : isObservatory
                          ? observatoryCleared
                            ? '#1e2433'
                            : '#0a2238'
                          : '#0b1d36'
                    }
                    fillOpacity={isFocused ? '0.98' : '0.92'}
                    stroke={tagStroke}
                    strokeWidth={isFocused ? '1.15' : '0.85'}
                  />
                  <rect
                    x={cx - boxW / 2 + 0.8}
                    y={ty + 0.7}
                    width={Math.max(2, boxW - 1.6)}
                    height={0.65}
                    fill="#ffffff"
                    opacity="0.28"
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={tagStroke}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={
                      isPurifiedManor
                        ? '#fef3c7'
                        : isObservatory
                          ? observatoryCleared
                            ? '#fef9c3'
                            : '#e0f2fe'
                          : '#ecfeff'
                    }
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
                      fill={
                        isNear
                          ? '#6ee7b7'
                          : isPurifiedManor || (isObservatory && observatoryCleared)
                            ? '#fde68a'
                            : isObservatory
                              ? '#7dd3fc'
                              : '#cbd5e1'
                      }
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Polar Bear Ranger 「冰岩」 floating tag on hover or proximity */}
            {!playerAction &&
              (hoveredId === 'polarRanger' || nearbyId === 'polarRanger') &&
              (!visWorldX.clipped || (490 >= visWorldX.min + 4 && 490 <= visWorldX.max - 4)) &&
              (() => {
                const boxW = 76;
                const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                const cxMax = visWorldX.clipped
                  ? visWorldX.max - boxW / 2 - 6
                  : AURORA_W - boxW / 2 - 5;
                const cx =
                  cxMin <= cxMax
                    ? Math.max(cxMin, Math.min(cxMax, 490))
                    : (visWorldX.min + visWorldX.max) / 2;
                return (
                  <g
                    data-aurora-tag="true"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId('polarRanger')}
                    onMouseLeave={() => setHoveredId((prev) => (prev === 'polarRanger' ? null : prev))}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRangerClick();
                    }}
                  >
                    <title>巡林熊 · 冰岩</title>
                    <rect x={cx - boxW / 2 + 1.1} y={204 + 1.2} width={boxW} height={17.5} rx="0" fill="#061020" opacity="0.65" />
                    <rect
                      x={cx - boxW / 2}
                      y={204}
                      width={boxW}
                      height={17.5}
                      rx="0"
                      fill="#0b1d36"
                      fillOpacity="0.98"
                      stroke="#fde047"
                      strokeWidth="1.1"
                    />
                    <polygon points={`${cx - 2.3},221.5 ${cx + 2.3},221.5 ${cx},224.2`} fill="#fde047" />
                    <text
                      x={cx}
                      y={211.6}
                      textAnchor="middle"
                      fontSize={6.0}
                      fontWeight="800"
                      fill="#fef3c7"
                      style={{ userSelect: 'none' }}
                    >
                      巡林熊 · 冰岩
                    </text>
                    <text
                      x={cx}
                      y={218.3}
                      textAnchor="middle"
                      fontSize={4.6}
                      fontWeight="700"
                      fill="#6ee7b7"
                      style={{ userSelect: 'none' }}
                    >
                      按 E / 点击对话
                    </text>
                  </g>
                );
              })()}

            {/* Cross-Scene Friend Cameo Hitbox: 拉面 (1:1 aligned with canvas NB3 sprite) */}
            {(AURORA_RAMIAN_SPOT.keepWhenSameSpecies ||
              character.species !== AURORA_RAMIAN_SPOT.species) && (
              <rect
                x={AURORA_RAMIAN_SPOT.x - 17}
                y={AURORA_RAMIAN_SPOT.y - 48}
                width={34}
                height={50}
                rx="4"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId('cameo_aurora_ramian_snowbowl')}
                onMouseLeave={() =>
                  setHoveredId((prev) => (prev === 'cameo_aurora_ramian_snowbowl' ? null : prev))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  handleRamianClick();
                }}
              >
                <title>{resolveAuroraCameoName(AURORA_RAMIAN_SPOT, character.species)}</title>
              </rect>
            )}

            {/* Cross-Scene Friend Cameo Hitbox: 雪松钟楼守星夜话 Trio */}
            <rect
              x={AURORA_STARGAZE_TRIO_SPOT.x - 17}
              y={AURORA_STARGAZE_TRIO_SPOT.y - 48}
              width={34}
              height={50}
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('cameo_aurora_snow_stargaze_trio')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'cameo_aurora_snow_stargaze_trio' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleStargazeTrioClick();
              }}
            >
              <title>
                {character.species === AURORA_STARGAZE_TRIO_SPOT.species
                  ? resolveAuroraCameoName(AURORA_STARGAZE_TRIO_SPOT, character.species)
                  : '雪松钟楼守星夜话'}
              </title>
            </rect>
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
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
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
              <PixelUiIcon name="winter" size={13} />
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
            data-px-theme="aurora"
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
              <PixelUiIcon name="winter" size={13} />
              <span className="min-w-0 truncate">雪松镇</span>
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
                ? '极光雪松镇全部风物已探索圆满！'
                : `雪松镇探索进度 ${exploreCount}/${exploreTotal}（全部探索额外 +20 蜜罐币）· 未访：${exploreRemainingLabels}`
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
                  photo.request(canvasRef.current, '极光雪松镇', onTakePhoto);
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

      {/* ========== MODAL 1: 霜糖热可可木屋 · 雪狐店主「霜糖」 ========== */}
      {activePanel === 'cocoa_menu' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="霜糖热可可木屋"
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="aurora"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="paw" size={15} className="shrink-0" />
                <span className="truncate">霜糖热可可木屋 · 店主「霜糖」</span>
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
                <PixelPortrait npcId="frost_fox" speakerName="霜糖" size="sm" tone="sky" />
                <p className="text-xs leading-relaxed font-bold">
                  霜糖：{AURORA_NPCS.frost_fox.intro}
                </p>
              </div>

              <div className="space-y-2">
                {AURORA_COCOA_MENU.map((treat) => {
                  const picked = selectedCocoa?.id === treat.id;
                  return (
                    <button
                      key={treat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedCocoa(treat);
                        vfxRef.current.spawnFeedbackPill(216, 224, `✦ ${treat.name}！`, '#fda4af');
                        koiRef.current?.burst(0.5, 0.5, '#fb7185', { count: 16 });
                      }}
                      className={`px-card flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition hover:brightness-110 ${
                        picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                      }`}
                    >
                      <PixelUiIcon name="winter" size={16} className="mt-0.5" />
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

              {selectedCocoa && (
                <div className="px-card border-[var(--px-accent)] px-3 py-2 text-xs leading-relaxed font-bold text-[var(--px-fg)]">
                  {selectedCocoa.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <span>继续赏极光</span>
                  <PixelUiIcon name="sparkle" size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 2: 暴风雪山庄古堡大门 / 雪松暖庄（已净化） ========== */}
      {activePanel === 'manor_entrance' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={manorCleared ? '雪松暖庄（已净化）' : '暴风雪山庄 · 雪松古堡密室录'}
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme={manorCleared ? 'manor-purified' : 'manor'}
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate">
                  {manorCleared
                    ? '雪松暖庄（已净化）· 暴风雪山庄'
                    : '《暴风雪山庄 · 雪松古堡密室录》'}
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
                {manorCleared
                  ? '笼罩雪松古堡的镜魅阴霾已随黎明彻底散去！温暖的橡木双开门大敞，壁炉炊烟袅袅升起，彩灯与冬青花环点亮了整座阿尔卑斯暖庄——你可以随时推门重温那场精彩的推理传奇！'
                  : '大雪封山的极光之夜，雪岭高处的花岗岩古堡灯火摇曳。风雪火把在铁门两侧猎猎作响，受邀而来的访客们正等候着一场沉浸式冬夜推理探险……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {manorCleared ? (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="firework" size={13} />
                      <span>暖炉炊烟</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>已净化开放</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="trophy" size={13} />
                      <span>破案名侦探</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="winter" size={13} />
                      <span>孤悬雪岭</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="compass" size={13} />
                      <span>现场搜证</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="guide" size={13} />
                      <span>逻辑破局</span>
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
                  先逛雪松镇
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenSnowstormManor();
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name={manorCleared ? 'sparkle' : 'door'} size={13} />
                  <span>{manorCleared ? '拜访暖庄' : '推开古堡大门'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 2B: 停摆的云钟天文馆 · 星轨缆车站 ========== */}
      {activePanel === 'observatory_entrance' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="停摆的云钟天文馆"
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="star" size={15} className="shrink-0" />
                <span className="truncate">停摆的云钟天文馆</span>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">
                  极光雪松镇 · 东星脊星轨缆车站
                </span>
                <span
                  className={`px-plate inline-flex items-center gap-1 text-[10px] font-black ${
                    observatoryCleared ? 'text-amber-300' : 'text-cyan-300'
                  }`}
                >
                  <PixelUiIcon name={observatoryCleared ? 'sparkle' : 'compass'} size={11} />
                  <span>{observatoryCleared ? '已重鸣 · 晨曦重临' : '未探索 · 04:04 停摆'}</span>
                </span>
              </div>

              <div className="px-card p-3 text-xs leading-relaxed font-semibold">
                {observatoryCleared
                  ? '穿破极光云海的星轨缆车正平稳往返于雪松镇与云钟之巅！高空巨钟已重新敲响清越钟声，白羽长老与观测员们随时欢迎你乘缆车重返云端，重温星穹折射与齿轮调频的冒险！'
                  : '一条流转星辉的黄铜钢索从雪松镇东侧星脊笔直攀入极光云海——云端之上的蒸汽齿轮天文馆今晨停摆在了 04:04，首席天文学家音讯全无。搭乘星轨缆车升入云巅，拨动昼夜天球仪揭开真相吧……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {observatoryCleared ? (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="star" size={13} />
                      <span>云钟重鸣</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>星轨畅通</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="trophy" size={13} />
                      <span>云端侦探</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sun" size={13} />
                      <span>昼夜天球仪</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="compass" size={13} />
                      <span>齿轮与四镜</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="guide" size={13} />
                      <span>云海搜证</span>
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
                  稍后再来
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    if (onOpenCloudObservatory) {
                      onOpenCloudObservatory();
                    } else {
                      onChangeZone?.('cloud_observatory');
                    }
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name={observatoryCleared ? 'sparkle' : 'door'} size={13} />
                  <span>搭乘星轨缆车进入</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== MODAL 3: 极光雪岭车站 RETURN CONFIRMATION ========== */}
      {activePanel === 'station_confirm' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="极光雪岭车站"
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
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
                <span className="truncate">极光雪岭车站</span>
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
                雪国蒸汽专列已在站台鸣笛候发，准备搭乘列车返回温暖的「{EDITION.isPureGame ? '森林车站' : '东东森林车站'}」吗？
              </p>
              <div className="flex justify-end gap-2">
                <button
                  ref={stationConfirmDefaultBtnRef}
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-3 py-1.5 text-xs"
                >
                  再赏极光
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

      {/* ========== MODAL 4: EXCLUSIVE ALPINE NPC CHAT (圆滚滚 / 冰岩) ========== */}
      {activeNpcProfile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeNpcProfile.title}「${activeNpcProfile.name}」`}
            data-aurora-inline-dialog="true"
            data-px-theme="aurora"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/60"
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
                <PixelUiIcon name="paw" size={16} className="shrink-0" />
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
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                {activePanel === 'npc_xiaoyu' && (
                  <button
                    type="button"
                    onClick={triggerXiaoYuStarlightCameo}
                    className="px-btn inline-flex items-center gap-1 border-[#fbbf24] bg-[#fef3c7] px-3 py-1.5 text-xs text-[#451a03]"
                  >
                    <PixelUiIcon name="star" size={13} />
                    <span>奇遇夜话</span>
                  </button>
                )}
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
