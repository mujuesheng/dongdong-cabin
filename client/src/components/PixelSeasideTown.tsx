import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { PixelPortrait } from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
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
  MAX_DAILY_BEACHCOMB_REWARDS,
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
  disposeSeasideSceneCaches,
  drawSeasideAmberSubwayEntrance,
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
  saveSeasideSave,
  type SeasideDishDef,
  type SeasideFishDef,
  type SeasideHotspotDef,
  type SeasideSaveState,
  type SeasideTreasureDef,
} from '../lib/seasideScene';
import {
  TOWN_RARITY_META,
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
} from '../lib/townEconomy';
import { addFreshFishStock, recordDailyLoopPillar } from '../lib/townGameplayLoop';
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
  getPlayerEmoteIconName,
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
import { isAmberMuseumCleared } from '../lib/amberMuseumScript';
import { soundEngine } from '../lib/sound';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { drawNb3Sprite, preloadNb3Sprites } from '../lib/nb3SpriteEngine';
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
  getWorldZoneLockInfo,
  matchActiveMainStoryNpc,
  openMainStoryNode,
} from '../lib/mainStoryScript';
import {
  drawZoneStoryAndLoreOverlays,
  getActiveStoryCutscene,
  tryInteractZoneStoryOrLore,
} from '../lib/storyArcs/worldOverlayHelper';
import { buildCutsceneStageEntities } from '../lib/storyArcs/cutsceneActorRenderer';

const SEASIDE_BELL_DAILY_KEY = 'dongdong_daily_easter_seaside_bell_v1';
const SEASIDE_EXPLORE_STORAGE_KEY = 'dongdong_outer_explore_seaside_v1';

interface SeasideOuterExploreState {
  discoveredIds: string[];
  completedRewardClaimed?: boolean;
}

const SEASIDE_EXPLORE_SPOTS: readonly { id: string; label: string }[] = SEASIDE_HOTSPOTS.map(
  (sp) => ({
    id: sp.id,
    label: sp.id === 'lighthouse' ? '潮汐星穹灯塔' : sp.label,
  })
);
const SEASIDE_EXPLORE_VALID_IDS = new Set(SEASIDE_EXPLORE_SPOTS.map((s) => s.id));

