import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import { EDITION } from '../lib/editionConfig';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getActiveStoryCutscene } from '../lib/storyArcs/worldOverlayHelper';

const ROOM_TEXT_WIDTH_CACHE_MAX = 256;
const roomTextWidthCache = new Map<string, number>();

function measureRoomTextWidthCached(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = roomTextWidthCache.get(key);
  if (cached !== undefined) return cached;
  const width = ctx.measureText(text).width;
  if (roomTextWidthCache.size >= ROOM_TEXT_WIDTH_CACHE_MAX) {
    roomTextWidthCache.clear();
  }
  roomTextWidthCache.set(key, width);
  return width;
}
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Lock, Sparkles, Trophy, X } from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { HIRES_H, HIRES_W, renderIndoorHiResOverlay } from '../lib/sceneHiResDetails';
import { RoomModals, type ActiveRoomModal } from './RoomModals';
import { FriendGiftBar } from './FriendGiftBar';
import { PixelPortrait, PixelTypewriterText, stripLeadingEmoji } from './PixelPortrait';
import type { SkyMode } from './PixelCabinExterior';
import {
  PET_SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import type { RoomDecorConfig, WorldZone } from '../lib/world';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { createCompanionFollowMemory, stepCompanionPetFollow } from '../lib/companionFollow';
import {
  buildEmotePhysicalAction,
  drawInteractiveWorldCharacter,
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { drawPetSpeechBubble, getActivePetBubbleText } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { discoverTreasureClue } from '../lib/townTreasureHunt';
import {
  claimDailyActivityReward,
  FISH_SPECIES,
  getTownHoneyCoins,
  hasClaimedDailyActivityToday,
  loadTownMeta,
  recordStarDiscovery,
  STAR_CONSTELLATIONS,
  TOWN_RARITY_META,
  tryAddTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import { getAchievementSummary } from '../lib/townAchievements';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getActiveDailyFortuneBlessing,
  type DailyFortuneBlessingDef,
} from '../lib/townGameplayLoop';
import { loadStoryTheaterSave } from '../lib/storyTheaterTypes';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { clearLivingMixPlateCache, drawModularSpriteBottom, renderIndoorScene, WORLD_H, WORLD_W } from '../lib/terrariaScenes';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from '../lib/pixelcoreLighting2D';
import { clearCompositedBackdropCache } from '../lib/hdSceneBackdrop';
import {
  computeWalkPath,
  findNearestWalkable,
  INDOOR_COLLISIONS,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import {
  CUICUISHA_PROFILE,
  DONGDONG_PROFILE,
  getCuiCuiShaCabinRoomPlacement,
  getDongdongCabinRoomPlacement,
  getLivingWorldSnapshot,
} from '../lib/livingNpcSchedule';
import {
  drawNb3ActionPose,
  drawNb3Sprite,
  hasReady8fAction,
  preloadNb3Sprites,
  preloadPlayerOutfit,
  type Nb3ActionPose,
} from '../lib/nb3SpriteEngine';

export type IndoorRoom = 'living' | 'loft' | 'sunroom';

interface PixelRoomInteriorProps {
  room: IndoorRoom;
  spawnFromZone?: WorldZone;
  siteTitle: string;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number; totalDownloads?: number };
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  decor: RoomDecorConfig;
  explored: string[];
  onMarkExplored: (key: string) => void;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
  onOpenDecorator: () => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenTreasureHunt?: () => void;
  onOpen3DViewer?: (itemId?: string) => void;
  onOpenDailyFortune?: () => void;
  onOpenPetCare?: () => void;
  onOpenAquarium?: () => void;
  onOpenMusicBox?: () => void;
  onOpenKitchen?: () => void;
  onOpenPassport?: () => void;
  onOpenJukebox?: () => void;
  onOpenGuestbook?: () => void;
  onOpenGuide?: () => void;
  onOpenDailyQuests?: () => void;
  onOpenCSQuiz?: () => void;
  onOpenGaokaoAcademy?: () => void;
  onOpenPomodoro?: () => void;
  onOpenMuralStudio?: () => void;
  onOpenDailyNews?: () => void;
  equippedTitleLabel?: string;
  onTakePhoto?: TakePhoto;
  dailyFortuneReady?: boolean;
  unclaimedAchievements?: number;
  menuBadgeDismissed?: boolean;
  onDismissMenuBadge?: () => void;
}

const EXPLORATION_GOALS: readonly {
  key: string;
  icon: PixelUiIconName;
  title: string;
  desc: string;
}[] = [
  { key: 'dressup', icon: 'dressup', title: '魔法换装', desc: '使用穿衣镜切换 25 种福瑞物种与 7 套专属时装' },
  { key: 'pet', icon: 'pet', title: '结交萌宠', desc: '摸摸自由散步的小宠物，或给它换种动物/穿新衣' },
  {
    key: 'bookshelf',
    icon: 'books',
    title: '翻阅书架',
    desc: EDITION.hasStudyFeatures ? '打开大书架查看或下载东东整理的文档资料' : '打开大书架翻阅小镇百科指南与冒险手账',
  },
  {
    key: 'desk',
    icon: 'notes',
    title: EDITION.hasStudyFeatures ? '阅读笔记' : '翻阅手账',
    desc: EDITION.hasStudyFeatures ? '点亮书桌电脑翻看东东的 Markdown 笔记' : '在书桌前小坐，翻阅小屋冒险手账与探索进度',
  },
  {
    key: 'games',
    icon: 'gamepad',
    title: '游戏同好',
    desc: EDITION.hasStudyFeatures ? '启动像素游戏机查看东东的游戏名片和好友码' : '启动二楼像素游戏机，畅游福瑞游艺厅与复古街机',
  },
  { key: 'chest', icon: 'trophy', title: '小屋密探', desc: '搜集 3 条房间线索，成功解开角落里的神秘木箱' },
  { key: 'dungeon', icon: 'dungeon', title: '福瑞地牢征服者', desc: '挑战《福瑞的地牢冒险》随机肉鸽地牢与绒锋试炼，击败深渊守望者' },
  { key: 'dorm', icon: 'skull', title: '午夜躺平大师', desc: '在《躺平发育·猛鬼宿舍》中坚持到天亮或成功反杀暗影猎梦者' },
];

interface DialogueBox {
  speaker: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

interface HotspotBox {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tx: number;
  ty: number;
  walkX: number;
  walkY: number;
}

const SUNROOM_TEA_BONUS_COINS = 8;
const SUNROOM_TEA_DAILY_LIMIT = 2;

const CABIN_COZY_DAILY_KEY = 'dongdong_daily_easter_cabin_cozy_v1';
const CABIN_COZY_DAILY_COINS = 6;

function getCabinTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function monotonicNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function claimDailyCabinCozyWarmth(): {
  claimed: boolean;
  prevVal: string | null;
  storageFailed?: boolean;
} {
  if (typeof window === 'undefined') return { claimed: false, prevVal: null };
  try {
    const today = getCabinTodayKey();
    const prevVal = window.localStorage.getItem(CABIN_COZY_DAILY_KEY);
    if (
      typeof prevVal === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(prevVal) &&
      prevVal >= today
    ) {
      return { claimed: false, prevVal };
    }
    window.localStorage.setItem(CABIN_COZY_DAILY_KEY, today);
    return { claimed: true, prevVal };
  } catch {
    return { claimed: false, prevVal: null, storageFailed: true };
  }
}

function rollbackDailyCabinCozyWarmth(prevVal: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (prevVal === null) {
      window.localStorage.removeItem(CABIN_COZY_DAILY_KEY);
    } else {
      window.localStorage.setItem(CABIN_COZY_DAILY_KEY, prevVal);
    }
  } catch {
    // ignore storage rollback errors
  }
}

const OBSERVATORY_CONSTELLATION_IDS = [
  'dongdong_crown',
  'stardust_dragon',
  'silver_wolf',
  'steam_train',
  'honey_bear',
  'sleepy_cat',
] as const;

const OBSERVATORY_CONSTELLATIONS = OBSERVATORY_CONSTELLATION_IDS.map((id) =>
  STAR_CONSTELLATIONS.find((c) => c.id === id)
).filter((c): c is (typeof STAR_CONSTELLATIONS)[number] => Boolean(c));

function claimDailySunroomTeaBonus(): {
  granted: boolean;
  bonus: number;
  totalCoins: number;
  usedToday: number;
  dailyLimit: number;
} {
  const res = claimDailyActivityReward('sunroom_tea', SUNROOM_TEA_BONUS_COINS, SUNROOM_TEA_DAILY_LIMIT);
  return {
    granted: res.granted,
    bonus: res.coinsEarned,
    totalCoins: res.coinsTotal,
    usedToday: res.usedToday,
    dailyLimit: res.dailyLimit,
  };
}

function measureSvgLabelWidth(text: string, fontSize = 5.0): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.66 : fontSize * 1.18;
  }
  return Math.max(34, Math.ceil(units + 11));
}

const LIVING_BOXES: HotspotBox[] = [
  { id: 'door', label: '走出小屋', x: 32, y: 76, w: 40, h: 136, tx: 52, ty: 108, walkX: 56, walkY: 234 },
  { id: 'bookshelf', label: EDITION.hasStudyFeatures ? '书架·资料' : '书架·百科', x: 74, y: 42, w: 82, h: 154, tx: 115, ty: 108, walkX: 116, walkY: 224 },
  { id: 'mirror', label: '换装魔镜', x: 190, y: 40, w: 44, h: 52, tx: 212, ty: 44, walkX: 212, walkY: 226 },
  { id: 'desk', label: EDITION.hasStudyFeatures ? '书桌·笔记' : '书桌·手账', x: 170, y: 110, w: 88, h: 98, tx: 212, ty: 94, walkX: 212, walkY: 224 },
  { id: 'window', label: '切换天气', x: 250, y: 44, w: 96, h: 78, tx: 298, ty: 44, walkX: 298, walkY: 220 },
  { id: 'board', label: '布告栏', x: 354, y: 42, w: 68, h: 46, tx: 388, ty: 44, walkX: 408, walkY: 222 },
  { id: 'fireplace', label: '暖心壁炉', x: 348, y: 96, w: 80, h: 100, tx: 388, ty: 88, walkX: 376, walkY: 224 },
  { id: 'toLoft', label: '上二楼阁楼', x: 446, y: 20, w: 60, h: 180, tx: 476, ty: 68, walkX: 476, walkY: 228 },
  { id: 'lamp', label: '台灯', x: 514, y: 74, w: 38, h: 128, tx: 528, ty: 114, walkX: 508, walkY: 236 },
  { id: 'mural', label: '像素挂画 · 点击创作', x: 544, y: 34, w: 62, h: 52, tx: 575, ty: 42, walkX: 512, walkY: 256 },
  { id: 'bed', label: '躺床休息', x: 548, y: 150, w: 84, h: 114, tx: 590, ty: 132, walkX: 536, walkY: 274 },
  { id: 'vinyl', label: '唱片机·八音盒', x: 34, y: 252, w: 68, h: 68, tx: 68, ty: 232, walkX: 112, walkY: 284 },
  { id: 'toDungeon', label: '福瑞的地牢冒险', x: 132, y: 282, w: 56, h: 36, tx: 160, ty: 262, walkX: 160, walkY: 282 },
  { id: 'chest', label: '神秘木箱', x: 442, y: 278, w: 46, h: 34, tx: 465, ty: 258, walkX: 432, walkY: 296 },
  { id: 'toSunroom', label: '去星穹展馆', x: 546, y: 294, w: 58, h: 42, tx: 565, ty: 274, walkX: 546, walkY: 304 },
];

const LOFT_BOXES: HotspotBox[] = [
  { id: 'toLiving', label: '回一楼客厅', x: 36, y: 96, w: 74, h: 108, tx: 73, ty: 90, walkX: 80, walkY: 236 },
  { id: 'toArcade', label: '像素游艺厅入口', x: 140, y: 82, w: 72, h: 124, tx: 176, ty: 78, walkX: 176, walkY: 236 },
  { id: 'games', label: '复古游戏机', x: 218, y: 100, w: 88, h: 98, tx: 262, ty: 94, walkX: 254, walkY: 236 },
  { id: 'telescope', label: '观星望远镜', x: 348, y: 84, w: 94, h: 122, tx: 394, ty: 108, walkX: 394, walkY: 228 },
  { id: 'trophyCase', label: '探索成就柜', x: 444, y: 86, w: 82, h: 112, tx: 485, ty: 84, walkX: 482, walkY: 238 },
  { id: 'toDorm', label: '404 诡异宿舍 · 躺平发育', x: 532, y: 86, w: 66, h: 116, tx: 565, ty: 84, walkX: 544, walkY: 238 },
];

const SUNROOM_BOXES: HotspotBox[] = [
  { id: 'toLiving', label: '回一楼客厅', x: 14, y: 80, w: 56, h: 128, tx: 42, ty: 72, walkX: 56, walkY: 236 },
  { id: 'trophyCase', label: '传奇兵器与奖杯柜', x: 72, y: 82, w: 124, h: 120, tx: 134, ty: 72, walkX: 134, walkY: 232 },
  { id: 'specimenCase', label: '海洋贝壳与水族柜', x: 196, y: 74, w: 94, h: 128, tx: 242, ty: 72, walkX: 236, walkY: 234 },
  { id: 'telescope', label: '穹顶望远镜与星象仪', x: 294, y: 126, w: 94, h: 134, tx: 340, ty: 112, walkX: 282, walkY: 236 },
  { id: 'archiveWall', label: 'K404档案与画廊墙', x: 394, y: 76, w: 104, h: 126, tx: 446, ty: 68, walkX: 446, walkY: 234 },
  { id: 'starTea', label: '星夜观星茶座', x: 504, y: 86, w: 108, h: 174, tx: 538, ty: 76, walkX: 564, walkY: 272 },
];

const indoorPixelcorePresetCache = new Map<string, PixelcoreLightingPreset>();

function buildIndoorPixelcoreLighting(
  room: IndoorRoom | 'arcade',
  skyMode: SkyMode,
  lampOn: boolean,
  fireOn: boolean,
  resting: boolean
): PixelcoreLightingPreset {
  const cacheKey = `${room}|${skyMode}|${lampOn ? 1 : 0}|${fireOn ? 1 : 0}|${resting ? 1 : 0}`;
  const cached = indoorPixelcorePresetCache.get(cacheKey);
  if (cached) return cached;
  const preset = computeIndoorPixelcoreLighting(room, skyMode, lampOn, fireOn, resting);
  indoorPixelcorePresetCache.set(cacheKey, preset);
  return preset;
}

function computeIndoorPixelcoreLighting(
  room: IndoorRoom | 'arcade',
  skyMode: SkyMode,
  lampOn: boolean,
  fireOn: boolean,
  resting: boolean
): PixelcoreLightingPreset {
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';

  if (room === 'arcade') {
    return {
      ambientRgb: '14, 10, 38',
      ambientAlpha: 0.14,
      edgeVignetteRgb: '10, 8, 26',
      edgeVignetteAlpha: 0.16,
      crevices: [{ y: 197, x0: 0, x1: WORLD_W, thickness: 4, alpha: 0.36 }],
      pools: [
        { x: 148, y: 148, radius: 66, rgb: '244, 104, 212', intensity: 0.24, aspect: 0.78, flicker: 0.04, seed: 41 },
        { x: 284, y: 146, radius: 68, rgb: '86, 232, 255', intensity: 0.24, aspect: 0.78, flicker: 0.03, seed: 42 },
        { x: 432, y: 148, radius: 66, rgb: '244, 104, 212', intensity: 0.22, aspect: 0.78, flicker: 0.04, seed: 43 },
        { x: 548, y: 152, radius: 58, rgb: '124, 240, 255', intensity: 0.22, aspect: 0.78, flicker: 0.03, seed: 44 },
        { x: 216, y: 224, radius: 92, rgb: '236, 114, 218', intensity: 0.15, aspect: 0.32, seed: 45 },
        { x: 432, y: 224, radius: 92, rgb: '92, 226, 255', intensity: 0.15, aspect: 0.32, seed: 46 },
      ],
      speculars: [
        { x: 154, y: 222, width: 64, height: 14, rgb: '244, 132, 224', alpha: 0.18, seed: 47 },
        { x: 290, y: 226, width: 72, height: 14, rgb: '116, 238, 255', alpha: 0.18, seed: 48 },
        { x: 446, y: 224, width: 68, height: 14, rgb: '244, 132, 224', alpha: 0.16, seed: 49 },
      ],
      framing: 'none',
    };
  }

  if (room === 'sunroom') {
    const shaftRgb = isDay ? '255, 236, 174' : isSunset ? '255, 184, 122' : '132, 212, 255';
    const shaftAlpha = isDay ? 0.1 : isSunset ? 0.13 : 0.14;
    const spotScale = isDay ? 0.36 : isSunset ? 0.78 : 1.0;

    return {
      ambientRgb: isSunset ? '32, 16, 48' : '10, 14, 38',
      ambientAlpha: isDay ? 0 : isSunset ? 0.07 : 0.14,
      edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
      crevices: [{ y: 198, x0: 0, x1: WORLD_W, thickness: 4, alpha: 0.3 }],
      shafts: [
        {
          x: 112,
          y: 36,
          width: 68,
          slantX: -36,
          height: 202,
          rgb: shaftRgb,
          alpha: shaftAlpha,
          floorLanding: true,
          motes: 7,
          seed: 31,
        },
        {
          x: 314,
          y: 32,
          width: 82,
          slantX: -44,
          height: 208,
          rgb: shaftRgb,
          alpha: shaftAlpha * 1.08,
          floorLanding: true,
          motes: 8,
          seed: 32,
        },
      ],
      pools: [
        { x: 134, y: 146, radius: 60, rgb: '255, 212, 118', intensity: 0.24 * spotScale, aspect: 0.78, seed: 33 },
        { x: 242, y: 148, radius: 56, rgb: '98, 228, 255', intensity: 0.24 * spotScale, aspect: 0.78, seed: 34 },
        {
          x: 337,
          y: 176,
          radius: 74,
          rgb: '142, 224, 255',
          intensity: 0.26 * spotScale,
          aspect: 0.74,
          flicker: 0.04,
          seed: 35,
        },
        { x: 446, y: 140, radius: 58, rgb: '255, 206, 122', intensity: 0.22 * spotScale, aspect: 0.76, seed: 36 },
        {
          x: 556,
          y: 172,
          radius: 62,
          rgb: '255, 196, 108',
          intensity: 0.25 * spotScale,
          aspect: 0.76,
          flicker: 0.06,
          seed: 37,
        },
      ],
      speculars: [
        { x: 134, y: 226, width: 64, height: 14, rgb: isDay ? '255, 240, 188' : '255, 214, 134', alpha: isDay ? 0.14 : 0.2, seed: 38 },
        { x: 242, y: 228, width: 58, height: 14, rgb: '126, 234, 255', alpha: isDay ? 0.12 : 0.2, seed: 39 },
        { x: 336, y: 242, width: 84, height: 16, rgb: isDay ? '255, 242, 198' : '152, 226, 255', alpha: isDay ? 0.16 : 0.22, seed: 40 },
        { x: 548, y: 236, width: 56, height: 12, rgb: '255, 212, 132', alpha: isDay ? 0.1 : 0.18, seed: 41 },
      ],
      framing: 'none',
    };
  }

  if (room === 'loft') {
    const skyShaftRgb = isDay ? '224, 242, 255' : isSunset ? '255, 190, 136' : '142, 208, 255';
    const skyShaftAlpha = isDay ? 0.1 : isSunset ? 0.13 : 0.15;
    const lampScale = isDay ? 0.35 : isSunset ? 0.78 : 1.0;

    return {
      ambientRgb: isSunset ? '30, 16, 48' : '12, 14, 38',
      ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.14,
      edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.1 : 0.15,
      crevices: [{ y: 197, x0: 0, x1: WORLD_W, thickness: 4, alpha: 0.34 }],
      shafts: [
        {
          x: 354,
          y: 48,
          width: 76,
          slantX: -36,
          height: 188,
          rgb: skyShaftRgb,
          alpha: skyShaftAlpha,
          floorLanding: true,
          motes: 7,
          seed: 21,
        },
      ],
      pools: [
        {
          x: 176,
          y: 152,
          radius: 58,
          rgb: '104, 226, 255',
          intensity: 0.22 * lampScale,
          aspect: 0.82,
          flicker: 0.03,
          seed: 22,
        },
        { x: 176, y: 208, radius: 64, rgb: '238, 118, 222', intensity: 0.15 * lampScale, aspect: 0.34, seed: 23 },
        {
          x: 262,
          y: 138,
          radius: 62,
          rgb: '255, 198, 108',
          intensity: 0.24 * lampScale,
          aspect: 0.78,
          flicker: 0.04,
          seed: 24,
        },
        { x: 262, y: 206, radius: 66, rgb: '255, 196, 112', intensity: 0.14 * lampScale, aspect: 0.34, seed: 25 },
        { x: 485, y: 138, radius: 54, rgb: '255, 214, 128', intensity: 0.2 * lampScale, aspect: 0.78, seed: 26 },
        {
          x: 565,
          y: 162,
          radius: 48,
          rgb: '188, 92, 246',
          intensity: 0.18 * lampScale,
          aspect: 0.82,
          flicker: 0.08,
          seed: 27,
        },
      ],
      speculars: [
        { x: 176, y: 224, width: 58, height: 12, rgb: '124, 232, 255', alpha: isDay ? 0.08 : 0.16, seed: 28 },
        { x: 356, y: 244, width: 76, height: 14, rgb: skyShaftRgb, alpha: isDay ? 0.14 : 0.18, seed: 29 },
        { x: 485, y: 220, width: 52, height: 12, rgb: '255, 214, 134', alpha: isDay ? 0.08 : 0.15, seed: 30 },
      ],
      framing: 'timber_eaves',
      framingColor: isDay ? '#261816' : '#0d0b18',
    };
  }

  // Living Room (default): sunlit/sunset/moonlit window shaft + warm hearth & floor lamp + baseboard crevice + timber eaves
  const winRgb = isDay ? '255, 232, 162' : isSunset ? '255, 178, 108' : '148, 202, 255';
  const winAlpha = isDay ? 0.12 : isSunset ? 0.14 : 0.13;
  const hearthMult = isDay ? 0.32 : isSunset ? 0.74 : 1.0;
  const lampMult = isDay ? 0.28 : isSunset ? 0.72 : 1.0;
  const pools: NonNullable<PixelcoreLightingPreset['pools']> = [
    {
      x: 212,
      y: 146,
      radius: 46,
      rgb: '168, 224, 255',
      intensity: isDay ? 0.05 : isSunset ? 0.11 : 0.16,
      aspect: 0.74,
      seed: 10,
    },
  ];
  const speculars: NonNullable<PixelcoreLightingPreset['speculars']> = [
    { x: 256, y: 246, width: 84, height: 16, rgb: winRgb, alpha: isDay ? 0.15 : 0.18, seed: 15 },
  ];

  if (fireOn) {
    pools.push(
      {
        x: 388,
        y: 174,
        radius: 74,
        rgb: '255, 170, 78',
        intensity: 0.3 * hearthMult,
        aspect: 0.74,
        flicker: 0.08,
        seed: 11,
      },
      {
        x: 388,
        y: 212,
        radius: 86,
        rgb: '255, 190, 98',
        intensity: 0.22 * hearthMult,
        aspect: 0.34,
        flicker: 0.08,
        seed: 12,
      }
    );
    speculars.push({
      x: 388,
      y: 226,
      width: 72,
      height: 14,
      rgb: '255, 196, 114',
      alpha: isDay ? 0.08 : 0.18,
      seed: 16,
    });
  }

  if (lampOn && !resting) {
    pools.push(
      {
        x: 534,
        y: 100,
        radius: 62,
        rgb: '255, 190, 98',
        intensity: 0.26 * lampMult,
        aspect: 0.84,
        flicker: 0.03,
        seed: 13,
      },
      {
        x: 534,
        y: 208,
        radius: 70,
        rgb: '255, 190, 98',
        intensity: 0.19 * lampMult,
        aspect: 0.34,
        flicker: 0.03,
        seed: 14,
      }
    );
    speculars.push({
      x: 532,
      y: 222,
      width: 54,
      height: 12,
      rgb: '255, 206, 130',
      alpha: isDay ? 0.07 : 0.15,
      seed: 17,
    });
  }

  return {
    ambientRgb: isSunset ? '34, 18, 46' : '14, 16, 40',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : resting ? 0.16 : 0.13,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.1 : 0.14,
    crevices: [{ y: 197, x0: 0, x1: WORLD_W, thickness: 4, alpha: 0.34 }],
    shafts: [
      {
        x: 260,
        y: 50,
        width: 76,
        slantX: -46,
        height: 186,
        rgb: winRgb,
        alpha: winAlpha,
        floorLanding: true,
        motes: 7,
        seed: 9,
      },
    ],
    pools,
    speculars,
    framing: 'timber_eaves',
    framingColor: isDay ? '#261816' : '#0d0b18',
  };
}