function loadSeasideExploreState(): SeasideOuterExploreState {
  if (typeof window === 'undefined') return { discoveredIds: [] };
  try {
    const raw = window.localStorage.getItem(SEASIDE_EXPLORE_STORAGE_KEY);
    if (!raw) return { discoveredIds: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { discoveredIds: [] };
    }
    const rec = parsed as Partial<SeasideOuterExploreState>;
    const ids = Array.isArray(rec.discoveredIds)
      ? Array.from(
          new Set(
            rec.discoveredIds.filter(
              (id): id is string => typeof id === 'string' && SEASIDE_EXPLORE_VALID_IDS.has(id)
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

function saveSeasideExploreState(state: SeasideOuterExploreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(SEASIDE_EXPLORE_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(MAIN_STORY_CHANGED_EVENT));
    return true;
  } catch {
    // Ignore storage errors gracefully
    return false;
  }
}
const SEASIDE_BELL_BREEZE_LINES = [
  '海港铜钟在咸甜海风中悠悠回响，海鸥贴着浪尖掠过灯塔湾～',
  '清亮钟声惊起几道银白浪花，礁石间的贝壳泛出细碎星光～',
  '听见海港铜钟的余韵了吗？据说每一声都在为远航的小船祈福～',
];

function getSeasideItemIcon(rarity: 'common' | 'rare' | 'epic' | 'legendary', kind: 'treasure' | 'fish'): PixelUiIconName {
  if (rarity === 'legendary') return 'crown';
  if (rarity === 'epic') return 'sparkle';
  if (rarity === 'rare') return 'star';
  return kind === 'fish' ? 'compass' : 'treasure';
}

function getSeasideDishIcon(dishId: string): PixelUiIconName {
  if (dishId.includes('tea') || dishId.includes('drink') || dishId.includes('soda') || dishId.includes('latte')) {
    return 'summer';
  }
  if (dishId.includes('star') || dishId.includes('pearl') || dishId.includes('pudding')) {
    return 'sparkle';
  }
  return 'honey';
}

function claimDailySeasideBellBlessing(): {
  status: 'claimed' | 'already' | 'failed';
  rollback: () => void;
} {
  if (typeof window === 'undefined') return { status: 'failed', rollback: () => {} };
  try {
    const today = getSeasideTodayKey();
    const prev = window.localStorage.getItem(SEASIDE_BELL_DAILY_KEY);
    if (typeof prev === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev >= today) {
      return { status: 'already', rollback: () => {} };
    }
    window.localStorage.setItem(SEASIDE_BELL_DAILY_KEY, today);
    return {
      status: 'claimed',
      rollback: () => {
        try {
          if (prev === null) {
            window.localStorage.removeItem(SEASIDE_BELL_DAILY_KEY);
          } else {
            window.localStorage.setItem(SEASIDE_BELL_DAILY_KEY, prev);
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
  onTakePhoto?: TakePhoto;
  equippedTitleLabel?: string;
}

type ActivePanel =
  | null
  | 'beachcomb'
  | 'fishing'
  | 'lighthouse'
  | 'cafe'
  | 'station_confirm'
  | 'amber_entrance';
type TrainCutsceneMode = null | 'arrival' | 'departure';
type FishingPhase = 'idle' | 'waiting' | 'bite' | 'caught' | 'missed';

const PET_SEASIDE_LINES = [
  '海风咸咸的，好舒服呀～',
  '潮池里有蓝纹小螃蟹在挥钳子！',
  '灯塔转呀转，像海上大星星',
  '海獭阿浪烤的扇贝好香呀！',
  '听说栈桥下面有传说小白鲸',
  '呜呼～踩浪花啦！',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

const SEASIDE_DIRECT_DOORS = [
  { id: 'door_cafe', zone: 'seaside_cafe' as WorldZone, walkX: 537, walkY: 268, radius: 34 },
  { id: 'door_lighthouse', zone: 'lighthouse_interior' as WorldZone, walkX: 578, walkY: 262, radius: 18 },
] as const;

const SEASIDE_AMBER_ENTRANCE: SeasideHotspotDef = {
  id: 'amber_museum',
  action: 'amber_museum',
  emoji: '◈',
  label: '第0号展厅 · SUB-0 入口',
  shortLabel: 'SUB-0 入口',
  subLabel: '步入观海站地下琥珀月台',
  accent: '#f59e0b',
  x: 76,
  y: 292,
  w: 60,
  h: 48,
  walkX: 138,
  walkY: 328,
  tagX: 106,
  tagY: 280,
};

interface SeasideCameoSpot {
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

const SEASIDE_CAMEOS: readonly SeasideCameoSpot[] = [
  {
    id: 'seaside_lingxun_windchime',
    spriteId: 'town_lingxun',
    altSpriteId: 'town_dongdong',
    altSpecies: 'dongdong',
    altName: '东东',
    species: 'lingxun',
    keepWhenSameSpecies: true,
    name: '凌巽',
    accent: '#38bdf8',
    x: 446,
    y: 244,
    walkX: 430,
    walkY: 244,
    facing: 'left',
  },
  {
    id: 'seaside_xiaoyu_sketch',
    spriteId: 'town_xiaoyu',
    altSpriteId: 'town_dongdong',
    altSpecies: 'dongdong',
    altName: '东东',
    species: 'xiaoyu',
    keepWhenSameSpecies: true,
    name: '萧羽',
    accent: '#7dd3fc',
    x: 504,
    y: 312,
    walkX: 488,
    walkY: 312,
    facing: 'left',
  },
  {
    id: 'seaside_pier_sunset_banter',
    spriteId: 'town_cuicuisha',
    altSpriteId: 'town_dongdong',
    altSpecies: 'dongdong',
    altName: '东东',
    species: 'cuicuisha',
    keepWhenSameSpecies: true,
    name: '落日赌浪约',
    accent: '#fb923c',
    x: 354,
    y: 240,
    walkX: 368,
    walkY: 244,
    facing: 'right',
  },
];

function isSeasideCameoVisible(
  cameo: SeasideCameoSpot,
  playerSpecies: CharacterConfig['species']
): boolean {
  return Boolean(cameo.keepWhenSameSpecies) || playerSpecies !== cameo.species;
}

function resolveSeasideCameoName(
  cameo: SeasideCameoSpot,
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

function drawCameoNamePill(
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
      ctx.fillStyle = '#451a03';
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

    ctx.fillStyle = 'rgba(8, 12, 22, 0.72)';
    ctx.fillRect(bx + 1, by + 1, pillW, pillH);

    ctx.fillStyle = 'rgba(14, 22, 38, 0.94)';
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

    ctx.fillStyle = '#fef9c3';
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

/** Crisp zero-blur pixel boardwalk café chair beside Sea-Otter 阿浪's barrel table (x=552, y=264). */
function drawBoardwalkCafeChair(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const x = 552;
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

function playGentleRailRhythm(): () => void {
  if (typeof window === 'undefined') return () => {};
  let cancelled = false;
  const timerIds: number[] = [];
  // Soft vintage rail "da-dum, da-dum" wooden track rhythm routed through soundEngine
  // (210ms pair spacing clears soundEngine.playFootstep's 195ms cooldown while respecting
  // live SFX mute/volume, visibilitychange, and avoiding per-cutscene AudioContext leaks).
  const beats: ReadonlyArray<{ delayMs: number; surface: 'wood' | 'stone' }> = [
    { delayMs: 50, surface: 'wood' },
    { delayMs: 260, surface: 'stone' },
    { delayMs: 670, surface: 'wood' },
    { delayMs: 880, surface: 'stone' },
    { delayMs: 1290, surface: 'wood' },
    { delayMs: 1500, surface: 'stone' },
    { delayMs: 1910, surface: 'wood' },
    { delayMs: 2120, surface: 'stone' },
  ];
  for (const beat of beats) {
    const id = window.setTimeout(() => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (soundEngine.getEffectiveSfxVolume() <= 0.01) return;
      soundEngine.playFootstep(beat.surface);
    }, beat.delayMs);
    timerIds.push(id);
  }
  return () => {
    cancelled = true;
    for (const id of timerIds) {
      window.clearTimeout(id);
    }
    timerIds.length = 0;
  };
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
  const sceneRootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();
  const trainCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
    visMax: SEASIDE_W,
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
    max: SEASIDE_W,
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

  // Core world & UI state
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [seasideSave, setSeasideSave] = useState<SeasideSaveState>(() => loadSeasideSave());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [railwayUnlocked, setRailwayUnlocked] = useState<boolean>(() => isRailwayUnlocked());
  const [lighthouseCleared, setLighthouseCleared] = useState<boolean>(() => isLighthouseMysteryCleared());
  const [amberCleared, setAmberCleared] = useState<boolean>(() => isAmberMuseumCleared());
  const [trainSkin, setTrainSkin] = useState<TrainSkinId>(() => getEquippedTrainSkin());
  const [k404LoungeOpen, setK404LoungeOpen] = useState(false);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [cameoResult, setCameoResult] = useState<TriggerCameoResult | null>(null);
  const [exploreState, setExploreState] = useState<SeasideOuterExploreState>(() =>
    loadSeasideExploreState()
  );

  // Scenic train cutscene ONLY when arriving directly from station/train (never when exiting a seaside building!)
  const [trainCutscene, setTrainCutscene] = useState<TrainCutsceneMode>(() =>
    playArrivalCutscene ? 'arrival' : null
  );
  const trainProgressBarRef = useRef<HTMLDivElement | null>(null);

  // Beachcombing state
  const [diggingPool, setDiggingPool] = useState<number | null>(null);
  const [lastTreasure, setLastTreasure] = useState<{
    item: SeasideTreasureDef;
    isNew: boolean;
    coinsEarned: number;
    dailyCapped?: boolean;
  } | null>(null);

  // Deep-sea Pier Fishing mini-game state
  const [fishPhase, setFishPhase] = useState<FishingPhase>('idle');
  const fishPhaseRef = useRef<FishingPhase>('idle');
  const [fishTab, setFishTab] = useState<'play' | 'codex'>('play');
  const [hookedFish, setHookedFish] = useState<SeasideFishDef | null>(null);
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

  // Smart spawn point based on where the player came from (doorstep when exiting café/lighthouse, pier from coral island, SUB-0 from amber museum, station otherwise)
  const initialSpawn =
    spawnFromZone === 'seaside_cafe'
      ? { x: 526, y: 268, facing: 'left' as const }
      : spawnFromZone === 'lighthouse_interior' || spawnFromZone === 'lighthouse_mystery'
        ? { x: 584, y: 282, facing: 'left' as const }
        : spawnFromZone === 'coral_island'
          ? { x: 408, y: 244, facing: 'right' as const }
          : spawnFromZone === 'amber_museum'
            ? { x: 138, y: 326, facing: 'right' as const }
            : { x: 102, y: 282, facing: 'right' as const };
  const initialPetSpawn =
    findNearestWalkable(
      Math.max(36, initialSpawn.x - 24),
      initialSpawn.y + 6,
      SEASIDE_COLLISION,
      64
    ) ?? { x: initialSpawn.x, y: initialSpawn.y };

  // Mutable animation refs for 60fps canvas loop
  const avatarRef = useRef({
    x: initialSpawn.x,
    y: initialSpawn.y,
    facing: initialSpawn.facing as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: initialPetSpawn.x,
    y: initialPetSpawn.y,
    facing: initialSpawn.facing as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<SeasideHotspotDef | null>(null);
  const pendingCameoRef = useRef<SeasideCameoSpot | null>(null);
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
  const pendingPanelTimerRef = useRef<number | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const diggingPoolRef = useRef<number | null>(null);
  const activePanelRef = useRef<ActivePanel>(null);
  const moreMenuOpenRef = useRef<boolean>(false);
  const emoteBarOpenRef = useRef<boolean>(false);
  const cameoResultRef = useRef<TriggerCameoResult | null>(null);
  const cameoDiscoveredRef = useRef<Record<string, boolean>>({
    seaside_lingxun_windchime: isFriendCameoDiscovered('seaside_lingxun_windchime'),
    seaside_xiaoyu_sketch: isFriendCameoDiscovered('seaside_xiaoyu_sketch'),
    seaside_pier_sunset_banter: isFriendCameoDiscovered('seaside_pier_sunset_banter'),
  });
  const k404LoungeOpenRef = useRef<boolean>(false);
  const trainCutsceneRef = useRef<TrainCutsceneMode>(playArrivalCutscene ? 'arrival' : null);
  const trainExitCommittedRef = useRef<boolean>(false);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const seasonRef = useRef<TownSeason>(season);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const lighthouseClearedRef = useRef<boolean>(lighthouseCleared);
  const amberClearedRef = useRef<boolean>(amberCleared);

  hoveredIdRef.current = hoveredId;
  diggingPoolRef.current = diggingPool;
  activePanelRef.current = activePanel;
  moreMenuOpenRef.current = moreMenuOpen;
  emoteBarOpenRef.current = emoteBarOpen;
  cameoResultRef.current = cameoResult;
  k404LoungeOpenRef.current = k404LoungeOpen;
  trainCutsceneRef.current = trainCutscene;
  skyModeRef.current = skyMode;
  seasonRef.current = season;
  characterRef.current = character;
  petConfigRef.current = pet;
  lighthouseClearedRef.current = lighthouseCleared;
  amberClearedRef.current = amberCleared;

  // Refs for fishing RAF loop
  const barCursorRef = useRef(50);
  const barDirRef = useRef(1);
  const cursorElRef = useRef<HTMLDivElement | null>(null);
  const biteTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const poolDigTimerRef = useRef<number | null>(null);
  const wasBeachcombOpenRef = useRef(false);
  const onChangeZoneRef = useRef(onChangeZone);
  onChangeZoneRef.current = onChangeZone;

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

  const finishTrainCutscene = useCallback(
    (source: 'complete' | 'skip') => {
      const mode = trainCutsceneRef.current;
      if (!mode || trainExitCommittedRef.current) return;
      trainExitCommittedRef.current = true;
      trainCutsceneRef.current = null;
      setTrainCutscene(null);
      if (mode === 'arrival') {
        if (source === 'complete') {
          soundEngine.playDoorOpen();
          showToast('欢迎抵达「潮汐灯塔海滨镇」！去赶海、垂钓或拜访海獭阿浪吧～');
        } else {
          soundEngine.playClick();
        }
      } else {
        if (source === 'complete') {
          soundEngine.playDoorOpen();
        } else {
          soundEngine.playClick();
        }
        onChangeZoneRef.current('station');
      }
    },
    [showToast]
  );
  const finishTrainCutsceneRef = useRef(finishTrainCutscene);
  finishTrainCutsceneRef.current = finishTrainCutscene;

  const exploreStateRef = useRef<SeasideOuterExploreState>(exploreState);
  exploreStateRef.current = exploreState;

  const markSeasideSpotDiscovered = useCallback(
    (spotId: string) => {
      if (!SEASIDE_EXPLORE_VALID_IDS.has(spotId)) return;
      const prev = exploreStateRef.current;
      if (prev.discoveredIds.includes(spotId)) return;
      const nextIds = [...prev.discoveredIds, spotId];
      const justCompleted =
        nextIds.length >= SEASIDE_EXPLORE_SPOTS.length && !prev.completedRewardClaimed;
      const next: SeasideOuterExploreState = {
        discoveredIds: nextIds,
        completedRewardClaimed: prev.completedRewardClaimed || justCompleted,
      };
      if (!saveSeasideExploreState(next)) {
        exploreStateRef.current = prev;
        setExploreState(prev);
        if (justCompleted) {
          soundEngine.playHurt();
          showToast('本地存储空间不足，海滨镇探索圆满奖励未能写入存档，请先清理浏览器存储后重试。');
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
          saveSeasideExploreState(prev);
          setCoins(credit.coins);
          soundEngine.playHurt();
          showToast('本地存储空间不足，海滨镇探索圆满 +20 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
          return;
        }
        setCoins(credit.coins);
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.25, 36);
        showToast(
          `★ 探索圆满！已踏遍海滨镇全部 ${SEASIDE_EXPLORE_SPOTS.length} 处地标，获赠 +20 蜜罐币！`
        );
      }
    },
    [showToast]
  );

  const markSeasideSpotDiscoveredRef = useRef(markSeasideSpotDiscovered);
  markSeasideSpotDiscoveredRef.current = markSeasideSpotDiscovered;

  const clearPendingPanelTimer = useCallback(() => {
    if (pendingPanelTimerRef.current !== null) {
      window.clearTimeout(pendingPanelTimerRef.current);
      pendingPanelTimerRef.current = null;
    }
  }, []);

  const clearPlayerAction = useCallback(() => {
    clearPendingPanelTimer();
    if (activePanelRef.current !== 'beachcomb') {
      if (poolDigTimerRef.current !== null) {
        window.clearTimeout(poolDigTimerRef.current);
        poolDigTimerRef.current = null;
      }
      diggingPoolRef.current = null;
      setDiggingPool(null);
    }
    const prevAction = playerActionRef.current;
    if (prevAction !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    if (!isPositionWalkable(av.x, av.y, SEASIDE_COLLISION)) {
      const saved = preActionSafePosRef.current;
      if (saved && isPositionWalkable(saved.x, saved.y, SEASIDE_COLLISION)) {
        av.x = saved.x;
        av.y = saved.y;
      } else if (prevAction?.propId === 'otter_cafe') {
        av.x = 552;
        av.y = 277;
      } else {
        const safe = findNearestWalkable(av.x, av.y, SEASIDE_COLLISION, 120);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        } else {
          av.x = 552;
          av.y = 277;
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
      if (next.propId === 'otter_cafe') {
        preActionSafePosRef.current = { x: 552, y: 277 };
      } else {
        const safe = findNearestWalkable(next.x, next.y, SEASIDE_COLLISION, 120);
        if (safe) preActionSafePosRef.current = safe;
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Preload NB3 cameo friend sprites & sync discovery markers
  useEffect(() => {
    preloadNb3Sprites(['town_lingxun', 'town_xiaoyu', 'town_cuicuisha', 'town_dongdong']);
    const syncCameos = () => {
      cameoDiscoveredRef.current = {
        seaside_lingxun_windchime: isFriendCameoDiscovered('seaside_lingxun_windchime'),
        seaside_xiaoyu_sketch: isFriendCameoDiscovered('seaside_xiaoyu_sketch'),
        seaside_pier_sunset_banter: isFriendCameoDiscovered('seaside_pier_sunset_banter'),
      };
    };
    syncCameos();
    window.addEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
    return () => window.removeEventListener(FRIEND_CAMEO_CHANGED_EVENT, syncCameos);
  }, []);

  const triggerSeasideCameo = useCallback((cameo: SeasideCameoSpot) => {
    setMoreMenuOpen(false);
    setEmoteBarOpen(false);
    if (cameo.id !== 'seaside_pier_sunset_banter') {
      const storyHit = matchActiveMainStoryNpc('seaside', cameo.species);
      if (storyHit && storyHit.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return;
      }
    }
    const secretConditionMet =
      cameo.id === 'seaside_lingxun_windchime'
        ? skyModeRef.current === 'sunset' || skyModeRef.current === 'night'
        : cameo.id === 'seaside_pier_sunset_banter'
          ? skyModeRef.current === 'sunset' || lighthouseClearedRef.current
          : false;
    const result = triggerFriendCameo(cameo.id, { secretConditionMet });
    cameoDiscoveredRef.current[cameo.id] = true;
    setCoins(getTownHoneyCoins());
    vfxRef.current.spawnSparkBurst(cameo.x, cameo.y - 24, cameo.accent, 12);
    if (result.isFirstDiscovery) {
      koiRef.current?.burst(cameo.x / SEASIDE_W, (cameo.y - 20) / SEASIDE_H, '#fde047', {
        count: 22,
        withPaw: true,
      });
    }
    setCameoResult(result);
  }, []);

  const triggerSeasideCameoRef = useRef(triggerSeasideCameo);
  triggerSeasideCameoRef.current = triggerSeasideCameo;

  // Refresh lighthouse & amber museum cleared status on mount & whenever returning from a linked zone
  useEffect(() => {
    setLighthouseCleared(isLighthouseMysteryCleared());
    setAmberCleared(isAmberMuseumCleared());
  }, [spawnFromZone]);

  // Subscribe to BGM, season & coin sync
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setRailwayUnlocked(isRailwayUnlocked());
      setTrainSkin(getEquippedTrainSkin());
      setLighthouseCleared(isLighthouseMysteryCleared());
      setAmberCleared(isAmberMuseumCleared());
      const nextSave = loadSeasideSave();
      setSeasideSave((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextSave) ? prev : nextSave
      );
      const nextExplore = loadSeasideExploreState();
      exploreStateRef.current = nextExplore;
      setExploreState((prev) =>
        prev.completedRewardClaimed === nextExplore.completedRewardClaimed &&
        prev.discoveredIds.length === nextExplore.discoveredIds.length &&
        prev.discoveredIds.every((id, idx) => id === nextExplore.discoveredIds[idx])
          ? prev
          : nextExplore
      );
    };
    const onSeasonChanged = () => setSeason(loadTownSeason());
    const onSlotChanged = () => {
      onCoinsChanged();
      onSeasonChanged();
      cameoDiscoveredRef.current = {
        seaside_lingxun_windchime: isFriendCameoDiscovered('seaside_lingxun_windchime'),
        seaside_xiaoyu_sketch: isFriendCameoDiscovered('seaside_xiaoyu_sketch'),
        seaside_pier_sunset_banter: isFriendCameoDiscovered('seaside_pier_sunset_banter'),
      };
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (biteTimerRef.current !== null) {
        window.clearTimeout(biteTimerRef.current);
        biteTimerRef.current = null;
      }
      if (pendingPanelTimerRef.current !== null) {
        window.clearTimeout(pendingPanelTimerRef.current);
        pendingPanelTimerRef.current = null;
      }
      if (poolDigTimerRef.current !== null) {
        window.clearTimeout(poolDigTimerRef.current);
        poolDigTimerRef.current = null;
      }
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingCameoRef.current = null;
      keysRef.current.clear();
      clearGamepadDirs();
      petBubbleRef.current = null;
      activeEmoteRef.current = null;
      vfxRef.current.clear();
      clearPlayerActionRef.current();
      setToastMsg(null);
      setActivePanel(null);
      setMoreMenuOpen(false);
      setEmoteBarOpen(false);
      setK404LoungeOpen(false);
      setCameoResult(null);
      trainExitCommittedRef.current = false;
      trainCutsceneRef.current = null;
      setTrainCutscene(null);
      diggingPoolRef.current = null;
      setDiggingPool(null);
      setLastTreasure(null);
      fishPhaseRef.current = 'idle';
      setFishPhase('idle');
      setHookedFish(null);
      setLastCatch(null);
      setSelectedDish(null);
      setWishBanner(null);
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
        key === 'dongdong_town_season_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        onSeasonChanged();
      }
      if (
        key === null ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_active_slot_v1' ||
        key === SEASIDE_EXPLORE_STORAGE_KEY ||
        key === 'dongdong_seaside_save_v1' ||
        key === 'dongdong_lighthouse_mystery_v1' ||
        key === 'dongdong_amber_museum_v1' ||
        key === 'dongdong_anomaly_train_v1'
      ) {
        onCoinsChanged();
      }
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('dongdong:amber-museum-changed', onCoinsChanged);
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onCoinsChanged);
    const interval = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      onCoinsChanged();
    }, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('dongdong:amber-museum-changed', onCoinsChanged);
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onCoinsChanged);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (biteTimerRef.current !== null) {
        window.clearTimeout(biteTimerRef.current);
        biteTimerRef.current = null;
      }
      if (pendingPanelTimerRef.current !== null) {
        window.clearTimeout(pendingPanelTimerRef.current);
        pendingPanelTimerRef.current = null;
      }
      if (poolDigTimerRef.current !== null) {
        window.clearTimeout(poolDigTimerRef.current);
        poolDigTimerRef.current = null;
      }
      disposeSeasideSceneCaches();
    };
  }, []);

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

  const syncSeasideViewport = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== SEASIDE_W) {
        m.visMin = 0;
        m.visMax = SEASIDE_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== SEASIDE_W
            ? { min: 0, max: SEASIDE_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * SEASIDE_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * SEASIDE_W) * 2) / 2;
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
              syncSeasideViewportRef.current(true);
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
        (avatarRef.current.x / SEASIDE_W) * m.scrollW - m.clientW / 2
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
    syncSeasideViewport(true);
  }, [measureScrollMetrics, refreshStageSvgRect, syncSeasideViewport]);

  const syncSeasideViewportRef = useRef(syncSeasideViewport);
  syncSeasideViewportRef.current = syncSeasideViewport;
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

  // Center horizontal panoramic viewport on player + keep SVG rect & visWorldX synced across resize/scroll (zero 60Hz DOM layout thrashing)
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
        syncSeasideViewport(true);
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
      syncSeasideViewport(true);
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
      syncSeasideViewport(false);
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
  }, [centerCameraOnPlayer, measureScrollMetrics, refreshStageSvgRect, syncSeasideViewport]);

  // Scenic Express Train Window Cutscene loop (2.4s arrival / 2.0s departure)
  useEffect(() => {
    if (!trainCutscene) {
      trainExitCommittedRef.current = false;
      return;
    }
    trainExitCommittedRef.current = false;
    const toSeaside = trainCutscene === 'arrival';
    const durationMs = toSeaside ? 2400 : 2000;
    const stopRailAudio = playGentleRailRhythm();
    let mounted = true;
    let rafId = 0;
    let inTick = false;
    let elapsedMs = 0;
    let lastTs = performance.now();
    let completed = false;
    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]'))) ||
        hasCachedVisibleDialog({
          excludeSelector:
            '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-seaside-inline-dialog="true"]',
        })
      );
    };
    if (trainProgressBarRef.current) {
      trainProgressBarRef.current.style.width = '0%';
    }

    const tick = (now: number) => {
      rafId = 0;
      if (!mounted || completed || isLoopPaused()) return;
      let shouldContinue = false;
      inTick = true;
      try {
        const dtMs = Math.min(100, Math.max(0, now - lastTs));
        lastTs = now;
        elapsedMs += dtMs;
        const p = Math.min(1, elapsedMs / durationMs);
        if (trainProgressBarRef.current) {
          trainProgressBarRef.current.style.width = `${Math.round(p * 100)}%`;
        }
        const canvas = trainCanvasRef.current;
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            renderScenicTrainWindow(ctx, p, toSeaside, skyModeRef.current, isPixelcoreReducedMotion());
          }
        }
        if (p < 1) {
          shouldContinue = true;
        } else {
          completed = true;
          finishTrainCutsceneRef.current('complete');
        }
      } finally {
        inTick = false;
      }
      if (shouldContinue && !completed && mounted && !isLoopPaused() && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const syncLoopPauseState = () => {
      if (!mounted || completed) return;
      if (isLoopPaused()) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!inTick && !rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      rafId = window.requestAnimationFrame(tick);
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
      stopRailAudio();
    };
  }, [trainCutscene, showToast]);

  // Dig a tide pool (usable both inside beachcomb modal and from scene)
  const triggerPoolDig = useCallback(
    (poolIndex: number) => {
      if (diggingPoolRef.current !== null) return;
      diggingPoolRef.current = poolIndex;
      markSeasideSpotDiscovered(`pool_${poolIndex}`);
      soundEngine.playJump();
      setDiggingPool(poolIndex);
      const pool = SEASIDE_TIDE_POOLS[poolIndex] ?? SEASIDE_TIDE_POOLS[1];
      vfxRef.current.spawnTideSplash(pool.cx, pool.cy,'浪花溅起！小珊瑚蟹蹦出来啦！');
      if (poolDigTimerRef.current !== null) {
        window.clearTimeout(poolDigTimerRef.current);
      }
      poolDigTimerRef.current = window.setTimeout(() => {
        poolDigTimerRef.current = null;
        const prevSave = loadSeasideSave();
        const found = rollSeasideTreasure();
        const res = recordBeachcombFind(found.id);
        if (!res.saved) {
          setSeasideSave(res.save);
          diggingPoolRef.current = null;
          setDiggingPool(null);
          soundEngine.playHurt();
          showToast('本地存储空间不足，本次赶海未能写入存档，请先清理浏览器存储后重试。');
          return;
        }
        let coinsEarned = 0;
        if (res.coinRewarded) {
          const credit = tryAddTownHoneyCoins(found.coins, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            saveSeasideSave(prevSave);
            setSeasideSave(prevSave);
            setCoins(credit.coins);
            diggingPoolRef.current = null;
            setDiggingPool(null);
            soundEngine.playHurt();
            showToast('本地存储空间不足，蜜罐币入账失败，本次赶海已回滚，请先清理浏览器存储后重试。');
            return;
          }
          coinsEarned = credit.appliedDelta;
          setCoins(credit.coins);
        } else if (res.dailyCapped) {
          showToast(
            res.isNew
              ? `✦ 新物种「${found.name}」已收录图鉴！今日 ${MAX_DAILY_BEACHCOMB_REWARDS} 次潮池宝藏币已全部领完，仍可继续收集图鉴～`
              : `✦ 今日 ${MAX_DAILY_BEACHCOMB_REWARDS} 次潮池宝藏币已收集完毕，继续赶海仍可点亮未收集的新图鉴物种～`
          );
        }
        setSeasideSave(res.save);
        setLastTreasure({
          item: found,
          isNew: res.isNew,
          coinsEarned,
          dailyCapped: res.dailyCapped,
        });
        diggingPoolRef.current = null;
        setDiggingPool(null);

        soundEngine.playSecretUnlock();
        const normX = poolIndex === 0 ? 0.34 : poolIndex === 1 ? 0.5 : 0.66;
        koiRef.current?.splash(normX, 0.56, '#38bdf8', 20);
        koiRef.current?.burst(normX, 0.52, found.accent, { count: 24, withPaw: res.isNew });
        if (found.rarity === 'epic' || found.rarity === 'legendary') {
          koiRef.current?.victoryShower(0.5, 0.32, 34);
        }
      }, 420);
    },
    [markSeasideSpotDiscovered, showToast]
  );

  // Execute hotspot interaction with authentic physical character actions & VFX
  const activateHotspot = useCallback(
    (spot: SeasideHotspotDef) => {
      setMoreMenuOpen(false);
      setEmoteBarOpen(false);
      clearPendingPanelTimer();
      const now = performance.now();

      try {
        const storyHit = matchActiveMainStoryNpc('seaside', spot.id);
        if (storyHit && storyHit.gateSatisfied) {
          soundEngine.playPageTurn();
          openMainStoryNode(storyHit.node.id);
          return;
        }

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
            label: '潮汐赶海滩踏浪寻宝中',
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
            label: '栈桥垂足听海浪',
            secondaryLabel: '打水漂',
            propId: 'fishing_pier',
          });
          vfxRef.current.spawnFeedbackPill(416, 214, '栈桥吹海风，听浪花拍岸～', '#7dd3fc');
        } else if (spot.action === 'lighthouse') {
          // 星穹古灯塔 · 海港铜钟: Physically ring the coastal brass bell + daily +8 蜜罐币 harbor blessing!
          const dailyClaim = claimDailySeasideBellBlessing();
          startPlayerAction({
            kind: 'bell_ring',
            x: 582,
            y: 272,
            facing: 'right',
            startedAt: now,
            durationMs: 900,
            label: '敲响星穹灯塔海滨铜钟',
            propId: 'lighthouse',
          });
          if (dailyClaim.status === 'claimed') {
            const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
            if (!credit.ok) {
              dailyClaim.rollback();
              setCoins(credit.coins);
              soundEngine.playHurt();
              showToast('本地存储空间不足，今日海港铜钟祝福 +8 蜜罐币入账失败，已回滚，请先清理浏览器存储后重试。');
            } else {
              soundEngine.playBellChime();
              setCoins(credit.coins);
              vfxRef.current.spawnBellWave(581, 244, '叮当——海港铜钟祝福 +8 蜜罐币！');
              vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 18);
              koiRef.current?.burst(0.91, 0.68, '#fde047', { count: 20, withPaw: true });
              showToast('✦ 叮当——海港铜钟在海风中清鸣！潮汐送来今日海港祝福 +8 蜜罐币～');
            }
          } else if (dailyClaim.status === 'failed') {
            soundEngine.playHurt();
            showToast('本地存储空间不足，无法记录今日海港铜钟祝福状态，请先清理浏览器存储后重试。');
          } else {
            soundEngine.playBellChime();
            vfxRef.current.spawnBellWave(581, 244, '叮当——星穹铜钟响彻海湾！');
            vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 14);
            const breezeLine =
              SEASIDE_BELL_BREEZE_LINES[Math.floor(Math.random() * SEASIDE_BELL_BREEZE_LINES.length)];
            showToast(`✦ ${breezeLine}`);
          }
          pendingPanelTimerRef.current = window.setTimeout(() => {
            pendingPanelTimerRef.current = null;
            setActivePanel('lighthouse');
          }, 760);
        } else if (spot.action === 'cafe') {
          // 海獭阿浪咖啡馆露天座: Sit on boardwalk café chair sipping sea-salt caramel latte!
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 552,
            y: 266,
            facing: 'right',
            startedAt: now,
            cupColor: '#fed7aa',
            label: '吹海风喝海盐拿铁中',
            secondaryLabel: '点单对话',
            propId: 'otter_cafe',
          });
          vfxRef.current.spawnFeedbackPill(552, 224, '海盐焦糖拿铁配海风，超治愈～', '#fed7aa');
        } else if (spot.action === 'amber_museum') {
          // 第 0 号展厅 · SUB-0 地下琥珀月台入口
          soundEngine.playClick();
          const clearedNow = isAmberMuseumCleared();
          setAmberCleared(clearedNow);
          vfxRef.current.spawnSparkBurst(
            106,
            312,
            clearedNow ? '#fde047' : '#c084fc',
            14,
            clearedNow ? 'SUB-0 地下琥珀月台传来温暖共鸣…' : '地下阶梯深处泛起琥珀与紫晶微光…'
          );
          setActivePanel('amber_entrance');
        }
      } finally {
        markSeasideSpotDiscovered(spot.id);
      }
    },
    [clearPendingPanelTimer, markSeasideSpotDiscovered, showToast, startPlayerAction, triggerPoolDig]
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
        label:'栈桥打水漂中！',
        propId: 'fishing_pier_skip',
      });
      vfxRef.current.spawnSkipStone(406, 218, -1);
    }
  }, [startPlayerAction]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const hasExternalModalOpen = () => hasVisibleDialog();

  const isSceneClickBlocked = () =>
    Boolean(trainCutscene) ||
    activePanel !== null ||
    emoteBarOpen ||
    moreMenuOpen ||
    Boolean(cameoResult) ||
    k404LoungeOpen ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    hasExternalModalOpen() ||
    getActiveStoryCutscene().active;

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

  const handleHotspotClick = (spot: SeasideHotspotDef, immediate = false) => {
    if (isSceneClickBlocked()) return;
    blurFocusedSceneButton(sceneRootRef.current);
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingCameoRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, SEASIDE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingCameoRef.current = null;
    soundEngine.playClick();
  };

  const handleCameoClick = (cameo: SeasideCameoSpot) => {
    if (isSceneClickBlocked()) return;
    blurFocusedSceneButton(sceneRootRef.current);
    const av = avatarRef.current;
    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingCameoRef.current = null;
      triggerSeasideCameo(cameo);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, cameo.walkX, cameo.walkY, SEASIDE_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: cameo.walkX, y: cameo.walkY }];
    pendingHotspotRef.current = null;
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
      if (activeAct.propId === 'fishing_pier') {
        soundEngine.playClick();
        setFishTab('play');
        setActivePanel('fishing');
      } else {
        handleSecondaryActionRef.current();
      }
      return true;
    }
    const av = avatarRef.current;
    if (tryInteractZoneStoryOrLore('seaside', av.x, av.y, 2.0)) {
      lastInteractAtRef.current = now;
      return true;
    }
    let closestCameo: SeasideCameoSpot | null = null;
    let bestCameo = 66;
    for (const cm of SEASIDE_CAMEOS) {
      if (!isSeasideCameoVisible(cm, characterRef.current.species)) continue;
      const maxCameoDist =
        cm.id === 'seaside_pier_sunset_banter' || cm.id === 'seaside_lingxun_windchime' ? 32 : 66;
      const d = Math.hypot(av.x - cm.x, av.y - cm.y);
      if (d < maxCameoDist && d < bestCameo) {
        bestCameo = d;
        closestCameo = cm;
      }
    }
    let closestDoor: (typeof SEASIDE_DIRECT_DOORS)[number] | null = null;
    let bestDoor = Infinity;
    for (const door of SEASIDE_DIRECT_DOORS) {
      const d = Math.hypot(av.x - door.walkX, av.y - door.walkY);
      if (d < door.radius && d < bestDoor) {
        bestDoor = d;
        closestDoor = door;
      }
    }
    let closest: SeasideHotspotDef | null = null;
    let best = 66;
    for (const sp of SEASIDE_HOTSPOTS) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
      }
    }
    const amberDist = Math.hypot(
      av.x - SEASIDE_AMBER_ENTRANCE.walkX,
      av.y - SEASIDE_AMBER_ENTRANCE.walkY
    );
    if (amberDist < best) {
      best = amberDist;
      closest = SEASIDE_AMBER_ENTRANCE;
    }
    if (closestCameo && (!closestDoor || bestCameo <= bestDoor) && (!closest || bestCameo <= best)) {
      lastInteractAtRef.current = now;
      triggerSeasideCameoRef.current(closestCameo);
      return true;
    }
    if (closestDoor && (!closest || bestDoor <= best)) {
      lastInteractAtRef.current = now;
      const doorStoryTarget = closestDoor.id === 'door_cafe' ? 'cafe' : 'lighthouse';
      markSeasideSpotDiscoveredRef.current(doorStoryTarget);
      const storyHit = matchActiveMainStoryNpc('seaside', doorStoryTarget);
      if (storyHit && storyHit.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(storyHit.node.id);
        return true;
      }
      soundEngine.playDoorOpen();
      onChangeZoneRef.current(closestDoor.zone);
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

  // Clear held movement keys, stale paths & pending actions/timers whenever a modal/cutscene/drawer opens
  useEffect(() => {
    if (activePanel || cameoResult || k404LoungeOpen || trainCutscene || moreMenuOpen || emoteBarOpen) {
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingCameoRef.current = null;
      avatarRef.current.moving = false;
      clearPendingPanelTimer();
    }
    backdropDownRef.current = false;
    if (activePanel !== 'fishing') {
      if (biteTimerRef.current !== null) {
        window.clearTimeout(biteTimerRef.current);
        biteTimerRef.current = null;
      }
      if (fishPhaseRef.current === 'waiting' || fishPhaseRef.current === 'bite') {
        fishPhaseRef.current = 'idle';
      }
      setFishPhase((prev) => (prev === 'waiting' || prev === 'bite' ? 'idle' : prev));
      setHookedFish(null);
    }
    const beachcombJustClosed = wasBeachcombOpenRef.current && activePanel !== 'beachcomb';
    wasBeachcombOpenRef.current = activePanel === 'beachcomb';
    if (
      trainCutscene ||
      k404LoungeOpen ||
      moreMenuOpen ||
      emoteBarOpen ||
      cameoResult ||
      beachcombJustClosed ||
      (activePanel !== 'beachcomb' && playerActionRef.current?.propId !== 'tide_cove')
    ) {
      if (poolDigTimerRef.current !== null) {
        window.clearTimeout(poolDigTimerRef.current);
        poolDigTimerRef.current = null;
      }
      diggingPoolRef.current = null;
      setDiggingPool(null);
    }
  }, [activePanel, cameoResult, k404LoungeOpen, trainCutscene, moreMenuOpen, emoteBarOpen, clearPendingPanelTimer, clearGamepadDirs]);

  // Keyboard movement + E/Enter/Space interact + external-modal-isolated Escape stand-up/close
  useEffect(() => {
    const hasOtherExternalDialog = () =>
      hasVisibleDialog('[data-seaside-inline-dialog="true"], [data-cameo-dialog="true"]');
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
      if (
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasOtherExternalDialog() ||
        k404LoungeOpenRef.current
      ) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const fsModal = document.querySelector<HTMLElement>(
        '[data-seaside-inline-dialog="true"] .px-modal[data-px-fullscreen="true"]'
      );
      if (e.repeat) {
        if (
          fsModal ||
          cameoResultRef.current ||
          trainCutsceneRef.current ||
          activePanelRef.current ||
          emoteBarOpenRef.current ||
          moreMenuOpenRef.current ||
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
      } else if (trainCutsceneRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        finishTrainCutsceneRef.current('skip');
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
        k404LoungeOpenRef.current ||
        trainCutsceneRef.current ||
        emoteBarOpenRef.current ||
        moreMenuOpenRef.current ||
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
        blurFocusedSceneButton(sceneRootRef.current);
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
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
          '[data-seaside-inline-dialog="true"], [data-seaside-inline-dialog="true"] *, [data-cameo-dialog="true"], [data-cameo-dialog="true"] *',
      });
      if (hasOtherExternalDialog || k404LoungeOpenRef.current) {
        clearGamepadDirs();
        return;
      }

      if (cameoResultRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns B -> synthetic Escape for FriendCameoDialogCard
        return;
      }

      if (trainCutsceneRef.current) {
        clearGamepadDirs();
        // GlobalGamepadFocusNavigator owns B -> synthetic Escape -> onEscapeCapture
        return;
      }

      if (activePanelRef.current) {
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

  // Main 60fps Seaside Town canvas loop
  useEffect(() => {
    let rafId = 0;
    let inTick = false;
    let mounted = true;
    let lastTs = performance.now();
    let nearCheckAccum = 0;
    const petFollowMem = createCompanionFollowMemory(-1);
    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]'))) ||
        hasCachedVisibleDialog({
          excludeSelector:
            '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-seaside-inline-dialog="true"]',
        })
      );
    };

    const loop = (now: number) => {
      rafId = 0;
      if (!mounted || isLoopPaused()) return;
      inTick = true;
      try {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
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
            label:'栈桥垂足听海浪',
            secondaryLabel:'打水漂',
            propId: 'fishing_pier',
          };
          playerActionRef.current = backToPierSit;
          setPlayerAction(backToPierSit);
        } else {
          clearPlayerActionRef.current();
        }
      }
      const activeAction = playerActionRef.current;

      const activeCutscene = getActiveStoryCutscene();
      const overlayLocked =
        Boolean(activePanelRef.current) ||
        Boolean(cameoResultRef.current) ||
        k404LoungeOpenRef.current ||
        Boolean(trainCutsceneRef.current) ||
        emoteBarOpenRef.current ||
        moreMenuOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog({ includePxModal: true });
      if (overlayLocked || activeCutscene.active) {
        if (keysRef.current.size > 0) {
          keysRef.current.clear();
        }
        clearGamepadDirs();
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingCameoRef.current = null;
        if (pendingPanelTimerRef.current !== null) {
          window.clearTimeout(pendingPanelTimerRef.current);
          pendingPanelTimerRef.current = null;
        }
      }
      // Update player movement when no modal/cutscene/action locks pose
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (activeCutscene.active) {
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingCameoRef.current = null;
        av.moving = false;
        if (activeCutscene.zone === 'seaside' && Math.abs(activeCutscene.triggerX - av.x) > 3) {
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
            if (pathQueueRef.current.length === 0) {
              if (pendingHotspotRef.current) {
                const spot = pendingHotspotRef.current;
                pendingHotspotRef.current = null;
                activateHotspotRef.current(spot);
              } else if (pendingCameoRef.current) {
                const cameo = pendingCameoRef.current;
                pendingCameoRef.current = null;
                triggerSeasideCameoRef.current(cameo);
              }
            }
          } else {
            const speed = Math.min(dist, 134 * dt);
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
                if (pathQueueRef.current.length === 0) {
                  if (pendingHotspotRef.current) {
                    const spot = pendingHotspotRef.current;
                    pendingHotspotRef.current = null;
                    if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 95) {
                      activateHotspotRef.current(spot);
                    }
                  } else if (pendingCameoRef.current) {
                    const cameo = pendingCameoRef.current;
                    pendingCameoRef.current = null;
                    if (Math.hypot(av.x - cameo.x, av.y - cameo.y) < 95) {
                      triggerSeasideCameoRef.current(cameo);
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
            syncSeasideViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / SEASIDE_W) * m.scrollW - m.clientW / 2)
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
            syncSeasideViewportRef.current(false);
          }
        }
        const footSurface =
          (av.x >= 340 && av.x <= 468 && av.y <= 296) || av.x <= 146 || av.x >= 480
            ? 'wood'
            : 'sand';
        soundEngine.playFootstep(footSurface);
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // Smooth collision-aware companion pet follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 84 },
        SEASIDE_COLLISION,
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

      // Periodic proximity check for tag highlight (including direct enterable doors!)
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
        const amberNearDist = Math.hypot(
          av.x - SEASIDE_AMBER_ENTRANCE.walkX,
          av.y - SEASIDE_AMBER_ENTRANCE.walkY
        );
        if (amberNearDist < best) {
          best = amberNearDist;
          near = SEASIDE_AMBER_ENTRANCE.id;
        }
        for (const door of SEASIDE_DIRECT_DOORS) {
          const d = Math.hypot(av.x - door.walkX, av.y - door.walkY);
          if (d < door.radius && d <= best) {
            best = d;
            near = door.id;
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
        const shot = photo.begin(canvas);
        try {
          if (canvas.width > 0 && canvas.height > 0) {
            const ctx = shot?.ctx ?? canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(2, 0, 0, 2, 0, 0);

          const reducedMotion = isPixelcoreReducedMotion();
          const fxTimeMs = reducedMotion ? 0 : now;
          const playerSortY = activeAction ? activeAction.y : av.y;
          const postActorOverlays: Array<() => void> = [];
          const overlayDrawables: Array<{ y: number; draw: () => void }> = [
            {
              y: 256,
              draw: () =>
                drawCoastalBrassBell(
                  ctx,
                  fxTimeMs,
                  activeAction?.propId === 'lighthouse',
                  hoveredIdRef.current === 'lighthouse'
                ),
            },
            {
              y: 264,
              draw: () => {
                drawBoardwalkCafeChair(
                  ctx,
                  hoveredIdRef.current === 'cafe' || activeAction?.propId === 'otter_cafe'
                );
              },
            },
            {
              y: 336,
              draw: () =>
                drawSeasideAmberSubwayEntrance(
                  ctx,
                  106,
                  336,
                  fxTimeMs,
                  hoveredIdRef.current === 'amber_museum',
                  amberClearedRef.current
                ),
            },
            {
              y: pt.y,
              draw: () => {
                drawWorldPet(ctx, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
                if (bubbleText) {
                  postActorOverlays.push(() => drawPetSpeechBubble(ctx, pt.x, pt.y, bubbleText, now));
                }
              },
            },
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
                    Math.ceil((m.scrollL / m.scrollW) * SEASIDE_W) + 4
                  ),
                  maxX: Math.min(
                    SEASIDE_W - 4,
                    Math.floor(((m.scrollL + m.clientW) / m.scrollW) * SEASIDE_W) - 4
                  ),
                }
              : { minX: 4, maxX: SEASIDE_W - 4 };
          for (const cameo of SEASIDE_CAMEOS) {
            if (!isSeasideCameoVisible(cameo, characterRef.current.species)) continue;
            overlayDrawables.push({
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
                const resolvedName = resolveSeasideCameoName(cameo, characterRef.current.species);
                drawNb3Sprite(ctx, resolvedSpriteId, cameo.x, cameo.y, {
                  facing,
                  moving: false,
                  timeMs: now,
                  scale: 1,
                  entityKey: `seaside_${cameo.id}`,
                  shadowHalfW: 11,
                  isHovered: isHover,
                });
                if (!activeAction) {
                  const isUndiscovered = !cameoDiscoveredRef.current[cameo.id];
                  const highlighted = isHover || isNear;
                  postActorOverlays.push(() =>
                    drawCameoNamePill(
                      ctx,
                      cameo.x,
                      cameo.y,
                      resolvedName,
                      cameo.accent,
                      isUndiscovered,
                      fxTimeMs,
                      highlighted,
                      cameoVisBounds
                    )
                  );
                }
              },
            });
          }

          if (activeCutscene.active) {
            const seasideExisting = [
              { id: 'alang', x: 512, y: 266 },
              ...SEASIDE_CAMEOS.filter((c) => isSeasideCameoVisible(c, characterRef.current.species)).map((c) => ({
                id: c.altSpecies && characterRef.current.species === c.species ? c.altSpecies : c.species,
                x: c.x,
                y: c.y,
              })),
            ];
            for (const extra of buildCutsceneStageEntities({
              colMap: SEASIDE_COLLISION,
              playerX: av.x,
              playerY: av.y,
              playerSpecies: characterRef.current.species,
              existingActors: seasideExisting,
              timeMs: now,
              currentZone: 'seaside',
            })) {
              overlayDrawables.push({
                y: extra.y,
                draw: () => extra.draw(ctx),
              });
            }
          }

          renderSeasideTownScene(ctx, {
            timeMs: fxTimeMs,
            skyMode: skyModeRef.current,
            season: seasonRef.current,
            // Hide default standing player & pet inside renderSeasideTownScene so extraActors Y-sort
            // drawInteractiveWorldCharacter, companion pet, cameos & boardwalk café/bell props seamlessly
            // alongside Surf Shiba / Baby Seal AND receive seaside sunset/night lighting!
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
            reducedMotion,
            extraActors: overlayDrawables,
          });

              ctx.save();
              try {
                ctx.imageSmoothingEnabled = false;
                for (const drawOverlay of postActorOverlays) {
                  drawOverlay();
                }
                if (!shot) {
                  drawZoneStoryAndLoreOverlays(ctx, 'seaside', fxTimeMs / 1000, hoverPtRef.current);
                }
                vfxRef.current.render(ctx, fxTimeMs / 1000);
              } finally {
                ctx.restore();
              }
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
        if (pendingCameoRef.current) pendingCameoRef.current = null;
        clearPendingPanelTimer();
        if (poolDigTimerRef.current !== null) {
          window.clearTimeout(poolDigTimerRef.current);
          poolDigTimerRef.current = null;
        }
        if (biteTimerRef.current !== null) {
          window.clearTimeout(biteTimerRef.current);
          biteTimerRef.current = null;
        }
        if (fishPhaseRef.current === 'waiting') {
          fishPhaseRef.current = 'idle';
          setFishPhase('idle');
          setHookedFish(null);
        }
        if (diggingPoolRef.current !== null) {
          diggingPoolRef.current = null;
          setDiggingPool(null);
        }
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

  // Cancel pending fishing bite timer / reset active phase when switching away from play tab (e.g. Codex)
  useEffect(() => {
    if (fishTab === 'play') return;
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    if (fishPhaseRef.current === 'waiting' || fishPhaseRef.current === 'bite') {
      fishPhaseRef.current = 'idle';
      setFishPhase('idle');
      setHookedFish(null);
    }
  }, [fishTab]);

  // Deep-Sea Pier Fishing Timing-Bar Loop
  useEffect(() => {
    if (activePanel !== 'fishing' || fishTab !== 'play' || fishPhase !== 'bite' || !hookedFish) return;
    let rafId = 0;
    let disposed = false;
    let last = performance.now();
    // Speed scales gently with fish difficulty (fair & fun on mobile + desktop)
    const speedPerSec = 54 + hookedFish.difficulty * 15;

    let pausedByDialog = false;
    let pausedByTitle = false;
    let pausedByBlur = false;

    const refreshFishingPauseFlags = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      pausedByTitle =
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')));
      pausedByDialog = hasVisibleDialog('[data-seaside-inline-dialog="true"]');
    };

    const isFishingLoopPaused = () =>
      document.hidden || pausedByTitle || pausedByDialog || pausedByBlur;

    if (cursorElRef.current) {
      cursorElRef.current.style.left = `${barCursorRef.current}%`;
    }
    const tick = (now: number) => {
      rafId = 0;
      if (disposed || isFishingLoopPaused()) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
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
      if (cursorElRef.current) {
        cursorElRef.current.style.left = `${next}%`;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    const startLoop = () => {
      if (disposed || isFishingLoopPaused() || rafId !== 0) return;
      last = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };
    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const syncFishingLoop = () => {
      refreshFishingPauseFlags();
      if (isFishingLoopPaused()) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    const onWindowBlur = () => {
      pausedByBlur = true;
      stopLoop();
    };
    const onWindowFocus = () => {
      pausedByBlur = false;
      syncFishingLoop();
    };
    document.addEventListener('visibilitychange', syncFishingLoop);
    window.addEventListener('furrytown:title-screen-changed', syncFishingLoop);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    const unsubscribeDialogs = subscribeVisibleDialogs(syncFishingLoop);
    syncFishingLoop();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', syncFishingLoop);
      window.removeEventListener('furrytown:title-screen-changed', syncFishingLoop);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      unsubscribeDialogs();
      stopLoop();
    };
  }, [activePanel, fishTab, fishPhase, hookedFish]);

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

  const handleCastFishingLine = useCallback(() => {
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    soundEngine.playJump();
    setLastCatch(null);
    fishPhaseRef.current = 'waiting';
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
      fishPhaseRef.current = 'bite';
      setFishPhase('bite');
      soundEngine.playClick();
      biteTimerRef.current = null;
    }, delay);
  }, []);

  const handleReelIn = useCallback(() => {
    if (fishPhaseRef.current !== 'bite' || !hookedFish) return;
    fishPhaseRef.current = 'idle';
    const pos = barCursorRef.current;
    const hit = pos >= sweetZone.start - 2.5 && pos <= sweetZone.start + sweetZone.width + 2.5;
    if (hit) {
      const prevSave = loadSeasideSave();
      const sizeCm = rollFishSizeCm(hookedFish);
      const res = recordSeasideFishCatch(hookedFish.id, sizeCm);
      if (!res.saved) {
        setSeasideSave(res.save);
        fishPhaseRef.current = 'idle';
        setFishPhase('idle');
        soundEngine.playHurt();
        showToast('本地存储空间不足，本次渔获未能写入存档，请先清理浏览器存储后重试。');
        return;
      }
      const credit = tryAddTownHoneyCoins(hookedFish.coins, { skipArcadeMultiplier: true });
      if (!credit.ok) {
        saveSeasideSave(prevSave);
        setSeasideSave(prevSave);
        setCoins(credit.coins);
        fishPhaseRef.current = 'idle';
        setFishPhase('idle');
        soundEngine.playHurt();
        showToast('本地存储空间不足，蜜罐币入账失败，本次渔获已回滚，请先清理浏览器存储后重试。');
        return;
      }
      setSeasideSave(res.save);
      try {
        addFreshFishStock(
          hookedFish.rarity === 'legendary' || hookedFish.rarity === 'epic' ? 2 : 1
        );
        recordDailyLoopPillar('fishing');
      } catch {
        // ignore storage/loop errors
      }
      setCoins(credit.coins);
      setLastCatch({ fish: hookedFish, sizeCm, isNew: res.isNew, isRecord: res.isRecord });
      fishPhaseRef.current = 'caught';
      setFishPhase('caught');
      soundEngine.playSecretUnlock();
      koiRef.current?.splash(0.5, 0.55, '#38bdf8', 24);
      koiRef.current?.burst(0.5, 0.45, hookedFish.bodyColor, { count: 26, withPaw: res.isNew });
      if (hookedFish.rarity !== 'common') {
        koiRef.current?.victoryShower(0.5, 0.3, 36);
      }
    } else {
      soundEngine.playHurt();
      fishPhaseRef.current = 'missed';
      setFishPhase('missed');
    }
  }, [hookedFish, sweetZone, showToast]);

  // Allow Space/Enter to cast or reel inside fishing modal (ignoring Alt+Enter fullscreen hotkey & focused controls)
  useEffect(() => {
    if (activePanel !== 'fishing' || fishTab !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.documentElement.dataset.titleScreenOpen === 'true') return;
      const hasExternal = hasVisibleDialog('[data-seaside-inline-dialog="true"]');
      if (hasExternal) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable ||
          Boolean(targetEl.closest('button, a, [role="button"]')))
      ) {
        return;
      }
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
    if (isSceneClickBlocked()) return;
    blurFocusedSceneButton(sceneRootRef.current);
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * SEASIDE_W;
    const y = ((e.clientY - rect.top) / rect.height) * SEASIDE_H;

    if (tryInteractZoneStoryOrLore('seaside', x, y)) return;

    // Check pet patting click
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_SEASIDE_LINES[Math.floor(Math.random() * PET_SEASIDE_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6,'摸摸头～');
      koiRef.current?.burst(x / SEASIDE_W, y / SEASIDE_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    // Auto stand-up on empty-floor click!
    clearPlayerAction();
    // Compute obstacle-avoiding A* path to clicked point or nearest walkable shore/pier spot
    const tx = Math.max(22, Math.min(SEASIDE_W - 22, x));
    const ty = Math.max(232, Math.min(SEASIDE_H - 14, y));
    pendingHotspotRef.current = null;
    pendingCameoRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, SEASIDE_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  // Lighthouse daily starry wish
  const handleMakeSeasideWish = () => {
    const prevSave = loadSeasideSave();
    const fortune =
      SEASIDE_WISH_FORTUNES[Math.floor(Math.random() * SEASIDE_WISH_FORTUNES.length)];
    const { save, saved, rewarded } = recordDailySeasideWish(fortune);
    if (!saved) {
      setSeasideSave(save);
      soundEngine.playHurt();
      showToast('本地存储空间不足，本次灯塔祈愿未能写入存档，请先清理浏览器存储后重试。');
      return;
    }
    if (rewarded) {
      const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
      if (!credit.ok) {
        saveSeasideSave(prevSave);
        setSeasideSave(prevSave);
        setCoins(credit.coins);
        soundEngine.playHurt();
        showToast('本地存储空间不足，蜜罐币入账失败，本次灯塔祈愿已回滚，请先清理浏览器存储后重试。');
        return;
      }
      setSeasideSave(save);
      setCoins(credit.coins);
      vfxRef.current.spawnBellWave(581, 244,'星愿随灯塔光束起航！');
      vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 16);
      soundEngine.playSecretUnlock();
      koiRef.current?.victoryShower(0.5, 0.28, 38);
    } else {
      setSeasideSave(save);
      vfxRef.current.spawnBellWave(581, 244,'星愿随灯塔光束起航！');
      vfxRef.current.spawnSparkBurst(582, 72, '#fef08a', 16);
      soundEngine.playHeal();
      koiRef.current?.burst(0.5, 0.35, '#fef08a', { count: 22 });
    }
    setWishBanner({ fortune, rewarded });
  };

  // Sea-Otter Chef 阿浪 café dish tasting
  const handleTasteDish = (dish: SeasideDishDef) => {
    const prevSave = loadSeasideSave();
    const { save, saved, rewarded } = recordCafeTreat(dish.id);
    if (!saved) {
      setSeasideSave(save);
      soundEngine.playHurt();
      showToast('本地存储空间不足，本次品尝记录未能写入存档，请先清理浏览器存储后重试。');
      return;
    }
    if (rewarded) {
      const credit = tryAddTownHoneyCoins(10, { skipArcadeMultiplier: true });
      if (!credit.ok) {
        saveSeasideSave(prevSave);
        setSeasideSave(prevSave);
        setCoins(credit.coins);
        soundEngine.playHurt();
        showToast('本地存储空间不足，蜜罐币入账失败，本次品尝记录已回滚，请先清理浏览器存储后重试。');
        return;
      }
      setSeasideSave(save);
      setCoins(credit.coins);
      soundEngine.playSecretUnlock();
      koiRef.current?.burst(0.5, 0.45, dish.accent, { count: 24, withPaw: true });
    } else {
      setSeasideSave(save);
      soundEngine.playHeal();
      koiRef.current?.burst(0.5, 0.45, dish.accent, { count: 14 });
    }
    setSelectedDish({ dish, rewarded });
  };

  // Take photo snapshot
  const handleSnapshot = () => {
    if (!onTakePhoto) return;
    soundEngine.playClick();
    photo.request(canvasRef.current,'潮汐灯塔海滨镇', onTakePhoto);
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
      showToast('已换装【K404 星穹幻影专列】涂装！观景车窗与站台专列已同步升级');
    } else {
      soundEngine.playClick();
      koiRef.current?.burst(0.22, 0.52, '#38bdf8', { count: 18 });
      showToast('已切换回经典【普通观海列车】蓝白涂装！');
    }
  }, [trainSkin, showToast]);

  const handleReturnToStation = (scenic = true) => {
    setActivePanel(null);
    setMoreMenuOpen(false);
    if (scenic) {
      if (trainCutsceneRef.current === 'departure') return;
      soundEngine.playClick();
      trainExitCommittedRef.current = false;
      trainCutsceneRef.current = 'departure';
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
  const beachcombRewardsLeft = Math.max(
    0,
    MAX_DAILY_BEACHCOMB_REWARDS -
      (seasideSave.beachcombDate === todayKey ? (seasideSave.beachcombRewardedToday ?? 0) : 0)
  );
  const discoveredTreasureCount = Object.keys(seasideSave.treasures).length;
  const caughtFishSpeciesCount = Object.keys(seasideSave.caughtFish).length;
  const seasonMeta = getTownSeasonMeta(season);
  const musicOn = !bgmStatus.muted && bgmStatus.playing;

  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '落日' : '星夜';

  const exploreTotal = SEASIDE_EXPLORE_SPOTS.length;
  const exploreCount = exploreState.discoveredIds.length;
  const exploreComplete = exploreCount >= exploreTotal;
  const remainingExploreSpots = SEASIDE_EXPLORE_SPOTS.filter(
    (sp) => !exploreState.discoveredIds.includes(sp.id)
  ).map((sp) =>
    sp.id === 'lighthouse' ? (lighthouseCleared ? '星光灯塔' : '雾海灯塔') : sp.label
  );
  const exploreTitle = exploreComplete
    ? `海滨镇全部 ${exploreTotal} 处地标已探索圆满（+20 蜜罐币奖励已领取）`
    : `海滨镇探索进度 ${exploreCount}/${exploreTotal}（全部探索奖励 +20 蜜罐币）\n未探索：${remainingExploreSpots.join('、')}`;

  // Determine which floating SVG tags to show (hidden while physical playerAction is active!)
  const visibleTags = playerAction
    ? []
    : SEASIDE_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  return (
    <div
      ref={sceneRootRef}
      data-px-theme="seaside"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#0c1d30]"
    >
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES!) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-sky-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="coastal_water"
            width={SEASIDE_W * 2}
            height={SEASIDE_H * 2}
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
                x: ((e.clientX - rect.left) / rect.width) * SEASIDE_W,
                y: ((e.clientY - rect.top) / rect.height) * SEASIDE_H,
              };
            }}
            onMouseLeave={() => {
              hoverPtRef.current = null;
            }}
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
                if (isSceneClickBlocked()) return;
                blurFocusedSceneButton(sceneRootRef.current);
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
                    ? '星光灯塔（已净化）'
                    : '雾海灯塔（迷雾异象）'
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

            {/* Outdoor boardwalk café chair & barrel table quick-sit hitbox (cleanly separated from Café doorway & brass bell!) */}
            <rect
              x="547"
              y="250"
              width="20"
              height="22"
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
            >
              <title>海港铜钟 · 敲钟祈福</title>
            </rect>

            {/* Compact Arcade-Hall-Style Floating Tags */}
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
              const isLh = sp.id === 'lighthouse';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedEmoji = isLh ? '✦' : '◆';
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
                  ?'已净化 · 每日海风星愿 +15 蜜罐币'
                  :'1998 失落17分钟 · 每日星愿 +15 蜜罐币'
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
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : SEASIDE_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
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
                    x={cx - boxW / 2 + 1.1}
                    y={ty + 1.2}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#081424"
                    opacity="0.65"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill={isLh && !lighthouseCleared ? '#0b1e28' : '#0e2238'}
                    fillOpacity={isFocused ? '0.98' : '0.92'}
                    stroke={isFocused ? resolvedAccent : isLh ? resolvedAccent : '#38bdf8'}
                    strokeWidth={isFocused ? '1.15' : '0.85'}
                  />
                  <rect
                    x={cx - boxW / 2 + 0.8}
                    y={ty + 0.7}
                    width={Math.max(2, boxW - 1.6)}
                    height={0.65}
                    fill="#bae6fd"
                    opacity="0.3"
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
              onMouseEnter={() => setHoveredId('door_cafe')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'door_cafe' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                if (isSceneClickBlocked()) return;
                blurFocusedSceneButton(sceneRootRef.current);
                markSeasideSpotDiscovered('cafe');
                soundEngine.playDoorOpen();
                onChangeZone('seaside_cafe');
              }}
            >
              <rect x="527" y="223" width="20" height="34" rx="3" fill="transparent">
                <title>进入浪花海鲜小馆内（可按 E）</title>
              </rect>
              {!playerAction &&
                (!visWorldX.clipped || (537 >= visWorldX.min + 4 && 537 <= visWorldX.max - 4)) &&
                (showAllTags ||
                  hoveredId === 'door_cafe' ||
                  nearbyId === 'door_cafe' ||
                  nearbyId === 'cafe') &&
                (() => {
                  const boxW = 52;
                  const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                  const cxMax = visWorldX.clipped
                    ? visWorldX.max - boxW / 2 - 6
                    : SEASIDE_W - boxW / 2 - 5;
                  const cx =
                    cxMin <= cxMax
                      ? Math.max(cxMin, Math.min(cxMax, 537))
                      : (visWorldX.min + visWorldX.max) / 2;
                  return (
                    <>
                      <rect
                        x={cx - boxW / 2}
                        y="211"
                        width={boxW}
                        height="11"
                        rx="3"
                        fill="#451a03"
                        fillOpacity="0.92"
                        stroke={hoveredId === 'door_cafe' || nearbyId === 'door_cafe' ? '#fef08a' : '#f59e0b'}
                        strokeWidth={hoveredId === 'door_cafe' || nearbyId === 'door_cafe' ? '1.0' : '0.75'}
                      />
                      <text
                        x={cx}
                        y="218.4"
                        textAnchor="middle"
                        fontSize="5.2"
                        fontWeight="800"
                        fill="#fef3c7"
                        style={{ userSelect: 'none' }}
                      >
                        {nearbyId === 'door_cafe' ? '[E] 进小馆内' : '进小馆内'}
                      </text>
                    </>
                  );
                })()}
            </g>
            <g
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('door_lighthouse')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'door_lighthouse' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                if (isSceneClickBlocked()) return;
                blurFocusedSceneButton(sceneRootRef.current);
                markSeasideSpotDiscovered('lighthouse');
                soundEngine.playDoorOpen();
                onChangeZone('lighthouse_interior');
              }}
            >
              <rect x="571" y="163" width="22" height="24" rx="3" fill="transparent">
                <title>{lighthouseCleared ?'进入星光灯塔内（可按 E）':'进入雾海灯塔内（可按 E）'}</title>
              </rect>
              {!playerAction &&
                (!visWorldX.clipped || (584 >= visWorldX.min + 4 && 584 <= visWorldX.max - 4)) &&
                (showAllTags ||
                  hoveredId === 'door_lighthouse' ||
                  nearbyId === 'door_lighthouse' ||
                  nearbyId === 'lighthouse') &&
                (() => {
                  const boxW = 62;
                  const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                  const cxMax = visWorldX.clipped
                    ? visWorldX.max - boxW / 2 - 6
                    : SEASIDE_W - boxW / 2 - 5;
                  const cx =
                    cxMin <= cxMax
                      ? Math.max(cxMin, Math.min(cxMax, 584))
                      : (visWorldX.min + visWorldX.max) / 2;
                  return (
                    <>
                      <rect
                        x={cx - boxW / 2}
                        y="151"
                        width={boxW}
                        height="11"
                        rx="3"
                        fill={lighthouseCleared ? '#1e1b4b' : '#0b222a'}
                        fillOpacity="0.92"
                        stroke={
                          hoveredId === 'door_lighthouse' || nearbyId === 'door_lighthouse'
                            ? '#ffffff'
                            : lighthouseCleared
                              ? '#fde047'
                              : '#5eead4'
                        }
                        strokeWidth={hoveredId === 'door_lighthouse' || nearbyId === 'door_lighthouse' ? '1.0' : '0.75'}
                      />
                      <text
                        x={cx}
                        y="158.4"
                        textAnchor="middle"
                        fontSize="5.2"
                        fontWeight="800"
                        fill={lighthouseCleared ? '#fef08a' : '#ccfbf1'}
                        style={{ userSelect: 'none' }}
                      >
                        {nearbyId === 'door_lighthouse'
                          ? lighthouseCleared
                            ? '[E] 进星光灯塔'
                            : '[E] 进雾海灯塔'
                          : lighthouseCleared
                            ? '进星光灯塔'
                            : '进雾海灯塔'}
                      </text>
                    </>
                  );
                })()}
            </g>

            {/* SUB-0 Underground Amber Museum Physical Entrance Hitbox & Floating Tag */}
            <g
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('amber_museum')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'amber_museum' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                handleHotspotClick(SEASIDE_AMBER_ENTRANCE);
              }}
            >
              <rect x="76" y="292" width="60" height="48" rx="4" fill="transparent">
                <title>{amberCleared ? '第0号展厅（已共鸣）' : '第0号展厅 · SUB-0 入口'}</title>
              </rect>
              {!playerAction &&
                (!visWorldX.clipped || (106 >= visWorldX.min + 4 && 106 <= visWorldX.max - 4)) &&
                (showAllTags || hoveredId === 'amber_museum' || nearbyId === 'amber_museum') &&
                (() => {
                  const isNearAmber = nearbyId === 'amber_museum';
                  const isHoverAmber = hoveredId === 'amber_museum';
                  const amberLabel = amberCleared
                    ? '第0号展厅（已共鸣）'
                    : '第0号展厅 · SUB-0 入口';
                  const tagText = isNearAmber ? `[E] ${amberLabel}` : amberLabel;
                  const boxW = Math.min(118, measureCompactTagWidth(tagText, 5.2));
                  const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
                  const cxMax = visWorldX.clipped
                    ? visWorldX.max - boxW / 2 - 6
                    : SEASIDE_W - boxW / 2 - 5;
                  const cx =
                    cxMin <= cxMax
                      ? Math.max(cxMin, Math.min(cxMax, SEASIDE_AMBER_ENTRANCE.tagX))
                      : (visWorldX.min + visWorldX.max) / 2;
                  const ty = SEASIDE_AMBER_ENTRANCE.tagY;
                  const borderCol =
                    isHoverAmber || isNearAmber
                      ? '#fef08a'
                      : amberCleared
                        ? '#fbbf24'
                        : '#c084fc';
                  return (
                    <>
                      <rect
                        x={cx - boxW / 2 + 1.1}
                        y={ty + 1.2}
                        width={boxW}
                        height="11.5"
                        rx="0"
                        fill="#090712"
                        opacity="0.68"
                      />
                      <rect
                        x={cx - boxW / 2}
                        y={ty}
                        width={boxW}
                        height="11.5"
                        rx="0"
                        fill={amberCleared ? '#2d1c0a' : '#1b102a'}
                        fillOpacity="0.95"
                        stroke={borderCol}
                        strokeWidth={isHoverAmber || isNearAmber ? '1.1' : '0.85'}
                      />
                      <polygon
                        points={`${cx - 2.3},${ty + 11.5} ${cx + 2.3},${ty + 11.5} ${cx},${ty + 14.2}`}
                        fill={borderCol}
                      />
                      <text
                        x={cx}
                        y={ty + 7.6}
                        textAnchor="middle"
                        fontSize="5.2"
                        fontWeight="800"
                        fill={amberCleared ? '#fef3c7' : '#f3e8ff'}
                        style={{ userSelect: 'none' }}
                      >
                        {tagText}
                      </text>
                    </>
                  );
                })()}
            </g>

            {/* Cross-Scene Friend Cameo Hitboxes (tight sprite bounds on pier so fishing clicks never get swallowed) */}
            {SEASIDE_CAMEOS.filter((cm) => isSeasideCameoVisible(cm, character.species)).map((cm) => {
              const isPierCameo =
                cm.id === 'seaside_pier_sunset_banter' || cm.id === 'seaside_lingxun_windchime';
              const hitHalfW = isPierCameo ? 11 : 17;
              const hitTop = isPierCameo ? 40 : 48;
              const hitH = isPierCameo ? 40 : 50;
              return (
                <rect
                  key={cm.id}
                  x={cm.x - hitHalfW}
                  y={cm.y - hitTop}
                  width={hitHalfW * 2}
                  height={hitH}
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
                  <title>{resolveSeasideCameoName(cm, character.species)}</title>
                </rect>
              );
            })}
          </svg>

          {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
          <KoiParticleOverlay ref={koiRef} zIndexClass="z-10" />
        </div>
      </div>

      {/* ========== PORTRAIT-MOBILE EDGE PAN CHEVRONS ========== */}
      {!trainCutscene && !activePanel && !k404LoungeOpen && !cameoResult && canPan.left && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
            soundEngine.playClick();
            panBy(-1);
          }}
          aria-label="向左滑动查看场景"
          className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {!trainCutscene && !activePanel && !k404LoungeOpen && !cameoResult && canPan.right && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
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
      {!trainCutscene && !activePanel && !k404LoungeOpen && !cameoResult && (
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

      {/* ========== SCENIC COASTAL EXPRESS TRAIN WINDOW CUTSCENE ========== */}
      {trainCutscene &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="观海专列过场"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope fixed inset-0 z-[70] flex items-center justify-center bg-[#120906]"
          >
            <div className="relative aspect-video w-[min(100%,calc(100dvh*16/9))] h-auto max-h-full overflow-hidden">
              <canvas
                ref={trainCanvasRef}
                width={SEASIDE_W * 2}
                height={SEASIDE_H * 2}
                className="pixel-art block h-full w-full"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.5rem,var(--safe-bottom))] flex flex-col items-center gap-1.5 pr-[max(0.625rem,var(--safe-right))] pl-[max(0.625rem,var(--safe-left))] sm:bottom-[max(1.25rem,var(--safe-bottom))] sm:gap-2 sm:pr-[max(1rem,var(--safe-right))] sm:pl-[max(1rem,var(--safe-left))]">
                <div className="px-hud-bar pointer-events-auto max-w-full gap-2 px-3 py-1.5 sm:gap-3 sm:px-4 sm:py-2">
                  <PixelUiIcon name={trainSkin === 'k404_express' ? 'sparkle' : 'compass'} size={15} />
                  <div className="min-w-0 text-[11px] leading-snug font-black text-[var(--px-fg)] sm:text-xs md:text-sm">
                    {trainSkin === 'k404_express'
                      ? trainCutscene === 'arrival'
                        ? 'K404 星穹幻影专列巡航中 · 正在穿越星海极光驶向潮汐灯塔海滨镇…'
                        : 'K404 星穹幻影专列返程中 · 正在沿着星辉海岸线驶回森林车站…'
                      : trainCutscene === 'arrival'
                        ? `${EDITION.isPureGame ? '福瑞观海专列' : '东东观海专列'}行驶中 · 正在穿越松林驶向潮汐灯塔海滨镇…`
                        : `${EDITION.isPureGame ? '福瑞观海专列' : '东东观海专列'}返程中 · 正在沿着海岸线驶回森林车站…`}
                  </div>
                  <button
                    type="button"
                    onClick={() => finishTrainCutscene('skip')}
                    className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1"
                  >
                    <span>{trainCutscene === 'arrival' ? '跳过' : '立即返回'}</span>
                    <PixelUiIcon name="play" size={12} />
                  </button>
                </div>
                <div className="h-1.5 w-40 overflow-hidden rounded-full bg-black/50 sm:w-48">
                  <div
                    ref={trainProgressBarRef}
                    className="h-full rounded-full bg-amber-300 transition-[width] duration-75"
                    style={{ width: '0%' }}
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {playerAction && !trainCutscene && !activePanel && !k404LoungeOpen && (
        <div className="pointer-events-none fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center justify-center max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <div className="px-hud-bar pointer-events-auto max-w-full min-w-0 flex-wrap justify-center gap-1.5 px-3 py-1.5">
            <span className="max-w-full min-w-0 truncate text-xs font-black whitespace-nowrap text-[var(--px-fg)]">
              {playerAction.label}
            </span>
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={(e) => {
                  blurOnMouseClick(e);
                  handleSecondaryAction();
                }}
                className="px-btn px-btn-accent"
              >
                {playerAction.secondaryLabel}
              </button>
            )}
            {(playerAction.propId === 'fishing_pier' || playerAction.propId === 'fishing_pier_skip') && (
              <button
                type="button"
                onClick={(e) => {
                  blurOnMouseClick(e);
                  soundEngine.playClick();
                  setFishTab('play');
                  setActivePanel('fishing');
                }}
                className="px-btn px-btn-accent inline-flex items-center gap-1"
              >
                <PixelUiIcon name="compass" size={13} />
                <span>深海垂钓</span>
              </button>
            )}
            {playerAction.durationMs === undefined && (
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
      {toastMsg &&
        !trainCutscene &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            data-px-theme="seaside"
            className={`pixel-ui-scope pointer-events-none fixed left-1/2 z-[80] w-[min(calc(100%-1.5rem),440px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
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
              blurOnMouseClick(e);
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
              blurOnMouseClick(e);
              handleReturnToStation(true);
            }}
            aria-label="乘观景专列回森林车站"
            title="乘观景专列回森林车站"
            className="px-btn shrink-0 max-sm:gap-0.5 max-sm:px-1"
          >
            <PixelUiIcon name="door" size={14} />
            <span className="hidden min-[390px]:inline">返回</span>
          </button>

          <span
            title={`当前位置 · 称号：${equippedTitleLabel || '海滨旅人'}`}
            className="px-plate min-w-0 overflow-hidden max-sm:gap-1 max-sm:px-1"
          >
            <span className="hidden min-w-0 items-center gap-1 overflow-hidden min-[430px]:inline-flex">
              <PixelUiIcon name="compass" size={13} />
              <span className="min-w-0 truncate">灯塔镇</span>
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
            title={showAllTags ? '隐藏场景标签' : '显示场景标签'}
            aria-label={showAllTags ? '隐藏场景标签' : '显示场景标签'}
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
              setMoreMenuOpen((v) => !v);
            }}
            data-active={moreMenuOpen ? 'true' : undefined}
            title={moreMenuOpen ? '收起菜单' : '更多工具'}
            aria-label={moreMenuOpen ? '收起菜单' : '更多工具'}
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
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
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

      {/* ========== UNIFIED "更多" COLLAPSED DRAWER ========== */}
      {moreMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="潮汐灯塔海滨镇快捷工具"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/60 md:items-start md:justify-end md:bg-black/30 md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setMoreMenuOpen(false))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal safe-pb max-h-[calc(100%-16px)] w-full max-w-sm [@media(max-height:520px)]:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="compass" size={15} className="shrink-0" />
                <span className="truncate">潮汐灯塔海滨镇 · 快捷工具</span>
              </div>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="关闭"
                className="px-close shrink-0"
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
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="treasure" size={16} />
                <span className="tabular-nums">赶海 ({discoveredTreasureCount}/12)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  markSeasideSpotDiscovered('pier');
                  setFishTab('play');
                  setActivePanel('fishing');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="compass" size={16} />
                <span className="tabular-nums">垂钓 ({caughtFishSpeciesCount}/10)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  markSeasideSpotDiscovered('lighthouse');
                  setActivePanel('lighthouse');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="star" size={16} />
                <span>灯塔星愿</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  markSeasideSpotDiscovered('cafe');
                  setActivePanel('cafe');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="honey" size={16} />
                <span>海獭小馆</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  const next = cycleTownSeason();
                  setSeason(next);
                  showToast(`✦ 已切换海滨季节：${getTownSeasonMeta(next).label}`);
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name={season} size={16} />
                <span>季节：{seasonMeta.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setEmoteBarOpen(true);
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="emote" size={16} />
                <span>快捷表情</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  onOpenStudio('character');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="dressup" size={16} />
                <span>角色换装</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playCatMeow();
                  onOpenStudio('pet');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
              >
                <PixelUiIcon name="pet" size={16} />
                <span>萌宠装扮</span>
              </button>

              {onTakePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleSnapshot();
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name="camera" size={16} />
                  <span>海滨留影</span>
                </button>
              )}

              {railwayUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleToggleTrainSkin();
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name={trainSkin === 'k404_express' ? 'sparkle' : 'decor'} size={16} />
                  <span>{trainSkin === 'k404_express' ? '切普通涂装' : '换K404涂装'}</span>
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
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name="arcade" size={16} />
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
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name="jukebox" size={16} />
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
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name="trophy" size={16} />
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
                  className="px-btn flex min-h-[54px] flex-col gap-1 px-2 py-2"
                >
                  <PixelUiIcon name="guide" size={16} />
                  <span>玩法指南</span>
                </button>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 1: 赶海寻宝 & 12种海岸贝壳图鉴
         ======================================================================== */}
      {activePanel === 'beachcomb' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="潮汐赶海滩"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="treasure" size={16} className="shrink-0" />
                <span className="truncate">潮汐赶海滩 · 贝壳寻宝图鉴</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-[var(--px-fg)]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[var(--px-muted)]">
                <span className="tabular-nums">
                  已收集 {discoveredTreasureCount} / {SEASIDE_TREASURES.length} 种 · 累计赶海 {seasideSave.totalBeachcombs} 次 · 今日宝藏币 {beachcombRewardsLeft}/{MAX_DAILY_BEACHCOMB_REWARDS}
                </span>
                <span className="px-plate inline-flex items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name="honey" size={11} />
                  <span className="tabular-nums">{coins}</span>
                </span>
              </div>
              {/* 3 Interactive Shimmering Tide Pools */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { idx: 0, title:'西侧寄居蟹潮池', emoji:'◆', desc:'礁石微浪 · 沙蟹藏身'},
                  { idx: 1, title:'中央星砂珍珠池', emoji:'◆', desc:'晶亮潮水 · 珠光闪烁'},
                  { idx: 2, title:'东侧珊瑚海玻璃池', emoji:'◆', desc:'海草轻摇 · 漂流宝藏'},
                ].map((pool) => {
                  const isDigging = diggingPool === pool.idx;
                  return (
                    <button
                      key={pool.idx}
                      type="button"
                      disabled={diggingPool !== null}
                      onClick={() => triggerPoolDig(pool.idx)}
                      className={`px-card cursor-pointer p-2.5 text-left transition hover:brightness-105 ${
                        isDigging ? 'ring-2 ring-[var(--px-accent)]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <PixelUiIcon
                          name={pool.idx === 1 ? 'sparkle' : pool.idx === 2 ? 'star' : 'treasure'}
                          size={18}
                        />
                        <span className="px-plate shrink-0 text-[10px]">
                          {isDigging ? '翻找中…' : '点击挖掘'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-black text-[var(--px-fg)]">{pool.title}</div>
                      <div className="text-[10px] font-semibold text-[var(--px-muted)]">{pool.desc}</div>
                    </button>
                  );
                })}
              </div>

              {/* Latest Treasure Showcase */}
              {lastTreasure && (
                <div className="px-card border-[var(--px-accent)] p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[3px] border-2 border-[var(--px-frame)] bg-[var(--px-head-bg)] text-2xl">
                      <PixelUiIcon name={getSeasideItemIcon(lastTreasure.item.rarity, 'treasure')} size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-[var(--px-fg)]">{lastTreasure.item.name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: TOWN_RARITY_META[lastTreasure.item.rarity].bgColor,
                            color: TOWN_RARITY_META[lastTreasure.item.rarity].textColor,
                          }}
                        >
                          {TOWN_RARITY_META[lastTreasure.item.rarity].label}
                        </span>
                        {lastTreasure.isNew && (
                          <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                            NEW 新发现!
                          </span>
                        )}
                        {lastTreasure.coinsEarned > 0 ? (
                          <span className="ml-auto inline-flex items-center gap-0.5 text-xs font-black text-amber-700 tabular-nums">
                            <span>+{lastTreasure.coinsEarned}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </span>
                        ) : (
                          <span className="ml-auto rounded bg-sky-900/80 px-1.5 py-0.5 text-[10px] font-black text-sky-100">
                            {lastTreasure.dailyCapped
                              ? `今日 ${MAX_DAILY_BEACHCOMB_REWARDS} 次宝藏币已满 · 图鉴正常收录`
                              : '图鉴已收录'}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[var(--px-muted)]">{lastTreasure.item.lore}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* 12-Item Shell & Treasure Collection Book */}
              <div>
                <div className="mb-1.5 inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)] tabular-nums">
                  <PixelUiIcon name="book" size={13} />
                  <span>
                    海滨潮汐珍藏册 ({discoveredTreasureCount}/{SEASIDE_TREASURES.length})
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SEASIDE_TREASURES.map((item) => {
                    const count = seasideSave.treasures[item.id] ?? 0;
                    const owned = count > 0;
                    const meta = TOWN_RARITY_META[item.rarity];
                    return (
                      <div
                        key={item.id}
                        className={`px-card p-2 ${owned ? '' : 'opacity-65'}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center">
                            {owned ? (
                              <PixelUiIcon name={getSeasideItemIcon(item.rarity, 'treasure')} size={15} />
                            ) : (
                              <PixelUiIcon name="lock" size={13} />
                            )}
                          </span>
                          <span
                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums"
                            style={{ backgroundColor: meta.bgColor, color: meta.textColor }}
                          >
                            <span>
                              {meta.label} · {item.coins}
                            </span>
                            <PixelUiIcon name="honey" size={10} />
                          </span>
                        </div>
                        <div className="mt-1 truncate text-xs font-black text-[var(--px-fg)]">
                          {owned ? item.name : '未发现宝藏'}
                        </div>
                        <div className="line-clamp-2 text-[10px] font-medium text-[var(--px-muted)]">
                          {owned ? item.lore : '去潮池中多翻找几次就会遇见它～'}
                        </div>
                        {owned && (
                          <div className="mt-1 text-[10px] font-black text-sky-800 tabular-nums">已拾取 ×{count}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 2: 深海栈桥垂钓 (Interactive 1-Button Timing-Bar + Codex)
         ======================================================================== */}
      {activePanel === 'fishing' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="深海灯塔栈桥海钓挑战"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="compass" size={16} className="shrink-0" />
                <span className="truncate">深海灯塔栈桥 · 海钓挑战</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnMouseClick(e);
                    soundEngine.playClick();
                    setFishTab((t) => (t === 'play' ? 'codex' : 'play'));
                  }}
                  className="px-btn inline-flex items-center gap-1 tabular-nums"
                >
                  {fishTab === 'play' ? (
                    <>
                      <PixelUiIcon name="book" size={13} />
                      <span className="hidden sm:inline">图鉴 ({caughtFishSpeciesCount}/10)</span>
                      <span className="sm:hidden">{caughtFishSpeciesCount}/10</span>
                    </>
                  ) : (
                    <>
                      <PixelUiIcon name="compass" size={13} />
                      <span>垂钓</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActivePanel(null);
                  }}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5 text-[var(--px-fg)]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[var(--px-muted)]">
                <span className="tabular-nums">
                  图鉴 {caughtFishSpeciesCount}/{SEASIDE_FISH.length} · 累计渔获 {seasideSave.totalCatches} 条
                </span>
                <span className="px-plate inline-flex items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name="honey" size={11} />
                  <span className="tabular-nums">{coins}</span>
                </span>
              </div>
              {fishTab === 'play' ? (
                <div className="space-y-3">
                  {/* Ocean Pier Timing Arena */}
                  <div className="rounded-[4px] border-2 border-[var(--px-ink)] bg-gradient-to-b from-[#0b2a4a] via-[#0e426b] to-[#0a233d] p-4 text-center text-sky-100">
                    <div className="text-xs font-black text-cyan-200">
                      {fishPhase ==='idle'&&'海面波光粼粼，抛下浮标等待深海大鱼吧！'}
                      {fishPhase ==='waiting'&&'浮标随浪轻晃……屏住呼吸等待咬钩信号！'}
                      {fishPhase ==='bite'&&'鱼咬钩啦！趁浮标经过金色捕捞区立刻拉杆！（空格 / 点击）'}
                      {fishPhase ==='caught'&&'漂亮拉杆！成功钓起深海渔获！'}
                      {fishPhase ==='missed'&&'差一点点！鱼儿摆摆尾巴溜回海浪里了，再来一竿！'}
                    </div>

                    {/* Visual Timing Bar */}
                    <div className="relative mx-auto mt-4 h-10 w-full max-w-md overflow-hidden rounded-[3px] border-2 border-sky-300/60 bg-[#07182b]">
                      <div className="absolute inset-0 flex justify-between px-3 opacity-25">
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                          <div key={i} className="h-full w-px bg-sky-200" />
                        ))}
                      </div>

                      {fishPhase === 'bite' && (
                        <div
                          className="absolute top-1 bottom-1 rounded-[2px] border-2 border-amber-300 bg-amber-400/35"
                          style={{
                            left: `${sweetZone.start}%`,
                            width: `${sweetZone.width}%`,
                          }}
                        />
                      )}

                      {fishPhase === 'bite' && (
                        <div
                          ref={cursorElRef}
                          className="absolute top-0.5 bottom-0.5 w-3 -translate-x-1/2 rounded-[2px] border border-white bg-rose-500"
                          style={{ left: `${barCursorRef.current}%` }}
                        />
                      )}

                      {fishPhase === 'waiting' && (
                        <div className="flex h-full items-center justify-center gap-2 text-xs font-black text-cyan-200 animate-pulse">
                          <PixelUiIcon name="compass" size={13} />
                          <span>浮标感应中……</span>
                        </div>
                      )}
                      {fishPhase === 'idle' && (
                        <div className="flex h-full items-center justify-center text-xs font-bold text-sky-200/80">
                          点击下方「抛竿垂钓」开始深海海钓
                        </div>
                      )}
                      {fishPhase === 'caught' && lastCatch && (
                        <div className="flex h-full items-center justify-center gap-2 text-sm font-black text-amber-200 tabular-nums">
                          <PixelUiIcon name={getSeasideItemIcon(lastCatch.fish.rarity, 'fish')} size={16} />
                          <span>
                            {lastCatch.fish.name} · {lastCatch.sizeCm} cm · +{lastCatch.fish.coins} 蜜罐币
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
                          onClick={(e) => {
                            blurOnMouseClick(e);
                            handleReelIn();
                          }}
                          className="px-btn px-btn-accent inline-flex items-center gap-1.5 px-8 py-2.5 text-sm"
                        >
                          <PixelUiIcon name="sparkle" size={14} />
                          <span>立刻拉杆收线！</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={fishPhase === 'waiting'}
                          onClick={(e) => {
                            blurOnMouseClick(e);
                            handleCastFishingLine();
                          }}
                          className="px-btn px-btn-accent inline-flex items-center gap-1.5 px-7 py-2.5 text-sm disabled:opacity-55"
                        >
                          <PixelUiIcon name={fishPhase === 'waiting' ? 'clock' : 'play'} size={14} />
                          <span>
                            {fishPhase === 'waiting'
                              ? '等待鱼儿咬钩…'
                              : fishPhase === 'idle'
                                ? '抛竿垂钓'
                                : '再抛一竿'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Caught Fish Detail Card */}
                  {lastCatch && (
                    <div className="px-card border-[var(--px-accent)] p-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[3px] border-2 border-[var(--px-frame)] bg-[var(--px-head-bg)] text-2xl">
                          <PixelUiIcon name={getSeasideItemIcon(lastCatch.fish.rarity, 'fish')} size={24} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-[var(--px-fg)]">{lastCatch.fish.name}</span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{
                                backgroundColor: TOWN_RARITY_META[lastCatch.fish.rarity].bgColor,
                                color: TOWN_RARITY_META[lastCatch.fish.rarity].textColor,
                              }}
                            >
                              {TOWN_RARITY_META[lastCatch.fish.rarity].label}
                            </span>
                            <span className="px-plate text-[10px] tabular-nums">
                              {lastCatch.sizeCm} cm
                            </span>
                            {lastCatch.isNew && (
                              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                                NEW 图鉴解锁!
                              </span>
                            )}
                            {!lastCatch.isNew && lastCatch.isRecord && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                                <PixelUiIcon name="trophy" size={11} />
                                <span>破纪录!</span>
                              </span>
                            )}
                            <span className="ml-auto inline-flex items-center gap-0.5 text-xs font-black text-amber-700 tabular-nums">
                              <span>+{lastCatch.fish.coins}</span>
                              <PixelUiIcon name="honey" size={12} />
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-[var(--px-muted)]">{lastCatch.fish.lore}</p>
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
                        className={`px-card p-2.5 ${owned ? '' : 'opacity-65'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center">
                              {owned ? (
                                <PixelUiIcon name={getSeasideItemIcon(fish.rarity, 'fish')} size={16} />
                              ) : (
                                <PixelUiIcon name="lock" size={14} />
                              )}
                            </span>
                            <div>
                              <div className="text-xs font-black text-[var(--px-fg)]">
                                {owned ? fish.name : '未知深海鱼种'}
                              </div>
                              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)] tabular-nums">
                                <span>
                                  难度 {'★'.repeat(fish.difficulty)} · {fish.coins}
                                </span>
                                <PixelUiIcon name="honey" size={10} />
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
                        <p className="mt-1.5 text-[11px] font-medium text-[var(--px-muted)]">
                          {owned ? fish.lore : '在深海栈桥继续抛竿就有机会遇见它！'}
                        </p>
                        {rec && (
                          <div className="mt-1 flex items-center gap-3 text-[10px] font-black text-sky-800 tabular-nums">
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
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 3: 潮汐灯塔观星台 (Panoramic Sky Switch + Daily 海风星愿)
         ======================================================================== */}
      {activePanel === 'lighthouse' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="灯塔顶层观景台"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-px-theme="lighthouse"
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name={lighthouseCleared ? 'sparkle' : 'star'} size={16} className="shrink-0" />
                <span className="truncate">
                  {lighthouseCleared ? '星光灯塔（已净化）· 顶层观景台' : '雾海灯塔（迷雾异象）· 顶层观景台'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-[var(--px-fg)]">
              {/* Atmospheric Panoramic Sky Deck Card */}
              <div
                className={`rounded-[4px] border-2 border-[var(--px-ink)] p-4 text-center ${
                  skyMode === 'night'
                    ? 'bg-gradient-to-b from-[#08132e] via-[#132c59] to-[#19406e] text-sky-100'
                    : skyMode === 'sunset'
                      ? 'bg-gradient-to-b from-[#4a2b69] via-[#c4566a] to-[#f4a259] text-amber-50'
                      : 'bg-gradient-to-b from-[#1e78c8] via-[#4cb2e8] to-[#9de0fa] text-slate-900'
                }`}
              >
                <div className="text-2xl">
                  {skyMode ==='night'?'✦': skyMode ==='sunset'?'✦':'✦'}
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
                      : `海面闪烁细碎银光，从观景栏杆可以一眼望见${EDITION.isPureGame ? '福瑞观海车站' : '东东观海车站'}与赶海潮池。`}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onCycleSky();
                    }}
                    className="px-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                  >
                    <PixelUiIcon
                      name={skyMode === 'day' ? 'sunset' : skyMode === 'sunset' ? 'star' : 'sun'}
                      size={14}
                    />
                    <span>切换天色（{skyLabel}）</span>
                  </button>
                </div>
              </div>

              {/* Daily Sea-Breeze Starry Wish */}
              <div className="px-card p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 text-xs font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>每日海风星愿</span>
                    </div>
                    <div className="text-[11px] font-bold text-[var(--px-muted)]">
                      {wishedToday
                        ?'今日星愿奖励已领取（+15 蜜罐币），仍可随时向海风许愿'
                        :'对着灯塔光束许下今日心愿，领取 +15 蜜罐币 海滨星愿礼！'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleMakeSeasideWish}
                    className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1 px-3.5 py-2 text-xs"
                  >
                    <PixelUiIcon name={wishedToday ? 'star' : 'sparkle'} size={13} />
                    <span className="tabular-nums">{wishedToday ? '再许一愿' : '许愿 +15'}</span>
                    {!wishedToday && <PixelUiIcon name="honey" size={12} />}
                  </button>
                </div>

                {(wishBanner || seasideSave.lastWishFortune) && (
                  <div className="px-card mt-2.5 border-[var(--px-accent)] p-2.5 text-xs font-bold text-[var(--px-fg)]">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-black text-[var(--px-accent)]">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="fortune" size={12} />
                        <span>灯塔海风签诗</span>
                      </span>
                      {wishBanner?.rewarded && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <PixelUiIcon name="sparkle" size={12} />
                          <span>首次许愿 +15</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed">
                      「{wishBanner?.fortune ?? seasideSave.lastWishFortune}」
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 4: 浪花海鲜小馆 (Furry Sea-Otter Chef 阿浪)
         ======================================================================== */}
      {activePanel === 'cafe' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="浪花海鲜小馆"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="honey" size={16} className="shrink-0" />
                <span className="truncate">浪花海鲜小馆 · 海獭店长阿浪</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActivePanel(null);
                }}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-[var(--px-fg)]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[var(--px-muted)]">
                <span className="tabular-nums">
                  今日迎客赠币剩余 {cafeRewardsLeft} / {SEASIDE_CAFE_MAX_REWARDED_PER_DAY} 次（每次 +10 蜜罐币 · 之后免费品尝）
                </span>
                <span className="px-plate inline-flex items-center gap-1 text-[10px] tabular-nums">
                  <PixelUiIcon name="honey" size={11} />
                  <span className="tabular-nums">{coins}</span>
                </span>
              </div>
              {/* Sea-Otter Chef 阿浪 Speech Box */}
              <div className="px-card p-3">
                <div className="flex items-start gap-2.5">
                  <PixelPortrait
                    npcId="alang"
                    speakerName="海獭大厨·阿浪"
                    size="md"
                    tone="wood"
                  />
                  <div className="text-xs font-bold leading-relaxed text-[var(--px-fg)]">
                    <div className="mb-0.5 text-xs font-black text-[var(--px-frame)]">海獭大厨 · 阿浪</div>
                    {selectedDish ? (
                      <>
                        <p>{selectedDish.dish.otterQuote}</p>
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          {selectedDish.dish.name}：{selectedDish.dish.tasteNote}
                          {selectedDish.rewarded ? '（获得阿浪迎客赠礼 +10 蜜罐币！）' : '（美味满满，欢迎常来！）'}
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
                      className="px-card group flex cursor-pointer flex-col justify-between p-3 text-left transition hover:brightness-105 active:scale-[0.99]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-[var(--px-card-border)] bg-[var(--px-bg-2)]">
                              <PixelUiIcon name={getSeasideDishIcon(dish.id)} size={18} />
                            </span>
                            <div>
                              <div className="text-xs font-black text-[var(--px-fg)]">
                                {dish.name}
                              </div>
                              <div className="text-[10px] font-bold text-[var(--px-muted)]">{dish.tagline}</div>
                            </div>
                          </div>
                          <span className="px-plate inline-flex items-center gap-0.5 text-[10px] tabular-nums">
                            {cafeRewardsLeft > 0 ? (
                              <>
                                <span>+10</span>
                                <PixelUiIcon name="honey" size={11} />
                              </>
                            ) : (
                              '免费'
                            )}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] font-medium text-[var(--px-muted)]">{dish.tasteNote}</p>
                      </div>
                      {tasted > 0 && (
                        <div className="mt-1.5 text-[10px] font-black text-amber-800 tabular-nums">
                          已品尝 ×{tasted}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 5: 东东观海车站 · 返程专列确认 + K404 涂装 & 豪华观景车厢
         ======================================================================== */}
      {activePanel === 'station_confirm' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={EDITION.isPureGame ? '福瑞观海车站专列时刻表' : '东东观海车站专列时刻表'}
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="compass" size={15} className="shrink-0" />
                <span className="truncate">{EDITION.isPureGame ? '福瑞观海车站' : '东东观海车站'} · 专列时刻表</span>
              </div>
              <button
                ref={stationConfirmDefaultBtnRef}
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-[var(--px-fg)]">
              {/* Current Train Skin Status Banner */}
              <div
                className={`px-card flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${
                  trainSkin === 'k404_express'
                    ? 'border-amber-400 bg-gradient-to-r from-[#1c1138] via-[#2b1754] to-[#190f30] text-amber-100'
                    : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold opacity-80">当前停靠专列涂装</div>
                  <div className="truncate text-xs font-black">
                    {trainSkin ==='k404_express'?'K404 星穹幻影专列':'普通观海列车'}
                  </div>
                </div>
                {railwayUnlocked && (
                  <button
                    type="button"
                    onClick={handleToggleTrainSkin}
                    className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1"
                  >
                    <PixelUiIcon name={trainSkin === 'k404_express' ? 'decor' : 'sparkle'} size={13} />
                    <span>{trainSkin === 'k404_express' ? '切回普通' : '换装 K404'}</span>
                  </button>
                )}
              </div>

              <p className="text-xs font-bold leading-relaxed text-[var(--px-muted)]">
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
                  className="px-btn px-btn-accent inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
                >
                  <PixelUiIcon name="crown" size={14} />
                  <span>进入【K404 豪华观景车厢】</span>
                </button>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleReturnToStation(true)}
                  className="px-btn px-btn-accent inline-flex flex-1 items-center justify-center gap-1 py-2 text-xs"
                >
                  <PixelUiIcon name={trainSkin === 'k404_express' ? 'sparkle' : 'door'} size={13} />
                  <span>
                    {trainSkin === 'k404_express' ? '乘 K404 回森林车站' : '乘观景专列回站'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReturnToStation(false)}
                  className="px-btn inline-flex items-center gap-1 py-2 text-xs"
                >
                  <PixelUiIcon name="play" size={12} />
                  <span>瞬时返回</span>
                </button>
              </div>

              {/* Direct Federation Railway Transfers from Seaside Station */}
              <div className="px-card p-2.5">
                <div className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="compass" size={12} />
                  <span>联运直达其他小镇站点（免费换乘）</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        zone: 'aurora' as WorldZone,
                        icon: 'winter' as PixelUiIconName,
                        label: '极光雪松镇',
                        subtitle: '北境雪国 · 暴风雪山庄',
                      },
                      {
                        zone: 'maple_town' as WorldZone,
                        icon: 'autumn' as PixelUiIconName,
                        label: '赤枫古镇',
                        subtitle: '丹枫红灯 · 百鬼夜行',
                      },
                      {
                        zone: 'coral_island' as WorldZone,
                        icon: 'summer' as PixelUiIconName,
                        label: '珊瑚珍珠岛',
                        subtitle: '跨海联运 · 星潮幽灵船',
                      },
                      {
                        zone: 'train' as WorldZone,
                        icon: 'dungeon' as PixelUiIconName,
                        label: 'K404 午夜列车',
                        subtitle: '规则怪谈支线',
                      },
                    ] as const
                  ).map((dest) => {
                    const lockInfo = getWorldZoneLockInfo(dest.zone);
                    const locked = !lockInfo.unlocked;
                    return (
                      <button
                        key={dest.zone}
                        type="button"
                        disabled={locked}
                        title={locked ? lockInfo.lockReason || '主线尚未解锁' : `${dest.label} · ${dest.subtitle}`}
                        onClick={() => {
                          const liveLock = getWorldZoneLockInfo(dest.zone);
                          if (!liveLock.unlocked) {
                            soundEngine.playClick();
                            showToast(liveLock.lockReason || '该区域尚未解锁，请先推进主线剧情');
                            return;
                          }
                          soundEngine.playDoorOpen();
                          setActivePanel(null);
                          onChangeZone(dest.zone);
                        }}
                        className={`px-btn flex flex-col items-start px-2.5 py-1.5 text-left ${
                          locked ? 'cursor-not-allowed opacity-55' : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name={locked ? 'lock' : dest.icon} size={13} />
                          <span>{dest.label}</span>
                        </span>
                        <span className="line-clamp-2 text-[10px] font-bold opacity-80">
                          {locked ? lockInfo.lockReason || '主线未解锁' : dest.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          MINI-PANEL 6: 第 0 号展厅：琥珀回声 · SUB-0 地下琥珀月台入口确认
         ======================================================================== */}
      {activePanel === 'amber_entrance' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="第 0 号展厅：琥珀回声"
            data-seaside-inline-dialog="true"
            data-px-theme="seaside"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActivePanel(null))}
          >
          <div
            data-no-fullscreen="true"
            className="px-modal game-no-select max-h-[calc(100%-16px)] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="sparkle" size={15} className="shrink-0" />
                <span className="truncate">第 0 号展厅：琥珀回声</span>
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
                  观海车站西侧 · SUB-0 地下琥珀月台
                </span>
                <span
                  className={`px-plate inline-flex items-center gap-1 text-[10px] font-black ${
                    amberCleared ? 'text-amber-300' : 'text-fuchsia-300'
                  }`}
                >
                  <PixelUiIcon name={amberCleared ? 'sparkle' : 'dungeon'} size={11} />
                  <span>{amberCleared ? '已共鸣 · 真迹归位' : '未探索 · 封存异象'}</span>
                </span>
              </div>

              <div className="px-card p-3 text-xs leading-relaxed font-semibold">
                {amberCleared
                  ? '观海车站地底深处的 SUB-0 晶洞月台已恢复清澈回响！琥珀与紫晶灯柱正散发温暖共鸣，你可以随时沿石阶重返第 0 号展厅，再次检阅地下博物奇观与紫外验真卷宗！'
                  : '在观海车站栈道尽头，一道被海雾与铁栅封存的风化石阶通向地底深处的「SUB-0 晶洞月台」。传闻闭馆后的第 0 号展厅藏着违背规章的琥珀回声——带上暖光与紫外验真手电，踏入地底揭开谜团吧……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {amberCleared ? (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>琥珀共鸣</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="compass" size={13} />
                      <span>晶洞开放</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="trophy" size={13} />
                      <span>鉴真馆长</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="dungeon" size={13} />
                      <span>SUB-0 晶洞</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>紫外验真光</span>
                    </div>
                    <div className="px-card inline-flex items-center justify-center gap-1 px-2 py-2">
                      <PixelUiIcon name="guide" size={13} />
                      <span>夜班守则</span>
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
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onChangeZone('amber_museum');
                  }}
                  className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                >
                  <PixelUiIcon name={amberCleared ? 'sparkle' : 'door'} size={13} />
                  <span>步入 SUB-0 地下月台</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========================================================================
          EXTRA INTERIOR SCENE: K404 星穹豪华观景车厢 (VIP Starlight Lounge)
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

      {typeof document !== 'undefined' &&
        createPortal(
          <FriendCameoDialogCard result={cameoResult} onClose={() => setCameoResult(null)} />,
          document.body
        )}
    </div>
  );
}