function getRoomDoorstepSpawn(
  targetRoom: IndoorRoom,
  fromZone?: WorldZone
): {
  x: number;
  y: number;
  facing: 'left' | 'right';
  petX: number;
  petY: number;
  matchedDoorstep: boolean;
} {
  if (targetRoom === 'living') {
    if (fromZone === 'loft') {
      return { x: 476, y: 232, facing: 'left', petX: 442, petY: 240, matchedDoorstep: true };
    }
    if (fromZone === 'sunroom') {
      return { x: 546, y: 304, facing: 'left', petX: 518, petY: 308, matchedDoorstep: true };
    }
    if (fromZone === 'dungeon') {
      return { x: 160, y: 282, facing: 'right', petX: 196, petY: 286, matchedDoorstep: true };
    }
  } else if (targetRoom === 'loft') {
    if (fromZone === 'arcade') {
      return { x: 176, y: 236, facing: 'right', petX: 210, petY: 236, matchedDoorstep: true };
    }
    if (fromZone === 'living') {
      return { x: 80, y: 236, facing: 'right', petX: 108, petY: 240, matchedDoorstep: true };
    }
    if (fromZone === 'dorm') {
      return { x: 544, y: 238, facing: 'left', petX: 520, petY: 238, matchedDoorstep: true };
    }
  } else if (targetRoom === 'sunroom') {
    if (fromZone === 'living') {
      return { x: 112, y: 246, facing: 'right', petX: 146, petY: 252, matchedDoorstep: true };
    }
  }
  return { x: 300, y: 298, facing: 'right', petX: 356, petY: 292, matchedDoorstep: false };
}

export function PixelRoomInterior({
  room,
  spawnFromZone,
  siteTitle,
  skyMode,
  character,
  pet,
  decor,
  explored,
  onMarkExplored,
  onCycleSky,
  onChangeZone,
  onOpenStudio,
  onOpenDecorator,
  onOpenMap,
  onOpenArcade,
  onOpenTrophyHall,
  onOpenTreasureHunt,
  onOpen3DViewer,
  onOpenDailyFortune,
  onOpenPetCare,
  onOpenAquarium,
  onOpenMusicBox,
  onOpenKitchen,
  onOpenPassport,
  onOpenJukebox,
  onOpenGuestbook,
  onOpenGuide,
  onOpenDailyQuests: _onOpenDailyQuests,
  onOpenCSQuiz,
  onOpenGaokaoAcademy,
  onOpenPomodoro,
  onOpenMuralStudio,
  onOpenDailyNews,
  equippedTitleLabel,
  onTakePhoto,
  dailyFortuneReady = false,
  unclaimedAchievements = 0,
  menuBadgeDismissed = false,
  onDismissMenuBadge,
}: PixelRoomInteriorProps) {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();

  const [lampOn, setLampOn] = useState(true);
  const [fireOn, setFireOn] = useState(true);
  const [resting, setResting] = useState(false);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const musicOn = !bgmStatus.muted;
  const [showAllTags, setShowAllTags] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveRoomModal>(null);
  const [dialogue, setDialogue] = useState<DialogueBox | null>(null);

  const [catPets, setCatPets] = useState(0);
  const [petHeartUntil, setPetHeartUntil] = useState(0);
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
  useEffect(() => {
    if (!emotePickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as Element | null;
      if (
        target?.closest(
          '[data-room-inline-dialog="emote"], [data-room-emote-toggle="true"]'
        )
      ) {
        return;
      }
      setEmotePickerOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [emotePickerOpen]);
  const roomRootRef = useRef<HTMLDivElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const needsRoomCameraSnapRef = useRef<boolean>(true);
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
    visMax: WORLD_W,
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
    max: WORLD_W,
    clipped: false,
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

  const syncCanPan = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== WORLD_W) {
        m.visMin = 0;
        m.visMax = WORLD_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== WORLD_W
            ? { min: 0, max: WORLD_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * WORLD_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * WORLD_W) * 2) / 2;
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
              syncCanPanRef.current(true);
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
        (avatarRef.current.x / WORLD_W) * m.scrollW - m.clientW / 2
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
    syncCanPan(true);
  }, [measureScrollMetrics, syncCanPan]);

  const syncCanPanRef = useRef(syncCanPan);
  syncCanPanRef.current = syncCanPan;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panRoomBy = (dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsRoomCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  useEffect(() => {
    const scrollEl = stageScrollRef.current;
    const syncViewport = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsRoomCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsRoomCameraSnapRef.current = false;
        return;
      }
      syncCanPan(true);
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
      } else {
        m.scrollL = scrollEl.scrollLeft;
      }
      syncCanPan(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsRoomCameraSnapRef.current = false;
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
  }, [centerCameraOnPlayer, measureScrollMetrics, syncCanPan]);
  const [chestModalOpen, setChestModalOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [chestCode, setChestCode] = useState(['0', '0', '0']);
  const [chestUnlocked, setChestUnlocked] = useState(() => explored.includes('chest'));
  useEffect(() => {
    setChestUnlocked(explored.includes('chest'));
  }, [explored]);
  const [chestShake, setChestShake] = useState(false);
  const [flowerBloom] = useState(1);
  const [observatoryOpen, setObservatoryOpen] = useState(false);
  const [selectedStarId, setSelectedStarId] = useState<string>(OBSERVATORY_CONSTELLATION_IDS[0]);
  const [discoveredStars, setDiscoveredStars] = useState<string[]>(() => loadTownMeta().discoveredStars);
  const [wishMessage, setWishMessage] = useState<string | null>(null);
  const [wishClaimedToday, setWishClaimedToday] = useState(() =>
    hasClaimedDailyActivityToday('observatory_wish' as DailyCozyActivityId, 1)
  );
  useEffect(() => {
    if (observatoryOpen) {
      setWishClaimedToday(
        hasClaimedDailyActivityToday('observatory_wish' as DailyCozyActivityId, 1)
      );
    }
  }, [observatoryOpen]);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [activeBlessing, setActiveBlessing] = useState<DailyFortuneBlessingDef | null>(
    () => getActiveDailyFortuneBlessing()
  );
  const [cozyToast, setCozyToast] = useState<string | null>(null);
  const cozyToastTimerRef = useRef<number | null>(null);
  const chestShakeTimerRef = useRef<number | null>(null);

  const showCozyToast = (msg: string) => {
    setCozyToast(msg);
    if (cozyToastTimerRef.current !== null) {
      window.clearTimeout(cozyToastTimerRef.current);
    }
    cozyToastTimerRef.current = window.setTimeout(() => {
      setCozyToast(null);
      cozyToastTimerRef.current = null;
    }, 4200);
  };

  useEffect(() => {
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      if (cozyToastTimerRef.current !== null) {
        window.clearTimeout(cozyToastTimerRef.current);
        cozyToastTimerRef.current = null;
      }
      if (chestShakeTimerRef.current !== null) {
        window.clearTimeout(chestShakeTimerRef.current);
        chestShakeTimerRef.current = null;
      }
    };
  }, []);

  const triggerDailyCabinWarmth = (source: 'fireplace' | 'lamp'): boolean => {
    const claim = claimDailyCabinCozyWarmth();
    if (!claim.claimed) {
      if (claim.storageFailed) {
        showCozyToast('本地存储空间已满，今日小屋暖意彩蛋未能写入，请清理存储后重试');
      }
      return false;
    }
    const credit = tryAddTownHoneyCoins(CABIN_COZY_DAILY_COINS, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      rollbackDailyCabinCozyWarmth(claim.prevVal);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dongdong:coins-changed', { detail: credit.coins }));
      }
      showCozyToast('本地存储空间已满，蜜罐币入账失败，已自动回滚今日暖意彩蛋');
      return false;
    }
    soundEngine.playEasterEggChime();
    showCozyToast(
      source === 'fireplace'
        ? `炉火噼啪暖进心窝！每日小屋暖意彩蛋 +${credit.appliedDelta} 蜜罐币（当前 ${credit.coins}）`
        : `暖黄台灯光晕温柔洒满小屋！每日小屋暖意彩蛋 +${credit.appliedDelta} 蜜罐币（当前 ${credit.coins}）`
    );
    return true;
  };

  // High-res 640x360 movement & pet AI refs
  const avatarRef = useRef({ x: 300, y: 300, facing: 'right' as 'left' | 'right', moving: false });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const gamepadDirsRef = useRef({ left: false, right: false, up: false, down: false });
  const clearGamepadDirs = () => {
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
  };
  const activeActionRef = useRef<WorldPlayerActionState | null>(null);
  const [activeAction, setActiveAction] = useState<WorldPlayerActionState | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const interactionVfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());

  const petRef = useRef({
    x: 356,
    y: 292,
    facing: 'left' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const petTargetRef = useRef<{ x: number; y: number } | null>(null);
  const petFollowUntilRef = useRef<number>(0);
  const petPauseUntilRef = useRef<number>(monotonicNow() + 1400);
  const teaSteamUntilRef = useRef<number>(0);
  const teaBonusToastUntilRef = useRef<number>(0);

  // Living resident partner: 脆脆鲨 (CuiCuiSha) — lives in Dongdong's Cabin & organically strolls between the 3 rooms and Town!
  const cuicuishaRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    facing: 'left' | 'right';
    moving: boolean;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    targetX: number;
    targetY: number;
    pauseUntil: number;
    idlePose: Nb3ActionPose | null;
    reactUntilMs: number;
    reactPose: Nb3ActionPose;
    greeting: string;
    statusLabel: string;
  }>({
    active: false,
    x: 344,
    y: 274,
    facing: 'left',
    moving: false,
    minX: 140,
    maxX: 486,
    minY: 236,
    maxY: 318,
    targetX: 344,
    targetY: 274,
    pauseUntil: 0,
    idlePose: null,
    reactUntilMs: 0,
    reactPose: 'cheer_joy',
    greeting: CUICUISHA_PROFILE.livingGreeting,
    statusLabel: '',
  });
  const [csDialogOpen, setCsDialogOpen] = useState(false);
  const [csLineIdx, setCsLineIdx] = useState(-1);
  const [csCuddleNote, setCsCuddleNote] = useState<string | null>(null);

  // Living inseparable companion: 东东 (Dongdong) — strictly wherever 脆脆鲨 is! Auto-hides if player plays as 东东!
  const dongdongRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    facing: 'left' | 'right';
    moving: boolean;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    idlePose: Nb3ActionPose | null;
    reactUntilMs: number;
    reactPose: Nb3ActionPose;
    greeting: string;
    statusLabel: string;
    followSide: -1 | 1;
  }>({
    active: false,
    x: 370,
    y: 278,
    facing: 'left',
    moving: false,
    minX: 140,
    maxX: 486,
    minY: 236,
    maxY: 318,
    idlePose: null,
    reactUntilMs: 0,
    reactPose: 'cheer_joy',
    greeting: DONGDONG_PROFILE.livingGreeting,
    statusLabel: '',
    followSide: 1,
  });
  const dongdongFollowMemRef = useRef(createCompanionFollowMemory(1));
  const [ddDialogOpen, setDdDialogOpen] = useState(false);
  const [ddLineIdx, setDdLineIdx] = useState(-1);
  const [ddCuddleNote, setDdCuddleNote] = useState<string | null>(null);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [mobileMenuOpen, chestModalOpen, journalOpen, observatoryOpen, csDialogOpen, ddDialogOpen]);

  useEffect(() => {
    if (character.mode !== 'imageSprite') preloadPlayerOutfit(character.species, character.outfitStyle);
  }, [character.mode, character.species, character.outfitStyle]);

  useEffect(() => {
    const syncPartner = () => {
      const snap = getLivingWorldSnapshot(skyMode);
      const spot = getCuiCuiShaCabinRoomPlacement(room, snap);
      const cs = cuicuishaRef.current;
      const dd = dongdongRef.current;
      cs.statusLabel = snap.cuicuishaStatusLabel;
      dd.statusLabel = snap.dongdongStatusLabel;
      if (spot) {
        const showCs = character.species !== 'cuicuisha';
        const showDd = character.species !== 'dongdong';
        const preloadIds: string[] = [];
        if (showCs) preloadIds.push('town_cuicuisha');
        if (showDd) preloadIds.push('town_dongdong');
        if (preloadIds.length > 0) preloadNb3Sprites(preloadIds);

        const colMap = INDOOR_COLLISIONS[room];
        if (showCs) {
          if (!cs.active) {
            const safe = findNearestWalkable(spot.homeX, spot.y, colMap, 80) ?? { x: spot.homeX, y: spot.y };
            cs.x = safe.x;
            cs.y = safe.y;
            cs.targetX = safe.x;
            cs.targetY = safe.y;
            cs.moving = false;
            cs.pauseUntil = monotonicNow() + 1400;
          }
          cs.active = true;
          cs.minX = spot.minX;
          cs.maxX = spot.maxX;
          cs.minY = spot.minY;
          cs.maxY = spot.maxY;
          cs.greeting = spot.greeting;
        } else {
          cs.active = false;
          cs.moving = false;
          setCsDialogOpen(false);
        }

        // 东东 stays strictly inseparable from 脆脆鲨 (auto-hidden when player controls 东东 to guarantee ZERO clones!)
        const ddSpot = getDongdongCabinRoomPlacement(room, snap);
        if (ddSpot && showDd) {
          if (!dd.active) {
            const anchorX = cs.active ? cs.x + 24 : ddSpot.homeX;
            const anchorY = cs.active ? cs.y + 3 : ddSpot.y;
            const safeDd =
              findNearestWalkable(anchorX, anchorY, colMap, 80) ??
              findNearestWalkable(ddSpot.homeX, ddSpot.y, colMap, 80) ?? { x: anchorX, y: anchorY };
            dd.x = safeDd.x;
            dd.y = safeDd.y;
            dd.facing = cs.active ? (cs.x < dd.x ? 'left' : 'right') : 'left';
            dd.moving = false;
          }
          dd.active = true;
          dd.minX = ddSpot.minX;
          dd.maxX = ddSpot.maxX;
          dd.minY = ddSpot.minY;
          dd.maxY = ddSpot.maxY;
          dd.greeting = ddSpot.greeting;
        } else {
          dd.active = false;
          dd.moving = false;
          setDdDialogOpen(false);
        }
      } else {
        cs.active = false;
        cs.moving = false;
        setCsDialogOpen(false);
        dd.active = false;
        dd.moving = false;
        setDdDialogOpen(false);
      }
    };
    cuicuishaRef.current.active = false;
    dongdongRef.current.active = false;
    dongdongFollowMemRef.current.following = false;
    dongdongFollowMemRef.current.curSpeed = 0;
    dongdongFollowMemRef.current.path.length = 0;
    dongdongFollowMemRef.current.repathAtMs = 0;
    const isTitleScreenOpen = () =>
      typeof document !== 'undefined' &&
      document.documentElement.dataset.titleScreenOpen === 'true';
    syncPartner();
    const timer = window.setInterval(() => {
      if ((typeof document !== 'undefined' && document.hidden) || isTitleScreenOpen()) {
        return;
      }
      syncPartner();
    }, 15000);
    const onVisibilityChange = () => {
      if (!document.hidden && !isTitleScreenOpen()) {
        syncPartner();
      }
    };
    const onSaveSlotChanged = () => {
      cuicuishaRef.current.active = false;
      dongdongRef.current.active = false;
      dongdongFollowMemRef.current.following = false;
      dongdongFollowMemRef.current.curSpeed = 0;
      dongdongFollowMemRef.current.path.length = 0;
      dongdongFollowMemRef.current.repathAtMs = 0;
      syncPartner();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [room, skyMode, character.species]);

  const stateRef = useRef({
    room,
    skyMode,
    decor,
    lampOn,
    fireOn,
    resting,
    musicOn,
    chestUnlocked,
    flowerBloom,
    character,
    pet,
    petHeartUntil,
    hoveredId,
    nearbyId,
    season,
  });
  stateRef.current = {
    room,
    skyMode,
    decor,
    lampOn,
    fireOn,
    resting,
    musicOn,
    chestUnlocked,
    flowerBloom,
    character,
    pet,
    petHeartUntil,
    hoveredId,
    nearbyId,
    season,
  };

  const currentBoxes = room === 'living' ? LIVING_BOXES : room === 'loft' ? LOFT_BOXES : SUNROOM_BOXES;

  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    setActiveBlessing(getActiveDailyFortuneBlessing());
  }, [dailyFortuneReady, room]);

  useEffect(() => {
    const syncSeason = () => setSeason(loadTownSeason());
    const syncBlessing = () => setActiveBlessing(getActiveDailyFortuneBlessing());
    const syncCoinsAndMeta = () => {
      setHoneyCoins(getTownHoneyCoins());
      setDiscoveredStars(loadTownMeta().discoveredStars);
      setWishClaimedToday(
        hasClaimedDailyActivityToday('observatory_wish' as DailyCozyActivityId, 1)
      );
    };
    const handleSaveSlotChanged = () => {
      clearLivingMixPlateCache();
      setHoneyCoins(getTownHoneyCoins());
      setDiscoveredStars(loadTownMeta().discoveredStars);
      setWishClaimedToday(
        hasClaimedDailyActivityToday('observatory_wish' as DailyCozyActivityId, 1)
      );
      setSeason(loadTownSeason());
      setActiveBlessing(getActiveDailyFortuneBlessing());
      setChestCode(['0', '0', '0']);
      setCatPets(0);
      setWishMessage(null);
      setCsCuddleNote(null);
      setDdCuddleNote(null);
      setObservatoryOpen(false);
      setChestModalOpen(false);
      setJournalOpen(false);
      setCsDialogOpen(false);
      setDdDialogOpen(false);
      setDialogue(null);
      setActiveModal(null);
      setEmotePickerOpen(false);
      setMobileMenuOpen(false);
      if (cozyToastTimerRef.current !== null) {
        window.clearTimeout(cozyToastTimerRef.current);
        cozyToastTimerRef.current = null;
      }
      if (chestShakeTimerRef.current !== null) {
        window.clearTimeout(chestShakeTimerRef.current);
        chestShakeTimerRef.current = null;
      }
      setCozyToast(null);
      setChestShake(false);
      setResting(false);
      clearActiveAction();
      pendingActionRef.current = null;
      activeEmoteRef.current = null;
      interactionVfxRef.current.clear();
      teaSteamUntilRef.current = 0;
      teaBonusToastUntilRef.current = 0;
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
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
        syncSeason();
      }
      if (
        key === null ||
        key === 'furry_town_gameplay_loop_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncBlessing();
      }
      if (
        key === null ||
        key === CABIN_COZY_DAILY_KEY ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'dongdong_daily_activity_rewards_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncCoinsAndMeta();
      }
    };
    window.addEventListener('dongdong:coins-changed', syncCoinsAndMeta);
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncBlessing);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncBlessing);
    window.addEventListener('focus', syncCoinsAndMeta);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoinsAndMeta);
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncBlessing);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncBlessing);
      window.removeEventListener('focus', syncCoinsAndMeta);
      clearLivingMixPlateCache();
      clearCompositedBackdropCache();
      disposePixelcoreLightingResources();
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setResting(false);
    setDialogue(null);
    setObservatoryOpen(false);
    setChestModalOpen(false);
    setJournalOpen(false);
    setActiveModal(null);
    setCsDialogOpen(false);
    setDdDialogOpen(false);
    setEmotePickerOpen(false);
    setHoveredId(null);
    setNearbyId(null);
    teaSteamUntilRef.current = 0;
    teaBonusToastUntilRef.current = 0;
    pendingActionRef.current = null;
    activeActionRef.current = null;
    setActiveAction(null);
    interactionVfxRef.current.clear();
    pathQueueRef.current = [];
    const colMap = INDOOR_COLLISIONS[room];
    const spawn = getRoomDoorstepSpawn(room, spawnFromZone);
    const safeAv = findNearestWalkable(spawn.x, spawn.y, colMap, 120) ?? { x: 300, y: 298 };
    avatarRef.current = { x: safeAv.x, y: safeAv.y, facing: spawn.facing, moving: false };
    petTargetRef.current = null;
    if (spawn.matchedDoorstep || !isPositionWalkable(petRef.current.x, petRef.current.y, colMap)) {
      const desiredPetX = spawn.matchedDoorstep ? spawn.petX : petRef.current.x;
      const desiredPetY = spawn.matchedDoorstep ? spawn.petY : petRef.current.y;
      const safePet =
        findNearestWalkable(desiredPetX, desiredPetY, colMap, 120) ??
        findNearestWalkable(safeAv.x, safeAv.y, colMap, 120) ?? { x: 356, y: 292 };
      petRef.current.x = safePet.x;
      petRef.current.y = safePet.y;
      petRef.current.facing = spawn.facing;
      petRef.current.state = 'idle';
    }
    needsRoomCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsRoomCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsRoomCameraSnapRef.current = false;
        }
      } else {
        syncCanPan(true);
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
  }, [room, spawnFromZone, centerCameraOnPlayer, syncCanPan]);

  const setPlayerAction = (action: WorldPlayerActionState | null) => {
    activeActionRef.current = action;
    setActiveAction(action);
  };

  const clearActiveAction = () => {
    pendingActionRef.current = null;
    if (activeActionRef.current) {
      activeActionRef.current = null;
      setActiveAction(null);
      const colMap = INDOOR_COLLISIONS[stateRef.current.room];
      if (!isPositionWalkable(avatarRef.current.x, avatarRef.current.y, colMap)) {
        const safe = findNearestWalkable(avatarRef.current.x, avatarRef.current.y, colMap, 120);
        if (safe) {
          avatarRef.current.x = safe.x;
          avatarRef.current.y = safe.y;
        }
      }
    }
  };

  const walkAndPerform = (
    targetX: number,
    targetY: number,
    walkFirst: boolean,
    onArrive: () => void
  ) => {
    const av = avatarRef.current;
    if (!walkFirst || Math.hypot(av.x - targetX, av.y - targetY) <= 14) {
      pathQueueRef.current = [];
      pendingActionRef.current = null;
      onArrive();
      return;
    }
    clearActiveAction();
    const path = computeWalkPath(av.x, av.y, targetX, targetY, INDOOR_COLLISIONS[room], 8);
    if (path.length === 0) {
      onArrive();
    } else {
      pathQueueRef.current = path;
      pendingActionRef.current = onArrive;
    }
  };

  const handleActionSecondary = () => {
    const act = activeActionRef.current;
    if (!act) return;
    if (act.propId === 'desk') {
      soundEngine.playClick();
      onMarkExplored('desk');
      setDialogue(null);
      if (EDITION.hasStudyFeatures) setActiveModal('desk');
      else setJournalOpen(true);
    } else if (act.propId === 'fireplace') {
      const next = !stateRef.current.fireOn;
      setFireOn(next);
      if (next) {
        soundEngine.playHearthWarm();
        const claimed = triggerDailyCabinWarmth('fireplace');
        interactionVfxRef.current.spawnWarmEmbers(
          388,
          206,
          12,
          claimed ? `围炉暖意彩蛋 +${CABIN_COZY_DAILY_COINS} 蜜罐币！` : '炉火重新燃旺啦～'
        );
      } else {
        soundEngine.playLampSwitch(false);
        interactionVfxRef.current.spawnFeedbackPill(388, 196, '炉火已轻轻熄灭', '#cbd5e1');
      }
      const updated: WorldPlayerActionState = {
        ...act,
        secondaryLabel: next ? '熄灭炉火' : '点旺炉火',
      };
      setPlayerAction(updated);
    } else if (act.propId === 'vinyl') {
      soundEngine.playClick();
      if (onOpenMusicBox) {
        onOpenMusicBox();
      } else {
        worldBgmEngine.unlock();
        worldBgmEngine.toggleMute();
      }
    } else if (act.propId === 'telescope') {
      soundEngine.playSecretUnlock();
      setDialogue(null);
      setDiscoveredStars(loadTownMeta().discoveredStars);
      setWishMessage(null);
      setObservatoryOpen(true);
    }
  };

  const triggerPlayerEmote = (id: PlayerEmoteId) => {
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    if (id === 'wave') {
      soundEngine.playClick();
    } else if (id === 'heart') {
      soundEngine.playCatMeow();
    } else if (id === 'music') {
      soundEngine.playHeal();
    } else if (id === 'sparkle') {
      soundEngine.playSecretUnlock();
    } else if (id === 'tea') {
      soundEngine.playHeal();
    } else if (id === 'sit') {
      soundEngine.playClick();
    } else {
      soundEngine.playSleepChime();
    }
    // Trigger the character's REAL physical true 8-frame action right where they stand (skip while sleeping in bed)
    if (!stateRef.current.resting) {
      const av = avatarRef.current;
      pathQueueRef.current = [];
      pendingActionRef.current = null;
      const nextAct = buildEmotePhysicalAction(id, av.x, av.y, av.facing, now);
      av.moving = false;
      setPlayerAction(nextAct);
      if (id === 'sparkle') {
        interactionVfxRef.current.spawnSparkBurst(av.x, av.y - 24, '#fde047', 12);
      } else if (id === 'heart') {
        interactionVfxRef.current.spawnHeartBurst(av.x, av.y - 20, 6);
      }
    }
    petHeartUntilRef.current = now + 2000;
    petPauseUntilRef.current = now + 2000;
    petTargetRef.current = null;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  const openFireplaceDialogue = () => {
    const isLit = stateRef.current.fireOn;
    if (isLit) {
      soundEngine.playHearthWarm();
      const claimed = triggerDailyCabinWarmth('fireplace');
      interactionVfxRef.current.spawnWarmEmbers(
        388,
        206,
        claimed ? 12 : 8,
        claimed ? `围炉暖意彩蛋 +${CABIN_COZY_DAILY_COINS} 蜜罐币！` : undefined
      );
    } else {
      soundEngine.playHeal();
    }
    setDialogue({
      speaker: isLit ? '暖心砖石壁炉 · 噼啪燃起暖意' : '暖心砖石壁炉 · 炉火已熄',
      text: isLit
        ? '噼啪噼啪～ 橙红炉火暖融融的！砖缝里隐约刻着一行小字：「宝箱密码线索①：第一位数字是 3」。趁着炉火正旺，也可以直接开火做像素料理哦！'
        : '壁炉里还留着一缕余温与宁静，砖缝里隐约刻着一行小字：「宝箱密码线索①：第一位数字是 3」。随时可以点旺炉火取暖或做热乎乎的像素料理～',
      actionLabel: onOpenKitchen ? '打开暖炉像素烹饪厨房 (12道料理)' : undefined,
      onAction: onOpenKitchen
        ? () => {
            setDialogue(null);
            onOpenKitchen();
          }
        : undefined,
    });
  };

  const triggerHotspot = (id: string, walkFirst = true) => {
    if (id !== 'bed' && (resting || stateRef.current.resting)) {
      stateRef.current.resting = false;
      setResting(false);
    }
    const meta = currentBoxes.find((h) => h.id === id);
    const isCustomPoseHotspot =
      id === 'desk' ||
      id === 'fireplace' ||
      id === 'vinyl' ||
      id === 'starTea' ||
      id === 'telescope' ||
      id === 'bookshelf' ||
      id === 'board' ||
      id === 'mural' ||
      id === 'cat' ||
      id === 'bed';

    if (!isCustomPoseHotspot) {
      clearActiveAction();
      if (walkFirst && meta) {
        const av = avatarRef.current;
        pathQueueRef.current = computeWalkPath(
          av.x,
          av.y,
          meta.walkX,
          meta.walkY,
          INDOOR_COLLISIONS[room],
          8
        );
      }
    }

    switch (id) {
      case 'door':
        soundEngine.playClick();
        onChangeZone('yard');
        break;
      case 'toLoft':
        soundEngine.playDoorOpen();
        onChangeZone('loft');
        break;
      case 'toSunroom':
        soundEngine.playDoorOpen();
        onChangeZone('sunroom');
        break;
      case 'toDungeon':
        soundEngine.playDoorOpen();
        onChangeZone('dungeon');
        break;
      case 'toDorm':
        soundEngine.playDoorOpen();
        onChangeZone('dorm');
        break;
      case 'toArcade':
        soundEngine.playDoorOpen();
        onChangeZone('arcade');
        break;
      case 'toLiving':
        soundEngine.playDoorOpen();
        onChangeZone('living');
        break;
      case 'bookshelf': {
        soundEngine.playClick();
        onMarkExplored('bookshelf');
        setDialogue(null);
        const av = avatarRef.current;
        const face: 'left' | 'right' = 115 >= av.x ? 'right' : 'left';
        av.facing = face;
        pathQueueRef.current = [];
        pendingActionRef.current = null;
        setPlayerAction({
          kind: 'telescope_peek',
          x: av.x,
          y: av.y,
          facing: face,
          startedAt: performance.now(),
          durationMs: 1100,
          label: '翻阅藏书中',
          propId: 'bookshelf',
        });
        interactionVfxRef.current.spawnSparkBurst(115, 134, '#fde047', 10, '翻开书卷');
        if (EDITION.hasStudyFeatures) setActiveModal('bookshelf');
        else if (onOpenGuide) onOpenGuide();
        else setJournalOpen(true);
        break;
      }
      case 'mirror':
        soundEngine.playClick();
        setDialogue(null);
        onOpenStudio('character');
        break;
      case 'desk': {
        if (activeActionRef.current?.propId === 'desk') {
          soundEngine.playClick();
          onMarkExplored('desk');
          setDialogue(null);
          if (EDITION.hasStudyFeatures) setActiveModal('desk');
          else setJournalOpen(true);
          break;
        }
        walkAndPerform(212, 224, walkFirst, () => {
          soundEngine.playClick();
          onMarkExplored('desk');
          setDialogue(null);
          avatarRef.current.facing = 'right';
          setPlayerAction({
            kind: 'sit',
            x: 211,
            y: 202,
            facing: 'right',
            startedAt: performance.now(),
            label: '正在书桌前小坐',
            propId: 'desk',
            secondaryLabel: EDITION.hasStudyFeatures ? '打开笔记' : '冒险手账',
          });
          interactionVfxRef.current.spawnSparkBurst(212, 168, '#fde047', 8, '落座书桌前');
        });
        break;
      }
      case 'games':
        soundEngine.playClick();
        onMarkExplored('games');
        setDialogue(null);
        if (EDITION.hasStudyFeatures) {
          setActiveModal('games');
        } else if (onOpenArcade) {
          onOpenArcade();
        } else {
          setJournalOpen(true);
        }
        break;
      case 'window':
        soundEngine.playClick();
        onCycleSky();
        break;
      case 'lamp': {
        const next = !lampOn;
        setLampOn(next);
        soundEngine.playLampSwitch(next);
        if (next && triggerDailyCabinWarmth('lamp')) {
          interactionVfxRef.current.spawnSparkBurst(
            534,
            100,
            '#fde047',
            10,
            `暖灯初亮 +${CABIN_COZY_DAILY_COINS} 蜜罐币！`
          );
        }
        break;
      }
      case 'mural': {
        soundEngine.playClick();
        const av = avatarRef.current;
        const face: 'left' | 'right' = 569 >= av.x ? 'right' : 'left';
        av.facing = face;
        pathQueueRef.current = [];
        pendingActionRef.current = null;
        setPlayerAction({
          kind: 'telescope_peek',
          x: av.x,
          y: av.y,
          facing: face,
          startedAt: performance.now(),
          durationMs: 1100,
          label: '欣赏像素挂画',
          propId: 'mural',
        });
        interactionVfxRef.current.spawnSparkBurst(569, 60, '#f472b6', 10, '像素挂画灵感');
        if (onOpenMuralStudio) {
          setDialogue(null);
          onOpenMuralStudio();
        } else {
          setDialogue({
            speaker: '客厅像素挂画框',
            text: '这面橡木画框用来展示你的专属 16×16 像素挂画！',
          });
        }
        break;
      }
      case 'fireplace': {
        if (activeActionRef.current?.propId === 'fireplace') {
          openFireplaceDialogue();
          break;
        }
        walkAndPerform(376, 222, walkFirst, () => {
          const isLit = stateRef.current.fireOn;
          if (isLit) {
            soundEngine.playHearthWarm();
          } else {
            soundEngine.playHeal();
          }
          setDialogue(null);
          avatarRef.current.facing = 'right';
          setPlayerAction({
            kind: 'warm_hands',
            x: 376,
            y: 222,
            facing: 'right',
            startedAt: performance.now(),
            label: '围炉烤手取暖中',
            propId: 'fireplace',
            secondaryLabel: isLit ? '熄灭炉火' : '点旺炉火',
          });
          const claimed = isLit ? triggerDailyCabinWarmth('fireplace') : false;
          interactionVfxRef.current.spawnWarmEmbers(
            388,
            206,
            claimed ? 14 : 10,
            claimed
              ? `围炉暖意彩蛋 +${CABIN_COZY_DAILY_COINS} 蜜罐币！`
              : isLit
                ? '炉火暖烘烘的～'
                : '围炉小憩中'
          );
        });
        break;
      }
      case 'board': {
        soundEngine.playClick();
        const av = avatarRef.current;
        const face: 'left' | 'right' = 388 >= av.x ? 'right' : 'left';
        av.facing = face;
        pathQueueRef.current = [];
        pendingActionRef.current = null;
        setPlayerAction({
          kind: 'telescope_peek',
          x: av.x,
          y: av.y,
          facing: face,
          startedAt: performance.now(),
          durationMs: 1100,
          label: '查看布告栏',
          propId: 'board',
        });
        interactionVfxRef.current.spawnSparkBurst(388, 72, '#fbbf24', 10, '查看布告栏');
        setDialogue({
          speaker: '墙上木质布告栏 · 访客留言墙',
          text: EDITION.isPureGame
            ? '便利贴上写着：「欢迎来到福瑞小镇小屋！宝箱密码线索③：最后一位数字是 5」。点击下方可以钉一张像素明信片留言！'
            : '便利贴上写着：「欢迎来到东东的小屋！宝箱密码线索③：最后一位数字是 5」。点击下方可以给东东钉一张像素明信片留言！',
          actionLabel: onOpenGuestbook
            ? '打开像素明信片访客留言板'
            : EDITION.hasAdminFeatures
              ? '进入屋主后台'
              : undefined,
          onAction: onOpenGuestbook
            ? () => {
                setDialogue(null);
                onOpenGuestbook();
              }
            : EDITION.hasAdminFeatures
              ? () => {
                  navigate('/admin');
                }
              : undefined,
        });
        break;
      }
      case 'bed': {
        clearActiveAction();
        const next = !resting;
        setResting(next);
        pathQueueRef.current = [];
        if (next) {
          soundEngine.playSleepChime();
          setDialogue(null);
        } else {
          soundEngine.playClick();
        }
        break;
      }
      case 'vinyl': {
        if (activeActionRef.current?.propId === 'vinyl') {
          soundEngine.playClick();
          if (onOpenMusicBox) {
            onOpenMusicBox();
          } else {
            worldBgmEngine.unlock();
            worldBgmEngine.toggleMute();
          }
          break;
        }
        walkAndPerform(112, 284, walkFirst, () => {
          soundEngine.playClick();
          worldBgmEngine.unlock();
          setDialogue(null);
          avatarRef.current.facing = 'left';
          setPlayerAction({
            kind: 'dance_groove',
            x: 112,
            y: 284,
            facing: 'left',
            startedAt: performance.now(),
            label: '随黑胶节拍轻晃中',
            propId: 'vinyl',
            secondaryLabel: onOpenMusicBox ? '打开八音盒' : '切换音乐',
          });
          interactionVfxRef.current.spawnBellWave(72, 272, '黑胶旋律响起～');
        });
        break;
      }
      case 'telescope': {
        if (activeActionRef.current?.propId === 'telescope') {
          soundEngine.playSecretUnlock();
          setDialogue(null);
          setDiscoveredStars(loadTownMeta().discoveredStars);
          setWishMessage(null);
          setObservatoryOpen(true);
          break;
        }
        const isSunroom = room === 'sunroom';
        const targetX = isSunroom ? 282 : 394;
        const targetY = isSunroom ? 236 : 228;
        walkAndPerform(targetX, targetY, walkFirst, () => {
          soundEngine.playSecretUnlock();
          setDialogue(null);
          avatarRef.current.facing = 'right';
          setPlayerAction({
            kind: 'telescope_peek',
            x: targetX,
            y: targetY,
            facing: 'right',
            startedAt: performance.now(),
            label: '透过铜望远镜仰望星穹',
            propId: 'telescope',
            secondaryLabel: '打开观星台',
          });
          interactionVfxRef.current.spawnSparkBurst(
            isSunroom ? 336 : 396,
            isSunroom ? 168 : 146,
            '#7dd3fc',
            12,
            '璀璨星河映入眼帘'
          );
        });
        break;
      }
      case 'trophyCase': {
        soundEngine.playClick();
        if (room === 'sunroom') {
          const ach = getAchievementSummary();
          const storySave = loadStoryTheaterSave();
          const relicLabels = [
            storySave.clearedBooks.includes('gaokao') ? '723分反杀状元匾' : null,
            storySave.clearedBooks.includes('zhenjiaqianjin') ? '昭盛控股金印' : null,
            storySave.clearedBooks.includes('moshi') ? '曙光钢铁盾' : null,
          ].filter(Boolean);
          const relicHint =
            relicLabels.length > 0
              ? `展柜顶座已陈列你的剧情副本珍藏：${relicLabels.join('、')}（${relicLabels.length}/3）！`
              : '展柜顶座预留了 3 座剧情副本荣誉金座（通关学园 / 昭盛 / 雾岭老宅即可点亮）！';
          const rewardHint =
            ach.unclaimedReady > 0
              ? `当前还有 ${ach.unclaimedReady} 项成就赏金（共 +${ach.unclaimedCoins} 蜜罐币）待领取！`
              : '每一件传奇兵器、金杯与副本荣誉都在丝绒灯光下熠熠生辉～';
          setDialogue({
            speaker: `传奇兵器与奖杯红丝绒展柜 · 成就 ${ach.unlocked}/${ach.total}`,
            text: `红丝绒展柜内陈列着星穹圣刃、冠军奖杯、深渊紫晶魔球与金龙雕像！${relicHint}${rewardHint}`,
            actionLabel: onOpenTrophyHall ? '打开成就殿堂' : '查看小屋探索图鉴',
            onAction: () => {
              setDialogue(null);
              if (onOpenTrophyHall) {
                onOpenTrophyHall();
              } else {
                setJournalOpen(true);
              }
            },
            secondaryActionLabel: onOpen3DViewer ? '打开 3D 奇珍展柜' : undefined,
            onSecondaryAction: onOpen3DViewer
              ? () => {
                  setDialogue(null);
                  onOpen3DViewer('avatar');
                }
              : undefined,
          });
          break;
        }
        if (onOpenTrophyHall) {
          onOpenTrophyHall();
        } else {
          setJournalOpen(true);
        }
        break;
      }
      case 'specimenCase': {
        soundEngine.playClick();
        const meta = loadTownMeta();
        const caughtSpecies = Object.keys(meta.caughtFish).length;
        const totalCaught = Object.values(meta.caughtFish).reduce((sum, n) => sum + n, 0);
        setDialogue({
          speaker: `海洋贝壳与水族标本展柜 · 图鉴 ${caughtSpecies}/${FISH_SPECIES.length}`,
          text: `碧蓝背光展柜里收藏着螺旋彩虹海螺、发光珊瑚海星、红珊瑚枝、珍珠巨贝与恒温生态锦鲤瓶！当前已收集 ${caughtSpecies}/${FISH_SPECIES.length} 种鱼类图鉴（累计钓获 ${totalCaught} 条），随时可打开像素水族箱近距离观赏游动的收藏鱼群～`,
          actionLabel: onOpenAquarium
            ? '打开像素水族箱 · 海滨收藏馆'
            : onOpen3DViewer
              ? '在 3D 展柜鉴赏奇珍'
              : undefined,
          onAction: onOpenAquarium
            ? () => {
                setDialogue(null);
                onOpenAquarium();
              }
            : onOpen3DViewer
              ? () => {
                  setDialogue(null);
                  onOpen3DViewer('avatar');
                }
              : undefined,
        });
        break;
      }
      case 'archiveWall': {
        soundEngine.playClick();
        setDialogue({
          speaker: 'K404 怪谈密封档案柜与像素画廊墙',
          text: '上方鎏金画廊墙并排挂着《星夜小屋》《锦鲤碧池》《404绯月尖塔》三幅微缩像素藏品；下方贴着黄色封条的铁皮柜收存着 K404 怪谈绝密卷宗与星象地球仪。你可以亲自创作像素挂画，或翻阅完整小镇漫游指南！',
          actionLabel: onOpenMuralStudio ? '打开像素挂画工坊' : onOpenGuide ? '打开小镇漫游指南' : undefined,
          onAction: onOpenMuralStudio
            ? () => {
                setDialogue(null);
                onOpenMuralStudio();
              }
            : onOpenGuide
              ? () => {
                  setDialogue(null);
                  onOpenGuide();
                }
              : undefined,
          secondaryActionLabel: onOpenMuralStudio && onOpenGuide ? '翻阅小镇漫游指南' : undefined,
          onSecondaryAction:
            onOpenMuralStudio && onOpenGuide
              ? () => {
                  setDialogue(null);
                  onOpenGuide();
                }
              : undefined,
        });
        break;
      }
      case 'starTea': {
        walkAndPerform(564, 272, walkFirst, () => {
          soundEngine.playHeal();
          setDialogue(null);
          const nowTs = monotonicNow();
          teaSteamUntilRef.current = nowTs + 4000;
          const teaBonus = claimDailySunroomTeaBonus();
          const clueRes = discoverTreasureClue('sunroom_prism');
          avatarRef.current.facing = 'left';
          setPlayerAction({
            kind: 'sip_tea',
            x: 592,
            y: 244,
            facing: 'left',
            startedAt: performance.now(),
            label: '品茶赏星中',
            propId: 'starTea',
            cupColor: '#fde68a',
          });
          const feedbackText = clueRes.newlyFound
            ? teaBonus.granted
              ? `发现星穹线索④！+${teaBonus.bonus} 蜜罐币`
              : '发现星穹线索④！已入藏宝图'
            : teaBonus.granted
              ? `暖茶入喉 +${teaBonus.bonus} 蜜罐币`
              : '星茶氤氲 · 悠然赏星～';
          interactionVfxRef.current.spawnHeartBurst(588, 232, 7, feedbackText);
        });
        break;
      }
      case 'cat': {
        soundEngine.playCatMeow();
        onMarkExplored('pet');
        const next = catPets + 1;
        setCatPets(next);
        const nowMono = monotonicNow();
        setPetHeartUntil(nowMono + 1400);
        petFollowUntilRef.current = nowMono + 8000;
        petPauseUntilRef.current = 0;
        petRef.current.state = 'happy';

        const av = avatarRef.current;
        const petPos = petRef.current;
        const cuddleFacing: 'left' | 'right' = petPos.x >= av.x ? 'right' : 'left';
        av.facing = cuddleFacing;
        pathQueueRef.current = [];
        pendingActionRef.current = null;
        setPlayerAction({
          kind: 'pet_cuddle',
          x: av.x,
          y: av.y,
          facing: cuddleFacing,
          startedAt: performance.now(),
          durationMs: 900,
          label: '贴贴萌宠中',
          propId: 'cat',
        });
        interactionVfxRef.current.spawnHeartBurst(petPos.x, petPos.y, 7, '蹭蹭好开心～');

        const spMeta = PET_SPECIES_OPTIONS.find((s) => s.id === pet.species) || PET_SPECIES_OPTIONS[0];
        const soundWord =
          pet.species === 'shiba'
            ? '汪汪～'
            : pet.species === 'duck'
            ? '嘎嘎～'
            : pet.species === 'dragon' || pet.species === 'fox'
            ? '嗷呜～'
            : pet.species === 'bunny'
            ? '蹦蹦～'
            : pet.species === 'panda'
            ? '嘤嘤～'
            : pet.species === 'penguin'
            ? '啾啾～'
            : '喵呜～';

        const lines = [
          `${soundWord} 我是${pet.name}！无论在一楼客厅、二楼阁楼还是星穹观星展馆，我都会陪着你散步哦～`,
          `${soundWord} 偷偷告诉你一个秘密：「宝箱密码线索②：中间那位数字是 6」！`,
          `${soundWord} 点右上角的「装修」按钮，还可以一键换樱花风/星空风哦！`,
          `${soundWord} 好喜欢被你摸头！(和${pet.name}的亲密度 Lv.${next} )`,
        ];
        setDialogue({
          speaker: `${pet.name}（${spMeta.label}）· 亲密度 ${next}`,
          text: lines[(next - 1) % lines.length],
          actionLabel: onOpenPetCare ? '喂零食/梳毛 · 提升亲密度' : '给宠物换衣服 / 换品种',
          onAction: () => {
            setDialogue(null);
            if (onOpenPetCare) {
              onOpenPetCare();
            } else {
              onOpenStudio('pet');
            }
          },
        });
        break;
      }
      case 'chest': {
        soundEngine.playClick();
        const av = avatarRef.current;
        av.facing = 'right';
        setPlayerAction({
          kind: 'open_chest',
          x: av.x,
          y: av.y,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 900,
          label: '蹲身检视神秘木箱',
          propId: 'chest',
        });
        interactionVfxRef.current.spawnSparkBurst(465, 274, '#fde047', 10, '检查箱锁机关');
        setDialogue(null);
        setChestModalOpen(true);
        break;
      }
    }
  };

  // Latest keyboard interaction handlers ref so window listeners register once without render churn
  const keyHandlersRef = useRef({
    observatoryOpen: false,
    csDialogOpen: false,
    ddDialogOpen: false,
    mobileMenuOpen: false,
    chestModalOpen: false,
    journalOpen: false,
    activeModal: null as ActiveRoomModal,
    dialogue: null as DialogueBox | null,
    emotePickerOpen: false,
    resting: false,
    nearbyId: null as string | null,
    clearActiveAction: () => {},
    triggerHotspot: (_id: string, _walkFirst?: boolean) => {},
    triggerPlayerEmote: (_id: PlayerEmoteId) => {},
  });
  keyHandlersRef.current = {
    observatoryOpen,
    csDialogOpen,
    ddDialogOpen,
    mobileMenuOpen,
    chestModalOpen,
    journalOpen,
    activeModal,
    dialogue,
    emotePickerOpen,
    resting,
    nearbyId,
    clearActiveAction,
    triggerHotspot,
    triggerPlayerEmote,
  };

  // Keyboard movement + [E] interact + clean Escape dismissal (mounted once via refs — zero listener thrashing!)
  useEffect(() => {
    const isTitleScreenOpen = () =>
      typeof document !== 'undefined' &&
      document.documentElement.dataset.titleScreenOpen === 'true';
    const isElementVisible = (el: Element): boolean => {
      if (!(el instanceof HTMLElement)) return true;
      if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const hasExternalDialog = () =>
      typeof document !== 'undefined' &&
      Array.from(
        document.querySelectorAll(
          '[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-gamepad-scope="modal"]'
        )
      ).some((el) => {
        if (el.closest('[data-room-inline-dialog]')) return false;
        if (
          el.matches('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]') ||
          Boolean(el.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
        ) {
          return false;
        }
        return isElementVisible(el);
      });

    const onEscape = (e: KeyboardEvent) => {
      if (document.fullscreenElement) return;
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (e.key !== 'Escape' || e.defaultPrevented || isTitleScreenOpen()) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      // Let any higher-level external modal (e.g. WorldMap, Pause, Settings, Kitchen) handle Escape itself
      if (hasExternalDialog()) return;
      const h = keyHandlersRef.current;
      // RoomModals manages its own Escape (including preview sub-modals) and carries role="dialog"
      if (h.activeModal) return;

      const consumeEscape = () => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      };

      if (h.observatoryOpen) {
        consumeEscape();
        setObservatoryOpen(false);
        return;
      }
      if (h.csDialogOpen) {
        consumeEscape();
        setCsDialogOpen(false);
        return;
      }
      if (h.ddDialogOpen) {
        consumeEscape();
        setDdDialogOpen(false);
        return;
      }
      if (h.mobileMenuOpen) {
        consumeEscape();
        setMobileMenuOpen(false);
        return;
      }
      if (h.chestModalOpen) {
        consumeEscape();
        setChestModalOpen(false);
        return;
      }
      if (h.journalOpen) {
        consumeEscape();
        setJournalOpen(false);
        return;
      }
      if (h.dialogue) {
        consumeEscape();
        setDialogue(null);
        return;
      }
      if (h.emotePickerOpen) {
        consumeEscape();
        setEmotePickerOpen(false);
        return;
      }
      if (h.resting || activeActionRef.current) {
        consumeEscape();
        soundEngine.playClick();
        if (h.resting) {
          setResting(false);
        }
        if (activeActionRef.current) {
          h.clearActiveAction();
        }
      }
    };

    const down = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || isTitleScreenOpen()) return;
      if (e.key === 'Escape') return;
      const h = keyHandlersRef.current;

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      if (
        h.activeModal ||
        h.chestModalOpen ||
        h.journalOpen ||
        h.observatoryOpen ||
        h.csDialogOpen ||
        h.ddDialogOpen ||
        h.mobileMenuOpen ||
        hasExternalDialog()
      ) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const k = e.key.toLowerCase();
      if (h.dialogue) {
        keysRef.current.clear();
        clearGamepadDirs();
        if (k === ' ' || k === 'enter' || k === 'e') {
          if (
            (k === ' ' || k === 'enter') &&
            targetEl &&
            Boolean(targetEl.closest('button, a, [role="button"]'))
          ) {
            return;
          }
          e.preventDefault();
          if (!e.repeat) {
            soundEngine.playClick();
            setDialogue(null);
          }
        }
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (h.emotePickerOpen) setEmotePickerOpen(false);
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          activeEl.tagName !== 'INPUT' &&
          activeEl.tagName !== 'TEXTAREA' &&
          activeEl.tagName !== 'SELECT' &&
          !activeEl.isContentEditable
        ) {
          const focusedBtn = activeEl.matches('button, [role="button"]')
            ? activeEl
            : activeEl.closest<HTMLElement>('button, [role="button"]');
          focusedBtn?.blur();
        }
        if (h.resting) setResting(false);
        h.clearActiveAction();
        pathQueueRef.current = [];
        keysRef.current.add(k);
      } else if ((k === 'e' || k === ' ' || k === 'enter') && h.nearbyId) {
        if (e.repeat) return;
        if (
          (k === ' ' || k === 'enter') &&
          targetEl &&
          Boolean(targetEl.closest('button, a, [role="button"]'))
        ) {
          return;
        }
        e.preventDefault();
        h.triggerHotspot(h.nearbyId, false);
      } else if (!e.repeat && !h.dialogue) {
        const matchedEmote = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matchedEmote) {
          h.triggerPlayerEmote(matchedEmote.id);
        }
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const clearHeldKeys = () => {
      keysRef.current.clear();
      clearGamepadDirs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        keysRef.current.clear();
        clearGamepadDirs();
      }
    };
    window.addEventListener('keydown', onEscape, true);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearHeldKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onEscape, true);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearHeldKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Latest indoor UI/interaction handlers for stable gamepad frame subscriber
  const gamepadHandlersRef = useRef({
    hasDialogue: false,
    emotePickerOpen: false,
    mobileMenuOpen: false,
    resting: false,
    nearbyId: null as string | null,
    modalOpen: false,
    triggerNearby: () => {},
    clearActionAndRest: () => {},
  });
  gamepadHandlersRef.current = {
    hasDialogue: Boolean(dialogue),
    emotePickerOpen,
    mobileMenuOpen,
    resting,
    nearbyId,
    modalOpen: Boolean(
      activeModal || chestModalOpen || journalOpen || observatoryOpen || csDialogOpen || ddDialogOpen
    ),
    triggerNearby: () => {
      if (nearbyId) {
        triggerHotspot(nearbyId, false);
      }
    },
    clearActionAndRest: () => {
      if (resting) setResting(false);
      clearActiveAction();
    },
  };

  // Native Gamepad navigation & movement (source-separated from keyboard keys)
  useEffect(() => {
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

      const h = gamepadHandlersRef.current;
      const isTitleScreenOpen =
        document.documentElement.dataset.titleScreenOpen === 'true';
      const hasOtherDialog = hasCachedVisibleDialog({
        excludeSelector:
          '[aria-label="小屋菜单"], [data-room-inline-dialog="dialogue"], [data-room-inline-dialog="emote"]',
      });
      if (isTitleScreenOpen || h.modalOpen || hasOtherDialog) {
        clearGamepadDirs();
        return;
      }

      if (!EDITION.isPureGame && snap.justPressed.start) {
        clearGamepadDirs();
        setMobileMenuOpen((v) => !v);
        return;
      }

      if (h.mobileMenuOpen) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.cancel) {
        if (!h.hasDialogue) {
          if (h.emotePickerOpen) {
            setEmotePickerOpen(false);
            return;
          }
          if (h.resting || activeActionRef.current) {
            soundEngine.playClick();
            h.clearActionAndRest();
            return;
          }
        }
      }

      if (snap.justPressed.confirm) {
        if (h.hasDialogue) {
          const focusedDialogueBtn = document.activeElement?.closest(
            '[data-room-inline-dialog="dialogue"] button, [data-room-inline-dialog="dialogue"] [role="button"]'
          );
          if (!focusedDialogueBtn) {
            setDialogue(null);
          }
        } else if (h.nearbyId && !h.emotePickerOpen) {
          h.triggerNearby();
        }
      }

      if (snap.justPressed.spell && !h.hasDialogue) {
        setEmotePickerOpen((v) => !v);
      }

      if (h.hasDialogue) {
        clearGamepadDirs();
        return;
      }

      const moveLeft = snap.moveX < -0.25;
      const moveRight = snap.moveX > 0.25;
      const moveUp = snap.moveY < -0.35;
      const moveDown = snap.moveY > 0.35;
      if (h.emotePickerOpen && (moveLeft || moveRight || moveUp || moveDown)) {
        setEmotePickerOpen(false);
      }

      const gp = gamepadDirsRef.current;
      const syncDir = (dir: 'left' | 'right' | 'up' | 'down', key: string, active: boolean) => {
        if (active && !gp[dir]) {
          gp[dir] = true;
          h.clearActionAndRest();
          pathQueueRef.current = [];
          keysRef.current.add(key);
        } else if (!active && gp[dir]) {
          gp[dir] = false;
          keysRef.current.delete(key);
        }
      };

      syncDir('left', 'gp_left', moveLeft);
      syncDir('right', 'gp_right', moveRight);
      syncDir('up', 'gp_up', moveUp);
      syncDir('down', 'gp_down', moveDown);
    }, { claimDirectInput: true });

    return () => {
      unsubscribe();
      clearGamepadDirs();
    };
  }, []);

  // Main 60fps high-resolution 640x360 Terraria render + physics + roaming pet AI loop
  useEffect(() => {
    let raf = 0;
    let mounted = true;
    let lastNearbyCheck = 0;
    let lastTimeMs = 0;
    const petFollowMem = createCompanionFollowMemory(-1);

    const computeDialogState = () => {
      const root = roomRootRef.current;
      const list = getCachedVisibleDialogs(true);
      let isOccluded = false;
      for (let i = 0; i < list.length; i++) {
        const el = list[i];
        if (root && el.contains(root)) continue;
        if (
          el.getAttribute('aria-modal') === 'false' ||
          el.matches(
            '[aria-label="小屋菜单"], [data-room-inline-dialog="dialogue"], [data-room-inline-dialog="emote"], [data-no-scrim="true"], [data-cameo-dialog="true"]',
          ) ||
          Boolean(el.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
        ) {
          continue;
        }
        isOccluded = true;
        break;
      }
      const visibleDialogs = getCachedVisibleDialogs(false);
      let hasBlockingDialog = false;
      for (let i = 0; i < visibleDialogs.length; i++) {
        if (!visibleDialogs[i].closest('[data-room-inline-dialog="emote"]')) {
          hasBlockingDialog = true;
          break;
        }
      }
      return {
        occluded: isOccluded,
        anyDialog: hasBlockingDialog,
      };
    };
    let { occluded, anyDialog } = computeDialogState();

    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        occluded ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
      );
    };

    const scheduleNext = () => {
      if (mounted && !isLoopPaused() && !raf) {
        raf = requestAnimationFrame(loop);
      }
    };

    const loop = (timeMs: number) => {
      raf = 0;
      if (!mounted || isLoopPaused()) return;
      const dt = lastTimeMs > 0 ? Math.min(0.05, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 1 / 60;
      lastTimeMs = timeMs;
      const timeSec = timeMs / 1000;
      const perfNow = monotonicNow();

      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;

      // 1. Update avatar position with real indoor furniture collision!
      const colMap = INDOOR_COLLISIONS[s.room];
      const kh = keyHandlersRef.current;
      const overlayLocked =
        Boolean(kh.activeModal) ||
        kh.chestModalOpen ||
        kh.journalOpen ||
        kh.observatoryOpen ||
        kh.csDialogOpen ||
        kh.ddDialogOpen ||
        kh.mobileMenuOpen ||
        Boolean(kh.dialogue) ||
        (typeof document !== 'undefined' &&
          (document.documentElement.dataset.titleScreenOpen === 'true' || anyDialog));

      if (overlayLocked) {
        if (keys.size > 0) keys.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingActionRef.current) pendingActionRef.current = null;
        av.moving = false;
      } else {
        let dx = 0;
        let dy = 0;
        const speed = 120 * dt;
        if (keys.has('a') || keys.has('arrowleft') || keys.has('gp_left')) dx -= speed;
        if (keys.has('d') || keys.has('arrowright') || keys.has('gp_right')) dx += speed;
        if (keys.has('w') || keys.has('arrowup') || keys.has('gp_up')) dy -= speed;
        if (keys.has('s') || keys.has('arrowdown') || keys.has('gp_down')) dy += speed;
        if (dx !== 0 && dy !== 0) {
          dx *= Math.SQRT1_2;
          dy *= Math.SQRT1_2;
        }

        if (dx !== 0 || dy !== 0) {
          pathQueueRef.current = [];
          pendingActionRef.current = null;
          if (activeActionRef.current) {
            activeActionRef.current = null;
            setActiveAction(null);
          }
          const res = moveWithCollision(av.x, av.y, dx, dy, colMap);
          av.x = res.x;
          av.y = res.y;
          if (dx < 0) av.facing = 'left';
          if (dx > 0) av.facing = 'right';
          av.moving = res.moved;
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0];
          const tx = wp.x - av.x;
          const ty = wp.y - av.y;
          const dist = Math.hypot(tx, ty);
          if (dist <= 3.6) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
          } else {
            const step = Math.min(dist, 126 * dt);
            const res = moveWithCollision(av.x, av.y, (tx / dist) * step, (ty / dist) * step, colMap);
            av.x = res.x;
            av.y = res.y;
            av.facing = tx < 0 ? 'left' : 'right';
            av.moving = res.moved;
            if (!res.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, colMap, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
              }
            }
          }
          if (pathQueueRef.current.length === 0 && pendingActionRef.current) {
            const arriveFn = pendingActionRef.current;
            pendingActionRef.current = null;
            av.moving = false;
            arriveFn();
          }
        } else {
          av.moving = false;
          if (pendingActionRef.current) {
            const arriveFn = pendingActionRef.current;
            pendingActionRef.current = null;
            arriveFn();
          }
        }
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
          if (isScrollable && (needsRoomCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsRoomCameraSnapRef.current = false;
          } else {
            syncCanPanRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsRoomCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / WORLD_W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, m.scrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            syncCanPanRef.current(false);
          }
        }
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsRoomCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsRoomCameraSnapRef.current = false;
      }

      // Expire timed physical actions (e.g. pet_cuddle, brief bookshelf/board/mural peek)
      if (
        activeActionRef.current?.durationMs &&
        perfNow - activeActionRef.current.startedAt >= activeActionRef.current.durationMs
      ) {
        activeActionRef.current = null;
        setActiveAction(null);
      }

      // Update physical interaction particles, rings & floating feedback pills
      interactionVfxRef.current.update(dt, activeActionRef.current);

      // 2. Update Autonomous Roaming Pet AI with collision blocking & delta-time anti-chatter follow
      if (!isPositionWalkable(pt.x, pt.y, colMap)) {
        const safePet = findNearestWalkable(pt.x, pt.y, colMap, 120);
        if (safePet) {
          pt.x = safePet.x;
          pt.y = safePet.y;
        }
      }
      const now = perfNow;
      const petCheering = perfNow < petHeartUntilRef.current;
      if (petCheering) {
        pt.state = 'happy';
      } else if (now < petFollowUntilRef.current) {
        stepCompanionPetFollow(
          pt,
          { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 84 },
          colMap,
          petFollowMem,
          {
            offsetX: 32,
            offsetY: 4,
            yMin: 232,
            yMax: 326,
            maxSpeed: 108,
            dtSec: dt,
            nowMs: timeMs,
            idleState: 'happy',
            usePathfinding: true,
            gridStep: 8,
          }
        );
      } else if (now >= petPauseUntilRef.current) {
        petFollowMem.following = false;
        petFollowMem.curSpeed = 0;
        if (!petTargetRef.current) {
          if (Math.random() < 0.25) {
            petPauseUntilRef.current = now + 2800 + Math.random() * 2400;
            pt.state = 'sleeping';
          } else {
            const rx = 112 + Math.random() * 380;
            const ry = 236 + Math.random() * 88;
            if (isPositionWalkable(rx, ry, colMap)) {
              petTargetRef.current = { x: rx, y: ry };
            }
          }
        } else {
          const t = petTargetRef.current;
          const pdx = t.x - pt.x;
          const pdy = t.y - pt.y;
          const dist = Math.hypot(pdx, pdy);
          if (dist <= 3) {
            petTargetRef.current = null;
            petPauseUntilRef.current = now + 1300 + Math.random() * 2000;
            pt.state = 'idle';
          } else {
            const stepLen = Math.min(dist, 58 * dt);
            const pres = moveWithCollision(pt.x, pt.y, (pdx / dist) * stepLen, (pdy / dist) * stepLen, colMap);
            pt.x = pres.x;
            pt.y = pres.y;
            if (Math.abs(pdx) > 3.5) pt.facing = pdx < 0 ? 'left' : 'right';
            pt.state = pres.moved ? 'walking' : 'idle';
            if (!pres.moved) petTargetRef.current = null;
          }
        }
      }

      // 2b. Organic 2D strolling AI for 脆脆鲨 (CuiCuiSha) when currently hanging out inside this cabin room!
      const cs = cuicuishaRef.current;
      if (cs.active) {
        if (!isPositionWalkable(cs.x, cs.y, colMap)) {
          const safeCs = findNearestWalkable(cs.x, cs.y, colMap, 72);
          if (safeCs) {
            cs.x = safeCs.x;
            cs.y = safeCs.y;
          }
        }
        if (now < cs.pauseUntil) {
          cs.moving = false;
        } else {
          cs.idlePose = null;
          const cdx = cs.targetX - cs.x;
          const cdy = cs.targetY - cs.y;
          const cdist = Math.hypot(cdx, cdy);
          if (cdist <= 3.5) {
            cs.moving = false;
            const r = Math.random();
            cs.idlePose =
              s.musicOn && r < 0.45
                ? 'dance_b'
                : r < 0.36
                  ? 'hold_item'
                  : r < 0.56
                    ? 'sit_a'
                    : r < 0.70
                      ? 'crouch_interact'
                      : null;
            cs.pauseUntil = now + (cs.idlePose ? 2800 + Math.random() * 2800 : 1800 + Math.random() * 2400);
            // Pick next natural collision-free 2D point across the room
            for (let tries = 0; tries < 10; tries++) {
              const rx = cs.minX + Math.random() * Math.max(20, cs.maxX - cs.minX);
              const ry = cs.minY + Math.random() * Math.max(12, cs.maxY - cs.minY);
              if (isPositionWalkable(rx, ry, colMap) && Math.hypot(rx - cs.x, ry - cs.y) >= 34) {
                cs.targetX = rx;
                cs.targetY = ry;
                break;
              }
            }
          } else {
            const step = 0.72 * dt * 60;
            const cres = moveWithCollision(cs.x, cs.y, (cdx / cdist) * step, (cdy / cdist) * step, colMap);
            cs.x = cres.x;
            cs.y = cres.y;
            if (Math.abs(cdx) > 0.35) cs.facing = cdx < 0 ? 'left' : 'right';
            cs.moving = cres.moved;
            if (!cres.moved) {
              cs.targetX = cs.x;
              cs.targetY = cs.y;
              cs.pauseUntil = now + 1200;
            }
          }
        }
      }

      // 2c. Tethered inseparable companion AI for 东东 (Dongdong) — throttled A* + Schmitt-trigger hysteresis
      // Follows NPC 脆脆鲨 when active, or warmly follows the player directly when playing as 脆脆鲨!
      const dd = dongdongRef.current;
      if (dd.active && (cs.active || s.character.species === 'cuicuisha')) {
        const leader = cs.active
          ? { x: cs.x, y: cs.y, moving: cs.moving, facing: cs.facing, speed: 44, idlePose: cs.idlePose }
          : { x: av.x, y: av.y, moving: av.moving, facing: av.facing, speed: 120, idlePose: null as Nb3ActionPose | null };
        const ddActor: {
          x: number;
          y: number;
          facing: 'left' | 'right';
          state: 'idle' | 'walking' | 'happy' | 'sleeping';
        } = {
          x: dd.x,
          y: dd.y,
          facing: dd.facing,
          state: 'idle',
        };
        const prevDdX = dd.x;
        const prevDdY = dd.y;
        stepCompanionPetFollow(
          ddActor,
          {
            x: leader.x,
            y: leader.y,
            facing: leader.facing,
            moving: leader.moving,
            speed: leader.speed,
          },
          colMap,
          dongdongFollowMemRef.current,
          {
            offsetX: 24,
            offsetY: 3,
            yMin: dd.minY,
            yMax: dd.maxY,
            maxSpeed: cs.active ? 68 : 118,
            dtSec: dt,
            nowMs: timeMs,
            idleState: 'idle',
            usePathfinding: true,
            gridStep: 8,
            fallback: { x: leader.x, y: leader.y },
          }
        );
        dd.x = ddActor.x;
        dd.y = ddActor.y;
        dd.facing = ddActor.facing;
        dd.followSide = dongdongFollowMemRef.current.side;
        const actuallyMoved =
          ddActor.state === 'walking' && Math.hypot(dd.x - prevDdX, dd.y - prevDdY) > 0.05;
        dd.moving = actuallyMoved;
        if (actuallyMoved) {
          dd.idlePose = null;
        } else {
          dd.idlePose = !leader.moving ? leader.idlePose : null;
          if (!leader.moving && Math.abs(leader.x - dd.x) > 8) {
            dd.facing = leader.x < dd.x ? 'left' : 'right';
          }
        }
      }

      // Check nearby hotspot every 150ms
      if (timeMs - lastNearbyCheck > 150) {
        lastNearbyCheck = timeMs;
        const boxes = s.room === 'living' ? LIVING_BOXES : s.room === 'loft' ? LOFT_BOXES : SUNROOM_BOXES;
        let bestId: string | null = null;
        let bestDist = 58;
        if (!s.resting) {
          for (const b of boxes) {
            const d = Math.hypot(av.x - b.walkX, av.y - b.walkY);
            if (d < bestDist) {
              bestDist = d;
              bestId = b.id;
            }
          }
        }
        setNearbyId((prev) => (prev === bestId ? prev : bestId));
      }

      // 3. Draw Crisp 2x HiDPI (1280x720) Terraria Room Frame + Native Volumetric Lighting & Details!
      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width <= 0 || canvas.height <= 0) {
          scheduleNext();
          return;
        }
        const shot = photo.begin(canvas);
        try {
          const baseCtx = shot?.ctx ?? canvas.getContext('2d');
          if (!baseCtx || baseCtx.canvas.width <= 0 || baseCtx.canvas.height <= 0) {
            scheduleNext();
            return;
          }
          let ctx: CanvasRenderingContext2D = baseCtx;
          ctx.setTransform(2, 0, 0, 2, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderIndoorScene(ctx, {
          room: s.room,
          skyMode: s.skyMode,
          decor: s.decor,
          lampOn: s.lampOn,
          fireOn: s.fireOn,
          resting: s.resting,
          musicOn: s.musicOn,
          chestUnlocked: s.chestUnlocked,
          skipForegroundChest: true,
          flowerBloom: s.flowerBloom,
          timeMs,
          onDrawSleeper:
            !shot && s.resting && s.room === 'living'
              ? (bedCtx) => {
                  drawWorldCharacter(bedCtx, 590, 198, s.character, 'right', false, timeMs, true);
                }
              : undefined,
        });

        const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;

        // Room-specific interactive pixel details (pure crisp layered pixel rects)
        if (s.room === 'loft') {
          // Hover/proximity-reactive outer rim, floor threshold spill & arcane border runes for the 404 Door
          // (Base pulsing violet/crimson backdrop aura & rising embers are rendered once inside hiResIndoorProps.ts)
          const dormPulse = 0.55 + 0.45 * Math.sin(fxTimeMs / 380);
          const crimsonPulse = 0.5 + 0.5 * Math.sin(fxTimeMs / 280 + 1.35);
          const isDormActive = s.hoveredId === 'toDorm' || s.nearbyId === 'toDorm';
          const dormBoost = isDormActive ? 1.35 : 0.78;

          ctx.save();
          try {
            // Eerie violet/crimson light spilling out onto the attic floor threshold (below door leaf, never washes out door art)
            ctx.globalAlpha = Math.min(0.46, 0.2 * dormPulse * dormBoost);
            ctx.fillStyle = '#a855f7';
            ctx.fillRect(534, 196, 62, 6);
            ctx.globalAlpha = Math.min(0.5, 0.22 * crimsonPulse * dormBoost);
            ctx.fillStyle = '#f43f5e';
            ctx.fillRect(542, 198, 46, 3);

            // Crisp 1px pulsing neon rim strictly around the outer obsidian doorframe (x=537..592, y=91..197)
            ctx.globalAlpha = Math.min(0.92, (isDormActive ? 0.58 : 0.3) + 0.32 * dormPulse);
            ctx.fillStyle = '#c084fc';
            ctx.fillRect(537, 91, 56, 1);
            ctx.fillRect(537, 91, 1, 106);
            ctx.fillRect(592, 91, 1, 106);

            // Pulsing crimson corner rune brackets on the outer doorframe corners
            ctx.globalAlpha = Math.min(0.95, (isDormActive ? 0.62 : 0.36) + 0.34 * crimsonPulse);
            ctx.fillStyle = '#fb7185';
            ctx.fillRect(537, 91, 3, 3);
            ctx.fillRect(590, 91, 3, 3);
            ctx.fillRect(537, 194, 3, 3);
            ctx.fillRect(590, 194, 3, 3);

            // Hover/nearby-reactive floating arcane pixel runes flanking outside the doorframe
            if (isDormActive) {
              for (let ri = 0; ri < 4; ri++) {
                const p = (fxTimeMs * 0.00042 + ri * 0.25) % 1;
                const ry = Math.round(188 - p * 92);
                const rx = Math.round(
                  (ri % 2 === 0 ? 531 : 597) + Math.sin(fxTimeMs / 300 + ri * 2.1) * 2
                );
                const a = Math.sin(p * Math.PI);
                ctx.globalAlpha = a * 0.9;
                ctx.fillStyle = ri % 2 === 0 ? '#e879f9' : '#fb7185';
                ctx.fillRect(rx - 1, ry, 3, 1);
                ctx.fillRect(rx, ry - 1, 1, 3);
                ctx.globalAlpha = a * 0.95;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rx, ry, 1, 1);
              }
            }
          } finally {
            ctx.restore();
          }
        } else if (s.room === 'living' && (s.hoveredId === 'mural' || s.nearbyId === 'mural')) {
          // Subtle golden pixel gallery highlight around the custom 16x16 mural frame (fx=548)
          const mPulse = 0.6 + 0.4 * Math.sin(fxTimeMs / 260);
          ctx.save();
          try {
            ctx.globalAlpha = 0.22 * mPulse;
            ctx.fillStyle = '#fde047';
            ctx.fillRect(544, 34, 50, 50);
            ctx.globalAlpha = 0.85 * mPulse;
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(546, 36, 46, 1);
            ctx.fillRect(546, 81, 46, 1);
            ctx.fillRect(546, 36, 1, 46);
            ctx.fillRect(591, 36, 1, 46);
          } finally {
            ctx.restore();
          }
        } else if (s.room === 'sunroom') {
          const teaRem = teaSteamUntilRef.current - now;
          if (teaRem > 0) {
            const teaElapsed = 4000 - teaRem;
            const env = teaRem < 800 ? teaRem / 800 : Math.min(1, teaElapsed / 220);
            ctx.save();
            try {
              // Warm golden star-tea aura on far-right midnight teapot & glowing tea cups
              ctx.globalAlpha = 0.2 * env;
              ctx.fillStyle = '#fde047';
              ctx.fillRect(524, 210, 42, 22);
              ctx.globalAlpha = 0.92 * env;
              ctx.fillStyle = '#facc15';
              ctx.fillRect(526, 224, 6, 3);
              ctx.fillRect(556, 222, 6, 3);
              ctx.fillStyle = '#fef9c3';
              ctx.fillRect(527, 224, 3, 1);
              ctx.fillRect(557, 222, 3, 1);
            } finally {
              ctx.restore();
            }
          }
        }

        // Draw floating Zzz above the tucked-in sleeper if resting in living room
        // (The sleeper head + clothed upper body itself renders directly UNDER the themed bed quilt inside renderIndoorScene!)
        if (!shot && s.resting && s.room === 'living') {
          const zFloat = (fxTimeMs / 45) % 24;
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('Z', 604, Math.round(154 - zFloat));
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 11px monospace';
          ctx.fillText('z', 618, Math.round(142 - ((zFloat + 12) % 24)));
        }

        // Depth-sort character (with physical action poses!), roaming pet, & living partner 脆脆鲨!
        const curAction = activeActionRef.current;
        const charSortY = curAction ? curAction.y : av.y;
        const drawEntities: Array<{ sortY: number; actor?: string; draw: () => void }> = [
          {
            sortY: pt.y,
            draw: () => drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs),
          },
        ];
        if (s.room === 'living' && s.chestUnlocked) {
          drawEntities.push({
            sortY: 310,
            draw: () => drawModularSpriteBottom(ctx, 'props', 'prop_chest_open', 465, 310, 52, 46),
          });
        }
        if (!shot && !s.resting) {
          drawEntities.push({
            sortY: charSortY,
            draw: () =>
              drawInteractiveWorldCharacter(
                ctx,
                av.x,
                av.y,
                s.character,
                av.facing,
                av.moving,
                timeMs,
                curAction
              ),
          });
        }
        if (cs.active) {
          drawEntities.push({
            sortY: cs.y,
            actor: 'cuicuisha',
            draw: () => {
              const csPose: Nb3ActionPose | null =
                timeMs < cs.reactUntilMs ? cs.reactPose : !cs.moving ? cs.idlePose : null;
              let drewCs = false;
              if (csPose && hasReady8fAction('town_cuicuisha', csPose)) {
                if (csPose === 'sit_a' || csPose === 'hold_item') {
                  const sx = Math.round(cs.x);
                  const sy = Math.round(cs.y);
                  ctx.fillStyle = '#3b1e0a';
                  ctx.fillRect(sx - 9, sy - 11, 18, 3);
                  ctx.fillStyle = '#9a6338';
                  ctx.fillRect(sx - 8, sy - 10, 16, 2);
                  ctx.fillStyle = '#5c341d';
                  ctx.fillRect(sx - 7, sy - 8, 2, 7);
                  ctx.fillRect(sx + 5, sy - 8, 2, 7);
                }
                drewCs = drawNb3ActionPose(ctx, 'town_cuicuisha', csPose, cs.x, cs.y, {
                  facing: cs.facing,
                  scale: 1,
                  drawShadow: csPose !== 'sit_a' && csPose !== 'hold_item',
                  timeMs,
                });
              }
              if (!drewCs) {
                drawNb3Sprite(ctx, 'town_cuicuisha', cs.x, cs.y, {
                  facing: cs.facing,
                  moving: cs.moving,
                  timeMs,
                  scale: 1,
                  entityKey: 'cabin_cuicuisha',
                  shadowHalfW: 10,
                });
              }
              // Compact pixel name badge positioned cleanly above ears (never obscuring face!)
              ctx.save();
              try {
                ctx.globalAlpha = 0.8;
                ctx.font = 'bold 5.8px "Microsoft YaHei", "PingFang SC", sans-serif';
                const tag = '脆脆鲨';
                const tw = Math.ceil(measureRoomTextWidthCached(ctx, tag));
                const bx = Math.round(cs.x - (tw + 6) / 2);
                const by = Math.round(cs.y - 59);
                ctx.fillStyle = 'rgba(12, 24, 52, 0.78)';
                ctx.fillRect(bx, by, tw + 6, 9.5);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(bx, by, tw + 6, 0.8);
                ctx.fillRect(bx, by + 8.7, tw + 6, 0.8);
                ctx.fillRect(bx, by, 0.8, 9.5);
                ctx.fillRect(bx + tw + 5.2, by, 0.8, 9.5);
                ctx.fillStyle = '#e0f2fe';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(tag, Math.round(cs.x), by + 5.1);
              } finally {
                ctx.restore();
              }
            },
          });
        }
        if (dd.active) {
          drawEntities.push({
            sortY: dd.y,
            actor: 'dongdong',
            draw: () => {
              const ddPose: Nb3ActionPose | null =
                timeMs < dd.reactUntilMs ? dd.reactPose : !dd.moving ? dd.idlePose : null;
              let drewDd = false;
              if (ddPose && hasReady8fAction('town_dongdong', ddPose)) {
                if (ddPose === 'sit_a' || ddPose === 'hold_item') {
                  const dx = Math.round(dd.x);
                  const dy = Math.round(dd.y);
                  ctx.fillStyle = '#3b1e0a';
                  ctx.fillRect(dx - 9, dy - 11, 18, 3);
                  ctx.fillStyle = '#9a6338';
                  ctx.fillRect(dx - 8, dy - 10, 16, 2);
                  ctx.fillStyle = '#5c341d';
                  ctx.fillRect(dx - 7, dy - 8, 2, 7);
                  ctx.fillRect(dx + 5, dy - 8, 2, 7);
                }
                drewDd = drawNb3ActionPose(ctx, 'town_dongdong', ddPose, dd.x, dd.y, {
                  facing: dd.facing,
                  scale: 1,
                  drawShadow: ddPose !== 'sit_a' && ddPose !== 'hold_item',
                  timeMs,
                });
              }
              if (!drewDd) {
                drawNb3Sprite(ctx, 'town_dongdong', dd.x, dd.y, {
                  facing: dd.facing,
                  moving: dd.moving,
                  timeMs,
                  scale: 1,
                  entityKey: 'cabin_dongdong',
                  shadowHalfW: 10,
                });
              }
              // Compact pixel name badge positioned cleanly above ears (never obscuring face!)
              ctx.save();
              try {
                ctx.globalAlpha = 0.8;
                ctx.font = 'bold 5.8px "Microsoft YaHei", "PingFang SC", sans-serif';
                const tag = '东东';
                const tw = Math.ceil(measureRoomTextWidthCached(ctx, tag));
                const bx = Math.round(dd.x - (tw + 6) / 2);
                const by = Math.round(dd.y - 59);
                ctx.fillStyle = 'rgba(42, 22, 8, 0.80)';
                ctx.fillRect(bx, by, tw + 6, 9.5);
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(bx, by, tw + 6, 0.8);
                ctx.fillRect(bx, by + 8.7, tw + 6, 0.8);
                ctx.fillRect(bx, by, 0.8, 9.5);
                ctx.fillRect(bx + tw + 5.2, by, 0.8, 9.5);
                ctx.fillStyle = '#fef3c7';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(tag, Math.round(dd.x), by + 5.1);
              } finally {
                ctx.restore();
              }
            },
          });
        }
        drawEntities.sort((a, b) => a.sortY - b.sortY);
        for (const ent of drawEntities) {
          if (shot && ent.actor) ctx = shot.layer(ent.actor);
          ent.draw();
          if (shot && ent.actor) ctx = shot.layer();
        }

        // Pixelcore 2D volumetric shafts, practical light pools, crevice occlusion & floor speculars (640x360 world pass, before floating bubbles/UI)
        applyPixelcoreSceneLighting(
          ctx,
          WORLD_W,
          WORLD_H,
          timeSec,
          buildIndoorPixelcoreLighting(s.room, s.skyMode, s.lampOn, s.fireOn, s.resting)
        );

        // Floating red pixel heart when petting + autonomous cute speech/emote bubble!
        const isPettingNow = now < s.petHeartUntil || perfNow < petHeartUntilRef.current;
        if (isPettingNow) {
          const fromState = now < s.petHeartUntil;
          const hProg = fromState
            ? 1 - (s.petHeartUntil - now) / 1400
            : 1 - (petHeartUntilRef.current - perfNow) / 2000;
          const hx = Math.round(pt.x - 3);
          const hy = Math.round(pt.y - 30 - hProg * 20);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(hx + 1, hy, 2, 1);
          ctx.fillRect(hx + 4, hy, 2, 1);
          ctx.fillRect(hx, hy + 1, 7, 2);
          ctx.fillRect(hx + 1, hy + 3, 5, 1);
          ctx.fillRect(hx + 2, hy + 4, 3, 1);
          ctx.fillRect(hx + 3, hy + 5, 1, 1);
          ctx.fillStyle = '#fda4af';
          ctx.fillRect(hx + 1, hy + 1, 2, 1);
          ctx.fillRect(hx + 1, hy + 2, 1, 1);
        }
        const bubbleText = getActivePetBubbleText(
          {
            zone: s.room,
            skyMode: s.skyMode,
            petName: s.pet.name,
            resting: s.resting,
            musicOn: s.musicOn,
            pettingActive: isPettingNow,
          },
          timeMs
        );
        if (bubbleText) {
          drawPetSpeechBubble(ctx, pt.x, pt.y, bubbleText, timeMs, isPettingNow);
        }

        // Player pixel emote pill + rising pixel particles (640x360 world pass, captured by Polaroid snapshots!)
        if (!shot && activeEmoteRef.current) {
          if (timeMs >= activeEmoteRef.current.expiresAt) {
            activeEmoteRef.current = null;
          } else {
            const drawCharX = s.resting && s.room === 'living' ? 575 : curAction ? curAction.x : av.x;
            const drawCharY = s.resting && s.room === 'living' ? 198 : curAction ? curAction.y : av.y;
            drawPlayerEmote(ctx, drawCharX, drawCharY, activeEmoteRef.current, timeMs);
          }
        }

        // Physical interaction VFX (hearts, warm embers, musical notes, sparkles, steam & crisp feedback pills)
        ctx.save();
        try {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          interactionVfxRef.current.render(ctx, timeSec);
        } finally {
          ctx.restore();
        }

        // Rising pixel star-tea steam & starlight sparkles above far-right Observatory Tea Desk (4s animation)
        if (s.room === 'sunroom') {
          const teaRem = teaSteamUntilRef.current - now;
          if (teaRem > 0) {
            const teaElapsed = 4000 - teaRem;
            const env = teaRem < 800 ? teaRem / 800 : Math.min(1, teaElapsed / 220);
            const sources = [
              { x: 529, y: 222 },
              { x: 542, y: 214 },
              { x: 559, y: 220 },
            ];
            ctx.save();
            try {
              for (let si = 0; si < sources.length; si++) {
                const src = sources[si];
                for (let pi = 0; pi < 4; pi++) {
                  const prog = ((teaElapsed * 0.00095 + pi * 0.25 + si * 0.11) % 1);
                  const sx = Math.round(src.x + Math.sin(prog * Math.PI * 2.4 + si * 1.7 + pi) * 3.0);
                  const sy = Math.round(src.y - prog * 26);
                  const alpha = Math.sin(prog * Math.PI) * 0.88 * env;
                  if (alpha <= 0.02) continue;
                  ctx.globalAlpha = alpha;
                  ctx.fillStyle = pi % 2 === 0 ? '#fef9c3' : '#bae6fd';
                  ctx.fillRect(sx - 1, sy, prog < 0.55 ? 3 : 2, 2);
                  if (prog < 0.7) {
                    ctx.globalAlpha = alpha * 0.65;
                    ctx.fillRect(sx, sy - 2, 2, 1);
                  }
                }
              }
              // Tiny drifting starlight sparkles around the star-tea desk
              for (let bi = 0; bi < 4; bi++) {
                const bp = ((teaElapsed * 0.00055 + bi * 0.27) % 1);
                const bx = Math.round(522 + bi * 13 + Math.sin(bp * Math.PI * 2 + bi) * 4);
                const by = Math.round(218 - bp * 24);
                ctx.globalAlpha = Math.sin(bp * Math.PI) * 0.88 * env;
                ctx.fillStyle = bi % 2 === 0 ? '#fde047' : '#c084fc';
                ctx.fillRect(bx, by, 2, 2);
              }
              // Floating crisp pixel "+8 蜜罐币" bonus toast on daily star-tea break
              const toastRem = teaBonusToastUntilRef.current - now;
              if (toastRem > 0) {
                const tProg = 1 - toastRem / 2400;
                const tAlpha = toastRem < 500 ? toastRem / 500 : 1;
                const ty = Math.round(196 - tProg * 20);
                ctx.globalAlpha = tAlpha;
                ctx.fillStyle = '#451a03';
                ctx.fillRect(518, ty - 11, 48, 15);
                ctx.fillStyle = '#fef3c7';
                ctx.fillRect(519, ty - 10, 46, 13);
                ctx.fillStyle = '#92400e';
                ctx.font = 'bold 9px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('+8 蜜罐币', 542, ty);
              }
            } finally {
              ctx.restore();
            }
          }
        }

        // Ambient night / sleep dim overlay
        if (s.resting || (s.skyMode === 'night' && !s.lampOn && !s.fireOn)) {
          ctx.save();
          try {
            ctx.fillStyle = s.resting ? 'rgba(12, 19, 40, 0.52)' : 'rgba(24, 22, 60, 0.30)';
            ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          } finally {
            ctx.restore();
          }
        }

        // Native 1280x720 HiDPI volumetric window rays, hearth embers, CRT scanlines & music notes!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderIndoorHiResOverlay(ctx, {
          room: s.room,
          skyMode: s.skyMode,
          lampOn: s.lampOn,
          fireOn: s.fireOn,
          resting: s.resting,
          musicPlaying: s.musicOn,
          timeMs,
          theme: s.room === 'living' ? s.decor.wallFloor : undefined,
          windowTheme: s.room === 'living' ? s.decor.curtains : undefined,
          season: s.season,
        });
        } finally {
          shot?.finish();
        }
      }

      scheduleNext();
    };
    const syncLoopPauseState = () => {
      if (!mounted) return;
      ({ occluded, anyDialog } = computeDialogState());
      if (isLoopPaused()) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingActionRef.current) pendingActionRef.current = null;
        avatarRef.current.moving = false;
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (!raf) {
        lastTimeMs = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      raf = requestAnimationFrame(loop);
    }
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
  }, []);

  const tryInteractIndoorActor = (locX: number, locY: number): boolean => {
    // Check if user clicked on 脆脆鲨 (CuiCuiSha) inside the cabin!
    const cs = cuicuishaRef.current;
    if (cs.active && Math.hypot(locX - cs.x, locY - (cs.y - 22)) < 28) {
      if (resting) setResting(false);
      clearActiveAction();
      const av = avatarRef.current;
      cs.facing = av.x < cs.x ? 'left' : 'right';
      cs.moving = false;
      cs.pauseUntil = monotonicNow() + 8000;
      cs.reactUntilMs = performance.now() + 2400;
      if (dongdongRef.current.active) {
        dongdongRef.current.reactUntilMs = performance.now() + 2400;
      }
      soundEngine.playHeal();
      interactionVfxRef.current.spawnHeartBurst(cs.x, cs.y - 20, 8, '贴贴脆脆鲨！');
      setCsLineIdx(-1);
      setCsCuddleNote(null);
      setCsDialogOpen(true);
      return true;
    }

    // Check if user clicked on 东东 (Dongdong) inside the cabin!
    const dd = dongdongRef.current;
    if (dd.active && Math.hypot(locX - dd.x, locY - (dd.y - 22)) < 28) {
      if (resting) setResting(false);
      clearActiveAction();
      const av = avatarRef.current;
      dd.facing = av.x < dd.x ? 'left' : 'right';
      dd.moving = false;
      dd.reactUntilMs = performance.now() + 2400;
      if (cs.active) {
        cs.reactUntilMs = performance.now() + 2400;
      }
      soundEngine.playHeal();
      interactionVfxRef.current.spawnHeartBurst(dd.x, dd.y - 20, 8, '贴贴东东！');
      setDdLineIdx(-1);
      setDdCuddleNote(null);
      setDdDialogOpen(true);
      return true;
    }

    // Check if user clicked on the roaming pet!
    const petPos = petRef.current;
    if (Math.hypot(locX - petPos.x, locY - (petPos.y - 12)) < 26) {
      if (resting) setResting(false);
      clearActiveAction();
      triggerHotspot('cat', false);
      return true;
    }

    return false;
  };

  const isSceneClickBlocked = () =>
    Boolean(
      dialogue ||
        activeModal ||
        chestModalOpen ||
        journalOpen ||
        observatoryOpen ||
        csDialogOpen ||
        ddDialogOpen ||
        mobileMenuOpen
    ) ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    getFreshVisibleDialogs(true).some(
      (el) => !el.closest('[data-room-inline-dialog="dialogue"], [data-room-inline-dialog="emote"]')
    ) ||
    getActiveStoryCutscene().active;

  const clientToSvgPoint = (
    svg: SVGSVGElement,
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const ctm = svg.getScreenCTM();
    if (!ctm || ctm.a === 0 || ctm.d === 0) return null;
    try {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const loc = pt.matrixTransform(ctm.inverse());
      if (!Number.isFinite(loc.x) || !Number.isFinite(loc.y)) return null;
      return { x: loc.x, y: loc.y };
    } catch {
      return null;
    }
  };

  const handleStageSvgClickCapture = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isSceneClickBlocked()) {
      e.stopPropagation();
      e.preventDefault();
      const onlyDialogueOpen =
        Boolean(dialogue) &&
        !activeModal &&
        !chestModalOpen &&
        !journalOpen &&
        !observatoryOpen &&
        !csDialogOpen &&
        !ddDialogOpen &&
        !mobileMenuOpen &&
        !emotePickerOpen &&
        document.documentElement.dataset.titleScreenOpen !== 'true' &&
        !getFreshVisibleDialogs(true).some(
          (el) =>
            !el.closest('[data-room-inline-dialog="dialogue"], [data-room-inline-dialog="emote"]')
        ) &&
        !getActiveStoryCutscene().active;
      if (onlyDialogueOpen) {
        soundEngine.playClick();
        setDialogue(null);
      }
      return;
    }
    setEmotePickerOpen(false);
    const targetEl = e.target as Element | null;
    // Explicit clickable floating tag pills always keep top priority
    if (targetEl?.closest?.('[data-indoor-tag="true"]')) return;
    const loc = clientToSvgPoint(e.currentTarget, e.clientX, e.clientY);
    if (!loc) return;
    // Roaming 脆脆鲨 / 东东 / pet ALWAYS win over underlying furniture hitboxes!
    if (tryInteractIndoorActor(loc.x, loc.y)) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const handleFloorClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (isSceneClickBlocked()) return;
    setEmotePickerOpen(false);
    if (resting) setResting(false);
    clearActiveAction();
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const loc = clientToSvgPoint(svg, e.clientX, e.clientY);
    if (!loc) return;

    if (tryInteractIndoorActor(loc.x, loc.y)) {
      return;
    }

    const av = avatarRef.current;
    const path = computeWalkPath(
      av.x,
      av.y,
      Math.max(44, Math.min(576, loc.x)),
      Math.max(216, Math.min(332, loc.y)),
      INDOOR_COLLISIONS[room],
      8
    );
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const handleTryChestCode = () => {
    if (chestCode.join('') === '365') {
      soundEngine.playSecretUnlock();
      setChestUnlocked(true);
      onMarkExplored('chest');
    } else {
      soundEngine.playLampSwitch(false);
      setChestShake(true);
      if (chestShakeTimerRef.current !== null) {
        window.clearTimeout(chestShakeTimerRef.current);
      }
      chestShakeTimerRef.current = window.setTimeout(() => {
        setChestShake(false);
        chestShakeTimerRef.current = null;
      }, 400);
    }
  };

  const weatherName = skyMode === 'day' ? '晴朗午后' : skyMode === 'sunset' ? '温柔黄昏' : '星空雨夜';
  const roomTitle = room === 'living' ? '一楼客厅' : room === 'loft' ? '二楼阁楼' : '星穹观星展馆';
  const roomIcon: PixelUiIconName = room === 'living' ? 'door' : room === 'loft' ? 'gamepad' : 'star';
  const visibleTags = currentBoxes.filter(
    (b) => showAllTags || hoveredId === b.id || nearbyId === b.id
  );

  const showAchBadge = unclaimedAchievements > 0 && !menuBadgeDismissed;
  const showFortuneBadge = dailyFortuneReady && !menuBadgeDismissed;
  const hasMobileBadge = showAchBadge || showFortuneBadge;

  return (
    <div ref={roomRootRef} data-px-theme="cabin" className="game-no-select relative h-full w-full overflow-hidden bg-[#1a1410]">
      {/* Shared 16:9 stage: touch-pannable panorama on portrait phones, full zero-crop 16:9 contain on tablets/desktop/landscape (0px hitbox drift!) */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-[#593318]/75 md:shadow-[0_0_32px_rgba(0,0,0,0.65)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
        <canvas
          ref={canvasRef}
          data-webgl2-scene="cozy_indoor"
          width={HIRES_W}
          height={HIRES_H}
          onContextMenu={(e) => e.preventDefault()}
          className="pixel-art block h-full w-full"
          style={{ imageRendering: 'pixelated' }}
        />

        <svg
          viewBox="0 0 640 360"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          onClickCapture={handleStageSvgClickCapture}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Floor click-to-walk & click-to-pet */}
          <rect x="0" y="192" width="640" height="168" fill="transparent" onClick={handleFloorClick} className="cursor-pointer" />

          {/* Furniture interactive hitboxes */}
          {currentBoxes.map((b) => (
            <rect
              key={b.id}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill="transparent"
              stroke={hoveredId === b.id ? '#fef08a' : 'transparent'}
              strokeWidth="2"
              strokeDasharray="4 3"
              rx="0"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId(b.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => triggerHotspot(b.id)}
            />
          ))}

          {/* Floating In-World Compact Arcade-Scale Labels (exact 1:1 visual parity with Arcade Hall) */}
          {!resting &&
            visibleTags.map((tag) => {
              const isNear = nearbyId === tag.id;
              const isHovered = hoveredId === tag.id;
              const isFocused = isHovered || isNear;
              const rawBaseLabel =
                tag.id === 'fireplace'
                  ? fireOn
                    ? '暖心壁炉'
                    : '点燃壁炉'
                  : tag.label;
              const baseLabel = stripLeadingEmoji(rawBaseLabel);
              const text = isNear ? `${baseLabel} [E]` : baseLabel;
              if (
                visWorldX.clipped &&
                (tag.tx < visWorldX.min + 4 || tag.tx > visWorldX.max - 4)
              ) {
                return null;
              }
              const fs = isFocused ? 4.4 : 4.0;
              const boxH = isFocused ? 9.2 : 8.4;
              const boxW = measureSvgLabelWidth(text, fs) + 5.5;
              const minCx = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 24;
              const maxCx = visWorldX.clipped ? visWorldX.max - boxW / 2 - 6 : 616 - boxW / 2;
              const clampedX =
                minCx <= maxCx
                  ? Math.max(minCx, Math.min(maxCx, tag.tx))
                  : (visWorldX.min + visWorldX.max) / 2;
              const pillY = Math.max(46, Math.min(316, tag.ty + 6));
              const dotX = clampedX - boxW / 2 + 4.4;
              const dotY = pillY + boxH / 2;
              const isDorm = tag.id === 'toDorm';
              const isArcadeDoor = tag.id === 'toArcade';

              if (isDorm || isArcadeDoor) {
                const borderCol = isArcadeDoor
                  ? isFocused
                    ? '#22d3ee'
                    : '#c084fc'
                  : isFocused
                    ? '#f43f5e'
                    : '#c084fc';
                return (
                  <g
                    key={tag.id}
                    data-indoor-tag="true"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId(tag.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHotspot(tag.id);
                    }}
                  >
                    <rect
                      x={clampedX - boxW / 2 + 1.1}
                      y={pillY + 1.2}
                      width={boxW}
                      height={boxH}
                      rx="0"
                      fill="#070412"
                      opacity="0.65"
                    />
                    <rect
                      x={clampedX - boxW / 2}
                      y={pillY}
                      width={boxW}
                      height={boxH}
                      rx="0"
                      fill={isArcadeDoor ? '#1a0b3b' : '#140624'}
                      fillOpacity={isFocused ? '0.99' : '0.96'}
                      stroke={borderCol}
                      strokeWidth={isFocused ? '1.15' : '0.9'}
                      shapeRendering="crispEdges"
                    />
                    <rect
                      x={clampedX - boxW / 2 + 0.8}
                      y={pillY + 0.7}
                      width={Math.max(2, boxW - 1.6)}
                      height={0.65}
                      fill="#ffffff"
                      opacity="0.28"
                    />
                    <polygon
                      points={`${dotX},${dotY - 2} ${dotX + 2},${dotY} ${dotX},${dotY + 2} ${dotX - 2},${dotY}`}
                      fill={borderCol}
                      shapeRendering="crispEdges"
                    />
                    <rect
                      x={dotX - 0.65}
                      y={dotY - 0.65}
                      width={1.3}
                      height={1.3}
                      fill="#fef08a"
                      shapeRendering="crispEdges"
                    />
                    <polygon
                      points={`${clampedX - 2.2},${pillY + boxH} ${clampedX + 2.2},${pillY + boxH} ${clampedX},${pillY + boxH + 2.6}`}
                      fill={borderCol}
                    />
                    <text
                      x={clampedX + 2.2}
                      y={pillY + boxH * 0.69}
                      textAnchor="middle"
                      fontSize={fs}
                      fontWeight="800"
                      fill="#fef08a"
                      style={{ userSelect: 'none' }}
                    >
                      {text}
                    </text>
                  </g>
                );
              }

              const strokeCol = isFocused ? '#b45309' : '#78350f';
              return (
                <g
                  key={tag.id}
                  data-indoor-tag="true"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(tag.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHotspot(tag.id);
                  }}
                >
                  <rect
                    x={clampedX - boxW / 2 + 1.1}
                    y={pillY + 1.2}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#1a0d04"
                    opacity="0.58"
                  />
                  <rect
                    x={clampedX - boxW / 2}
                    y={pillY}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#fef3c7"
                    fillOpacity={isFocused ? '0.99' : '0.95'}
                    stroke={strokeCol}
                    strokeWidth={isFocused ? '1.15' : '0.9'}
                    shapeRendering="crispEdges"
                  />
                  <rect
                    x={clampedX - boxW / 2 + 0.8}
                    y={pillY + 0.7}
                    width={Math.max(2, boxW - 1.6)}
                    height={0.65}
                    fill="#ffffff"
                    opacity="0.5"
                  />
                  <polygon
                    points={`${dotX},${dotY - 2} ${dotX + 2},${dotY} ${dotX},${dotY + 2} ${dotX - 2},${dotY}`}
                    fill={strokeCol}
                    shapeRendering="crispEdges"
                  />
                  <rect
                    x={dotX - 0.65}
                    y={dotY - 0.65}
                    width={1.3}
                    height={1.3}
                    fill="#fde047"
                    shapeRendering="crispEdges"
                  />
                  <polygon
                    points={`${clampedX - 2.2},${pillY + boxH} ${clampedX + 2.2},${pillY + boxH} ${clampedX},${pillY + boxH + 2.6}`}
                    fill={strokeCol}
                  />
                  <text
                    x={clampedX + 2.2}
                    y={pillY + boxH * 0.69}
                    textAnchor="middle"
                    fontSize={fs}
                    fontWeight="800"
                    fill="#451a03"
                    style={{ userSelect: 'none' }}
                  >
                    {text}
                  </text>
                </g>
              );
            })}

          {/* Subtle ambient gallery tag under the Living Room 16×16 Pixel Mural */}
          {!resting &&
            showAllTags &&
            room === 'living' &&
            !visibleTags.some((t) => t.id === 'mural') && (
              <g
                data-indoor-tag="true"
                className="cursor-pointer opacity-90 hover:opacity-100"
                onMouseEnter={() => setHoveredId('mural')}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHotspot('mural');
                }}
              >
                <rect x="548" y="86" width="42" height="10" rx="0" fill="#fffbeb" stroke="#78350f" strokeWidth="0.65" />
                <polygon points="553,89 555,91 553,93 551,91" fill="#78350f" shapeRendering="crispEdges" />
                <rect x="552.35" y="90.35" width="1.3" height="1.3" fill="#fde047" shapeRendering="crispEdges" />
                <text x="571" y="92.8" textAnchor="middle" fontSize="4.8" fontWeight="800" fill="#78350f">
                  像素挂画
                </text>
              </g>
            )}

          {resting && (
            <g
              data-indoor-tag="true"
              className="anim-bob cursor-pointer"
              onClick={() => triggerHotspot('bed', false)}
            >
              <rect x="546" y="106" width="54" height="12" rx="0" fill="#fde047" stroke="#593318" strokeWidth="0.9" />
              <polygon points="552,110 554,112 552,114 550,112" fill="#593318" shapeRendering="crispEdges" />
              <rect x="551.35" y="111.35" width="1.3" height="1.3" fill="#fff7dc" shapeRendering="crispEdges" />
              <text x="575" y="114" textAnchor="middle" fontSize="5.4" fontWeight="800" fill="#451a03">
                点击起床
              </text>
            </g>
          )}
        </svg>
        </div>
      </div>

      {/* ========== MOBILE SINGLE-ROW PIXEL HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.45rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1.5 md:hidden">
        <div className="px-hud-bar min-w-0 flex-1 justify-between">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="px-btn"
            >
              <PixelUiIcon name="map" size={14} />
              <span>地图</span>
            </button>
            <button
              type="button"
              onClick={() => triggerHotspot('door', false)}
              className="px-btn"
            >
              <PixelUiIcon name="door" size={14} />
              <span>出门</span>
            </button>
            <span className="px-plate inline-flex min-w-0 items-center gap-1 truncate">
              <PixelUiIcon name={roomIcon} size={13} />
              <span className="truncate">{roomTitle}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowAllTags((v) => !v);
              }}
              data-active={showAllTags}
              aria-pressed={showAllTags}
              aria-label="切换家具提示"
              className="px-btn px-btn-icon"
            >
              <PixelUiIcon name="compass" size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMobileMenuOpen((v) => !v);
              }}
              aria-label="小屋菜单"
              aria-expanded={mobileMenuOpen}
              className="px-btn relative"
            >
              {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <PixelUiIcon name="menu" size={14} />}
              <span>菜单</span>
              {hasMobileBadge && !mobileMenuOpen && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 border border-[#2a170b] bg-rose-500 animate-pulse" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ========== UNIFIED PIXEL MENU DRAWER ========== */}
      {mobileMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/55 md:items-start md:justify-end md:bg-black/25 md:pt-[max(3.5rem,calc(var(--safe-top)+3rem))] md:pr-[max(0.875rem,var(--safe-right))] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setMobileMenuOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label="小屋菜单"
            data-room-inline-dialog="mobile-menu"
          >
            <div
              data-no-fullscreen="true"
              className="px-modal safe-pb max-h-[min(86dvh,calc(100dvh-24px))] md:max-h-[calc(100dvh-4.5rem)] w-full max-w-md [@media(max-height:520px)]:max-h-[calc(100dvh-16px)] [@media(max-height:520px)]:max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-modal-head flex-nowrap">
              <div className="flex min-w-0 items-center gap-2 text-xs font-black sm:text-sm">
                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <PixelUiIcon name="door" size={16} />
                  <span>小屋行囊</span>
                </span>
                <span className="px-plate inline-flex min-w-0 items-center gap-1">
                  <PixelUiIcon name={roomIcon} size={13} />
                  <span className="truncate">{roomTitle}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="px-close"
                aria-label="关闭菜单"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 [@media(max-height:520px)]:p-2">
              {hasMobileBadge && (
                <div className="px-card mb-2.5 flex flex-wrap items-center justify-between gap-2 !border-rose-500 !bg-rose-50 px-2.5 py-2 text-[11px] font-black text-rose-950">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                    <span>待领提醒：</span>
                    {showAchBadge && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          soundEngine.playClick();
                          if (onOpenTrophyHall) onOpenTrophyHall();
                          else setJournalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 bg-white px-2 py-0.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"
                      >
                        <PixelUiIcon name="trophy" size={12} />
                        <span className="tabular-nums">成就待领 ({unclaimedAchievements})</span>
                      </button>
                    )}
                    {showFortuneBadge && onOpenDailyFortune && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          soundEngine.playClick();
                          onOpenDailyFortune();
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 bg-white px-2 py-0.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"
                      >
                        <PixelUiIcon name="fortune" size={12} />
                        <span>今日免费签/转盘</span>
                      </button>
                    )}
                  </div>
                  {onDismissMenuBadge && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onDismissMenuBadge();
                      }}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#b98344]/70 bg-[#fff7dc] px-2 py-0.5 text-[10px] font-black text-[#6b3e1f] hover:bg-[#fde68a]"
                    >
                      <X className="h-3 w-3" />
                      <span>消红点</span>
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5">
                {onOpenArcade && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenArcade();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="arcade" size={20} />
                    <span>游艺厅</span>
                  </button>
                )}
                {EDITION.hasStudyFeatures && onOpenGaokaoAcademy && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGaokaoAcademy();
                    }}
                    title="进入高考六科通关学院"
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="book" size={20} />
                    <span>高考六科</span>
                  </button>
                )}
                {EDITION.hasStudyFeatures && onOpenCSQuiz && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenCSQuiz();
                    }}
                    title="进入计科知识竞答擂台"
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="trophy" size={20} />
                    <span>计科竞答</span>
                  </button>
                )}
                {EDITION.hasStudyFeatures && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        soundEngine.playClick();
                        setActiveModal('desk');
                      }}
                      className="px-tile-btn"
                    >
                      <PixelUiIcon name="notes" size={20} />
                      <span>学习笔记</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        soundEngine.playClick();
                        setActiveModal('bookshelf');
                      }}
                      className="px-tile-btn"
                    >
                      <PixelUiIcon name="books" size={20} />
                      <span>书架资料</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenDecorator();
                  }}
                  className="px-tile-btn"
                >
                  <PixelUiIcon name="decor" size={20} />
                  <span>小屋装修</span>
                </button>
                {onOpenMuralStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenMuralStudio();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="sparkle" size={20} />
                    <span>像素画板</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="px-tile-btn"
                >
                  <PixelUiIcon name="dressup" size={20} />
                  <span>角色换装</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    if (onOpenTrophyHall) onOpenTrophyHall();
                    else setJournalOpen(true);
                  }}
                  className="px-tile-btn relative"
                >
                  <PixelUiIcon name="trophy" size={20} />
                  <span>成就殿堂</span>
                  {showAchBadge && (
                    <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center border border-[#2a170b] bg-rose-600 px-1 text-[10px] font-black text-white">
                      {unclaimedAchievements}
                    </span>
                  )}
                </button>
                {onOpenDailyFortune && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyFortune();
                    }}
                    className="px-tile-btn relative"
                  >
                    <PixelUiIcon name="fortune" size={20} />
                    <span>每日签筒</span>
                    {showFortuneBadge && (
                      <span className="absolute top-1 right-1 flex h-4 items-center justify-center border border-[#2a170b] bg-rose-600 px-1 text-[10px] font-black text-white animate-pulse">
                        免费
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playCatMeow();
                    if (onOpenPetCare) onOpenPetCare();
                    else onOpenStudio('pet');
                  }}
                  className="px-tile-btn"
                >
                  <PixelUiIcon name="pet" size={20} />
                  <span>萌宠小屋</span>
                </button>
                {onOpenKitchen && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenKitchen();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="honey" size={20} />
                    <span>像素厨房</span>
                  </button>
                )}
                {onOpenTreasureHunt && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenTreasureHunt();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="treasure" size={20} />
                    <span>星穹秘宝</span>
                  </button>
                )}
                {onOpenPassport && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenPassport();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="passport" size={20} />
                    <span>居民护照</span>
                  </button>
                )}
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpen3DViewer('avatar');
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="cube3d" size={20} />
                    <span>3D 展柜</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onCycleSky();
                  }}
                  className="px-tile-btn"
                >
                  <PixelUiIcon name={skyMode === 'day' ? 'sun' : skyMode === 'sunset' ? 'sunset' : 'rain'} size={20} />
                  <span>{weatherName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSeason(cycleTownSeason());
                  }}
                  className="px-tile-btn"
                >
                  <PixelUiIcon name={season} size={20} />
                  <span>四季·{getTownSeasonMeta(season).shortLabel}</span>
                </button>
                {onTakePhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playSecretUnlock();
                      photo.request(canvasRef.current, roomTitle, onTakePhoto);
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="camera" size={20} />
                    <span>拍立得</span>
                  </button>
                )}
                {onOpenMusicBox && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenMusicBox();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="musicbox" size={20} />
                    <span>八音盒</span>
                  </button>
                )}
                <button
                  type="button"
                  data-bgm-mute-toggle={!onOpenJukebox ? 'true' : undefined}
                  onClick={() => {
                    setMobileMenuOpen(false);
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
                  className="px-tile-btn"
                >
                  <PixelUiIcon name={musicOn ? 'jukebox' : 'mute'} size={20} />
                  <span>点唱机</span>
                </button>
                {onOpenDailyNews && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyNews();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="news" size={20} />
                    <span>小镇日报</span>
                  </button>
                )}
                {onOpenGuestbook && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGuestbook();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="mail" size={20} />
                    <span>访客留言</span>
                  </button>
                )}
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGuide();
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="guide" size={20} />
                    <span>漫游指南</span>
                  </button>
                )}
                {EDITION.hasAdminFeatures && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      navigate('/admin');
                    }}
                    className="px-tile-btn"
                  >
                    <PixelUiIcon name="admin" size={20} />
                    <span>屋主后台</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== DESKTOP SLIM PIXEL TOP-LEFT HUD (>= 768px) ========== */}
      <div className="px-hud-bar fixed top-[max(0.75rem,var(--safe-top))] left-[max(0.75rem,var(--safe-left))] z-20 hidden md:inline-flex [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))] [@media(max-height:460px)]:left-[max(0.5rem,var(--safe-left))]">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="px-btn"
        >
          <PixelUiIcon name="map" size={14} />
          <span>地图</span>
        </button>

        <button
          type="button"
          onClick={() => triggerHotspot('door', false)}
          className="px-btn"
        >
          <PixelUiIcon name="door" size={14} />
          <span>出门</span>
        </button>

        <span
          title={`当前位置 · 称号：${equippedTitleLabel || '绒谷初访者'}`}
          className="px-plate inline-flex items-center gap-1"
        >
          <PixelUiIcon name={roomIcon} size={13} />
          <span>{roomTitle}</span>
        </span>

        {activeBlessing &&
          (onOpenDailyFortune ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenDailyFortune();
              }}
              title={`今日运势加持 · ${activeBlessing.name}: ${activeBlessing.effectDesc}`}
              aria-label={`今日运势加持 · ${activeBlessing.name}`}
              className="px-plate hidden lg:inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border-[#c88c2a] bg-[#3b2210] px-2 py-0.5 text-[10.5px] text-[#fde68a] transition-transform hover:-translate-y-px hover:border-[#f5c451] hover:bg-[#4e2d14] active:translate-y-0"
            >
              <PixelUiIcon name="sparkle" size={11} />
              <span className="text-[#fbbf24]">加持</span>
              <span className="opacity-45">·</span>
              <span>{activeBlessing.shortLabel}</span>
            </button>
          ) : (
            <span
              title={`今日运势加持 · ${activeBlessing.name}: ${activeBlessing.effectDesc}`}
              className="px-plate hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-[#c88c2a] bg-[#3b2210] px-2 py-0.5 text-[10.5px] text-[#fde68a]"
            >
              <PixelUiIcon name="sparkle" size={11} />
              <span className="text-[#fbbf24]">加持</span>
              <span className="opacity-45">·</span>
              <span>{activeBlessing.shortLabel}</span>
            </span>
          ))}
      </div>

      {/* ========== DESKTOP SLIM PIXEL TOP-RIGHT HUD (>= 768px) ========== */}
      <div className="px-hud-bar fixed top-[max(0.75rem,var(--safe-top))] right-[max(0.75rem,var(--safe-right))] z-20 hidden md:inline-flex [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))] [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))]">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          data-active={showAllTags}
          aria-pressed={showAllTags}
          title={showAllTags ? '隐藏家具标签' : '显示家具标签'}
          aria-label="切换标签显示"
          className="px-btn px-btn-icon"
        >
          <PixelUiIcon name="compass" size={14} />
        </button>

        <button
          type="button"
          data-bgm-mute-toggle={!onOpenJukebox ? 'true' : undefined}
          onClick={() => {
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
          title={`黑胶点唱机：${bgmStatus.title}`}
          aria-label="音乐设置"
          className="px-btn px-btn-icon"
        >
          <PixelUiIcon name={musicOn ? 'music' : 'mute'} size={14} className={musicOn ? '' : 'opacity-70'} />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMobileMenuOpen((v) => !v);
          }}
          aria-expanded={mobileMenuOpen}
          title="打开小屋行囊菜单"
          className="px-btn relative"
        >
          {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <PixelUiIcon name="menu" size={14} />}
          <span>菜单</span>
          {hasMobileBadge && !mobileMenuOpen && (
            <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center border border-[#2a170b] bg-rose-600 px-1 text-[10px] font-black tabular-nums text-white animate-pulse">
              {showAchBadge ? unclaimedAchievements : '!'}
            </span>
          )}
        </button>
      </div>

      {/* Portrait-Mobile-Only Left/Right Edge Pan Chevrons */}
      {!dialogue && !resting && !activeModal && canPan.left && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            panRoomBy(-1);
          }}
          aria-label="向左滑动查看房间"
          className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {!dialogue && !resting && !activeModal && canPan.right && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            panRoomBy(1);
          }}
          aria-label="向右滑动查看房间"
          className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ›
        </button>
      )}

      {/* Mobile Bottom Room Switcher (< 768px) */}
      {!dialogue && !resting && (
        <div
          className={`fixed right-[max(0.625rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.625rem,var(--safe-left))] flex justify-center md:hidden ${emotePickerOpen ? 'z-30' : 'z-20'}`}
        >
          <div className="px-hud-bar relative w-full max-w-md justify-between">
            <div className="relative">
              {emotePickerOpen && (
                <div
                  role="dialog"
                  aria-modal="false"
                  aria-label="表情动作"
                  data-room-inline-dialog="emote"
                  className="stardew-wood absolute bottom-full left-0 mb-2 flex max-h-[calc(100dvh-120px)] w-40 flex-col gap-1 overflow-y-auto overscroll-contain p-1.5 [@media(max-height:460px)]:grid [@media(max-height:460px)]:w-72 [@media(max-height:460px)]:grid-cols-2"
                >
                  {PLAYER_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => triggerPlayerEmote(em.id)}
                      className="px-btn shrink-0 justify-between px-2 py-1 text-left max-md:!min-h-9"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon
                          name={
                            em.id === 'wave'
                              ? 'paw'
                              : em.id === 'heart'
                                ? 'heart'
                                : em.id === 'music'
                                  ? 'music'
                                  : em.id === 'sparkle'
                                    ? 'firework'
                                    : em.id === 'tea'
                                      ? 'honey'
                                      : em.id === 'sit'
                                        ? 'sunset'
                                        : 'star'
                          }
                          size={12}
                        />
                        <span>{em.label}</span>
                      </span>
                      <span className="font-mono text-[10px] opacity-75">{em.key}</span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                data-room-emote-toggle="true"
                onClick={() => {
                  soundEngine.playClick();
                  setEmotePickerOpen((v) => !v);
                }}
                data-active={emotePickerOpen}
                aria-expanded={emotePickerOpen}
                title="角色动作与表情（1-7 快捷键）"
                aria-label="角色动作与表情"
                className="px-btn"
              >
                <PixelUiIcon name="emote" size={14} />
              </button>
            </div>
            {([
              ['living', '客厅', 'door'],
              ['loft', '阁楼', 'gamepad'],
              ['sunroom', '展馆', 'star'],
              ['arcade', '游艺厅', 'arcade'],
            ] as const).map(([id, label, iconName]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onChangeZone(id);
                }}
                data-active={room === id}
                className={`px-btn flex-1 gap-1 ${room === id ? 'px-btn-accent' : ''}`}
              >
                <PixelUiIcon name={iconName} size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Desktop Bottom-Right Compact Room Switcher (>= 768px) */}
      {!dialogue && !resting && (
        <div
          className={`px-hud-bar fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.6rem,var(--safe-bottom))] hidden !gap-1 !px-1.5 !py-1 md:inline-flex ${emotePickerOpen ? 'z-30' : 'z-20'}`}
        >
          <div className="relative">
            {emotePickerOpen && (
              <div
                role="dialog"
                aria-modal="false"
                aria-label="表情动作"
                data-room-inline-dialog="emote"
                className="stardew-wood absolute right-0 bottom-full mb-2 flex max-h-[calc(100dvh-96px)] w-40 flex-col gap-1 overflow-y-auto overscroll-contain p-1.5"
              >
                {PLAYER_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => triggerPlayerEmote(em.id)}
                    className="px-btn shrink-0 justify-between px-2 py-1 text-left"
                  >
                    <span className="flex items-center gap-1.5">
                      <PixelUiIcon
                        name={
                          em.id === 'wave'
                            ? 'paw'
                            : em.id === 'heart'
                              ? 'heart'
                              : em.id === 'music'
                                ? 'music'
                                : em.id === 'sparkle'
                                  ? 'firework'
                                  : em.id === 'tea'
                                    ? 'honey'
                                    : em.id === 'sit'
                                      ? 'sunset'
                                      : 'star'
                        }
                        size={13}
                      />
                      <span>{em.label}</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">{em.key}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              data-room-emote-toggle="true"
              onClick={() => {
                soundEngine.playClick();
                setEmotePickerOpen((v) => !v);
              }}
              data-active={emotePickerOpen}
              aria-expanded={emotePickerOpen}
              title="角色真8帧动作 & 表情 (1-7)"
              aria-label="角色动作与表情"
              className="px-btn [@media(pointer:fine)]:!min-h-[26px] gap-1 !px-2 !py-0.5 text-[11px]"
            >
              <PixelUiIcon name="emote" size={13} />
              <span className="text-[11px] font-black">动作</span>
            </button>
          </div>
          {([
            ['living', '客厅'],
            ['loft', '阁楼'],
            ['sunroom', '展馆'],
            ['arcade', '游艺厅'],
          ] as [WorldZone, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onChangeZone(id);
              }}
              data-active={room === id}
              className={`px-btn [@media(pointer:fine)]:!min-h-[26px] !px-2 !py-0.5 text-[11px] ${room === id ? 'px-btn-accent' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Compact Floating Physical-Action Status Pill (Persistent Poses) */}
      {activeAction && !activeAction.durationMs && !resting && !dialogue && (
        <div className="stardew-wood fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-full px-3 py-1.5 max-md:bottom-[calc(7.25rem+var(--safe-bottom))] md:flex-nowrap md:gap-2 md:max-lg:bottom-[calc(3.5rem+var(--safe-bottom))] [@media(min-width:768px)_and_(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),560px)] [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1">
          <PixelUiIcon name="sparkle" size={12} />
          <span className="shrink-0 whitespace-nowrap text-xs font-black text-[#3d2210] max-sm:truncate">
            {stripLeadingEmoji(activeAction.label)}
          </span>
          {activeAction.propId === 'fireplace' && (
            <button
              type="button"
              onClick={openFireplaceDialogue}
              className="stardew-btn inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10.5px]"
            >
              {onOpenKitchen ? '查看砖缝线索 / 像素厨房' : '查看砖缝线索'}
            </button>
          )}
          {activeAction.secondaryLabel && (
            <button
              type="button"
              onClick={handleActionSecondary}
              className="stardew-btn inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10.5px]"
            >
              {stripLeadingEmoji(activeAction.secondaryLabel)}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              clearActiveAction();
            }}
            className="inline-flex shrink-0 items-center rounded-full border border-[#8c5a2b]/70 bg-[#fff5d6] px-2.5 py-0.5 text-[11px] font-black text-[#6b3e1f] transition hover:bg-[#fde68a] [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10.5px]"
          >
            起身
          </button>
        </div>
      )}

      {/* Cozy Daily Indoor Warmth Pixel Toast (non-blocking, bottom-center above dock & sit-bar) */}
      {cozyToast && !dialogue && (
        <div
          className={`pointer-events-none fixed left-1/2 z-30 w-[min(calc(100%-1.5rem),440px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
            activeAction && !activeAction.durationMs && !resting
              ? 'bottom-[max(4.25rem,calc(var(--safe-bottom)+3.4rem))] md:max-lg:bottom-[calc(6.75rem+var(--safe-bottom))] max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(min-width:768px)_and_(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))]'
              : 'bottom-[max(1rem,var(--safe-bottom))] md:max-lg:bottom-[calc(3.5rem+var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(min-width:768px)_and_(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))]'
          }`}
        >
          <div className="px-hud-bar w-full justify-center gap-1.5 px-3 py-1.5 text-center text-xs font-black text-[#3d2210] [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[11px]">
            <PixelUiIcon name="sparkle" size={13} />
            <span>{cozyToast}</span>
          </div>
        </div>
      )}

      {/* Dialogue Box (Positioned cleanly below top HUD & top-left quest badge so characters/furniture below stay unobstructed) */}
      {dialogue && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={stripLeadingEmoji(dialogue.speaker)}
          data-gamepad-scope="modal"
          data-room-inline-dialog="dialogue"
          onClick={() => setDialogue(null)}
          className="stardew-wood fixed top-[max(5.75rem,calc(var(--safe-top)+5.5rem))] right-[max(0.75rem,var(--safe-right))] left-[max(0.75rem,var(--safe-left))] z-30 mx-auto max-h-[calc(100dvh-104px)] max-w-lg cursor-pointer overflow-y-auto overscroll-contain px-3 py-2 sm:top-[max(5.75rem,calc(var(--safe-top)+5.5rem))] sm:right-[max(1rem,var(--safe-right))] sm:left-[max(1rem,var(--safe-left))] sm:px-3.5 sm:py-2.5"
        >
          <div className="flex items-start gap-2.5">
            <PixelPortrait
              speakerName={dialogue.speaker}
              dialogueText={dialogue.text}
              size="sm"
              tone="wood"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-black text-[#8c4a18]">
                  {stripLeadingEmoji(dialogue.speaker)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialogue(null);
                  }}
                  className="anim-bob appearance-none shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[10px] font-black text-[#8c4a18]"
                >
                  ▼ 关闭
                </button>
              </div>
              <p className="mt-0.5 text-xs leading-snug font-bold">
                <PixelTypewriterText text={dialogue.text} speakerId={dialogue.speaker} />
              </p>
              {(dialogue.actionLabel || dialogue.secondaryActionLabel) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {dialogue.actionLabel && dialogue.onAction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dialogue.onAction?.();
                      }}
                      className="stardew-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-black"
                    >
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>{stripLeadingEmoji(dialogue.actionLabel)}</span>
                    </button>
                  )}
                  {dialogue.secondaryActionLabel && dialogue.onSecondaryAction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dialogue.onSecondaryAction?.();
                      }}
                      className="stardew-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-black"
                    >
                      <PixelUiIcon name="compass" size={12} />
                      <span>{stripLeadingEmoji(dialogue.secondaryActionLabel)}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mystery Chest Puzzle Modal */}
      {chestModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#06050c]/75"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setChestModalOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label="角落里的神秘木箱"
            data-room-inline-dialog="chest"
          >
            <div
              className={`stardew-wood max-h-[92dvh] w-full max-w-sm overflow-y-auto p-5 sm:p-6 ${chestShake ? 'translate-x-1' : ''}`}
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-black">
                {chestUnlocked ? <Sparkles className="h-5 w-5 text-amber-600" /> : <Lock className="h-5 w-5 text-amber-800" />}
                <span>{chestUnlocked ? '神秘木箱已打开！' : '角落里的神秘木箱'}</span>
              </div>
              <button
                type="button"
                onClick={() => setChestModalOpen(false)}
                aria-label="关闭"
                className="rounded-lg p-1 hover:bg-amber-900/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {chestUnlocked ? (
              <div className="px-card mt-4 p-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center border-2 border-[#593318] bg-[#fae094]">
                  <PixelUiIcon name="trophy" size={28} />
                </div>
                <div className="mt-2 text-sm font-black text-amber-950">恭喜解开小屋的第一个像素谜题！</div>
                <p className="mt-1.5 text-xs font-semibold text-amber-900/85">
                  365 代表一年 365 天都欢迎你来{EDITION.isPureGame ? '福瑞小镇' : '东东的小世界'}串门～
                </p>
              </div>
            ) : (
              <>
                <p className="mt-2.5 text-xs font-bold text-[#6b3e1f]">
                  线索藏在客厅的<b>「壁炉」</b>、<b>「小宠物」</b>和<b>「布告栏」</b>里……
                </p>
                <div className="mt-4 flex items-center justify-center gap-3">
                  {chestCode.map((digit, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        aria-label={`增加第 ${idx + 1} 位密码（当前 ${digit}）`}
                        onClick={() => {
                          soundEngine.playClick();
                          setChestCode((prev) => prev.map((v, i) => (i === idx ? String((Number(v) + 1) % 10) : v)));
                        }}
                        className="stardew-btn h-7 w-12 rounded-md text-xs font-black"
                      >
                        ▲
                      </button>
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-[#593318] bg-[#fff8e1] font-mono text-2xl font-black">
                        {digit}
                      </div>
                      <button
                        type="button"
                        aria-label={`减少第 ${idx + 1} 位密码（当前 ${digit}）`}
                        onClick={() => {
                          soundEngine.playClick();
                          setChestCode((prev) => prev.map((v, i) => (i === idx ? String((Number(v) + 9) % 10) : v)));
                        }}
                        className="stardew-btn h-7 w-12 rounded-md text-xs font-black"
                      >
                        ▼
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={handleTryChestCode} className="stardew-btn mt-5 w-full py-2.5 text-sm font-black">
                  尝试开锁
                </button>
              </>
            )}
            </div>
          </div>,
          document.body
        )}

      {/* Exploration Journal Modal */}
      {journalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#06050c]/75"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setJournalOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label="小屋探索图鉴"
            data-room-inline-dialog="journal"
          >
            <div
              className="stardew-wood max-h-[92dvh] w-full max-w-md overflow-y-auto p-4 sm:p-5"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] pb-3">
              <div className="flex items-center gap-2 text-base font-black">
                <Trophy className="h-5 w-5 text-amber-700" />
                <span className="tabular-nums">小屋探索图鉴 ({explored.length}/{EXPLORATION_GOALS.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setJournalOpen(false)}
                aria-label="关闭"
                className="rounded-lg p-1 hover:bg-amber-900/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {EXPLORATION_GOALS.map((g) => {
                const done = explored.includes(g.key);
                return (
                  <div
                    key={g.key}
                    className={`px-card flex items-center gap-3 px-3 py-2.5 ${
                      done ? '!border-emerald-700 !bg-emerald-50' : ''
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#593318] bg-[#fff5d6] ${
                        done ? '' : 'grayscale opacity-60'
                      }`}
                    >
                      <PixelUiIcon name={g.icon} size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-black text-[#3d2210]">
                        <span>{g.title}</span>
                        {done && <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">已发现</span>}
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-[#754822]">{g.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            </div>
          </div>,
          document.body
        )}

      {/* Built-in Observatory Dome Stargazing & Shooting Star Wish Modal */}
      {observatoryOpen && (() => {
        const activeStar =
          OBSERVATORY_CONSTELLATIONS.find((c) => c.id === selectedStarId) || OBSERVATORY_CONSTELLATIONS[0];
        const rarityMeta = activeStar ? TOWN_RARITY_META[activeStar.rarity] : TOWN_RARITY_META.common;
        const isDiscovered = activeStar ? discoveredStars.includes(activeStar.id) : false;

        const handleInspectStar = (starId: string) => {
          soundEngine.playClick();
          setSelectedStarId(starId);
          const res = recordStarDiscovery(starId);
          setDiscoveredStars(res.meta.discoveredStars);
          if (res.isNew && res.constellation) {
            soundEngine.playSecretUnlock();
            setWishMessage(
              `首次观测并收录「${res.constellation.name}」！获得观测赏金 +${res.coinsEarned} 蜜罐币（当前 ${res.coinsTotal} 蜜罐币）`
            );
          }
        };

        const handleObservatoryWish = () => {
          const res = claimDailyActivityReward('observatory_wish' as DailyCozyActivityId, 10, 1);
          if (res.granted) {
            soundEngine.playSecretUnlock();
            setWishClaimedToday(true);
            setWishMessage(
              `璀璨流星划过穹顶！许愿成真，每日观星许愿赏金 +${res.coinsEarned} 蜜罐币已入账（当前 ${res.coinsTotal} 蜜罐币）！`
            );
          } else {
            soundEngine.playHeal();
            setWishClaimedToday(true);
            const blessings = [
              '又一颗金色流星掠过星海——愿你今天的每一行代码与每一次冒险都顺风顺水！',
              '银河风铃轻轻作响，星辰已将你的新愿望温柔收藏～',
              '穹顶星象仪指针缓缓转动，今日份的温柔与好运已续满！',
            ];
            setWishMessage(
              `${blessings[Math.floor(Math.random() * blessings.length)]}（今日 +10 蜜罐币许愿赏金已领取，当前钱包 ${getTownHoneyCoins()} 蜜罐币）`
            );
          }
        };

        if (typeof document === 'undefined') return null;
        return createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#06050c]/80"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setObservatoryOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label="穹顶观星与流星许愿台"
            data-room-inline-dialog="observatory"
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden border-[3px] border-amber-400 bg-[#0d1333] text-amber-50 shadow-[6px_6px_0_0_rgba(6,5,12,0.85)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-amber-400/30 bg-[#171f4d]/85 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-amber-400/70 bg-indigo-950">
                    <PixelUiIcon name="star" size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black tracking-wide text-amber-200 sm:text-base">
                      穹顶观星与流星许愿台
                    </h3>
                    <p className="text-[11px] font-semibold tabular-nums text-indigo-200/80">
                      已收录星座 {discoveredStars.length}/{STAR_CONSTELLATIONS.length} · 当前天象：{weatherName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setObservatoryOpen(false)}
                  className="rounded-lg border border-amber-400/40 bg-indigo-950/80 p-1.5 text-amber-200 hover:bg-indigo-900"
                  aria-label="关闭观星台"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-12">
                {/* Left: Brass Telescope Eyepiece SVG Star Chart */}
                <div className="flex flex-col items-center justify-center sm:col-span-5">
                  <div className="relative aspect-square w-48 overflow-hidden rounded-full border-4 border-amber-400/85 bg-[#05081a] shadow-[inset_0_0_24px_rgba(99,102,241,0.45)] sm:w-52">
                    <svg viewBox="0 0 100 100" className="h-full w-full">
                      {/* Ambient starfield */}
                      {[
                        [14, 22], [28, 12], [72, 16], [86, 30], [18, 76], [82, 74],
                        [62, 86], [36, 84], [12, 48], [88, 52], [48, 10], [76, 44],
                      ].map(([sx, sy], idx) => (
                        <circle
                          key={idx}
                          cx={sx}
                          cy={sy}
                          r={idx % 3 === 0 ? 0.9 : 0.6}
                          fill="#cbd5e1"
                          opacity={idx % 2 === 0 ? 0.65 : 0.4}
                        />
                      ))}
                      {/* Brass eyepiece crosshair reticle */}
                      <circle cx="50" cy="50" r="46" fill="none" stroke="#ca8a04" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.45" />
                      <line x1="50" y1="4" x2="50" y2="96" stroke="#ca8a04" strokeWidth="0.3" opacity="0.25" />
                      <line x1="4" y1="50" x2="96" y2="50" stroke="#ca8a04" strokeWidth="0.3" opacity="0.25" />
                      {/* Shooting star streak */}
                      <line x1="78" y1="18" x2="62" y2="28" stroke="#fef08a" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
                      {/* Constellation edges */}
                      {activeStar?.edges.map(([a, b], idx) => {
                        const sa = activeStar.stars[a];
                        const sb = activeStar.stars[b];
                        if (!sa || !sb) return null;
                        return (
                          <line
                            key={idx}
                            x1={sa.x * 100}
                            y1={sa.y * 100}
                            x2={sb.x * 100}
                            y2={sb.y * 100}
                            stroke="#fde047"
                            strokeWidth="1.2"
                            strokeDasharray="2 1.5"
                            opacity="0.88"
                          />
                        );
                      })}
                      {/* Constellation bright star nodes */}
                      {activeStar?.stars.map((pt, idx) => (
                        <g key={idx}>
                          <circle cx={pt.x * 100} cy={pt.y * 100} r="3.4" fill="#38bdf8" opacity="0.32" />
                          <circle cx={pt.x * 100} cy={pt.y * 100} r="1.9" fill="#fef08a" />
                          <circle cx={pt.x * 100} cy={pt.y * 100} r="0.9" fill="#ffffff" />
                        </g>
                      ))}
                    </svg>
                  </div>

                  {activeStar && (
                    <div className="mt-3 w-full border-2 border-indigo-400/60 bg-[#121a45] p-3 text-center shadow-[3px_3px_0_0_rgba(5,7,20,0.75)]">
                      <div className="flex items-center justify-center gap-2">
                        <PixelUiIcon name="star" size={16} />
                        <span className="text-sm font-black text-amber-200">{activeStar.name}</span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: rarityMeta.bgColor,
                            color: rarityMeta.textColor,
                            border: `1px solid ${rarityMeta.borderColor}`,
                          }}
                        >
                          {rarityMeta.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-indigo-100/85">
                        {activeStar.desc}
                      </p>
                      <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-amber-300/90">
                        <PixelUiIcon name={isDiscovered ? 'check' : 'sparkle'} size={12} />
                        <span>
                          {isDiscovered ? '已点亮并收录至星穹图鉴' : '点击下方星座即可校准望远镜并收录'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: 6 Constellations Grid + Sky Switch & Daily Wish */}
                <div className="flex flex-col justify-between gap-3 sm:col-span-7">
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-black text-amber-200/90">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>穹顶精选六大星座（点击瞄准观测）</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-amber-300">
                        <PixelUiIcon name="honey" size={12} />
                        <span>{honeyCoins}</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {OBSERVATORY_CONSTELLATIONS.map((c) => {
                        const selected = c.id === activeStar?.id;
                        const found = discoveredStars.includes(c.id);
                        const rm = TOWN_RARITY_META[c.rarity];
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleInspectStar(c.id)}
                            className={`flex items-center gap-2 border-2 px-2.5 py-2 text-left transition ${
                              selected
                                ? 'border-amber-300 bg-indigo-800/75 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                                : 'border-indigo-500/35 bg-indigo-950/60 hover:border-amber-400/60 hover:bg-indigo-900/60'
                            }`}
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-indigo-400/50 bg-[#0b102c]">
                              <PixelUiIcon name={found ? 'star' : 'sparkle'} size={16} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-black text-amber-100">{c.name}</div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold">
                                <span style={{ color: rm.color }}>{rm.label}</span>
                                <span className="text-indigo-300/70">·</span>
                                <span
                                  className={`inline-flex items-center gap-0.5 ${
                                    found ? 'text-emerald-300' : 'text-amber-300'
                                  }`}
                                >
                                  {found ? (
                                    '已观测'
                                  ) : (
                                    <>
                                      <span className="tabular-nums">+{c.rewardCoins}</span>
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

                  {wishMessage && (
                    <div className="border-2 border-amber-300/70 bg-[#2b2010] px-3 py-2 text-xs font-bold leading-relaxed text-amber-100">
                      {wishMessage}
                    </div>
                  )}

                  {/* Observatory Controls: Switch Sky to Night + Claim Daily Stargazing Wish */}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onCycleSky();
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-sky-400/80 bg-[#0c2642] px-3 py-2.5 text-xs font-black text-sky-100 shadow-[3px_3px_0_0_rgba(5,7,20,0.8)] transition hover:bg-sky-900"
                    >
                      <PixelUiIcon name={skyMode === 'night' ? 'sun' : 'sunset'} size={13} />
                      <span>
                        {skyMode === 'night'
                          ? '当前已是星夜天象 · 切换昼夜'
                          : `切换星夜观测天象（当前：${weatherName}）`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleObservatoryWish}
                      className="px-btn px-btn-accent flex-1 !py-2.5 !text-xs"
                    >
                      <PixelUiIcon name="star" size={13} />
                      <span>
                        {wishClaimedToday ? '再次对流星许愿' : '对流星许愿 (+10 蜜罐币 每日)'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {csDialogOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-[#1c120a]/50 sm:items-center"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setCsDialogOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label={CUICUISHA_PROFILE.name}
            data-room-inline-dialog="cuicuisha"
          >
            <div
              className="max-h-[92dvh] w-full max-w-md overflow-y-auto border-[3px] border-[#5C3B22] bg-[#F8F3E8] p-4 text-[#1F1B16] shadow-[6px_6px_0_0_rgba(42,23,11,0.55)]"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#5C3B22]/25 pb-3">
              <div className="flex items-center gap-3">
                <PixelPortrait
                  npcId="cuicuisha"
                  speakerName={CUICUISHA_PROFILE.name}
                  expression={csCuddleNote ? 'happy' : undefined}
                  dialogueText={
                    csCuddleNote ??
                    (csLineIdx < 0
                      ? cuicuishaRef.current.greeting
                      : CUICUISHA_PROFILE.lines[csLineIdx % CUICUISHA_PROFILE.lines.length]!)
                  }
                  size="lg"
                  tone="wood"
                />
                <div>
                  <div className="text-sm font-black text-[#3B210E]">{CUICUISHA_PROFILE.name}</div>
                  <div className="mt-0.5 text-[11px] font-bold text-[#6B4423]">{CUICUISHA_PROFILE.title}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCsDialogOpen(false)}
                className="border-2 border-[#5C3B22]/55 bg-[#FFFDF8] p-1.5 text-[#5C3B22] transition hover:bg-[#F3E5C8]"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 min-h-[2.75rem] border-2 border-[#5C3B22]/25 bg-[#FFFDF8] p-3 text-sm leading-relaxed font-semibold text-[#1F1B16]">
              <PixelTypewriterText
                text={
                  csLineIdx < 0
                    ? cuicuishaRef.current.greeting
                    : CUICUISHA_PROFILE.lines[csLineIdx % CUICUISHA_PROFILE.lines.length]!
                }
                speakerId="cuicuisha"
              />
            </p>
            {csCuddleNote && (
              <div className="mt-2.5 border-2 border-[#B45309]/45 bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#5C3B22]">
                {csCuddleNote}
              </div>
            )}
            <FriendGiftBar
              npcId="cuicuisha"
              onGiftGiven={(res) => {
                const cs = cuicuishaRef.current;
                cs.reactPose =
                  res.reactionAction === 'sip_tea'
                    ? 'hold_item'
                    : res.reactionAction === 'dance_groove'
                      ? 'dance_b'
                      : 'cheer_joy';
                cs.reactUntilMs = performance.now() + 3200;
                setCsCuddleNote(res.replyText);
                interactionVfxRef.current.spawnHeartBurst(
                  cs.x,
                  cs.y - 22,
                  res.leveledUp ? 12 : 8,
                  res.leveledUp ? `羁绊 Lv.${res.newLevel}!` : '收到礼物啦！'
                );
              }}
            />
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setCsLineIdx((prev) => prev + 1);
                }}
                className="px-btn inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-[#5C3B22] bg-[#FFFDF8] px-3 py-2 text-xs font-black text-[#1F1B16] hover:bg-[#F3E5C8]"
              >
                <PixelUiIcon name="emote" size={13} />
                <span>再聊聊</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const cs = cuicuishaRef.current;
                  soundEngine.playHeal();
                  interactionVfxRef.current.spawnHeartBurst(cs.x, cs.y - 22, 10, '贴贴抱抱！');
                  const reward = claimDailyActivityReward('cuicuisha_cuddle' as DailyCozyActivityId, 15, 1);
                  setCsCuddleNote(
                    reward.granted
                      ? `脆脆鲨开心地摇着浪花大尾巴抱住了你！（每日贴贴奖励 +${reward.coinsEarned} 蜜罐币）`
                      : '脆脆鲨眯起星空蓝眼睛蹭了蹭你的脸颊，右耳的小蓝铃铛叮当作响～'
                  );
                }}
                className="px-btn px-btn-accent inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-[#5C3B22] bg-[#FDE08D] px-3 py-2 text-xs font-black text-[#3B210E] hover:bg-[#FCD34D]"
              >
                <PixelUiIcon name="heart" size={13} />
                <span>贴贴抱抱</span>
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}

      {ddDialogOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="cabin"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-[#1c120a]/50 sm:items-center"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setDdDialogOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label={DONGDONG_PROFILE.name}
            data-room-inline-dialog="dongdong"
          >
            <div
              className="max-h-[92dvh] w-full max-w-md overflow-y-auto border-[3px] border-[#5C3B22] bg-[#F8F3E8] p-4 text-[#1F1B16] shadow-[6px_6px_0_0_rgba(42,23,11,0.55)]"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#5C3B22]/25 pb-3">
              <div className="flex items-center gap-3">
                <PixelPortrait
                  npcId="dongdong"
                  speakerName={DONGDONG_PROFILE.name}
                  expression={ddCuddleNote ? 'happy' : undefined}
                  dialogueText={
                    ddCuddleNote ??
                    (ddLineIdx < 0
                      ? dongdongRef.current.greeting
                      : DONGDONG_PROFILE.lines[ddLineIdx % DONGDONG_PROFILE.lines.length]!)
                  }
                  size="lg"
                  tone="amber"
                />
                <div>
                  <div className="text-sm font-black text-[#3B210E]">{DONGDONG_PROFILE.name}</div>
                  <div className="mt-0.5 text-[11px] font-bold text-[#6B4423]">{DONGDONG_PROFILE.title}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDdDialogOpen(false)}
                className="border-2 border-[#5C3B22]/55 bg-[#FFFDF8] p-1.5 text-[#5C3B22] transition hover:bg-[#F3E5C8]"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 min-h-[2.75rem] border-2 border-[#5C3B22]/25 bg-[#FFFDF8] p-3 text-sm leading-relaxed font-semibold text-[#1F1B16]">
              <PixelTypewriterText
                text={
                  ddLineIdx < 0
                    ? dongdongRef.current.greeting
                    : DONGDONG_PROFILE.lines[ddLineIdx % DONGDONG_PROFILE.lines.length]!
                }
                speakerId="dongdong"
              />
            </p>
            {ddCuddleNote && (
              <div className="mt-2.5 border-2 border-[#B45309]/45 bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#5C3B22]">
                {ddCuddleNote}
              </div>
            )}
            <FriendGiftBar
              npcId="dongdong"
              onGiftGiven={(res) => {
                const dd = dongdongRef.current;
                dd.reactPose =
                  res.reactionAction === 'sip_tea'
                    ? 'hold_item'
                    : res.reactionAction === 'dance_groove'
                      ? 'dance_b'
                      : 'cheer_joy';
                dd.reactUntilMs = performance.now() + 3200;
                setDdCuddleNote(res.replyText);
                interactionVfxRef.current.spawnHeartBurst(
                  dd.x,
                  dd.y - 22,
                  res.leveledUp ? 12 : 8,
                  res.leveledUp ? `羁绊 Lv.${res.newLevel}!` : '收到礼物啦！'
                );
              }}
            />
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setDdLineIdx((prev) => prev + 1);
                }}
                className="px-btn inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-[#5C3B22] bg-[#FFFDF8] px-3 py-2 text-xs font-black text-[#1F1B16] hover:bg-[#F3E5C8]"
              >
                <PixelUiIcon name="emote" size={13} />
                <span>再聊聊</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const dd = dongdongRef.current;
                  soundEngine.playHeal();
                  interactionVfxRef.current.spawnHeartBurst(dd.x, dd.y - 22, 10, '音符贴贴！');
                  const reward = claimDailyActivityReward('dongdong_cuddle' as DailyCozyActivityId, 15, 1);
                  setDdCuddleNote(
                    reward.granted
                      ? `东东晃了晃蓬松橙色大尾巴，耳边蓝色音符闪闪发光！（每日贴贴奖励 +${reward.coinsEarned} 蜜罐币）`
                      : '东东眯起翠绿大眼睛开心地蹭了蹭你，和身边的脆脆鲨一起比了个耶～'
                  );
                }}
                className="px-btn px-btn-accent inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-[#5C3B22] bg-[#FDE08D] px-3 py-2 text-xs font-black text-[#3B210E] hover:bg-[#FCD34D]"
              >
                <PixelUiIcon name="heart" size={13} />
                <span>贴贴东东</span>
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}

      <RoomModals
        active={activeModal}
        onClose={() => setActiveModal(null)}
        onOpenCSQuiz={onOpenCSQuiz}
        onOpenPomodoro={onOpenPomodoro}
      />
    </div>
  );
}
