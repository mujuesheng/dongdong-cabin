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
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { HIRES_H, HIRES_W, renderOutdoorHiResOverlay } from '../lib/sceneHiResDetails';
import {
  clearFireworks,
  disposeFireworkAudio,
  launchFirework,
  launchFireworkShow,
  updateAndRenderFireworks,
} from '../lib/townFireworks';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  createZoneNpcs,
  drawTownNpc,
  NAMED_8F_NPC_SPECIES,
  getNpcDialogue,
  revertDailyNpcGift,
  triggerTownNpcReaction,
  updateZoneNpcs,
  type TownNpcRuntime,
} from '../lib/townNpcs';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import {
  getEquippedTrainSkin,
  isRailwayUnlocked,
  loadAnomalyTrainSave,
  setEquippedTrainSkin,
  type TrainSkinId,
} from '../lib/anomalyTrainData';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import { isMidnightCinemaCleared } from '../lib/midnightCinemaScript';
import { isHoneyMillCleared } from '../lib/honeyMillScript';
import { K404LuxuryLoungeModal } from './K404LuxuryLoungeModal';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldPet } from '../lib/pixelRenderer';
import { createCompanionFollowMemory, stepCompanionPetFollow } from '../lib/companionFollow';
import { clearPondRimCache, drawKoiWoodBench } from '../lib/hiResOutdoorProps';
import { disposeNewOutdoorSceneCaches } from '../lib/newOutdoorScenes';
import { disposeFoliageCache } from '../lib/pixelFoliageEngine';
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
import { clearFarmSpriteBlendCache, renderOutdoorScene } from '../lib/terrariaScenes';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from '../lib/pixelcoreLighting2D';
import {
  computeWalkPath,
  findNearestWalkable,
  getOutdoorPetCollision,
  isInsideOnsenPool,
  isPositionWalkable,
  moveWithCollision,
  OUTDOOR_COLLISIONS,
  type WalkPoint,
  type ZoneCollisionMap,
} from '../lib/collision';
import {
  clearCompositedBackdropCache,
  getLoadedHdSceneImage,
  resolveSeasonalOutdoorSceneId,
} from '../lib/hdSceneBackdrop';
import { preloadPlayerOutfit, preloadNb3Pose } from '../lib/nb3SpriteEngine';
import { drawModularSpriteBottom } from '../lib/modularHdSprites';
import {
  STAR_CONSTELLATIONS,
  claimDailyActivityReward,
  getTownHoneyCoins,
  recordHotSpringSoak,
  recordStarDiscovery,
  tryAddTownHoneyCoins,
} from '../lib/townEconomy';
import { FishingMiniGameModal } from './FishingMiniGameModal';
import { FarmSeedBar } from './FarmSeedBar';
import { FriendGiftBar } from './FriendGiftBar';
import { FriendCameoDialogCard } from './FriendCameoDialogCard';
import {
  triggerFriendCameo,
  type TriggerCameoResult,
} from '../lib/friendCameoEvents';
import { getFriendBondInfo, resolveFriendBondId } from '../lib/friendBonding';
import {
  disposeSteppedWaterCache,
  drawSteppedPixelWaterSurface,
} from '../lib/steppedPixelWater';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getActiveDailyFortuneBlessing,
  getDynamicFriendCongratLine,
  loadGameplayLoopState,
  type DailyFortuneBlessingDef,
  type ProsperityProjectId,
} from '../lib/townGameplayLoop';
import {
  drawCanvasQuestBeacon,
  drawCanvasStorySpot,
  getActiveStoryGroundSpotForZone,
  getMainStoryFriendLine,
  getWorldZoneLockInfo,
  matchActiveMainStoryNpc,
  openMainStoryNode,
  triggerMainStoryWayfindZone,
} from '../lib/mainStoryScript';
import {
  drawCanvasLorePickup,
  getUncollectedLorePickupsForZone,
  triggerLorePickupInWorld,
} from '../lib/storyArcs/worldLoreEggs';
import {
  getActiveStoryCutscene,
  tryInteractZoneStoryOrLore,
} from '../lib/storyArcs/worldOverlayHelper';
import {
  isStoryCutsceneActive,
  STORY_CUTSCENE_CHANGED_EVENT,
} from '../lib/storyArcs/cutsceneStaging';
import { buildCutsceneStageEntities } from '../lib/storyArcs/cutsceneActorRenderer';

const OUTDOOR_TEXT_WIDTH_CACHE_MAX = 256;
const outdoorTextWidthCache = new Map<string, number>();

function measureOutdoorTextWidthCached(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = outdoorTextWidthCache.get(key);
  if (cached !== undefined) return cached;
  const width = ctx.measureText(text).width;
  if (outdoorTextWidthCache.size >= OUTDOOR_TEXT_WIDTH_CACHE_MAX) {
    outdoorTextWidthCache.clear();
  }
  outdoorTextWidthCache.set(key, width);
  return width;
}
import {
  PixelPortrait,
  PixelTypewriterText,
  stripLeadingEmoji,
  type PortraitExpression,
} from './PixelPortrait';
import {
  buyAutoSprinkler,
  formatDurationZh,
  getCropBatchDurationMs,
  getFarmGrowthSummary,
  interactFarmPlot,
  loadFarmSave,
  selectFarmSeed,
  tickAutoFarm,
  tickAutoSprinkler,
  toggleAutoFarm,
  type AutoFarmEvent,
  type FarmSaveState,
} from '../lib/farmState';

export type OutdoorZone = 'pond' | 'farm' | 'yard' | 'station' | 'hotspring' | 'market';

interface PixelOutdoorWorldProps {
  zone: OutdoorZone;
  /** Immediate zone the player came from so returning from interiors aligns at the matching doorstep. */
  spawnFromZone?: WorldZone;
  siteTitle: string;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number };
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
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

interface Dialogue {
  speaker: string;
  emoji: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  npcId?: string;
  expression?: PortraitExpression;
}

const OUTDOOR_ORDER: OutdoorZone[] = ['pond', 'farm', 'yard', 'station', 'hotspring', 'market'];
const POND_INTERACT_RADIUS = 64;
const POND_PIER_NPC_OVERRIDE_RADIUS = 28;
const POND_PIER_PROPS = [
  { id: 'pondBench', x: 414, y: 265 },
  { id: 'pondFish', x: 472, y: 260 },
  { id: 'pondFish', x: 362, y: 260 },
] as const;

const isOnPondPier = (x: number, y: number): boolean =>
  x >= 340 && x <= 504 && y >= 244 && y <= 274;

function getNearestPondPierDist(px: number, py: number): number {
  let nearestPierDist = Infinity;
  for (const p of POND_PIER_PROPS) {
    const d = Math.hypot(px - p.x, py - p.y);
    if (d <= POND_INTERACT_RADIUS && d < nearestPierDist) {
      nearestPierDist = d;
    }
  }
  return nearestPierDist;
}

function shouldPondNpcBeatProps(
  px: number,
  py: number,
  nearestNpcDist: number
): boolean {
  if (nearestNpcDist > POND_INTERACT_RADIUS) return false;
  if (isOnPondPier(px, py)) {
    const nearestPierDist = getNearestPondPierDist(px, py);
    if (nearestPierDist <= POND_INTERACT_RADIUS) {
      return (
        nearestNpcDist <= POND_PIER_NPC_OVERRIDE_RADIUS &&
        nearestNpcDist < nearestPierDist
      );
    }
  }
  return true;
}

type OutdoorPropTargetId =
  | 'cabin'
  | 'dailyQuests'
  | 'sakuraTree'
  | 'yardBench'
  | 'yardFountain'
  | 'yardMonument'
  | 'yardGarland'
  | 'pondBench'
  | 'pondFish'
  | 'aquarium'
  | 'barnDoor'
  | 'windmillDoor'
  | 'farmBench'
  | 'farmChicken'
  | 'farmStatus'
  | 'farmHoneyMill'
  | 'stationAgent'
  | 'stationBench'
  | 'stationSignboard'
  | 'stationBell'
  | 'vending'
  | 'dockedTrain'
  | 'onsen'
  | 'springBench'
  | 'stargaze'
  | 'sakuraGazebo'
  | 'marketRamenDoor'
  | 'marketKitchen'
  | 'marketTavernDoor'
  | 'marketMagicShopDoor'
  | 'marketFountain'
  | 'marketDance'
  | 'marketZoo'
  | 'marketCinema';

const MARKET_DOOR_COORDS = [
  { x: 82, y: 248 },
  { x: 314, y: 246 },
  { x: 500, y: 246 },
  { x: 486, y: 318 },
] as const;

function resolveOutdoorStoryBeacon(
  currentZone: OutdoorZone,
  npcs: readonly TownNpcRuntime[],
  precomputedSpot?: ReturnType<typeof getActiveStoryGroundSpotForZone>
) {
  const activeSpot =
    precomputedSpot !== undefined
      ? precomputedSpot
      : getActiveStoryGroundSpotForZone(currentZone);
  if (!activeSpot) return null;
  if (currentZone === 'yard' && activeSpot.node.targetNpcIds.includes('dongdong')) {
    const dongdongNpc = npcs.find((n) => n.id === 'dongdong');
    if (dongdongNpc) {
      return {
        spot: activeSpot,
        x: dongdongNpc.x,
        y: dongdongNpc.y,
        shortLabel: activeSpot.shortLabel,
        npcNear: true,
        isCabinDoorProxy: false,
      };
    }
    const cuicuishaNpc = npcs.find((n) => n.id === 'cuicuisha');
    if (cuicuishaNpc) {
      return {
        spot: activeSpot,
        x: cuicuishaNpc.x,
        y: cuicuishaNpc.y,
        shortLabel: activeSpot.shortLabel.includes('东东')
          ? '小屋庭院 · 脆脆鲨'
          : activeSpot.shortLabel,
        npcNear: true,
        isCabinDoorProxy: false,
      };
    }
    // 东东 & 脆脆鲨 are indoors/absent — anchor cleanly over the cabin front door instead of 阿东 (fox_shopkeeper)
    return {
      spot: activeSpot,
      x: 320,
      y: 250,
      shortLabel: activeSpot.shortLabel.includes('东东')
        ? '敲门唤东东'
        : activeSpot.shortLabel,
      npcNear: false,
      isCabinDoorProxy: true,
    };
  }
  const npcNear = npcs.some(
    (n) => Math.abs(n.x - activeSpot.x) < 42 && Math.abs(n.y - activeSpot.y) < 32
  );
  return {
    spot: activeSpot,
    x: activeSpot.x,
    y: activeSpot.y,
    shortLabel: activeSpot.shortLabel,
    npcNear,
    isCabinDoorProxy: false,
  };
}

type OutdoorQuickInteractTarget =
  | {
      kind: 'story_beacon';
      beacon: NonNullable<ReturnType<typeof resolveOutdoorStoryBeacon>>;
    }
  | {
      kind: 'lore_pickup';
      eggId: string;
    }
  | {
      kind: 'npc';
      npc: TownNpcRuntime;
    }
  | {
      kind: 'prop';
      id: OutdoorPropTargetId;
      cropPlotIndex?: number;
    };

function resolveOutdoorQuickInteractTarget(params: {
  zone: OutdoorZone;
  x: number;
  y: number;
  npcs: readonly TownNpcRuntime[];
  builtProjects: readonly ProsperityProjectId[];
  crops: readonly number[];
  trainDocked: boolean;
  soaking: boolean;
  hasAquarium: boolean;
  cutsceneActive: boolean;
  precomputedStorySpot?: ReturnType<typeof getActiveStoryGroundSpotForZone>;
  precomputedLorePickups?: ReturnType<typeof getUncollectedLorePickupsForZone>;
}): OutdoorQuickInteractTarget | null {
  const {
    zone,
    x,
    y,
    npcs,
    builtProjects,
    crops,
    trainDocked,
    soaking,
    hasAquarium,
    cutsceneActive,
    precomputedStorySpot,
    precomputedLorePickups,
  } = params;

  if (cutsceneActive) return null;

  // Priority 1 (<=64px): Active golden [!] ground story spot or uncollected Lore Scroll pickup
  const resolvedBeacon = resolveOutdoorStoryBeacon(zone, npcs, precomputedStorySpot);
  if (resolvedBeacon && Math.hypot(x - resolvedBeacon.x, y - resolvedBeacon.y) <= 64) {
    return { kind: 'story_beacon', beacon: resolvedBeacon };
  }
  const lorePickups = precomputedLorePickups ?? getUncollectedLorePickupsForZone(zone);
  for (const item of lorePickups) {
    if (Math.hypot(x - item.spot.x, y - item.spot.y) <= 64) {
      return { kind: 'lore_pickup', eggId: item.egg.id };
    }
  }

  // Priority 2 (<=64px): Nearby Town NPC —
  // EXCEPT in Night Market when a building doorway is within 56px and no farther than the NPC,
  // and on the Pond wooden pier where pier props win unless an NPC is within 28px and closer than the nearest pier prop!
  let nearestNpc: TownNpcRuntime | null = null;
  let nearestNpcDist = Infinity;
  for (const npc of npcs) {
    const dist = Math.hypot(npc.x - x, npc.y - y);
    if (dist <= 64 && dist < nearestNpcDist) {
      nearestNpcDist = dist;
      nearestNpc = npc;
    }
  }
  let marketDoorSuppressesNpc = false;
  if (zone === 'market' && nearestNpc) {
    let nearestDoorDist = Infinity;
    for (const door of MARKET_DOOR_COORDS) {
      const d = Math.hypot(x - door.x, y - door.y);
      if (d <= 56 && d < nearestDoorDist) {
        nearestDoorDist = d;
      }
    }
    if (nearestDoorDist <= nearestNpcDist) {
      marketDoorSuppressesNpc = true;
    }
  }
  if (
    nearestNpc &&
    !marketDoorSuppressesNpc &&
    (zone !== 'pond' || shouldPondNpcBeatProps(x, y, nearestNpcDist))
  ) {
    return { kind: 'npc', npc: nearestNpc };
  }

  // Priority 3 (<=64px): Unified nearest doorway / docked train / outdoor prop competition
  let bestDist = Infinity;
  let bestId: OutdoorPropTargetId | null = null;
  let bestCropPlotIndex: number | undefined;
  const consider = (id: OutdoorPropTargetId, tx: number, ty: number, maxR = 64) => {
    const d = Math.hypot(x - tx, y - ty);
    if (d <= maxR && d < bestDist) {
      bestDist = d;
      bestId = id;
      bestCropPlotIndex = undefined;
    }
  };

  if (zone === 'yard') {
    consider('cabin', 320, 250);
    consider('dailyQuests', 400, 268);
    consider('sakuraTree', 506, 238);
    consider('yardBench', 528, 272);
    if (builtProjects.includes('golden_fountain')) consider('yardFountain', 140, 282);
    if (builtProjects.includes('furry_golden_monument')) consider('yardMonument', 544, 282);
    if (builtProjects.includes('starlight_garland')) {
      consider('yardGarland', 198, 244, 56);
      consider('yardGarland', 442, 244, 56);
    }
  } else if (zone === 'pond') {
    consider('pondBench', 414, 265);
    consider('pondFish', 472, 260);
    consider('pondFish', 362, 260);
    if (hasAquarium) consider('aquarium', 192, 288);
  } else if (zone === 'farm') {
    consider('barnDoor', 112, 254);
    consider('windmillDoor', 510, 254);
    consider('farmBench', 592, 262);
    consider('farmChicken', 166, 266);
    consider('farmHoneyMill', 520, 320);
    let nearPlotIdx = -1;
    let nearPlotDist = Infinity;
    let nearRipeIdx = -1;
    let nearRipeDist = Infinity;
    for (let idx = 0; idx < crops.length; idx++) {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const d = Math.hypot(x - (243 + col * 78), y - (222 + row * 30));
      if (d <= 64) {
        if (crops[idx] >= 2 && d < nearRipeDist) {
          nearRipeDist = d;
          nearRipeIdx = idx;
        }
        if (d < nearPlotDist) {
          nearPlotDist = d;
          nearPlotIdx = idx;
        }
      }
    }
    if (nearPlotIdx !== -1 && nearPlotDist <= bestDist) {
      bestDist = nearPlotDist;
      bestId = 'farmStatus';
      bestCropPlotIndex = nearRipeIdx !== -1 ? nearRipeIdx : nearPlotIdx;
    }
  } else if (zone === 'station') {
    consider('stationAgent', 236, 254);
    consider('stationBench', 258, 256);
    consider('stationSignboard', 279, 250);
    consider('stationBell', 318, 256);
    consider('vending', 417, 258);
    if (trainDocked) consider('dockedTrain', 532, 254);
  } else if (zone === 'hotspring') {
    if (soaking || isInsideOnsenPool(x, y)) {
      bestDist = 0;
      bestId = 'onsen';
    } else {
      consider('onsen', 220, 278);
      consider('onsen', 332, 266);
    }
    consider('springBench', 444, 274);
    consider('stargaze', 464, 238);
    if (builtProjects.includes('sakura_gazebo')) {
      consider('sakuraGazebo', HOTSPRING_GAZEBO_CX, 286, 72);
    }
  } else if (zone === 'market') {
    consider('marketRamenDoor', 82, 248);
    consider('marketKitchen', 146, 252);
    consider('marketTavernDoor', 314, 246);
    consider('marketMagicShopDoor', 500, 246);
    consider('marketFountain', 378, 294);
    consider('marketDance', 268, 304);
    consider('marketZoo', 596, 280);
    consider('marketCinema', 486, 318);
  }

  return bestId ? { kind: 'prop', id: bestId, cropPlotIndex: bestCropPlotIndex } : null;
}

const HOTSPRING_GAZEBO_CX = 550;
const HOTSPRING_GAZEBO_BASE_Y = 276;
const HOTSPRING_WITH_GAZEBO_COLLISION: ZoneCollisionMap = {
  ...OUTDOOR_COLLISIONS.hotspring,
  blocked: [
    ...OUTDOOR_COLLISIONS.hotspring.blocked,
    // Built Sakura Onsen Tea Gazebo raised wooden deck on right grassy bank under sakura tree (leaves walkway y>=278 clear)
    { x: 498, y: 236, w: 104, h: 38 },
  ],
};
function getOutdoorZoneCollision(
  z: OutdoorZone,
  projects: readonly string[]
): ZoneCollisionMap {
  if (z === 'hotspring' && projects.includes('sakura_gazebo')) {
    return HOTSPRING_WITH_GAZEBO_COLLISION;
  }
  if (z === 'yard') {
    const hasFountain = projects.includes('golden_fountain');
    const hasMonument = projects.includes('furry_golden_monument');
    if (hasFountain || hasMonument) {
      return {
        ...OUTDOOR_COLLISIONS.yard,
        blocked: [
          ...OUTDOOR_COLLISIONS.yard.blocked,
          ...(hasFountain ? [{ x: 96, y: 260, w: 52, h: 20 }] : []),
          ...(hasMonument ? [{ x: 548, y: 262, w: 28, h: 18 }] : []),
        ],
      };
    }
  }
  return OUTDOOR_COLLISIONS[z];
}
const ZONE_LABELS: Record<OutdoorZone, string> = {
  pond: '绒溪鱼塘',
  farm: '像素农场',
  yard: '小屋庭院',
  station: '森林车站',
  hotspring: '樱花温泉',
  market: '福瑞夜市',
};
const ZONE_ICONS: Record<OutdoorZone, PixelUiIconName> = {
  pond: 'compass',
  farm: 'spring',
  yard: 'door',
  station: 'map',
  hotspring: 'sparkle',
  market: 'firework',
};
const ZONE_SHORT_NAMES: Record<OutdoorZone, string> = {
  pond: '绒溪鱼塘',
  farm: '像素农场',
  yard: '小屋庭院',
  station: '森林车站',
  hotspring: '樱花温泉',
  market: '福瑞夜市',
};

function buildOutdoorPixelcoreLighting(
  zone: OutdoorZone,
  skyMode: SkyMode,
  trainDocked: boolean,
  railwayPurified: boolean,
  zooCleared: boolean
): PixelcoreLightingPreset {
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.22 : isSunset ? 0.72 : 1.0;

  const shafts: NonNullable<PixelcoreLightingPreset['shafts']> = isDay
    ? [
        {
          x: 454,
          y: 12,
          width: 78,
          slantX: -124,
          height: 238,
          rgb: '255, 238, 174',
          alpha: 0.085,
          floorLanding: false,
          motes: 5,
          seed: 101,
        },
        {
          x: 248,
          y: 18,
          width: 64,
          slantX: -102,
          height: 214,
          rgb: '255, 240, 184',
          alpha: 0.065,
          floorLanding: false,
          motes: 4,
          seed: 102,
        },
      ]
    : isSunset
      ? [
          {
            x: 458,
            y: 34,
            width: 86,
            slantX: -146,
            height: 224,
            rgb: '255, 182, 108',
            alpha: 0.11,
            floorLanding: false,
            motes: 6,
            seed: 103,
          },
        ]
      : [
          {
            x: 486,
            y: 22,
            width: 72,
            slantX: -116,
            height: 234,
            rgb: '148, 206, 255',
            alpha: 0.11,
            floorLanding: false,
            motes: 6,
            seed: 104,
          },
        ];

  const pools: NonNullable<PixelcoreLightingPreset['pools']> = [];
  const speculars: NonNullable<PixelcoreLightingPreset['speculars']> = [];

  if (zone === 'yard') {
    pools.push(
      { x: 266, y: 176, radius: 52, rgb: '255, 198, 102', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 201 },
      { x: 372, y: 176, radius: 52, rgb: '255, 198, 102', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 202 },
      { x: 320, y: 214, radius: 58, rgb: '255, 186, 94', intensity: 0.24 * poolScale, aspect: 0.72, flicker: 0.05, seed: 203 },
      { x: 320, y: 248, radius: 74, rgb: '255, 194, 106', intensity: 0.18 * poolScale, aspect: 0.34, seed: 204 },
      { x: 526, y: 238, radius: 46, rgb: '255, 204, 118', intensity: 0.2 * poolScale, aspect: 0.74, flicker: 0.03, seed: 205 }
    );
  } else if (zone === 'farm') {
    pools.push(
      { x: 112, y: 198, radius: 62, rgb: '255, 188, 96', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.05, seed: 211 },
      { x: 510, y: 188, radius: 64, rgb: '255, 196, 106', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 212 },
      { x: 510, y: 244, radius: 68, rgb: '255, 190, 102', intensity: 0.17 * poolScale, aspect: 0.34, seed: 213 },
      { x: 128, y: 256, radius: 48, rgb: '255, 206, 120', intensity: 0.18 * poolScale, aspect: 0.42, seed: 214 },
      { x: 520, y: 314, radius: 54, rgb: '255, 206, 98', intensity: 0.25 * poolScale, aspect: 0.76, flicker: 0.04, seed: 215 }
    );
  } else if (zone === 'pond') {
    pools.push(
      { x: 414, y: 232, radius: 56, rgb: '255, 196, 104', intensity: 0.27 * poolScale, aspect: 0.76, flicker: 0.06, seed: 221 },
      { x: 470, y: 214, radius: 50, rgb: '255, 190, 96', intensity: 0.24 * poolScale, aspect: 0.78, flicker: 0.05, seed: 222 }
    );
    const waterRgb = isDay ? '220, 248, 255' : isSunset ? '255, 192, 134' : '146, 214, 255';
    speculars.push(
      { x: 184, y: 232, width: 96, height: 18, rgb: waterRgb, alpha: isDay ? 0.18 : 0.22, seed: 223 },
      { x: 298, y: 248, width: 112, height: 22, rgb: waterRgb, alpha: isDay ? 0.18 : 0.24, seed: 224 },
      { x: 386, y: 266, width: 72, height: 14, rgb: isDay ? '255, 244, 196' : '255, 202, 118', alpha: isDay ? 0.14 : 0.22, seed: 225 }
    );
  } else if (zone === 'station') {
    const eerieNightStation = !railwayPurified && skyMode === 'night';
    pools.push(
      {
        x: 232,
        y: 194,
        radius: 60,
        rgb: eerieNightStation ? '164, 214, 152' : '255, 196, 100',
        intensity: (eerieNightStation ? 0.22 : 0.3) * poolScale,
        aspect: 0.78,
        flicker: eerieNightStation ? 0.14 : 0.04,
        seed: 231,
      },
      { x: 188, y: 236, radius: 52, rgb: eerieNightStation ? '148, 196, 178' : '255, 202, 112', intensity: 0.22 * poolScale, aspect: 0.44, seed: 232 },
      {
        x: 318,
        y: 204,
        radius: 50,
        rgb: eerieNightStation ? '186, 224, 148' : '255, 212, 118',
        intensity: (eerieNightStation ? 0.2 : 0.24) * poolScale,
        aspect: 0.76,
        flicker: eerieNightStation ? 0.12 : 0.03,
        seed: 233,
      },
      { x: 417, y: 212, radius: 46, rgb: '108, 232, 255', intensity: 0.24 * poolScale, aspect: 0.82, seed: 234 }
    );
    if (eerieNightStation) {
      pools.push(
        { x: 100, y: 171, radius: 34, rgb: '244, 63, 94', intensity: 0.28, aspect: 0.9, flicker: 0.12, seed: 236 },
        { x: 178, y: 159, radius: 34, rgb: '163, 230, 128', intensity: 0.22, aspect: 0.85, flicker: 0.18, seed: 237 },
        { x: 354, y: 159, radius: 34, rgb: '163, 230, 128', intensity: 0.22, aspect: 0.85, flicker: 0.16, seed: 238 }
      );
    } else if (railwayPurified) {
      pools.push(
        { x: 100, y: 171, radius: 34, rgb: '74, 222, 128', intensity: 0.24 * poolScale, aspect: 0.9, flicker: 0.02, seed: 236 },
        { x: 163, y: 214, radius: 44, rgb: '255, 208, 108', intensity: 0.26 * poolScale, aspect: 0.82, flicker: 0.02, seed: 237 },
        { x: 464, y: 214, radius: 44, rgb: '255, 208, 108', intensity: 0.26 * poolScale, aspect: 0.82, flicker: 0.02, seed: 238 }
      );
    }
    if (trainDocked) {
      pools.push({
        x: 528,
        y: 204,
        radius: 76,
        rgb: '255, 214, 124',
        intensity: 0.26 * poolScale,
        aspect: 0.62,
        flicker: 0.04,
        seed: 235,
      });
    }
  } else if (zone === 'hotspring') {
    pools.push(
      { x: 116, y: 216, radius: 54, rgb: '255, 186, 92', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.07, seed: 241 },
      { x: 332, y: 216, radius: 54, rgb: '255, 186, 92', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.07, seed: 242 },
      { x: 468, y: 192, radius: 46, rgb: '176, 224, 255', intensity: 0.2 * poolScale, aspect: 0.78, seed: 244 }
    );
    const springRgb = isDay ? '220, 248, 255' : isSunset ? '255, 198, 154' : '168, 228, 255';
    speculars.push(
      { x: 220, y: 234, width: 136, height: 22, rgb: springRgb, alpha: isDay ? 0.16 : 0.22, seed: 245 },
      { x: 224, y: 256, width: 98, height: 14, rgb: '255, 206, 134', alpha: isDay ? 0.1 : 0.2, seed: 246 }
    );
  } else if (zone === 'market') {
    pools.push(
      { x: 130, y: 184, radius: 74, rgb: '255, 186, 90', intensity: 0.32 * poolScale, aspect: 0.76, flicker: 0.05, seed: 251 },
      { x: 314, y: 176, radius: 68, rgb: '255, 204, 114', intensity: 0.3 * poolScale, aspect: 0.78, flicker: 0.04, seed: 252 },
      { x: 456, y: 182, radius: 58, rgb: '92, 228, 255', intensity: 0.26 * poolScale, aspect: 0.8, flicker: 0.04, seed: 253 },
      { x: 544, y: 182, radius: 58, rgb: '232, 118, 255', intensity: 0.26 * poolScale, aspect: 0.8, flicker: 0.05, seed: 254 },
      { x: 378, y: 282, radius: 62, rgb: '132, 224, 255', intensity: 0.22 * poolScale, aspect: 0.44, seed: 255 },
      { x: 486, y: 306, radius: 58, rgb: '255, 174, 88', intensity: 0.3 * poolScale, aspect: 0.78, flicker: 0.05, seed: 258 },
      zooCleared
        ? { x: 610, y: 266, radius: 54, rgb: '255, 206, 114', intensity: 0.28 * poolScale, aspect: 0.84, flicker: 0.03, seed: 257 }
        : { x: 610, y: 266, radius: 48, rgb: '92, 196, 255', intensity: 0.22 * poolScale, aspect: 0.86, flicker: 0.14, seed: 257 }
    );
    speculars.push({
      x: 378,
      y: 286,
      width: 54,
      height: 12,
      rgb: isDay ? '224, 248, 255' : '152, 232, 255',
      alpha: isDay ? 0.16 : 0.24,
      seed: 256,
    });
  }

  return {
    ambientRgb: isSunset ? '44, 18, 50' : '12, 16, 44',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.15,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
    gradeRgb: isSunset ? '255, 168, 96' : undefined,
    gradeAlpha: isSunset ? 0.035 : 0,
    shafts,
    pools,
    speculars,
    framing: 'none',
  };
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  maxAlpha: number
): void {
  const steps = 4;
  ctx.save();
  try {
    for (let i = steps; i >= 1; i--) {
      const frac = i / steps;
      ctx.globalAlpha = maxAlpha * (1.15 - frac) * 0.65;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, Math.round(rx * frac)), Math.max(2, Math.round(ry * frac)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Night Market far-right 404 Zoo Entrance Archway (native 1280×720 pixel art).
 * Unpurified: dark wrought iron, glitch-flickering cyan-red "404" neon plaque, creeping cyan-violet mist.
 * Purified: warm cream-limestone & gold-trimmed park gate, steady gold/sky-blue plaque, festive bunting & warm amber lanterns.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawMarketZooGateArchway(
  ctx: CanvasRenderingContext2D,
  zooCleared: boolean,
  skyMode: SkyMode,
  timeMs: number,
  isHovered: boolean
): void {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    const leftX = 1170;
    const rightX = 1256;
    const postW = 14;
    const baseY = 602;
    const postTopY = 486;
    const cx = Math.round((leftX + rightX + postW) / 2); // 1220
    const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.85 : 0.58;

    // Ground contact shadow
    ctx.save();
    try {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 4, 58, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

  if (!zooCleared) {
    // ================= UNPURIFIED / EERIE 404 IRON ARCHWAY =================
    // Dim eerie cyan-violet ambient halo behind plaque
    const glitchWave = Math.sin(timeMs / 95) * Math.sin(timeMs / 243);
    const glitchActive = glitchWave > 0.72;
    const glitchShift = glitchActive ? (Math.floor(timeMs / 60) % 2 === 0 ? -3 : 3) : 0;
    const neonDim = glitchActive ? 0.45 : 0.85 + 0.15 * Math.sin(timeMs / 320);

    drawLayeredHalo(ctx, cx, 474, 56, 30, '#22d3ee', 0.22 * glowMult * neonDim);
    drawLayeredHalo(ctx, cx + 8, 478, 44, 24, '#a855f7', 0.16 * glowMult * neonDim);

    // Dark charcoal iron archway crossbar & decorative spear rail
    ctx.fillStyle = '#09090b';
    ctx.fillRect(leftX + 2, 484, rightX - leftX + postW - 4, 12);
    ctx.fillStyle = '#27272a';
    ctx.fillRect(leftX + 4, 486, rightX - leftX + postW - 8, 8);
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(leftX + 6, 486, rightX - leftX + postW - 12, 2);

    // Subtle arched iron scrollwork above lintel
    for (let i = 0; i < 9; i++) {
      const sx = leftX + 12 + i * 10;
      const archH = Math.round(Math.sin((i / 8) * Math.PI) * 14);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(sx, 484 - archH, 3, archH);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(sx + 1, 484 - archH, 1, Math.max(2, archH - 2));
    }

    // Left & right dark charcoal iron gateposts
    for (const px0 of [leftX, rightX]) {
      // Stepped dark stone plinth
      ctx.fillStyle = '#09090b';
      ctx.fillRect(px0 - 4, baseY - 12, postW + 8, 14);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(px0 - 2, baseY - 10, postW + 4, 10);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px0 - 1, baseY - 10, postW + 2, 2);

      // Vertical wrought-iron pillar
      ctx.fillStyle = '#09090b';
      ctx.fillRect(px0, postTopY, postW, baseY - postTopY - 10);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, baseY - postTopY - 14);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px0 + 3, postTopY + 4, 3, baseY - postTopY - 18);
      // Iron rivets & collar bands
      for (const ry of [postTopY + 22, postTopY + 56, postTopY + 86]) {
        ctx.fillStyle = '#27272a';
        ctx.fillRect(px0 - 1, ry, postW + 2, 4);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(px0 + 2, ry + 1, 3, 2);
        ctx.fillRect(px0 + postW - 5, ry + 1, 3, 2);
      }

      // Eerie flickering cyan-violet iron post lantern atop each gatepost
      const lanX = px0 + Math.floor(postW / 2);
      const lanFlicker = Math.sin(timeMs / 170 + px0) > -0.78 ? 1 : 0.35;
      drawLayeredHalo(ctx, lanX, postTopY - 12, 18, 18, '#38bdf8', 0.24 * glowMult * lanFlicker);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(lanX - 6, postTopY - 18, 12, 16);
      ctx.fillStyle = lanFlicker > 0.6 ? '#22d3ee' : '#312e81';
      ctx.fillRect(lanX - 4, postTopY - 15, 8, 10);
      ctx.fillStyle = lanFlicker > 0.6 ? '#cffafe' : '#6366f1';
      ctx.fillRect(lanX - 2, postTopY - 13, 4, 6);
      // Pointed Gothic iron spire finial
      ctx.fillStyle = '#18181b';
      ctx.fillRect(lanX - 7, postTopY - 21, 14, 3);
      ctx.fillRect(lanX - 3, postTopY - 26, 6, 5);
      ctx.fillRect(lanX - 1, postTopY - 31, 2, 5);
    }

    // Glitch-flickering "404" cyan-red neon plaque
    const plX = leftX + 4;
    const plY = 450;
    const plW = rightX - leftX + postW - 8; // 92
    const plH = 34;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(plX - 2, plY - 2, plW + 4, plH + 4);
    ctx.fillStyle = isHovered ? '#1e1b4b' : '#111827';
    ctx.fillRect(plX, plY, plW, plH);
    // Neon split top & bottom border strips (cyan & crimson)
    ctx.fillStyle = glitchActive ? '#f43f5e' : '#22d3ee';
    ctx.fillRect(plX + 2, plY + 2, plW - 4, 2);
    ctx.fillStyle = glitchActive ? '#22d3ee' : '#f43f5e';
    ctx.fillRect(plX + 2, plY + plH - 4, plW - 4, 2);

    // Chromatic cyan-red glitching "404" text
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.fillText('404', cx - 2 + glitchShift, plY + 14);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
    ctx.fillText('404', cx + 2 - glitchShift, plY + 14);
    ctx.fillStyle = glitchActive ? '#fecdd3' : '#ecfeff';
    ctx.fillText('404', cx + glitchShift, plY + 14);

    // Subtle glitch scanline bar + ominous ZOO sub-label
    if (glitchActive) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.fillRect(plX + 4, plY + 12, plW - 8, 2);
    }
    ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = glitchActive ? '#fda4af' : '#a5b4fc';
    ctx.fillText('午夜动物园', cx, plY + 27);
    ctx.textBaseline = 'alphabetic';

    // Creeping ghostly cyan-violet mist wisps drifting at the gate base
    for (let m = 0; m < 6; m++) {
      const phase = ((timeMs / 2400 + m * 0.17) % 1);
      const mx = leftX - 10 + phase * 116;
      const my = baseY - 2 + Math.sin(timeMs / 620 + m * 1.9) * 5;
      const rx = 14 + (m % 3) * 6;
      const ry = 4 + (m % 2) * 2;
      const alpha = Math.sin(phase * Math.PI) * (skyMode === 'night' ? 0.34 : 0.22);
      ctx.save();
      try {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = m % 2 === 0 ? '#38bdf8' : '#a855f7';
        ctx.beginPath();
        ctx.ellipse(Math.round(mx), Math.round(my), rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.7;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.ellipse(Math.round(mx - 3), Math.round(my - 1), Math.round(rx * 0.55), Math.max(2, ry - 2), 0, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }
  } else {
    // ================= PURIFIED / RESTORED WARM PARK GATE =================
    // Warm inviting golden-amber halo around top archway
    drawLayeredHalo(ctx, cx, 474, 62, 34, '#fde047', 0.22 * glowMult);
    drawLayeredHalo(ctx, cx, 488, 52, 26, '#fb923c', 0.14 * glowMult);

    // Cream-limestone & gold-trimmed archway lintel beam
    ctx.fillStyle = '#593318';
    ctx.fillRect(leftX - 2, 482, rightX - leftX + postW + 4, 15);
    ctx.fillStyle = '#f5e6c8';
    ctx.fillRect(leftX, 484, rightX - leftX + postW, 11);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(leftX + 2, 484, rightX - leftX + postW - 4, 3);
    // Burnished gold trim strip along lintel
    ctx.fillStyle = '#d97706';
    ctx.fillRect(leftX, 492, rightX - leftX + postW, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(leftX + 4, 492, rightX - leftX + postW - 8, 1);

    // Left & right cream-limestone & gold-trimmed gateposts
    for (const px0 of [leftX, rightX]) {
      // Limestone base plinth
      ctx.fillStyle = '#593318';
      ctx.fillRect(px0 - 4, baseY - 12, postW + 8, 14);
      ctx.fillStyle = '#e7d5b5';
      ctx.fillRect(px0 - 2, baseY - 10, postW + 4, 10);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(px0 - 1, baseY - 10, postW + 2, 2);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 - 2, baseY - 12, postW + 4, 2);

      // Ashlar cream-limestone pillar body
      ctx.fillStyle = '#593318';
      ctx.fillRect(px0, postTopY, postW, baseY - postTopY - 10);
      ctx.fillStyle = '#f5e6c8';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, baseY - postTopY - 14);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(px0 + 2, postTopY + 2, 3, baseY - postTopY - 14);
      ctx.fillStyle = '#d6c3a5';
      ctx.fillRect(px0 + postW - 4, postTopY + 2, 2, baseY - postTopY - 14);

      // Ashlar mortar courses + gold capital trim
      for (let by = postTopY + 18; by < baseY - 16; by += 18) {
        ctx.fillStyle = '#c9b28d';
        ctx.fillRect(px0 + 2, by, postW - 4, 1);
      }
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 - 2, postTopY + 2, postW + 4, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px0 - 1, postTopY + 2, postW + 2, 2);

      // Warm steady amber globe lantern atop each limestone gatepost
      const lanX = px0 + Math.floor(postW / 2);
      const warmPulse = 0.92 + 0.08 * Math.sin(timeMs / 560 + px0);
      drawLayeredHalo(ctx, lanX, postTopY - 12, 22, 22, '#fde047', 0.3 * glowMult * warmPulse);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(lanX - 4, postTopY - 4, 8, 4);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lanX - 6, postTopY - 16, 12, 12);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(lanX - 5, postTopY - 15, 10, 10);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(lanX - 3, postTopY - 13, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lanX - 2, postTopY - 12, 3, 3);
      // Gilded dome cap
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lanX - 7, postTopY - 19, 14, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(lanX - 4, postTopY - 22, 8, 3);
      ctx.fillRect(lanX - 1, postTopY - 25, 2, 3);
    }

    // Tiny colorful festive bunting flags strung across the archway top/underside!
    const buntingCols = ['#ef4444', '#facc15', '#38bdf8', '#f472b6', '#22c55e', '#fb923c'];
    const spanStart = leftX + postW - 2;
    const spanEnd = rightX + 2;
    // Delicate gold cord arc
    for (let bx = spanStart; bx <= spanEnd; bx += 2) {
      const u = (bx - spanStart) / Math.max(1, spanEnd - spanStart);
      const sag = Math.round(Math.sin(u * Math.PI) * 9);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(bx, 496 + sag, 2, 1);
    }
    for (let i = 0; i < 6; i++) {
      const u = (i + 0.5) / 6;
      const fx = Math.round(spanStart + u * (spanEnd - spanStart));
      const fy = 497 + Math.round(Math.sin(u * Math.PI) * 9);
      const sway = Math.round(Math.sin(timeMs / 480 + i * 0.9) * 1.1);
      const col = buntingCols[i % buntingCols.length];
      ctx.fillStyle = col;
      ctx.fillRect(fx - 4 + sway, fy, 8, 3);
      ctx.fillRect(fx - 3 + sway, fy + 3, 6, 3);
      ctx.fillRect(fx - 1 + sway, fy + 6, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx - 2 + sway, fy + 1, 2, 1);
    }

    // Steady warm golden-and-sky-blue plaque ("404 · 星海动物园")
    const plX = leftX + 2;
    const plY = 448;
    const plW = rightX - leftX + postW - 4; // 96
    const plH = 36;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(plX - 2, plY - 2, plW + 4, plH + 4);
    ctx.fillStyle = isHovered ? '#facc15' : '#eab308';
    ctx.fillRect(plX, plY, plW, plH);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(plX + 3, plY + 3, plW - 6, plH - 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(plX + 4, plY + 4, plW - 8, 5);
    // Corner golden stars
    for (const [sx, sy] of [
      [plX + 6, plY + 6],
      [plX + plW - 9, plY + 6],
      [plX + 6, plY + plH - 9],
      [plX + plW - 9, plY + plH - 9],
    ]) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(sx, sy, 3, 3);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#78350f';
    ctx.fillText('404', cx + 1, plY + 13);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('404', cx, plY + 12);
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('星海动物园', cx, plY + 26);
    ctx.textBaseline = 'alphabetic';
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Night Market South-East Physical Entrance: "午夜老影院 · 第 13 排" (`midnight_cinema`).
 * 1950s Art-Deco burgundy-and-gold vintage cinema marquee kiosk archway drawn in native 1280×720 pixel art.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawMarketMidnightCinemaArchway(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowMs: number,
  hovered: boolean,
  cleared: boolean
): void {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    const cx = Math.round(x * 2);
    const by = Math.round(y * 2);
    const halfW = 54;
    const leftPostX = cx - halfW;
    const rightPostX = cx + halfW - 14;
    const postW = 14;
    const postTopY = by - 76;
    const marqueeTopY = by - 110;
    const marqueeW = 114;
    const marqueeX = cx - Math.floor(marqueeW / 2);
    const marqueeH = 34;

    // Ground contact shadow
    ctx.save();
    try {
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(cx, by + 3, 62, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Warm crimson-gold ambient marquee halo
    const pulse = 0.9 + 0.1 * Math.sin(nowMs / 420);
    drawLayeredHalo(
      ctx,
      cx,
      marqueeTopY + 18,
      hovered ? 76 : 64,
      hovered ? 40 : 32,
      cleared ? '#fde047' : '#f59e0b',
      (hovered ? 0.34 : 0.24) * pulse
    );
    drawLayeredHalo(
      ctx,
      cx,
      by - 34,
      54,
      28,
      cleared ? '#fbbf24' : '#e11d48',
      (hovered ? 0.24 : 0.16) * pulse
    );

    // Plush red-carpet welcome strip with gold trim extending slightly forward
    const carpetW = 66;
    const carpetX = cx - Math.floor(carpetW / 2);
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(carpetX - 2, by - 4, carpetW + 4, 14);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(carpetX, by - 3, carpetW, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(carpetX + 2, by - 3, 2, 12);
    ctx.fillRect(carpetX + carpetW - 4, by - 3, 2, 12);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(carpetX + 5, by - 3, carpetW - 10, 12);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(carpetX + 8, by - 2, carpetW - 16, 9);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(carpetX + 14, by - 1, carpetW - 28, 3);

    // Dark cinema foyer interior behind parted curtains
    const innerX = leftPostX + postW;
    const innerW = rightPostX - innerX; // 80
    ctx.fillStyle = '#09090b';
    ctx.fillRect(innerX, postTopY, innerW, by - postTopY);
    ctx.fillStyle = cleared ? '#1e1b4b' : '#181024';
    ctx.fillRect(innerX + 4, postTopY + 4, innerW - 8, by - postTopY - 4);
    // Subtle flickering projector beam cone inside doorway
    const beamFlicker = 0.14 + 0.08 * Math.sin(nowMs / 190);
    ctx.save();
    try {
      ctx.globalAlpha = beamFlicker;
      ctx.fillStyle = cleared ? '#fef08a' : '#e2e8f0';
      ctx.fillRect(cx - 16, postTopY + 10, 32, by - postTopY - 14);
      ctx.fillRect(cx - 22, postTopY + 26, 44, by - postTopY - 30);
    } finally {
      ctx.restore();
    }

    // Parted deep-velvet crimson curtains with golden tieback tassels
    for (const side of [-1, 1] as const) {
      const baseX = side === -1 ? innerX : rightPostX;
      for (let row = 0; row < 15; row++) {
        const py = postTopY + row * 5;
        const tiePull = Math.abs(row - 8) <= 3 ? 6 : row < 5 ? 0 : 3;
        const cw = Math.max(10, 22 - tiePull);
        const rx = side === -1 ? baseX : baseX - cw;
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(rx, py, cw, 5);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(rx + (side === -1 ? 1 : 2), py, cw - 3, 5);
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(rx + (side === -1 ? 3 : cw - 6), py, 3, 5);
        if (row % 2 === 0) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(rx + (side === -1 ? 4 : cw - 5), py, 1, 5);
        }
      }
      // Golden curtain tieback cord & tassel
      const tieX = side === -1 ? innerX + 12 : rightPostX - 16;
      ctx.fillStyle = '#d97706';
      ctx.fillRect(tieX, postTopY + 38, 5, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(tieX + 1, postTopY + 38, 3, 2);
      ctx.fillRect(tieX + 2, postTopY + 42, 2, 6);
    }

    // Left & right Art-Deco fluted burgundy-and-gold pilasters
    for (const px0 of [leftPostX, rightPostX]) {
      // Stepped dark obsidian & brass plinth
      ctx.fillStyle = '#1c070b';
      ctx.fillRect(px0 - 4, by - 12, postW + 8, 13);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(px0 - 2, by - 10, postW + 4, 10);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 - 2, by - 12, postW + 4, 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px0, by - 12, postW, 1);

      // Pillar body
      ctx.fillStyle = '#1c070b';
      ctx.fillRect(px0, postTopY, postW, by - postTopY - 10);
      ctx.fillStyle = '#5c0d1b';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, by - postTopY - 14);
      // Art-Deco vertical gold flute ribs
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px0 + 3, postTopY + 6, 2, by - postTopY - 22);
      ctx.fillRect(px0 + postW - 5, postTopY + 6, 2, by - postTopY - 22);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px0 + 6, postTopY + 4, 2, by - postTopY - 18);
      // Miniature brass wall sconce on each pilaster
      const sconceY = postTopY + 26;
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px0 + 3, sconceY, 8, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px0 + 5, sconceY + 2, 4, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px0 + 6, sconceY + 3, 2, 4);
    }

    // Stepped Art-Deco Sunburst Crown above marquee
    ctx.fillStyle = '#1c070b';
    ctx.fillRect(cx - 26, marqueeTopY - 12, 52, 12);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(cx - 24, marqueeTopY - 10, 48, 10);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - 18, marqueeTopY - 15, 36, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx - 10, marqueeTopY - 18, 20, 4);
    ctx.fillStyle = cleared ? '#fef9c3' : '#f59e0b';
    ctx.fillRect(cx - 3, marqueeTopY - 21, 6, 4);

    // Vintage 1950s Marquee Box
    ctx.fillStyle = '#1c070b';
    ctx.fillRect(marqueeX - 2, marqueeTopY - 2, marqueeW + 4, marqueeH + 4);
    ctx.fillStyle = hovered ? '#facc15' : '#92400e';
    ctx.fillRect(marqueeX, marqueeTopY, marqueeW, marqueeH);
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(marqueeX + 3, marqueeTopY + 3, marqueeW - 6, marqueeH - 6);
    // Warm cream backlit cinema signboard center
    ctx.fillStyle = hovered ? '#fffbeb' : '#fef3c7';
    ctx.fillRect(marqueeX + 8, marqueeTopY + 8, marqueeW - 16, marqueeH - 16);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(marqueeX + 8, marqueeTopY + marqueeH - 10, marqueeW - 16, 2);

    // Marquee bold art-deco lettering ("午夜第13排" / "第13排·谢幕")
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#7f1d1d';
    ctx.fillText(cleared ? '第13排·谢幕' : '午夜第13排', cx, marqueeTopY + 17);
    ctx.textBaseline = 'alphabetic';

    // Animated warm golden chasing marquee bulbs around top & bottom rails + side posts
    const chasePhase = Math.floor(nowMs / 170) % 3;
    const bulbStep = 10;
    let bulbIdx = 0;
    for (let bx = marqueeX + 5; bx <= marqueeX + marqueeW - 7; bx += bulbStep) {
      const litTop = (bulbIdx + chasePhase) % 3 !== 0;
      const litBot = (bulbIdx + 2 - chasePhase + 3) % 3 !== 0;
      ctx.fillStyle = litTop ? '#fffbeb' : '#b45309';
      ctx.fillRect(bx, marqueeTopY + 3, 3, 3);
      if (litTop) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx - 1, marqueeTopY + 4, 1, 1);
      }
      ctx.fillStyle = litBot ? '#fffbeb' : '#b45309';
      ctx.fillRect(bx, marqueeTopY + marqueeH - 6, 3, 3);
      if (litBot) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx - 1, marqueeTopY + marqueeH - 5, 1, 1);
      }
      bulbIdx++;
    }
    for (let sideY = marqueeTopY + 11; sideY <= marqueeTopY + marqueeH - 14; sideY += 9) {
      const litSide = (bulbIdx + chasePhase) % 2 === 0;
      ctx.fillStyle = litSide ? '#fffbeb' : '#d97706';
      ctx.fillRect(marqueeX + 3, sideY, 3, 3);
      ctx.fillRect(marqueeX + marqueeW - 6, sideY, 3, 3);
      bulbIdx++;
    }

    // Crisp hover highlight rim (pure fillRect bars, zero strokeRect)
    if (hovered) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(marqueeX - 3, marqueeTopY - 3, marqueeW + 6, 2);
      ctx.fillRect(marqueeX - 3, marqueeTopY + marqueeH + 1, marqueeW + 6, 2);
      ctx.fillRect(marqueeX - 3, marqueeTopY - 3, 2, marqueeH + 6);
      ctx.fillRect(marqueeX + marqueeW + 1, marqueeTopY - 3, 2, marqueeH + 6);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Pixel Farm Sunlit Meadow South Physical Entrance: "风车蜜坊谷 · 谷地拱桥" (`honey_mill`).
 * Rustic timber valley archway draped with golden acacia blossoms, miniature honey barrel,
 * hanging warm amber honey-jar lantern & stepping stone path in native 1280×720 pixel art.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawFarmHoneyMillArchway(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowMs: number,
  hovered: boolean,
  cleared: boolean
): void {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    const cx = Math.round(x * 2);
    const by = Math.round(y * 2);
    const leftPostX = cx - 50;
    const rightPostX = cx + 38;
    const postW = 12;
    const postTopY = by - 76;

    // Ground contact shadow
    ctx.save();
    try {
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(cx, by + 3, 62, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Sunlit stone stepping path leading through the valley archway
    const stones: ReadonlyArray<[number, number, number, number]> = [
      [cx - 24, by - 5, 18, 7],
      [cx - 2, by - 7, 20, 7],
      [cx + 16, by - 3, 15, 6],
      [cx - 14, by + 2, 22, 7],
      [cx + 12, by + 3, 16, 6],
    ];
    for (const [sx, sy, sw, sh] of stones) {
      ctx.fillStyle = '#57534e';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
      ctx.fillStyle = '#f5f5f4';
      ctx.fillRect(sx + 2, sy + 1, sw - 5, 2);
    }

    // Warm golden honey-lantern halo on right eave
    const lanternSway = Math.round(Math.sin(nowMs / 640) * 1.6);
    const lanX = rightPostX - 8 + lanternSway;
    const lanY = postTopY + 26;
    const lanPulse = 0.9 + 0.1 * Math.sin(nowMs / 460);
    drawLayeredHalo(
      ctx,
      lanX,
      lanY + 6,
      hovered ? 38 : 30,
      hovered ? 38 : 30,
      '#fde047',
      (hovered ? 0.36 : 0.26) * lanPulse
    );
    drawLayeredHalo(
      ctx,
      cx,
      postTopY - 6,
      hovered ? 64 : 52,
      hovered ? 28 : 22,
      cleared ? '#fef08a' : '#fbbf24',
      (hovered ? 0.24 : 0.14) * lanPulse
    );

    // Left & right rustic oak timber posts with river-stone footings
    for (const px0 of [leftPostX, rightPostX]) {
      // River-stone footing
      ctx.fillStyle = '#44403c';
      ctx.fillRect(px0 - 4, by - 10, postW + 8, 12);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(px0 - 2, by - 8, postW + 4, 8);
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(px0 - 1, by - 8, postW + 1, 2);

      // Timber vertical post
      ctx.fillStyle = '#3b1d0a';
      ctx.fillRect(px0, postTopY, postW, by - postTopY - 8);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, by - postTopY - 12);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px0 + 2, postTopY + 2, 3, by - postTopY - 12);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 + 3, postTopY + 6, 1, by - postTopY - 20);
      // Iron post strap bands
      ctx.fillStyle = '#292524';
      ctx.fillRect(px0, postTopY + 18, postW, 3);
      ctx.fillRect(px0, by - 24, postW, 3);
    }

    // Angled rustic diagonal knee braces under crossbeam
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = '#5c280b';
      ctx.fillRect(leftPostX + postW + i, postTopY + 16 - i, 4, 4);
      ctx.fillRect(rightPostX - 4 - i, postTopY + 16 - i, 4, 4);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(leftPostX + postW + i + 1, postTopY + 16 - i, 2, 2);
      ctx.fillRect(rightPostX - 3 - i, postTopY + 16 - i, 2, 2);
    }

    // Arched rustic timber lintel beam + miniature shingled eave roof
    const beamX = leftPostX - 10;
    const beamW = rightPostX - leftPostX + postW + 20; // 120
    ctx.fillStyle = '#3b1d0a';
    ctx.fillRect(beamX, postTopY - 6, beamW, 14);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(beamX + 2, postTopY - 4, beamW - 4, 10);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(beamX + 3, postTopY - 4, beamW - 6, 3);

    // Warm sunlit cedar shingle gable roof atop lintel
    const roofRows = 6;
    for (let r = 0; r < roofRows; r++) {
      const inset = r * 7;
      const rw = beamW + 8 - inset * 2;
      const rx = cx - Math.floor(rw / 2);
      const ry = postTopY - 9 - r * 3;
      ctx.fillStyle = '#3b1d0a';
      ctx.fillRect(rx - 1, ry - 1, rw + 2, 4);
      ctx.fillStyle = r % 2 === 0 ? '#a16207' : '#b45309';
      ctx.fillRect(rx, ry, rw, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(rx + 2, ry, rw - 4, 1);
    }

    // Carved wooden valley signboard plaque ("蜜坊谷")
    const signW = 58;
    const signX = cx - Math.floor(signW / 2);
    const signY = postTopY - 12;
    ctx.fillStyle = '#3b1d0a';
    ctx.fillRect(signX - 2, signY - 2, signW + 4, 20);
    ctx.fillStyle = hovered ? '#fef08a' : '#f59e0b';
    ctx.fillRect(signX, signY, signW, 16);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(signX + 2, signY + 2, signW - 4, 12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = cleared ? '#fef08a' : '#fffbeb';
    ctx.fillText(cleared ? '蜜坊谷★' : '蜜坊谷', cx, signY + 9);
    ctx.textBaseline = 'alphabetic';

    // Draped golden acacia blossom vines cascading over lintel & corners
    const vineClusters: ReadonlyArray<[number, number, number]> = [
      [leftPostX - 6, postTopY + 2, 10],
      [leftPostX + 6, postTopY - 2, 14],
      [leftPostX + 18, postTopY + 4, 11],
      [rightPostX - 10, postTopY + 3, 12],
      [rightPostX + 4, postTopY - 1, 14],
      [rightPostX + 14, postTopY + 4, 10],
    ];
    for (let i = 0; i < vineClusters.length; i++) {
      const [vx, vy, len] = vineClusters[i];
      const sway = Math.round(Math.sin(nowMs / 540 + i * 1.1) * 1.2);
      // Green leaves
      ctx.fillStyle = '#15803d';
      ctx.fillRect(vx - 3, vy - 2, 8, 5);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(vx - 2, vy - 1, 6, 3);
      // Hanging golden acacia blossom cluster
      for (let d = 0; d < len; d += 3) {
        const w = d < len - 3 ? 4 : 2;
        ctx.fillStyle = d % 6 === 0 ? '#facc15' : '#fde047';
        ctx.fillRect(vx + sway - Math.floor(w / 2), vy + 2 + d, w, 3);
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(vx + sway, vy + 2 + d, 1, 1);
      }
    }

    // Miniature wooden honey barrel beside left post base
    const barX = leftPostX - 16;
    const barY = by - 22;
    ctx.fillStyle = '#3b1d0a';
    ctx.fillRect(barX, barY, 18, 22);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(barX + 2, barY + 2, 14, 18);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(barX + 4, barY + 2, 4, 18);
    // Dark iron barrel hoops
    ctx.fillStyle = '#292524';
    ctx.fillRect(barX + 1, barY + 5, 16, 2);
    ctx.fillRect(barX + 1, barY + 14, 16, 2);
    // Golden overflowing honey drip on top of barrel!
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(barX + 2, barY, 14, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(barX + 4, barY + 1, 8, 2);
    ctx.fillRect(barX + 11, barY + 4, 3, 5);
    ctx.fillRect(barX + 12, barY + 9, 2, 2);

    // Hanging warm amber honey-jar lantern on wrought-iron bracket under right eave
    ctx.fillStyle = '#292524';
    ctx.fillRect(rightPostX - 12, postTopY + 10, 14, 2);
    ctx.fillRect(lanX - 1, postTopY + 12, 2, 10);
    // Glass honey-jar lantern body
    ctx.fillStyle = '#451a03';
    ctx.fillRect(lanX - 6, lanY - 2, 12, 16);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(lanX - 4, lanY - 4, 8, 3);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(lanX - 5, lanY, 10, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(lanX - 4, lanY + 1, 8, 9);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(lanX - 2, lanY + 3, 4, 5);

    // Two tiny bobbing golden honeybee pixel specks near acacia blossoms
    for (let b = 0; b < 2; b++) {
      const bx = Math.round(cx + (b === 0 ? -30 : 28) + Math.sin(nowMs / 480 + b * 2.4) * 7);
      const byBee = Math.round(postTopY - 12 + Math.cos(nowMs / 310 + b * 1.9) * 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(bx, byBee, 3, 2);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(bx + 1, byBee, 1, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx + 1, byBee - 1, 1, 1);
    }

    // Crisp hover highlight rim (pure fillRect bars, zero strokeRect)
    if (hovered) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(signX - 3, signY - 3, signW + 6, 2);
      ctx.fillRect(signX - 3, signY + 17, signW + 6, 2);
      ctx.fillRect(signX - 3, signY - 3, 2, 22);
      ctx.fillRect(signX + signW + 1, signY - 3, 2, 22);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Forest Station exterior platform purification overlay (native 1280×720 pixel art).
 * Unpurified night: creeping midnight rail-fog wisps, cold flickering pale-green/amber eaves bulbs, red caution signal lamp.
 * Purified: warm golden platform lanterns, steady emerald-gold signal lamp, celebratory astral star-pennant garland on roof eaves.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawStationPurificationOverlay(
  ctx: CanvasRenderingContext2D,
  railwayPurified: boolean,
  skyMode: SkyMode,
  timeMs: number
): void {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    if (!railwayPurified && skyMode === 'night') {
      // 1. Subtle eerie creeping midnight rail-fog wisps drifting along the track bed (y=448..500)
      for (let i = 0; i < 10; i++) {
        const speed = 14 + (i % 4) * 5;
        const fx = ((i * 142 + (timeMs / 1000) * speed) % 1380) - 50;
        const fy = 456 + (i % 4) * 11 + Math.sin(timeMs / 780 + i * 1.5) * 4;
        const rx = 38 + (i % 3) * 18;
        const ry = 7 + (i % 2) * 3;
        const alpha = 0.14 + 0.08 * Math.sin(timeMs / 900 + i * 1.3);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = i % 3 === 0 ? '#5eead4' : i % 2 === 0 ? '#818cf8' : '#a5b4fc';
          ctx.beginPath();
          ctx.ellipse(Math.round(fx), Math.round(fy), rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.65;
          ctx.fillStyle = '#e0e7ff';
          ctx.beginPath();
          ctx.ellipse(Math.round(fx - 6), Math.round(fy - 1), Math.round(rx * 0.55), Math.max(2, ry - 3), 0, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }

    // 2. Red caution signal lamp on semaphore post (cx=199, cy=342)
    const redPulse = 0.72 + 0.28 * Math.sin(timeMs / 240);
    drawLayeredHalo(ctx, 199, 342, 26, 26, '#ef4444', 0.42 * redPulse);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(193, 336, 12, 12);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(195, 338, 8, 8);
    ctx.fillStyle = redPulse > 0.8 ? '#fecaca' : '#f87171';
    ctx.fillRect(197, 340, 4, 4);

    // 3. Cold flickering pale-green / dim amber eaves platform bulbs (lx=356, 708)
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 356 : 708;
      const buzz = Math.sin(timeMs / 115 + li * 2.7) * Math.sin(timeMs / 310 + li);
      const dimmed = buzz > 0.62;
      const bulbCol = dimmed ? '#854d0e' : li === 0 ? '#a3e635' : '#86efac';
      const coreCol = dimmed ? '#ca8a04' : '#ecfccb';
      drawLayeredHalo(ctx, lx, 318, dimmed ? 16 : 32, dimmed ? 16 : 32, bulbCol, dimmed ? 0.14 : 0.28);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(lx - 6, 310, 12, 14);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(lx - 5, 311, 10, 12);
      ctx.fillStyle = bulbCol;
      ctx.fillRect(lx - 3, 313, 6, 8);
      ctx.fillStyle = coreCol;
      ctx.fillRect(lx - 1, 315, 2, 4);
    }
  } else if (railwayPurified) {
    const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.82 : 0.52;

    // 1. Steady bright emerald-gold signal lamp on semaphore post (cx=199, cy=342)
    drawLayeredHalo(ctx, 199, 342, 24, 24, '#34d399', 0.34 * glowMult);
    drawLayeredHalo(ctx, 199, 342, 14, 14, '#fef08a', 0.26 * glowMult);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(193, 336, 12, 12);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(195, 338, 8, 8);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(197, 340, 4, 4);

    // 2. Celebratory astral star-pennant garland draped neatly along left & right station roof eaves
    // (Leaves center "东东森林站" signboard 412..652 completely unobstructed!)
    const spans: ReadonlyArray<readonly [number, number]> = [
      [314, 410],
      [654, 750],
    ];
    const astralCols = ['#facc15', '#38bdf8', '#a855f7', '#fde047', '#f472b6'];
    for (let si = 0; si < spans.length; si++) {
      const [sx0, sx1] = spans[si];
      for (let gx = sx0; gx <= sx1; gx += 2) {
        const u = (gx - sx0) / (sx1 - sx0);
        const sag = Math.round(Math.sin(u * Math.PI) * 10);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(gx, 304 + sag, 2, 2);
      }
      for (let p = 0; p < 5; p++) {
        const u = (p + 0.5) / 5;
        const px0 = Math.round(sx0 + u * (sx1 - sx0));
        const py0 = 306 + Math.round(Math.sin(u * Math.PI) * 10);
        const sway = Math.round(Math.sin(timeMs / 520 + p * 1.1 + si * 2) * 1.2);
        const col = astralCols[(p + si * 2) % astralCols.length];
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(px0 - 5 + sway, py0, 10, 3);
        ctx.fillStyle = col;
        ctx.fillRect(px0 - 4 + sway, py0, 8, 4);
        ctx.fillRect(px0 - 3 + sway, py0 + 4, 6, 3);
        ctx.fillRect(px0 - 1 + sway, py0 + 7, 2, 3);
        // Tiny golden star charm on every second pennant
        if ((p + si) % 2 === 0) {
          const twinkle = Math.sin(timeMs / 360 + p * 1.7) > 0;
          ctx.fillStyle = twinkle ? '#ffffff' : '#fef08a';
          ctx.fillRect(px0 - 1 + sway, py0 + 2, 2, 2);
        }
      }
    }

    // 3. Crisp warm golden glowing eaves lanterns (enhanced steady warmth)
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 356 : 708;
      drawLayeredHalo(ctx, lx, 318, 34, 34, '#fde047', 0.3 * glowMult);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(lx - 7, 309, 14, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(lx - 6, 310, 12, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(lx - 4, 312, 8, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx - 2, 314, 4, 5);
    }

    // 4. Twin wrought-iron & golden globe platform edge lanterns (left x=326, right x=928)
    for (const postX of [326, 928]) {
      // Base pedestal & lamp post
      ctx.fillStyle = '#18181b';
      ctx.fillRect(postX - 5, 490, 10, 6);
      ctx.fillRect(postX - 2, 434, 4, 56);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(postX - 1, 436, 1, 52);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(postX - 4, 432, 8, 3);
      // Warm golden lantern globe
      drawLayeredHalo(ctx, postX, 424, 24, 24, '#fde047', 0.32 * glowMult);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(postX - 6, 417, 12, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(postX - 5, 418, 10, 12);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(postX - 3, 420, 6, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(postX - 1, 422, 2, 4);
      // Finial cap
      ctx.fillStyle = '#78350f';
      ctx.fillRect(postX - 7, 415, 14, 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(postX - 3, 412, 6, 3);
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Floating Sakura Onsen blossom lanterns & warm shimmer (unlocked by `'sakura_gazebo'`).
 * Drawn in 640×360 logical world coords inside the clipped hot-spring basin.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawOnsenSakuraLanterns(
  ctx: CanvasRenderingContext2D,
  skyMode: SkyMode,
  timeSec: number
): void {
  const tStep = Math.floor(timeSec * 4) / 4;
  const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.82 : 0.48;
  const lanterns: ReadonlyArray<readonly [number, number, number]> = [
    [154, 232, 0.2],
    [258, 224, 1.9],
    [296, 256, 3.4],
    [176, 263, 4.7],
  ];

  ctx.save();
  try {
    for (let i = 0; i < lanterns.length; i++) {
      const [bx, by, phase] = lanterns[i];
      const driftX = Math.round(Math.sin(tStep * 1.1 + phase) * 3);
      const bobY = Math.round(Math.cos(tStep * 1.8 + phase) * 1);
      const lx = bx + driftX;
      const ly = by + bobY;

      // Warm layered glow aura & stepped water reflection shimmer beneath tray
      drawLayeredHalo(ctx, lx, ly - 3, 14, 9, '#fde047', 0.28 * glowMult);
      drawLayeredHalo(ctx, lx, ly - 3, 9, 6, '#f9a8d4', 0.2 * glowMult);
      ctx.fillStyle = skyMode === 'night' ? 'rgba(253, 224, 71, 0.45)' : 'rgba(255, 241, 242, 0.42)';
      ctx.fillRect(lx - 4, ly + 2, 8, 1);
      ctx.fillRect(lx - 2 + (Math.floor(tStep * 4 + i) % 2), ly + 4, 4, 1);

      // Cedar wooden floating base tray
      ctx.fillStyle = '#451a03';
      ctx.fillRect(lx - 5, ly - 1, 10, 3);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lx - 4, ly, 8, 1);

      // Sakura-tinted washi paper lantern box + warm candlelight core
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(lx - 3, ly - 6, 6, 5);
      ctx.fillStyle = '#fbcfe8';
      ctx.fillRect(lx - 2, ly - 5, 4, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(lx - 1, ly - 4, 2, 2);
      // Tiny floating sakura blossom petals near lantern
      ctx.fillStyle = '#f9a8d4';
      ctx.fillRect(lx + 6, ly + 1, 2, 1);
      ctx.fillStyle = '#fff1f2';
      ctx.fillRect(lx - 7, ly - 1, 2, 1);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Japanese Sakura Onsen Tea Gazebo (unlocked by `'sakura_gazebo'`).
 * Uses handcrafted HD pixel-art prop `prop_landmark_sakura_gazebo.webp` with
 * live warm lantern breathing halos, shoji twilight radiance & drifting sakura petals.
 */
function drawOnsenSakuraGazebo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  skyMode: SkyMode,
  timeSec: number
): void {
  const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.82 : 0.42;
  const pulse = 0.88 + 0.12 * Math.sin(timeSec * 2.6);

  ctx.save();
  try {
    // Grounded grassy shadow beneath the raised wooden tea deck
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 2, 54, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawn = drawModularSpriteBottom(
      ctx,
      'props',
      'prop_landmark_sakura_gazebo',
      cx,
      baseY,
      114,
      102
    );
    if (!drawn) {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(cx - 42, baseY - 60, 84, 58);
    }

    // Warm breathing glows over the two hanging paper lanterns & inner shoji screen
    drawLayeredHalo(ctx, cx - 44, baseY - 47, 15, 13, '#fde047', 0.34 * glowMult * pulse);
    drawLayeredHalo(ctx, cx + 44, baseY - 47, 15, 13, '#f9a8d4', 0.34 * glowMult * pulse);
    if (skyMode !== 'day') {
      drawLayeredHalo(ctx, cx, baseY - 34, 34, 18, '#fef08a', 0.16 * glowMult * pulse);
    }

    // Gentle drifting sakura petals floating down from the right roof cherry branch
    for (let i = 0; i < 5; i++) {
      const p = (timeSec * 0.28 + i * 0.21) % 1;
      const px = Math.round(cx + 8 + i * 9 - p * 18 + Math.sin(timeSec * 2.4 + i * 1.7) * 4);
      const py = Math.round(baseY - 82 + p * 74);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 207, 232, 0.88)' : 'rgba(244, 114, 182, 0.82)';
      ctx.fillRect(px, py, 2, 1);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Courtyard Starlight Fountain (unlocked by `'golden_fountain'`).
 * Uses handcrafted HD pixel-art prop `prop_landmark_golden_fountain.webp` layered with
 * stepped 7-FPS cascading pixel water arcs, bouncing splashes & starlight top halo.
 */
function drawCourtyardGoldenFountain(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  skyMode: SkyMode,
  timeSec: number
): void {
  const tStep = Math.floor(timeSec * 7) / 7;
  const frame = Math.floor(timeSec * 7);
  const glowMult = skyMode === 'night' ? 0.95 : skyMode === 'sunset' ? 0.72 : 0.4;

  ctx.save();
  try {
    // Soft lawn contact shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 1, 29, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm celestial halo behind the golden star finial
    drawLayeredHalo(ctx, cx, baseY - 60, 14, 12, '#fde047', 0.28 * glowMult);

    const drawn = drawModularSpriteBottom(
      ctx,
      'props',
      'prop_landmark_golden_fountain',
      cx,
      baseY,
      60,
      68
    );
    if (!drawn) {
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(cx - 20, baseY - 16, 40, 16);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 6, baseY - 46, 12, 30);
    }

    // Stepped 7-FPS shimmering water glints inside the lower octagonal basin
    const ripShift = frame % 3;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
    ctx.fillRect(cx - 18 + ripShift * 2, baseY - 19, 6, 1);
    ctx.fillRect(cx + 10 - ripShift * 2, baseY - 18, 6, 1);

    // Stepped 7-FPS symmetrical animated pixel water arcs cascading from upper bowl into lower basin
    for (const dir of [-1, 1] as const) {
      for (let step = 0; step < 6; step++) {
        const phase = (tStep * 1.9 + step / 6) % 1;
        const ax = Math.round(cx + dir * (9 + phase * 12));
        const ay = Math.round(baseY - 46 - Math.sin(phase * Math.PI) * 5 + phase * phase * 27);
        ctx.fillStyle = step % 2 === 0 ? '#e0f2fe' : '#38bdf8';
        ctx.fillRect(ax, ay, 2, 2);
        if (phase > 0.78) {
          const spY = baseY - 20 - ((frame + step) % 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx + dir * 20, spY, 2, 1);
          ctx.fillStyle = '#a5f3fc';
          ctx.fillRect(cx + dir * 22, spY + 1, 2, 1);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Warm golden Courtyard Festoon String Lights (unlocked by `'starlight_garland'`).
 * Anchored on handcrafted HD carved oak lantern posts (`prop_landmark_garland_post.webp`)
 * with draped catenary cords and warm pearl-glowing festoon bulbs.
 */
function drawCourtyardStarlightGarland(
  ctx: CanvasRenderingContext2D,
  skyMode: SkyMode,
  timeSec: number,
  garlandMode: 0 | 1 | 2 = 0
): void {
  const isNight = skyMode === 'night';
  const isSunset = skyMode === 'sunset';
  const glowAlpha = isNight ? 0.46 : isSunset ? 0.34 : 0.14;
  const spans: ReadonlyArray<readonly [number, number]> = [
    [52, 198],
    [442, 588],
  ];
  const baseY = 240;
  const topY = baseY - 46;
  const partyColors = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#c084fc'] as const;

  ctx.save();
  try {
    for (let si = 0; si < spans.length; si++) {
      const [x0, x1] = spans[si];

      // Draped catenary festoon wire cord drawn between lantern hooks
      for (let gx = x0 + 4; gx <= x1 - 4; gx += 2) {
        const u = (gx - x0) / Math.max(1, x1 - x0);
        const sag = Math.round(Math.sin(u * Math.PI) * 14);
        ctx.fillStyle = '#2a170b';
        ctx.fillRect(gx, topY + sag, 2, 1);
      }

      // Warm glowing pixel festoon bulbs evenly spaced along the drape
      const bulbCount = 7;
      for (let bi = 0; bi < bulbCount; bi++) {
        const u = (bi + 0.5) / bulbCount;
        const bx = Math.round(x0 + u * (x1 - x0));
        const by = topY + Math.round(Math.sin(u * Math.PI) * 14) + 2;
        const pulse =
          garlandMode === 1
            ? 0.52 + 0.48 * Math.sin(timeSec * 3.6 + bi * 0.9 + si * 2.1)
            : garlandMode === 2
              ? 0.72 + 0.28 * Math.sin(timeSec * 5.2 + bi * 1.4 + si * 1.8)
              : 0.88 + 0.12 * Math.sin(timeSec * 2.8 + bi * 1.1 + si * 2.3);
        const haloColor =
          garlandMode === 2
            ? partyColors[(bi + si * 2 + Math.floor(timeSec * 2)) % partyColors.length]
            : garlandMode === 1
              ? bi % 2 === 0
                ? '#7dd3fc'
                : '#fde047'
              : bi % 2 === 0
                ? '#fde047'
                : '#fbbf24';

        drawLayeredHalo(
          ctx,
          bx,
          by + 1,
          isNight ? 13 : isSunset ? 11 : 7,
          isNight ? 13 : isSunset ? 11 : 7,
          haloColor,
          glowAlpha * pulse
        );

        // Tiny brass socket + warm pearl bulb
        ctx.fillStyle = '#451a03';
        ctx.fillRect(bx - 1, by - 2, 2, 2);
        ctx.fillStyle =
          garlandMode === 2
            ? haloColor
            : isNight || isSunset
              ? '#f59e0b'
              : '#eab308';
        ctx.fillRect(bx - 2, by, 4, 3);
        ctx.fillStyle =
          garlandMode === 1 && bi % 2 === 0
            ? '#e0f2fe'
            : isNight || isSunset
              ? '#fef08a'
              : '#fef9c3';
        ctx.fillRect(bx - 1, by, 2, 2);
        if (isNight || isSunset || garlandMode === 2) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx, by, 1, 1);
        }
      }

      // Carved HD wooden garden lantern posts at both ends
      for (const px of [x0, x1]) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
        ctx.beginPath();
        ctx.ellipse(px, baseY - 1, 8, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();

        const postDrawn = drawModularSpriteBottom(
          ctx,
          'props',
          'prop_landmark_garland_post',
          px,
          baseY,
          16,
          56
        );
        if (!postDrawn) {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(px - 1, topY, 3, baseY - topY);
        }
        const lPulse = 0.9 + 0.1 * Math.sin(timeSec * 2.4 + px * 0.05);
        drawLayeredHalo(
          ctx,
          px,
          baseY - 46,
          isNight ? 16 : isSunset ? 13 : 8,
          isNight ? 16 : isSunset ? 13 : 8,
          '#fde047',
          (isNight ? 0.42 : isSunset ? 0.3 : 0.14) * lPulse
        );
      }
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Furry Glory Golden Fox Statue Monument (unlocked by `'furry_golden_monument'`).
 * Uses handcrafted HD pixel-art prop `prop_landmark_golden_monument.webp` layered with
 * warm golden scepter aura & twinkling pixel cross-sparkles.
 */
function drawCourtyardGoldenMonument(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  skyMode: SkyMode,
  timeSec: number
): void {
  const tStep = Math.floor(timeSec * 6) / 6;
  const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.78 : 0.5;

  ctx.save();
  try {
    // Ground contact shadow beneath the flower-bordered marble plinth
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 1, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm ambient golden radiance behind the star-scepter & statue
    drawLayeredHalo(ctx, cx, baseY - 52, 22, 20, '#fde047', 0.24 * glowMult);
    drawLayeredHalo(ctx, cx + 10, baseY - 68, 13, 13, '#fef9c3', 0.32 * glowMult);

    const drawn = drawModularSpriteBottom(
      ctx,
      'props',
      'prop_landmark_golden_monument',
      cx,
      baseY,
      40,
      78
    );
    if (!drawn) {
      ctx.fillStyle = '#e7dfd3';
      ctx.fillRect(cx - 10, baseY - 24, 20, 24);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(cx - 7, baseY - 56, 14, 32);
    }

    // Twinkling stepped pixel cross-sparkles orbiting the golden fox statue
    const sparks: ReadonlyArray<readonly [number, number, number]> = [
      [-16, -64, 0.0],
      [16, -70, 1.5],
      [-14, -38, 3.1],
      [15, -44, 4.6],
    ];
    for (let i = 0; i < sparks.length; i++) {
      const [ox, oy, ph] = sparks[i];
      const tw = Math.sin(tStep * 4.5 + ph);
      if (tw > 0.15) {
        const sx = cx + ox;
        const sy0 = baseY + oy;
        ctx.fillStyle = tw > 0.65 ? '#ffffff' : '#fef08a';
        ctx.fillRect(sx, sy0, 1, 1);
        if (tw > 0.55) {
          ctx.fillRect(sx - 1, sy0, 3, 1);
          ctx.fillRect(sx, sy0 - 1, 1, 3);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}

interface SeasonTreeParticle {
  kind: 'leaf' | 'apple' | 'maple' | 'snow';
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  color: string;
  accent: string;
  phase: number;
  size: number;
  bounced?: boolean;
}

const YARD_DAILY_CHARM_STORAGE_KEY = 'dongdong_daily_easter_yard_charm_v1';

function getTodayDateKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function claimDailyYardCharm(): { claimed: boolean; prevValue: string | null } {
  if (typeof window === 'undefined') return { claimed: false, prevValue: null };
  try {
    const today = getTodayDateKey();
    const prevValue = window.localStorage.getItem(YARD_DAILY_CHARM_STORAGE_KEY);
    if (
      typeof prevValue === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(prevValue) &&
      prevValue >= today
    ) {
      return { claimed: false, prevValue };
    }
    window.localStorage.setItem(YARD_DAILY_CHARM_STORAGE_KEY, today);
    return { claimed: true, prevValue };
  } catch {
    return { claimed: false, prevValue: null };
  }
}

function restoreDailyYardCharm(prevValue: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (prevValue === null) {
      window.localStorage.removeItem(YARD_DAILY_CHARM_STORAGE_KEY);
    } else {
      window.localStorage.setItem(YARD_DAILY_CHARM_STORAGE_KEY, prevValue);
    }
  } catch {
    // ignore storage errors
  }
}

const YARD_TREE_SEASON_META: Record<
  TownSeason,
  {
    tagText: string;
    fill: string;
    stroke: string;
    textColor: string;
    actionLabel: string;
    benchLabel: string;
    benchTagText: string;
    benchSecondary: string;
    toastText: string;
    blessingPill: string;
    blessingToast: string;
    pillColor: string;
  }
> = {
  spring: {
    tagText:'摇树赏花',
    fill: '#fce7f3',
    stroke: '#9d174d',
    textColor: '#831843',
    actionLabel:'轻摇樱花树干',
    benchLabel:'在樱花树下长椅小憩',
    benchTagText:'樱花长椅',
    benchSecondary:'摇树赏花',
    toastText:'花瓣纷纷扬扬飘落满院～',
    blessingPill:'★ 落樱赠福 +8 蜜罐币',
    blessingToast:'春风摇落一片幸运樱瓣，枝头飘下今日庭院小花签祝福！',
    pillColor: '#fbcfe8',
  },
  summer: {
    tagText:'摇树摘夏果',
    fill: '#dcfce7',
    stroke: '#166534',
    textColor: '#14532d',
    actionLabel:'轻摇夏果绿荫树',
    benchLabel:'在绿荫果树下小憩',
    benchTagText:'树荫长椅',
    benchSecondary:'摇树摘夏果',
    toastText:'脆甜红苹果与翠绿树叶簌簌落下！',
    blessingPill:'★ 夏果赠福 +8 蜜罐币',
    blessingToast:'绿荫清风轻拂，树冠掉下一颗闪着露珠的脆甜幸运夏果！',
    pillColor: '#bbf7d0',
  },
  autumn: {
    tagText:'摇树赏红枫',
    fill: '#ffedd5',
    stroke: '#9a3412',
    textColor: '#7c2d12',
    actionLabel:'轻摇金秋红枫树',
    benchLabel:'在红枫树下长椅小憩',
    benchTagText:'红枫长椅',
    benchSecondary:'摇树赏红枫',
    toastText:'红枫与金叶打着旋儿铺满小院～',
    blessingPill:'★ 红枫赠福 +8 蜜罐币',
    blessingToast:'金秋枫叶打着旋儿落在掌心，夹着一枚暖心秋日书签！',
    pillColor: '#fed7aa',
  },
  winter: {
    tagText:'轻摇雪枝',
    fill: '#e0f2fe',
    stroke: '#0369a1',
    textColor: '#0c4a6e',
    actionLabel:'轻摇冬日雾凇雪枝',
    benchLabel:'在雪枝树下长椅小憩',
    benchTagText:'雪树长椅',
    benchSecondary:'轻摇雪枝',
    toastText:'晶莹雪花与冰晶簌簌漫天飞舞～',
    blessingPill:'★ 瑞雪赠福 +8 蜜罐币',
    blessingToast:'雾凇雪枝扑簌轻响，抖落一枚晶莹暖冬幸运铃！',
    pillColor: '#bae6fd',
  },
};

function getCelestialHitbox(
  zone: OutdoorZone,
  skyMode: SkyMode
): { x: number; y: number; width: number; height: number } {
  if (zone === 'hotspring') {
    if (skyMode === 'night') return { x: 521, y: 10, width: 52, height: 48 };
    if (skyMode === 'sunset') return { x: 516, y: 84, width: 52, height: 48 };
    return { x: 516, y: 12, width: 52, height: 48 };
  }
  if (zone === 'market') {
    return { x: 550, y: 6, width: 52, height: 46 };
  }
  if (skyMode === 'night') return { x: 500, y: 16, width: 54, height: 50 };
  if (skyMode === 'sunset') return { x: 492, y: 104, width: 52, height: 52 };
  return { x: 492, y: 16, width: 52, height: 50 };
}

function resolveOutdoorDoorstepSpawn(
  zone: OutdoorZone,
  fromZone?: WorldZone
): { x: number; y: number; petX: number; petY: number } | null {
  if (!fromZone) return null;
  if (zone === 'yard' && fromZone === 'living') {
    return { x: 320, y: 266, petX: 296, petY: 272 };
  }
  if (zone === 'farm' && fromZone === 'barn') {
    return { x: 112, y: 262, petX: 86, petY: 268 };
  }
  if (zone === 'farm' && fromZone === 'windmill') {
    return { x: 510, y: 262, petX: 484, petY: 268 };
  }
  if (zone === 'farm' && fromZone === 'honey_mill') {
    return { x: 484, y: 316, petX: 460, petY: 320 };
  }
  if (zone === 'market' && fromZone === 'ramen_interior') {
    return { x: 106, y: 258, petX: 132, petY: 262 };
  }
  if (zone === 'market' && fromZone === 'tavern_interior') {
    return { x: 314, y: 258, petX: 288, petY: 262 };
  }
  if (zone === 'market' && fromZone === 'magic_shop_interior') {
    return { x: 500, y: 258, petX: 474, petY: 262 };
  }
  if (zone === 'market' && fromZone === 'midnight_cinema') {
    return { x: 454, y: 316, petX: 430, petY: 320 };
  }
  if (zone === 'market' && fromZone === 'zoo_plaza') {
    return { x: 566, y: 288, petX: 540, petY: 292 };
  }
  return null;
}

export function PixelOutdoorWorld({
  zone,
  spawnFromZone,
  siteTitle,
  stats,
  skyMode,
  character,
  pet,
  onCycleSky,
  onChangeZone,
  onOpenStudio,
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
  onOpenDailyQuests,
  onOpenCSQuiz,
  onOpenPomodoro,
  onOpenMuralStudio: _onOpenMuralStudio,
  onOpenDailyNews,
  equippedTitleLabel,
  onTakePhoto,
  dailyFortuneReady = false,
  unclaimedAchievements = 0,
  menuBadgeDismissed = false,
  onDismissMenuBadge,
}: PixelOutdoorWorldProps) {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();
  const onChangeZoneRef = useRef(onChangeZone);
  onChangeZoneRef.current = onChangeZone;
  const spawnFromZoneRef = useRef<WorldZone | undefined>(spawnFromZone);
  spawnFromZoneRef.current = spawnFromZone;

  const [entering, setEntering] = useState(false);
  const enteringRef = useRef(false);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [hovered, setHovered] = useState<string | null>(null);
  const hoveredTargetRef = useRef<string | null>(null);
  hoveredTargetRef.current = hovered;
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const nearbyIdRef = useRef<string | null>(null);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [dialogueTyping, setDialogueTyping] = useState(false);
  const dialogueTypingRef = useRef(false);
  dialogueTypingRef.current = dialogueTyping;
  const [dialogueReveal, setDialogueReveal] = useState(0);
  const [activeCameo, setActiveCameo] = useState<TriggerCameoResult | null>(null);
  const [lockHintToast, setLockHintToast] = useState<string | null>(null);
  const lockHintTimerRef = useRef<number | null>(null);
  const showLockHintToast = (msg: string) => {
    setLockHintToast(msg);
    if (lockHintTimerRef.current !== null) {
      window.clearTimeout(lockHintTimerRef.current);
    }
    lockHintTimerRef.current = window.setTimeout(() => {
      setLockHintToast(null);
      lockHintTimerRef.current = null;
    }, 3600);
  };

  const [farmState, setFarmState] = useState<FarmSaveState>(() => loadFarmSave());
  const crops = farmState.plots.map((p) => p.stage);
  const [fishingModalOpen, setFishingModalOpen] = useState(false);
  const [soaking, setSoaking] = useState(false);
  const wasInOnsenWaterRef = useRef(false);
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const trainProgressRef = useRef<number | null>(null);
  const [trainPhase, setTrainPhase] = useState<'absent' | 'arriving' | 'docked' | 'departing'>('absent');
  const trainPhaseRef = useRef<'absent' | 'arriving' | 'docked' | 'departing'>('absent');
  trainPhaseRef.current = trainPhase;
  const [stationBoardOpen, setStationBoardOpen] = useState(false);
  const [trainSkin, setTrainSkin] = useState<TrainSkinId>(() => getEquippedTrainSkin());
  const [k404LoungeOpen, setK404LoungeOpen] = useState(false);
  const [entranceConfirm, setEntranceConfirm] = useState<null | 'honey_mill' | 'midnight_cinema'>(null);
  const [zooCleared, setZooCleared] = useState<boolean>(() => isMidnightZooCleared());
  const [cinemaCleared, setCinemaCleared] = useState<boolean>(() => isMidnightCinemaCleared());
  const cinemaClearedRef = useRef<boolean>(cinemaCleared);
  cinemaClearedRef.current = cinemaCleared;
  const [honeyMillCleared, setHoneyMillCleared] = useState<boolean>(() => isHoneyMillCleared());
  const honeyMillClearedRef = useRef<boolean>(honeyMillCleared);
  honeyMillClearedRef.current = honeyMillCleared;
  const [railwayPurified, setRailwayPurified] = useState<boolean>(() => isRailwayUnlocked());
  const [builtProjects, setBuiltProjects] = useState<ProsperityProjectId[]>(
    () => loadGameplayLoopState().builtProjects
  );
  const [activeBlessing, setActiveBlessing] = useState<DailyFortuneBlessingDef | null>(
    () => getActiveDailyFortuneBlessing()
  );
  const [garlandMode, setGarlandMode] = useState<0 | 1 | 2>(0);
  const garlandModeRef = useRef<0 | 1 | 2>(0);
  garlandModeRef.current = garlandMode;
  const friendCongratCountRef = useRef<Record<string, number>>({});
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [showAllTags, setShowAllTags] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('furry_town_outdoor_show_tags_v1') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.sessionStorage.setItem('furry_town_outdoor_show_tags_v1', showAllTags ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [showAllTags]);
  const toggleShowAllTags = () => {
    setShowAllTags((v) => !v);
  };
  const [externalDialogOpen, setExternalDialogOpen] = useState<boolean>(false);
  const [storyCutsceneActive, setStoryCutsceneActive] = useState<boolean>(
    () => getActiveStoryCutscene().active
  );
  const [controlHintDismissed, setControlHintDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('dongdong_courtyard_hint_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const hintWalkedRef = useRef(false);
  const hintInteractedRef = useRef(false);
  const dismissControlHint = () => {
    setControlHintDismissed(true);
    try {
      window.localStorage.setItem('dongdong_courtyard_hint_dismissed_v1', '1');
    } catch {
      // Ignore storage errors
    }
  };
  const dismissControlHintRef = useRef(dismissControlHint);
  dismissControlHintRef.current = dismissControlHint;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollMenuDown, setCanScrollMenuDown] = useState(false);
  useEffect(() => {
    if (!mobileMenuOpen) {
      setCanScrollMenuDown(false);
      return;
    }
    const updateScrollCue = () => {
      const el = menuScrollRef.current;
      if (!el) {
        setCanScrollMenuDown(false);
        return;
      }
      const hasMoreBelow = el.scrollHeight - el.clientHeight - el.scrollTop > 8;
      setCanScrollMenuDown((prev) => (prev === hasMoreBelow ? prev : hasMoreBelow));
    };
    updateScrollCue();
    const rafId = window.requestAnimationFrame(updateScrollCue);
    const el = menuScrollRef.current;
    el?.addEventListener('scroll', updateScrollCue, { passive: true });
    window.addEventListener('resize', updateScrollCue, { passive: true });
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollCue);
      ro.observe(el);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      el?.removeEventListener('scroll', updateScrollCue);
      window.removeEventListener('resize', updateScrollCue);
      ro?.disconnect();
    };
  }, [mobileMenuOpen, unclaimedAchievements, dailyFortuneReady, menuBadgeDismissed]);
  const [activeAction, setActiveAction] = useState<WorldPlayerActionState | null>(null);
  const [yardCharmToast, setYardCharmToast] = useState<{ text: string; coins: number } | null>(null);
  const yardCharmTimerRef = useRef<number | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const needsZoneCameraSnapRef = useRef(true);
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
    visMax: 640,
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
    max: 640,
    clipped: false,
  });
  const stageSvgRef = useRef<SVGSVGElement | null>(null);
  const stageSvgRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  const measureScrollMetrics = (scrollEl?: HTMLDivElement | null) => {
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
  };
  const syncVisWorldXFromCache = (forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== 640) {
        m.visMin = 0;
        m.visMax = 640;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== 640
            ? { min: 0, max: 640, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * 640) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * 640) * 2) / 2;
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
              syncOutdoorViewportRef.current(true);
            }
          }, delayMs);
        };
        scheduleSettle(140);
      }
    }
  };
  const panOutdoorBy = (dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsZoneCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };
  const refreshStageSvgRect = (svgEl?: SVGSVGElement | null) => {
    const target = svgEl ?? stageSvgRef.current;
    if (!target) return stageSvgRectRef.current;
    const r = target.getBoundingClientRect();
    const next = { left: r.left, top: r.top, width: r.width, height: r.height };
    stageSvgRectRef.current = next;
    return next;
  };
  const centerCameraOnPlayer = () => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = measureScrollMetrics(el);
    if (m.scrollW > m.clientW + 2) {
      const targetLeft = Math.round(
        (avatarRef.current.x / 640) * m.scrollW - m.clientW / 2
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
    syncVisWorldXFromCache(true);
  };
  const syncOutdoorViewportRef = useRef((forceCommit = false) => {
    syncVisWorldXFromCache(forceCommit);
  });
  syncOutdoorViewportRef.current = (forceCommit = false) => {
    syncVisWorldXFromCache(forceCommit);
  };
  const measureOutdoorScrollRef = useRef(measureScrollMetrics);
  measureOutdoorScrollRef.current = measureScrollMetrics;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;
  const interactionVfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const activeActionRef = useRef<WorldPlayerActionState | null>(null);
  const pendingActionRef = useRef<{ trigger: () => void } | null>(null);
  const secondaryActionHandlerRef = useRef<(() => void) | null>(null);
  const clearActiveActionRef = useRef<(restoreSafePos?: boolean) => void>(() => {});
  const pendingTimeoutsRef = useRef<Set<number>>(new Set());

  const scheduleOutdoorTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      pendingTimeoutsRef.current.delete(id);
      fn();
    }, ms);
    pendingTimeoutsRef.current.add(id);
    return id;
  };

  const clearPendingOutdoorTimers = () => {
    if (yardCharmTimerRef.current !== null) {
      window.clearTimeout(yardCharmTimerRef.current);
      yardCharmTimerRef.current = null;
    }
    if (lockHintTimerRef.current !== null) {
      window.clearTimeout(lockHintTimerRef.current);
      lockHintTimerRef.current = null;
    }
    pendingTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    pendingTimeoutsRef.current.clear();
  };

  useEffect(() => {
    return () => {
      clearPendingOutdoorTimers();
      disposeFireworkAudio();
      disposeNewOutdoorSceneCaches();
      disposeFoliageCache();
      disposeSteppedWaterCache();
      clearPondRimCache();
      clearFarmSpriteBlendCache();
      clearCompositedBackdropCache();
      disposePixelcoreLightingResources();
    };
  }, []);

  // Cache stage <svg> bounding rect + scroll metrics via ResizeObserver + window resize + passive stage scroll (zero 60Hz DOM layout thrashing)
  useEffect(() => {
    const svgEl = stageSvgRef.current;
    const scrollEl = stageScrollRef.current;
    const syncRect = () => {
      const m = measureOutdoorScrollRef.current(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsZoneCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayerRef.current();
        needsZoneCameraSnapRef.current = false;
        return;
      }
      refreshStageSvgRect(svgEl);
      syncOutdoorViewportRef.current(true);
    };
    const syncScrollOnly = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      const prevScrollL = m.scrollL;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureOutdoorScrollRef.current(scrollEl);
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
      syncOutdoorViewportRef.current(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureOutdoorScrollRef.current(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsZoneCameraSnapRef.current = false;
      }
    };
    syncRect();
    let ro: ResizeObserver | null = null;
    if ((svgEl || scrollEl) && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncRect);
      if (svgEl) ro.observe(svgEl);
      if (scrollEl) {
        ro.observe(scrollEl);
        if (scrollEl.firstElementChild) {
          ro.observe(scrollEl.firstElementChild);
        }
      }
    }
    window.addEventListener('resize', syncRect, { passive: true });
    scrollEl?.addEventListener('scroll', syncScrollOnly, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncRect);
      scrollEl?.removeEventListener('scroll', syncScrollOnly);
      scrollEl?.removeEventListener('pointerdown', cancelPendingSnap);
      scrollEl?.removeEventListener('touchstart', cancelPendingSnap);
      if (lastScrollMetricsRef.current.visSettleTimer !== null) {
        window.clearTimeout(lastScrollMetricsRef.current.visSettleTimer);
        lastScrollMetricsRef.current.visSettleTimer = null;
      }
    };
  }, []);

  // Keep top-left wallet badge & purification flags synced in real time across every modal, game & zone transition!
  useEffect(() => {
    setHoneyCoins(getTownHoneyCoins());
    setZooCleared(isMidnightZooCleared());
    const nextCinema = isMidnightCinemaCleared();
    cinemaClearedRef.current = nextCinema;
    setCinemaCleared(nextCinema);
    const nextHoneyMill = isHoneyMillCleared();
    honeyMillClearedRef.current = nextHoneyMill;
    setHoneyMillCleared(nextHoneyMill);
    setRailwayPurified(isRailwayUnlocked());
    setBuiltProjects(loadGameplayLoopState().builtProjects);
    setActiveBlessing(getActiveDailyFortuneBlessing());
  }, [unclaimedAchievements, dailyFortuneReady, zone, spawnFromZone]);

  useEffect(() => {
    const syncCoins = () => setHoneyCoins(getTownHoneyCoins());
    const syncSeason = () => setSeason(loadTownSeason());
    const syncPurification = () => {
      setZooCleared(isMidnightZooCleared());
      const nextCinema = isMidnightCinemaCleared();
      cinemaClearedRef.current = nextCinema;
      setCinemaCleared(nextCinema);
      const nextHoneyMill = isHoneyMillCleared();
      honeyMillClearedRef.current = nextHoneyMill;
      setHoneyMillCleared(nextHoneyMill);
      setRailwayPurified(isRailwayUnlocked());
    };
    const syncGameplayLoop = () => {
      setBuiltProjects(loadGameplayLoopState().builtProjects);
      setActiveBlessing(getActiveDailyFortuneBlessing());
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
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncCoins();
      }
      if (
        key === null ||
        key === 'dongdong_town_season_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncSeason();
      }
      if (
        key === null ||
        key === 'dongdong_midnight_zoo_v1' ||
        key === 'dongdong_midnight_cinema_v1' ||
        key === 'dongdong_honey_mill_v1' ||
        key === 'dongdong_anomaly_train_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncPurification();
      }
      if (
        key === null ||
        key === 'furry_town_gameplay_loop_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncGameplayLoop();
      }
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener('dongdong:midnight-cinema-changed', syncPurification);
    window.addEventListener('dongdong:honey-mill-changed', syncPurification);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncGameplayLoop);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncPurification);
    window.addEventListener('focus', syncGameplayLoop);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener('dongdong:midnight-cinema-changed', syncPurification);
      window.removeEventListener('dongdong:honey-mill-changed', syncPurification);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncGameplayLoop);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncPurification);
      window.removeEventListener('focus', syncGameplayLoop);
    };
  }, []);

  const entranceConfirmReturnFocusRef = useRef<HTMLElement | null>(null);
  const entranceConfirmDefaultBtnRef = useRef<HTMLButtonElement | null>(null);
  const isEntranceConfirmOpen = Boolean(entranceConfirm);
  useEffect(() => {
    if (!isEntranceConfirmOpen || typeof document === 'undefined') return;
    entranceConfirmReturnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      entranceConfirmDefaultBtnRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      const returnEl = entranceConfirmReturnFocusRef.current;
      entranceConfirmReturnFocusRef.current = null;
      if (returnEl && returnEl.isConnected) {
        returnEl.focus({ preventScroll: true });
      }
    };
  }, [isEntranceConfirmOpen]);

  // Track external story/modal dialogs cleanly (excluding outdoor inline dialogs) so hint bar & 小镇菜单 never overlap them
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncExternalDialog = () => {
      const hasDialog = hasCachedVisibleDialog({
        excludeAttr: 'data-outdoor-inline-dialog',
      });
      setExternalDialogOpen((prev) => (prev === hasDialog ? prev : hasDialog));
    };
    syncExternalDialog();
    return subscribeVisibleDialogs(syncExternalDialog);
  }, []);

  // Auto-dismiss 小镇菜单 whenever an external modal (e.g. TreasureHuntModal, CommandPaletteModal) opens
  useEffect(() => {
    if (externalDialogOpen) {
      setMobileMenuOpen(false);
    }
  }, [externalDialogOpen]);

  // Auto-close emote picker whenever blocking overlays, soaking, fishing, dialogue, or cutscenes activate
  useEffect(() => {
    if (
      emotePickerOpen &&
      (externalDialogOpen ||
        mobileMenuOpen ||
        soaking ||
        fishingModalOpen ||
        Boolean(dialogue) ||
        storyCutsceneActive)
    ) {
      setEmotePickerOpen(false);
    }
  }, [
    emotePickerOpen,
    externalDialogOpen,
    mobileMenuOpen,
    soaking,
    fishingModalOpen,
    dialogue,
    storyCutsceneActive,
  ]);

  // Outside-click dismiss for emote picker popover so it never soft-locks movement or scene clicks
  useEffect(() => {
    if (!emotePickerOpen) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (
        target?.closest?.(
          '[data-outdoor-inline-dialog="emote-picker"], [data-outdoor-emote-toggle="true"]'
        )
      ) {
        return;
      }
      setEmotePickerOpen(false);
    };
    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
    };
  }, [emotePickerOpen]);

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

  // Live animation refs in 640x360 world coordinates
  const avatarRef = useRef({ x: 272, y: 300, facing: 'right' as 'left' | 'right', moving: false });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const petRef = useRef({
    x: 248,
    y: 300,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'happy',
  });
  const petFollowMemRef = useRef(createCompanionFollowMemory(-1));
  const pendingEdgeSpawnRef = useRef<{
    targetZone: OutdoorZone;
    x: number;
    y: number;
    petX: number;
    petY: number;
    facing: 'left' | 'right';
  } | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const gamepadDirsRef = useRef({ left: false, right: false, up: false, down: false, sprint: false });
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
    if (gp.sprint) {
      gp.sprint = false;
      keysRef.current.delete('gp_sprint');
    }
  };
  const zoneCooldownRef = useRef<number>(0);
  const npcsRef = useRef<TownNpcRuntime[]>(
    createZoneNpcs(zone, skyMode, {
      hideDongdong: character.species === 'dongdong',
      hideMingsu: character.species === 'mingsu',
      playerSpecies: character.species,
      builtProjects,
      collisionMap: getOutdoorZoneCollision(zone, builtProjects),
    })
  );
  const hoveredNpcIdRef = useRef<string | null>(null);
  const hoverCanvasPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const quickInteractRef = useRef<() => void>(() => {});
  const farmPopupsRef = useRef<
    Array<{
      id: number;
      plotIndex: number;
      text: string;
      bg: string;
      border: string;
      fg: string;
      createdAt: number;
    }>
  >([]);
  const farmPopupSeqRef = useRef<number>(1);
  const treeShakeParticlesRef = useRef<SeasonTreeParticle[]>([]);

  const pushFarmEvents = (events: AutoFarmEvent[]) => {
    const now = performance.now();
    for (const ev of events) {
      const id = farmPopupSeqRef.current++;
      if (ev.type === 'harvested') {
        const netLabel = ev.netCoins >= 0 ?`+${ev.netCoins} 蜜罐币`:`${ev.netCoins} 蜜罐币`;
        farmPopupsRef.current.push({
          id,
          plotIndex: ev.plotIndex,
          text: `★ ${ev.crop.name} 售出 ${netLabel}`,
          bg: '#fef9c3',
          border: '#a16207',
          fg: '#713f12',
          createdAt: now,
        });
      } else {
        farmPopupsRef.current.push({
          id,
          plotIndex: ev.plotIndex,
          text:'自动浇水',
          bg: '#e0f2fe',
          border: '#0369a1',
          fg: '#0c4a6e',
          createdAt: now,
        });
      }
    }
    if (farmPopupsRef.current.length > 14) {
      farmPopupsRef.current = farmPopupsRef.current.slice(-14);
    }
  };

  // Sync latest React props/state into a ref for smooth 60fps canvas loop
  const stateRef = useRef({
    zone,
    siteTitle,
    skyMode,
    hovered,
    crops,
    autoManaged: farmState.autoManaged,
    fishing: fishingModalOpen,
    soaking,
    trainDocked: trainPhase === 'docked',
    character,
    pet,
    bgmMuted: bgmStatus.muted,
    season,
    hasDialogue: Boolean(dialogue),
    hasActiveCameo: Boolean(activeCameo),
    hasAquarium: Boolean(onOpenAquarium),
    emotePickerOpen,
    mobileMenuOpen,
    stationBoardOpen,
    k404LoungeOpen,
    entranceConfirmOpen: Boolean(entranceConfirm),
    zooCleared,
    railwayPurified,
    builtProjects,
  });
  stateRef.current = {
    zone,
    siteTitle,
    skyMode,
    hovered,
    crops,
    autoManaged: farmState.autoManaged,
    fishing: fishingModalOpen,
    soaking,
    trainDocked: trainPhase === 'docked',
    character,
    pet,
    bgmMuted: bgmStatus.muted,
    season,
    hasDialogue: Boolean(dialogue),
    hasActiveCameo: Boolean(activeCameo),
    hasAquarium: Boolean(onOpenAquarium),
    emotePickerOpen,
    mobileMenuOpen,
    stationBoardOpen,
    k404LoungeOpen,
    entranceConfirmOpen: Boolean(entranceConfirm),
    zooCleared,
    railwayPurified,
    builtProjects,
  };

  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearPendingOutdoorTimers();
      setFarmState(loadFarmSave());
      setHoneyCoins(getTownHoneyCoins());
      setSeason(loadTownSeason());
      setTrainSkin(getEquippedTrainSkin());
      setZooCleared(isMidnightZooCleared());
      const nextCinema = isMidnightCinemaCleared();
      cinemaClearedRef.current = nextCinema;
      setCinemaCleared(nextCinema);
      const nextHoneyMill = isHoneyMillCleared();
      honeyMillClearedRef.current = nextHoneyMill;
      setHoneyMillCleared(nextHoneyMill);
      setRailwayPurified(isRailwayUnlocked());
      const nextBuiltProjects = loadGameplayLoopState().builtProjects;
      setBuiltProjects(nextBuiltProjects);
      setActiveBlessing(getActiveDailyFortuneBlessing());
      try {
        setControlHintDismissed(
          window.localStorage.getItem('dongdong_courtyard_hint_dismissed_v1') === '1'
        );
      } catch {
        setControlHintDismissed(false);
      }
      const s = stateRef.current;
      npcsRef.current = clampZoneNpcsInBounds(
        createZoneNpcs(s.zone, s.skyMode, {
          hideDongdong: s.character.species === 'dongdong',
          hideMingsu: s.character.species === 'mingsu',
          playerSpecies: s.character.species,
          builtProjects: nextBuiltProjects,
          collisionMap: getOutdoorZoneCollision(s.zone, nextBuiltProjects),
        }),
        s.zone,
        s.skyMode
      );
      hoveredNpcIdRef.current = null;
      setDialogue(null);
      setActiveCameo(null);
      setStationBoardOpen(false);
      setFishingModalOpen(false);
      setK404LoungeOpen(false);
      setEntranceConfirm(null);
      setEmotePickerOpen(false);
      setMobileMenuOpen(false);
      clearPendingOutdoorTimers();
      setYardCharmToast(null);
      setLockHintToast(null);
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingActionRef.current = null;
      clearActiveActionRef.current(true);
      setSoaking(false);
      enteringRef.current = false;
      setEntering(false);
      wasInOnsenWaterRef.current = false;
      trainPhaseRef.current = 'absent';
      trainProgressRef.current = null;
      setTrainPhase('absent');
      pendingEdgeSpawnRef.current = null;
      activeEmoteRef.current = null;
      interactionVfxRef.current.clear();
      farmPopupsRef.current = [];
      friendCongratCountRef.current = {};
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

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
    // Trigger the character's REAL physical true 8-frame action right where they stand (skip while soaking/fishing)
    if (!stateRef.current.soaking && !stateRef.current.fishing) {
      const av = avatarRef.current;
      pathQueueRef.current = [];
      const nextAct = buildEmotePhysicalAction(id, av.x, av.y, av.facing, now);
      startPhysicalAction(nextAct);
      if (id === 'sparkle') {
        interactionVfxRef.current.spawnSparkBurst(av.x, av.y - 24, '#fde047', 12);
      } else if (id === 'heart') {
        interactionVfxRef.current.spawnHeartBurst(av.x, av.y - 20, 6);
      }
    }
    petHeartUntilRef.current = now + 2000;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  const clearActiveAction = (restoreSafePos = true) => {
    pendingActionRef.current = null;
    const prev = activeActionRef.current;
    if (prev?.kind === 'soak_bath') {
      setSoaking(false);
      if (restoreSafePos) {
        avatarRef.current.x = 352;
        avatarRef.current.y = 266;
      }
    }
    if (prev) {
      activeActionRef.current = null;
      setActiveAction(null);
      secondaryActionHandlerRef.current = null;
      if (restoreSafePos) {
        const col = getOutdoorZoneCollision(stateRef.current.zone, stateRef.current.builtProjects);
        if (!isPositionWalkable(avatarRef.current.x, avatarRef.current.y, col)) {
          const safe = findNearestWalkable(avatarRef.current.x, avatarRef.current.y, col, 120);
          if (safe) {
            avatarRef.current.x = safe.x;
            avatarRef.current.y = safe.y;
          }
        }
      }
    }
  };
  clearActiveActionRef.current = clearActiveAction;

  const startPhysicalAction = (action: WorldPlayerActionState, onSecondary?: () => void) => {
    pendingActionRef.current = null;
    activeActionRef.current = action;
    setActiveAction(action);
    secondaryActionHandlerRef.current = onSecondary ?? null;
    avatarRef.current.facing = action.facing;
    avatarRef.current.moving = false;
    if (action.kind === 'soak_bath') {
      avatarRef.current.x = 352;
      avatarRef.current.y = 266;
    } else if (
      isPositionWalkable(
        action.x,
        action.y,
        getOutdoorZoneCollision(stateRef.current.zone, stateRef.current.builtProjects)
      )
    ) {
      avatarRef.current.x = action.x;
      avatarRef.current.y = action.y;
    }
  };

  const walkThenTrigger = (
    targetX: number,
    targetY: number,
    onArrive: () => void,
    snapDist = 26
  ) => {
    if (activeActionRef.current) {
      clearActiveAction(true);
    }
    pendingActionRef.current = null;
    const av = avatarRef.current;
    if (Math.hypot(av.x - targetX, av.y - targetY) <= snapDist) {
      pathQueueRef.current = [];
      onArrive();
      return;
    }
    const path = computeWalkPath(
      av.x,
      av.y,
      targetX,
      targetY,
      getOutdoorZoneCollision(zone, stateRef.current.builtProjects),
      8
    );
    if (path.length === 0) {
      onArrive();
      return;
    }
    pathQueueRef.current = path;
    pendingActionRef.current = { trigger: onArrive };
  };

  useEffect(() => {
    if (character.mode === 'imageSprite') return;
    preloadPlayerOutfit(character.species, character.outfitStyle);
    if (zone === 'hotspring') {
      preloadPlayerOutfit(character.species, 'none');
      preloadNb3Pose(`player_${character.species}_none`, 'sit_a');
    }
  }, [zone, character.mode, character.species, character.outfitStyle]);

  const isTitleScreenActive = () => {
    if (typeof document === 'undefined') return false;
    const flag = document.documentElement.dataset.titleScreenOpen;
    return (
      flag === 'true' ||
      (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
    );
  };

  useEffect(() => {
    setSoaking(false);
    wasInOnsenWaterRef.current = false;
    treeShakeParticlesRef.current = [];
    const runAutoFarmTick = () => {
      if (isTitleScreenActive()) {
        return;
      }
      const autoRes = tickAutoFarm(Date.now());
      setFarmState(autoRes.state);
      setHoneyCoins(autoRes.coinsTotal);
      if (zone === 'farm' && autoRes.offlineSettled && autoRes.harvestedCount > 0) {
        soundEngine.playSecretUnlock();
        const signedNetDelta = `${autoRes.netCoinsDelta >= 0 ? '+' : ''}${autoRes.netCoinsDelta}`;
        const signedTotalEarned = `${autoRes.state.autoEarnedCoins >= 0 ? '+' : ''}${autoRes.state.autoEarnedCoins}`;
        const netSummary =
          autoRes.netCoinsDelta >= 0
            ? `共帮你躺赚 ${signedNetDelta} 蜜罐币`
            : `扣除补种成本后净变动 ${signedNetDelta} 蜜罐币`;
        setDialogue({
          speaker: `农场一键托管收益结算！${signedNetDelta} 蜜罐币`,
          emoji:'◆',
          text: `在你离开期间，农夫小助手自动完成了 ${autoRes.wateredCount} 次浇水、${autoRes.harvestedCount} 次收获售卖与自动补种，${netSummary}（托管累计已赚 ${signedTotalEarned} 蜜罐币）！`,
        });
      } else if (zone === 'farm' && autoRes.events.length > 0) {
        pushFarmEvents(autoRes.events);
      }
    };
    runAutoFarmTick();
    const onTitleScreenChanged = () => {
      if (!isTitleScreenActive()) {
        runAutoFarmTick();
      }
    };
    window.addEventListener('furrytown:title-screen-changed', onTitleScreenChanged);
    return () => {
      window.removeEventListener('furrytown:title-screen-changed', onTitleScreenChanged);
    };
  }, [zone]);

  // One-Click Auto-Farm Manager live ticker (runs seamlessly across outdoor zones & spawns plot FX in farm!)
  useEffect(() => {
    if (!farmState.autoManaged) return;
    const runTick = () => {
      if (document.hidden || isTitleScreenActive()) {
        return;
      }
      const res = tickAutoFarm(Date.now());
      if (res.ticked) {
        setFarmState(res.state);
        setHoneyCoins(res.coinsTotal);
        if (zone === 'farm' && res.events.length > 0) {
          pushFarmEvents(res.events);
        }
      }
    };
    const id = window.setInterval(runTick, 1000);
    const onVisibilityChange = () => {
      if (!document.hidden && !isTitleScreenActive()) {
        runTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [zone, farmState.autoManaged, farmState.hasSprinkler]);

  // Standalone natural growth / Auto-Sprinkler background tick when visiting the Pixel Farm without Auto-Manager!
  useEffect(() => {
    if (zone !== 'farm' || farmState.autoManaged) return;
    const runTick = () => {
      if (document.hidden || isTitleScreenActive()) return;
      const res = tickAutoSprinkler(Date.now());
      if (res.ticked) {
        setFarmState(res.state);
      }
    };
    const id = window.setInterval(runTick, 2000);
    const onVisibilityChange = () => {
      if (!document.hidden && !isTitleScreenActive()) {
        runTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [zone, farmState.hasSprinkler, farmState.autoManaged]);

  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    const syncCutscene = () => {
      setStoryCutsceneActive(getActiveStoryCutscene().active);
    };
    syncCutscene();
    window.addEventListener(STORY_CUTSCENE_CHANGED_EVENT, syncCutscene);
    return () => window.removeEventListener(STORY_CUTSCENE_CHANGED_EVENT, syncCutscene);
  }, []);

  const resolveLiftedLoreBaseY = (
    spot: { x: number; y: number },
    npcs: readonly TownNpcRuntime[]
  ): number => {
    let drawBaseY = spot.y;
    for (const n of npcs) {
      if (
        Math.abs(n.x - spot.x) < 50 &&
        n.y >= spot.y - 14 &&
        n.y <= spot.y + 72
      ) {
        drawBaseY = Math.min(drawBaseY, Math.max(28, Math.round(n.y - 74)));
      }
    }
    return drawBaseY;
  };

  const clampZoneNpcsInBounds = (
    npcs: TownNpcRuntime[],
    currentZone: OutdoorZone,
    currentSkyMode: SkyMode = skyMode
  ): TownNpcRuntime[] => {
    if (currentSkyMode !== 'night') {
      for (const npc of npcs) {
        if (npc.id === 'calico_gardener' && /细雨|下雨|听雨|雨/.test(npc.greeting)) {
          npc.greeting =
            '喵呜～微风吹过的时候最适合在花坛边打理花草，不管是晴天还是细雨，花瓣都透亮得很喵～';
        } else if (npc.id === 'otter_painter' && /下雨|雨点|雨雾|雨/.test(npc.greeting)) {
          npc.greeting =
            '微风拂过绒溪水面泛起细碎银光，不管是晴天还是细雨，水彩都能画出最温柔的诗意！';
        }
      }
    }
    if (currentZone === 'yard') {
      const yardStorySpot = getActiveStoryGroundSpotForZone('yard');
      const dongdongAndSharkAbsent =
        Boolean(yardStorySpot?.node.targetNpcIds.includes('dongdong')) &&
        !npcs.some((n) => n.id === 'dongdong' || n.id === 'cuicuisha');
      if (dongdongAndSharkAbsent) {
        for (const npc of npcs) {
          if (npc.id === 'fox_shopkeeper') {
            npc.minX = Math.max(npc.minX, 420);
            npc.homeX = Math.max(npc.homeX, 478);
            if (npc.x < 420) {
              npc.x = 478;
              npc.y = 294;
              npc.targetX = 478;
              npc.targetY = 294;
              npc.facing = 'left';
            }
          }
        }
      }
    } else if (currentZone === 'market') {
      // Keep 叮当 cleanly west of the Lantern Dance Plaza (cx=268) so [E] 灯笼舞步 never overlaps her nameplate
      for (const npc of npcs) {
        if (npc.id === 'raccoon_gacha') {
          npc.minX = Math.max(npc.minX, 118);
          npc.maxX = Math.min(npc.maxX, 224);
          npc.homeX = Math.max(118, Math.min(224, npc.homeX));
          if (npc.x < 118) {
            npc.x = 118;
            npc.facing = 'right';
          } else if (npc.x > 224) {
            npc.x = 224;
            npc.facing = 'left';
          }
          if (npc.targetX < 126) {
            npc.targetX = 148;
          } else if (npc.targetX > 224) {
            npc.targetX = 192;
          }
        }
      }
    } else if (currentZone === 'pond') {
      // Strictly partition 团子 (west bank <= 238) and 凌巽 (east-central bank >= 318) -> >= 80px separation, zero nameplate overlap!
      for (const npc of npcs) {
        if (npc.id === 'otter_painter') {
          npc.minX = 110;
          npc.maxX = 238;
          npc.homeX = Math.min(npc.homeX, 210);
          if (npc.x > 238) {
            npc.x = 186;
            npc.facing = 'right';
          }
          if (npc.targetX > 238) {
            npc.targetX = 180;
          }
        } else if (npc.id === 'lingxun') {
          npc.minX = 318;
          npc.maxX = 468;
          npc.homeX = Math.max(npc.homeX, 356);
          if (npc.x < 318) {
            npc.x = 356;
            npc.facing = 'left';
          }
          if (npc.targetX < 318) {
            npc.targetX = 368;
          }
        }
      }
    }
    return npcs;
  };

  // Living world organic NPC refresh: re-sync outdoor residents when sky phase or player species changes or every ~55s
  // so NPCs organically head to Windwhisper Tavern/Ramen Shop and NPC Dongdong/MingSu auto-hide when player plays as them!
  useEffect(() => {
    const buildNpcOpts = () => ({
      hideDongdong: character.species === 'dongdong',
      hideMingsu: character.species === 'mingsu',
      playerSpecies: character.species,
      builtProjects: stateRef.current.builtProjects,
      collisionMap: getOutdoorZoneCollision(zone, stateRef.current.builtProjects),
    });
    npcsRef.current = clampZoneNpcsInBounds(createZoneNpcs(zone, skyMode, buildNpcOpts()), zone, skyMode);
    const syncZoneNpcs = () => {
      if (document.hidden || isTitleScreenActive()) return;
      const freshNpcs = clampZoneNpcsInBounds(createZoneNpcs(zone, skyMode, buildNpcOpts()), zone, skyMode);
      const prevById = new Map(npcsRef.current.map((npc) => [npc.id, npc]));
      npcsRef.current = clampZoneNpcsInBounds(
        freshNpcs.map((fresh) => {
          const existing = prevById.get(fresh.id);
          if (!existing) return fresh;
          return {
            ...fresh,
            x: existing.x,
            y: existing.y,
            facing: existing.facing,
            walkPhase: existing.walkPhase,
            targetX: existing.targetX,
            targetY: existing.targetY,
            curSpeed: existing.curSpeed,
            dir: existing.dir,
            pauseTimer: existing.pauseTimer,
            stuckTime: existing.stuckTime,
            idlePose: existing.idlePose,
            reactPose: existing.reactPose,
            reactUntilMs: existing.reactUntilMs,
            followActive: existing.followActive,
            followSide: existing.followSide,
          };
        }),
        zone,
        skyMode
      );
    };
    const id = window.setInterval(syncZoneNpcs, 55000);
    const onVisibilityChange = () => {
      if (!document.hidden && !isTitleScreenActive()) {
        syncZoneNpcs();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [zone, skyMode, character.species]);

  useEffect(() => {
    clearPendingOutdoorTimers();
    setMobileMenuOpen(false);
    setYardCharmToast(null);
    enteringRef.current = false;
    setEntering(false);
    pathQueueRef.current = [];
    pendingActionRef.current = null;
    activeActionRef.current = null;
    setActiveAction(null);
    secondaryActionHandlerRef.current = null;
    interactionVfxRef.current.clear();
    setDialogue(null);
    setActiveCameo(null);
    setEmotePickerOpen(false);
    setStationBoardOpen(false);
    setFishingModalOpen(false);
    setK404LoungeOpen(false);
    setEntranceConfirm(null);
    setHovered(null);
    nearbyIdRef.current = null;
    setNearbyId(null);
    setLockHintToast(null);
    if (zone !== 'station') {
      trainPhaseRef.current = 'absent';
      trainProgressRef.current = null;
      setTrainPhase('absent');
    }
    npcsRef.current = clampZoneNpcsInBounds(
      createZoneNpcs(zone, skyMode, {
        hideDongdong: character.species === 'dongdong',
        hideMingsu: character.species === 'mingsu',
        playerSpecies: character.species,
        builtProjects: stateRef.current.builtProjects,
        collisionMap: getOutdoorZoneCollision(zone, stateRef.current.builtProjects),
      }),
      zone,
      skyMode
    );
    hoveredNpcIdRef.current = null;
    hoverCanvasPosRef.current = null;
    clearFireworks();
    // Always arm edge-transition cooldown on zone entry so instant bounce-back cannot trigger
    const enterNow =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    zoneCooldownRef.current = enterNow + 700;

    // Ensure character & pet always spawn on valid dry walkable land and clear of left-edge signpost/settings HUD!
    const colMap = getOutdoorZoneCollision(zone, stateRef.current.builtProjects);
    const petColMap = getOutdoorPetCollision(zone, stateRef.current.builtProjects);
    petFollowMemRef.current = createCompanionFollowMemory(-1);
    const pendingEdge = pendingEdgeSpawnRef.current;
    pendingEdgeSpawnRef.current = null;
    if (pendingEdge && pendingEdge.targetZone === zone) {
      const safeAv = isPositionWalkable(pendingEdge.x, pendingEdge.y, colMap)
        ? { x: pendingEdge.x, y: pendingEdge.y }
        : findNearestWalkable(pendingEdge.x, pendingEdge.y, colMap, 120) ?? {
            x: pendingEdge.x,
            y: pendingEdge.y,
          };
      const safePet = isPositionWalkable(pendingEdge.petX, pendingEdge.petY, petColMap)
        ? { x: pendingEdge.petX, y: pendingEdge.petY }
        : findNearestWalkable(pendingEdge.petX, pendingEdge.petY, petColMap, 120) ??
          findNearestWalkable(safeAv.x, safeAv.y, petColMap, 120) ?? {
            x: safeAv.x,
            y: safeAv.y,
          };
      avatarRef.current.x = safeAv.x;
      avatarRef.current.y = safeAv.y;
      avatarRef.current.facing = pendingEdge.facing;
      petRef.current.x = safePet.x;
      petRef.current.y = safePet.y;
      petRef.current.facing = pendingEdge.facing;
    } else {
      const doorstep = resolveOutdoorDoorstepSpawn(zone, spawnFromZoneRef.current);
      if (doorstep) {
        const safeAv = isPositionWalkable(doorstep.x, doorstep.y, colMap)
          ? { x: doorstep.x, y: doorstep.y }
          : findNearestWalkable(doorstep.x, doorstep.y, colMap, 120) ?? {
              x: doorstep.x,
              y: doorstep.y,
            };
        const safePet = isPositionWalkable(doorstep.petX, doorstep.petY, petColMap)
          ? { x: doorstep.petX, y: doorstep.petY }
          : findNearestWalkable(doorstep.petX, doorstep.petY, petColMap, 120) ??
            findNearestWalkable(safeAv.x, safeAv.y, petColMap, 120) ?? {
              x: safeAv.x,
              y: safeAv.y,
            };
        avatarRef.current.x = safeAv.x;
        avatarRef.current.y = safeAv.y;
        petRef.current.x = safePet.x;
        petRef.current.y = safePet.y;
      } else if (zone === 'station') {
        const safeAv = isPositionWalkable(312, 306, colMap)
          ? { x: 312, y: 306 }
          : findNearestWalkable(312, 306, colMap, 120) ?? { x: 312, y: 306 };
        const safePet = isPositionWalkable(280, 310, petColMap)
          ? { x: 280, y: 310 }
          : findNearestWalkable(280, 310, petColMap, 120) ??
            findNearestWalkable(safeAv.x, safeAv.y, petColMap, 120) ?? {
              x: safeAv.x,
              y: safeAv.y,
            };
        avatarRef.current.x = safeAv.x;
        avatarRef.current.y = safeAv.y;
        petRef.current.x = safePet.x;
        petRef.current.y = safePet.y;
      } else {
        // Clamp inherited X safely away from <= 18 / >= 622 edge-trigger strips (e.g. WorldMap / Signpost arrival)
        avatarRef.current.x = Math.max(32, Math.min(608, avatarRef.current.x));
        petRef.current.x = Math.max(28, Math.min(612, petRef.current.x));
      }
    }
    if ((zone === 'market' || zone === 'hotspring') && avatarRef.current.x < 104) {
      const targetAvX = zone === 'market' ? 116 : 112;
      const targetAvY = 304;
      const safeAv = findNearestWalkable(targetAvX, targetAvY, colMap, 80);
      avatarRef.current.x = safeAv ? safeAv.x : targetAvX;
      avatarRef.current.y = safeAv ? safeAv.y : targetAvY;
    }
    if ((zone === 'market' || zone === 'hotspring') && petRef.current.x < 80) {
      const targetPetX = zone === 'market' ? 90 : 86;
      const targetPetY = 308;
      const safePet = findNearestWalkable(targetPetX, targetPetY, petColMap, 80);
      petRef.current.x = safePet ? safePet.x : targetPetX;
      petRef.current.y = safePet ? safePet.y : targetPetY;
    }
    if (!isPositionWalkable(avatarRef.current.x, avatarRef.current.y, colMap)) {
      const fallbackX = zone === 'pond' ? 548 : 320;
      const fallbackY = 304;
      const safeAv =
        findNearestWalkable(fallbackX, fallbackY, colMap, 120) ??
        findNearestWalkable(avatarRef.current.x, avatarRef.current.y, colMap, 120);
      avatarRef.current.x = safeAv ? safeAv.x : fallbackX;
      avatarRef.current.y = safeAv ? safeAv.y : fallbackY;
    }
    if (!isPositionWalkable(petRef.current.x, petRef.current.y, petColMap)) {
      const fallbackPetX = zone === 'pond' ? 580 : 284;
      const fallbackPetY = 308;
      const safePet =
        findNearestWalkable(fallbackPetX, fallbackPetY, petColMap, 120) ??
        findNearestWalkable(petRef.current.x, petRef.current.y, petColMap, 120);
      petRef.current.x = safePet ? safePet.x : fallbackPetX;
      petRef.current.y = safePet ? safePet.y : fallbackPetY;
    }
    needsZoneCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsZoneCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureOutdoorScrollRef.current(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayerRef.current();
        if (allowClear) {
          needsZoneCameraSnapRef.current = false;
        }
      } else {
        refreshStageSvgRect();
        syncOutdoorViewportRef.current(true);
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
  }, [zone]);

  // Clear held movement keys whenever any overlay/dialog opens so WASD never leaks in background
  useEffect(() => {
    backdropDownRef.current = false;
    if (
      dialogue ||
      activeCameo ||
      fishingModalOpen ||
      stationBoardOpen ||
      k404LoungeOpen ||
      entranceConfirm ||
      mobileMenuOpen ||
      emotePickerOpen
    ) {
      keysRef.current.clear();
      clearGamepadDirs();
    }
  }, [
    dialogue,
    activeCameo,
    fishingModalOpen,
    stationBoardOpen,
    k404LoungeOpen,
    entranceConfirm,
    mobileMenuOpen,
    emotePickerOpen,
  ]);

  useEffect(() => {
    const hasExternalDialog = () =>
      getFreshVisibleDialogs().some(
        (el) => !el.hasAttribute('data-outdoor-inline-dialog')
      );

    const isOverlayBlocked = () => {
      const s = stateRef.current;
      if (
        s.hasDialogue ||
        s.hasActiveCameo ||
        s.fishing ||
        s.stationBoardOpen ||
        s.k404LoungeOpen ||
        s.entranceConfirmOpen ||
        s.mobileMenuOpen ||
        s.emotePickerOpen
      ) {
        return true;
      }
      if (document.documentElement.dataset.titleScreenOpen === 'true') return true;
      if (getFreshVisibleDialogs().length > 0) return true;
      return false;
    };

    const onEscapeCapture = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        Boolean(document.fullscreenElement)
      ) {
        return;
      }
      if (document.documentElement.dataset.titleScreenOpen === 'true') return;
      const s = stateRef.current;
      if (
        s.fishing ||
        s.k404LoungeOpen ||
        s.hasActiveCameo ||
        hasExternalDialog() ||
        getFreshVisibleDialogs().some((el) => el.hasAttribute('data-farm-seed-popover'))
      ) {
        return;
      }
      if (e.repeat) {
        if (
          s.entranceConfirmOpen ||
          s.stationBoardOpen ||
          s.mobileMenuOpen ||
          s.emotePickerOpen ||
          s.hasDialogue ||
          Boolean(activeActionRef.current)
        ) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (s.entranceConfirmOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setEntranceConfirm(null);
        return;
      }
      if (s.stationBoardOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setStationBoardOpen(false);
        return;
      }
      if (s.mobileMenuOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setMobileMenuOpen(false);
        return;
      }
      if (s.emotePickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setEmotePickerOpen(false);
        return;
      }
      if (s.hasDialogue) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        setDialogue(null);
        return;
      }
      if (activeActionRef.current) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        clearActiveActionRef.current(true);
      }
    };

    const down = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.key === 'Escape') return;
      const targetEl = e.target as HTMLElement | null;
      const isTextInput = Boolean(
        targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.isContentEditable)
      );

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        setMobileMenuOpen(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTextInput) return;

      // When inline dialogue is open, Space / Enter advances typewriter or dismisses dialogue first!
      if (
        !e.repeat &&
        (e.code === 'Space' || e.key === 'Enter') &&
        stateRef.current.hasDialogue &&
        !stateRef.current.fishing &&
        !stateRef.current.stationBoardOpen &&
        !stateRef.current.k404LoungeOpen &&
        !stateRef.current.entranceConfirmOpen &&
        !stateRef.current.mobileMenuOpen &&
        !stateRef.current.emotePickerOpen &&
        !stateRef.current.hasActiveCameo &&
        !hasExternalDialog()
      ) {
        const insideDialogueBtn =
          targetEl instanceof HTMLButtonElement &&
          Boolean(targetEl.closest('[data-outdoor-inline-dialog="dialogue"]'));
        if (!insideDialogueBtn) {
          e.preventDefault();
          if (dialogueTypingRef.current) {
            setDialogueReveal((n) => n + 1);
          } else {
            soundEngine.playClick();
            setDialogue(null);
          }
          return;
        }
      }

      if (isOverlayBlocked()) {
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
        pathQueueRef.current = [];
        if (pendingActionRef.current || activeActionRef.current) {
          clearActiveActionRef.current(true);
        }
        keysRef.current.add(k);
        return;
      }

      if (!e.repeat) {
        const isFocusedInteractive = Boolean(targetEl?.closest('button, a, [role="button"]'));
        if (
          k === 'e' ||
          k === 'f' ||
          ((e.code === 'Space' || k === 'enter') && !isFocusedInteractive)
        ) {
          e.preventDefault();
          quickInteractRef.current();
          return;
        }
        const matchedEmote = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matchedEmote) {
          triggerPlayerEmote(matchedEmote.id);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keysRef.current.delete(e.code);
      }
      keysRef.current.delete(e.key.toLowerCase());
    };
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
    window.addEventListener('keydown', onEscapeCapture, true);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearHeldKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onEscapeCapture, true);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearHeldKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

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

      const s = stateRef.current;
      const hasOtherDialog = getCachedVisibleDialogs().some((el) => {
        const inlineKind = el.getAttribute('data-outdoor-inline-dialog');
        return (
          inlineKind !== 'mobile-menu' &&
          inlineKind !== 'dialogue' &&
          inlineKind !== 'emote-picker'
        );
      });
      if (
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        s.hasActiveCameo ||
        s.fishing ||
        s.stationBoardOpen ||
        s.k404LoungeOpen ||
        s.entranceConfirmOpen ||
        hasOtherDialog
      ) {
        clearGamepadDirs();
        return;
      }

      if (!EDITION.isPureGame && snap.justPressed.start) {
        clearGamepadDirs();
        setMobileMenuOpen((v) => !v);
        return;
      }

      if (s.emotePickerOpen) {
        if (snap.justPressed.spell) {
          setEmotePickerOpen(false);
          clearGamepadDirs();
          return;
        }
        const pickerEl = document.querySelector('[data-outdoor-inline-dialog="emote-picker"]');
        const pickerVisible = Boolean(pickerEl && pickerEl.getClientRects().length > 0);
        if (!pickerVisible && snap.justPressed.cancel) {
          setEmotePickerOpen(false);
        }
        clearGamepadDirs();
        return;
      }

      if (s.mobileMenuOpen) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.cancel) {
        if (!s.hasDialogue && activeActionRef.current) {
          clearActiveActionRef.current(true);
          return;
        }
      }

      if (snap.justPressed.confirm) {
        if (s.hasDialogue) {
          if (dialogueTypingRef.current) {
            setDialogueReveal((n) => n + 1);
          } else {
            const focusedDialogueBtn = document.activeElement?.closest(
              '[data-outdoor-inline-dialog="dialogue"] button, [data-outdoor-inline-dialog="dialogue"] [role="button"]'
            );
            if (!focusedDialogueBtn) {
              soundEngine.playClick();
              setDialogue(null);
            }
          }
        } else {
          quickInteractRef.current();
        }
      }

      if (snap.justPressed.spell && !s.hasDialogue && !s.soaking && !s.fishing) {
        setEmotePickerOpen((v) => !v);
      }

      if (s.hasDialogue) {
        clearGamepadDirs();
        return;
      }

      const gp = gamepadDirsRef.current;
      const syncDir = (dir: 'left' | 'right' | 'up' | 'down', key: string, active: boolean) => {
        if (active && !gp[dir]) {
          gp[dir] = true;
          pathQueueRef.current = [];
          if (pendingActionRef.current || activeActionRef.current) {
            clearActiveActionRef.current(true);
          }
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
    };
  }, []);

  // Smooth realistic train physics: Arriving (ease-out braking) -> Docked at platform -> Departing!
  const TRAIN_DOCK_PROGRESS = 188;

  // Unified 60fps movement + high-res 640x360 Terraria pixel render loop
  useEffect(() => {
    let raf = 0;
    let inTick = false;
    let mounted = true;
    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]'))) ||
        hasCachedVisibleDialog({
          excludeSelector:
            '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-outdoor-inline-dialog="dialogue"], [data-outdoor-inline-dialog="emote-picker"], [data-outdoor-inline-dialog="mobile-menu"]',
        })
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
      inTick = true;
      try {
      const dtMs = lastFrameMsRef.current ? Math.min(50, Math.max(0, timeMs - lastFrameMsRef.current)) : 16.67;
      lastFrameMsRef.current = timeMs;

      // Step train physics smoothly inside 60fps rAF without 33Hz React re-renders
      const curTrainPhase = trainPhaseRef.current;
      if (
        (curTrainPhase === 'arriving' || curTrainPhase === 'departing') &&
        trainProgressRef.current !== null
      ) {
        const stepScale = dtMs / 30;
        const prev = trainProgressRef.current;
        if (curTrainPhase === 'arriving') {
          const remaining = TRAIN_DOCK_PROGRESS - prev;
          const step = Math.max(0.65, Math.min(4.8, remaining * 0.065)) * stepScale;
          if (remaining <= 0.65 || prev + step >= TRAIN_DOCK_PROGRESS) {
            trainProgressRef.current = TRAIN_DOCK_PROGRESS;
            trainPhaseRef.current = 'docked';
            setTrainPhase('docked');
            soundEngine.playSecretUnlock();
          } else {
            trainProgressRef.current = prev + step;
          }
        } else {
          // Departing: smooth acceleration rightward out of Forest Station
          const distOut = Math.max(0, prev - TRAIN_DOCK_PROGRESS);
          const step = Math.min(6.2, 1.1 + distOut * 0.045) * stepScale;
          const next = prev + step;
          if (next > 385) {
            trainProgressRef.current = null;
            trainPhaseRef.current = 'absent';
            setTrainPhase('absent');
          } else {
            trainProgressRef.current = next;
          }
        }
      }

      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;
      const activeCutscene = getActiveStoryCutscene();
      const colMap = getOutdoorZoneCollision(s.zone, s.builtProjects);
      const overlayLocked =
        enteringRef.current ||
        s.hasDialogue ||
        s.hasActiveCameo ||
        s.fishing ||
        s.stationBoardOpen ||
        s.k404LoungeOpen ||
        s.entranceConfirmOpen ||
        s.mobileMenuOpen ||
        s.emotePickerOpen ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog();
      if (overlayLocked) {
        if (keys.size > 0) keys.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingActionRef.current) pendingActionRef.current = null;
        av.moving = false;
      }

      if (activeCutscene.active) {
        // Cutscene Lock: freeze player movement, face the trigger spot, and stage beside NPC if far
        if (keys.size > 0) keys.clear();
        clearGamepadDirs();
        pathQueueRef.current = [];
        pendingActionRef.current = null;
        av.moving = false;
        if (activeCutscene.zone === s.zone) {
          const distToTrigger = Math.hypot(
            av.x - activeCutscene.triggerX,
            av.y - activeCutscene.triggerY,
          );
          if (distToTrigger > 54) {
            const preferSide = av.x <= activeCutscene.triggerX ? -1 : 1;
            const candA = { x: activeCutscene.triggerX + preferSide * 28, y: activeCutscene.triggerY + 2 };
            const candB = { x: activeCutscene.triggerX - preferSide * 28, y: activeCutscene.triggerY + 2 };
            const staged = isPositionWalkable(candA.x, candA.y, colMap)
              ? candA
              : isPositionWalkable(candB.x, candB.y, colMap)
                ? candB
                : findNearestWalkable(candA.x, candA.y, colMap, 48);
            if (staged) {
              av.x = staged.x;
              av.y = staged.y;
            }
          }
          if (Math.abs(activeCutscene.triggerX - av.x) > 3) {
            av.facing = activeCutscene.triggerX >= av.x ? 'right' : 'left';
          }
        }
      }

      const activeZoneStorySpot = !activeCutscene.active
        ? getActiveStoryGroundSpotForZone(s.zone)
        : null;
      const yardStorySpotForNpc = s.zone === 'yard' ? activeZoneStorySpot : null;
      const skipButlerStoryPin =
        s.zone === 'yard' &&
        !activeCutscene.active &&
        Boolean(yardStorySpotForNpc?.node.targetNpcIds.includes('dongdong')) &&
        !npcsRef.current.some((n) => n.id === 'dongdong' || n.id === 'cuicuisha');
      const npcsToUpdate = skipButlerStoryPin
        ? npcsRef.current.filter((n) => n.id !== 'fox_shopkeeper')
        : npcsRef.current;
      updateZoneNpcs(npcsToUpdate, dtMs / 1000, {
        zone: s.zone,
        playerPos: { x: av.x, y: av.y },
        builtProjects: s.builtProjects,
        collisionMap: colMap,
      });
      if (skipButlerStoryPin) {
        const butler = npcsRef.current.find((n) => n.id === 'fox_shopkeeper');
        if (butler) {
          butler.minX = Math.max(butler.minX, 420);
          if (butler.x < 420) {
            butler.x = 478;
            butler.y = 294;
            butler.targetX = 478;
            butler.targetY = 294;
          }
          butler.walkPhase = 0;
          butler.pauseTimer = 0.6;
          if (Math.hypot(av.x - butler.x, av.y - butler.y) <= 160 && Math.abs(av.x - butler.x) > 4) {
            butler.facing = av.x < butler.x ? 'left' : 'right';
          }
        }
      }
      if (s.zone === 'market') {
        for (const npc of npcsRef.current) {
          if (npc.id === 'raccoon_gacha') {
            npc.minX = Math.max(npc.minX, 118);
            npc.maxX = Math.min(npc.maxX, 224);
            if (npc.x < 118) {
              npc.x = 118;
              npc.facing = 'right';
              if (npc.targetX < 126) npc.targetX = 148;
            } else if (npc.x > 224) {
              npc.x = 224;
              npc.facing = 'left';
              if (npc.targetX > 218) npc.targetX = 186;
            }
          }
        }
      } else if (s.zone === 'pond') {
        for (const npc of npcsRef.current) {
          if (npc.id === 'otter_painter') {
            npc.minX = 110;
            npc.maxX = 238;
            if (npc.x > 238) {
              npc.x = 238;
              npc.facing = 'left';
              if (npc.targetX > 230) npc.targetX = 176;
            }
          } else if (npc.id === 'lingxun') {
            npc.minX = 318;
            npc.maxX = 468;
            if (npc.x < 318) {
              npc.x = 318;
              npc.facing = 'right';
              if (npc.targetX < 326) npc.targetX = 376;
            }
          }
        }
      }

      const dtSec = dtMs / 1000;
      let dx = 0;
      let dy = 0;
      if (!activeCutscene.active && !overlayLocked) {
        const sprintMult =
          keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('gp_sprint') ? 1.45 : 1;
        const speed = 128 * sprintMult * dtSec;
        if (keys.has('a') || keys.has('arrowleft') || keys.has('gp_left')) dx -= speed;
        if (keys.has('d') || keys.has('arrowright') || keys.has('gp_right')) dx += speed;
        if (keys.has('w') || keys.has('arrowup') || keys.has('gp_up')) dy -= speed;
        if (keys.has('s') || keys.has('arrowdown') || keys.has('gp_down')) dy += speed;
        if (dx !== 0 && dy !== 0) {
          dx *= Math.SQRT1_2;
          dy *= Math.SQRT1_2;
        }
      }

      // Auto-expire short timed physical actions (coin toss, bell ring, tree shake, high-five, skip stone)
      const curAct = activeActionRef.current;
      if (curAct && curAct.durationMs !== undefined && timeMs - curAct.startedAt >= curAct.durationMs) {
        activeActionRef.current = null;
        setActiveAction(null);
        secondaryActionHandlerRef.current = null;
      }

      if (overlayLocked || activeCutscene.active) {
        av.moving = false;
      } else if (dx !== 0 || dy !== 0) {
        if (pendingActionRef.current || activeActionRef.current) {
          clearActiveActionRef.current(true);
        }
        const res = moveWithCollision(av.x, av.y, dx, dy, colMap);
        av.x = res.x;
        av.y = res.y;
        if (dx < 0) av.facing = 'left';
        if (dx > 0) av.facing = 'right';
        av.moving = res.moved;
        if (res.moved && !hintWalkedRef.current) {
          hintWalkedRef.current = true;
          if (hintInteractedRef.current) {
            dismissControlHintRef.current();
          }
        }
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
          if (pathQueueRef.current.length === 0 && pendingActionRef.current) {
            const nextTrigger = pendingActionRef.current.trigger;
            pendingActionRef.current = null;
            nextTrigger();
          }
        } else {
          const step = Math.min(dist, 134 * dtSec);
          const stepX = (tx / dist) * step;
          const stepY = (ty / dist) * step;
          const res = moveWithCollision(av.x, av.y, stepX, stepY, colMap);
          av.x = res.x;
          av.y = res.y;
          av.facing = tx < 0 ? 'left' : 'right';
          av.moving = res.moved;
          if (!res.moved) {
            // Re-route cleanly around obstacle instead of stalling!
            const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
            const reroute = finalGoal
              ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, colMap, 8)
              : [];
            if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
              pathQueueRef.current = reroute;
            } else {
              pathQueueRef.current.shift();
              if (pathQueueRef.current.length === 0 && pendingActionRef.current) {
                const nextTrigger = pendingActionRef.current.trigger;
                pendingActionRef.current = null;
                nextTrigger();
              }
            }
          }
        }
      } else {
        av.moving = false;
      }

      const scrollEl = stageScrollRef.current;
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        const sw = scrollEl.scrollWidth;
        const cw = scrollEl.clientWidth;
        if (sw > 0 && cw > 0) {
          m.scrollW = sw;
          m.clientW = cw;
          m.scrollL = scrollEl.scrollLeft;
          m.maxScroll = Math.max(0, sw - cw);
          m.measured = true;
          const isScrollable = sw > cw + 2;
          const becameScrollable = isScrollable && !wasScrollableRef.current;
          wasScrollableRef.current = isScrollable;
          if (isScrollable && (needsZoneCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsZoneCameraSnapRef.current = false;
          } else {
            syncOutdoorViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (scrollEl && m.scrollW > m.clientW + 2) {
          needsZoneCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / 640) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dtSec));
            const prevScrollL = m.scrollL;
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, prevScrollL + diff * alpha));
            scrollEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            if (stageSvgRectRef.current.width > 0) {
              stageSvgRectRef.current.left -= nextScrollL - prevScrollL;
            }
            syncOutdoorViewportRef.current(false);
          }
        }
        soundEngine.playFootstep(
          s.zone === 'hotspring' || s.zone === 'pond' ? 'stone' : 'grass'
        );
      } else if (scrollEl && m.scrollW > m.clientW + 2 && needsZoneCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsZoneCameraSnapRef.current = false;
      }

      interactionVfxRef.current.update(dtMs / 1000, activeActionRef.current);

      // Compute uncollected lore pickups once per tick and reuse in both quick-interact proximity & canvas render pass
      const activeZoneLorePickups = getUncollectedLorePickupsForZone(s.zone);

      // 0ms-latency proximity detection synced 100% with quickInteractRef (shared Priority 1/2/3 resolver)
      const resolvedTarget = resolveOutdoorQuickInteractTarget({
        zone: s.zone,
        x: av.x,
        y: av.y,
        npcs: npcsRef.current,
        builtProjects: s.builtProjects,
        crops: s.crops,
        trainDocked: s.trainDocked,
        soaking: s.soaking,
        hasAquarium: s.hasAquarium,
        cutsceneActive: activeCutscene.active,
        precomputedStorySpot: activeZoneStorySpot,
        precomputedLorePickups: activeZoneLorePickups,
      });
      const near = resolvedTarget?.kind === 'prop' ? resolvedTarget.id : null;
      if (near !== nearbyIdRef.current) {
        nearbyIdRef.current = near;
        setNearbyId(near);
      }

      // Edge-of-screen walking between adjacent outdoor zones (defer spawn coordinates until zone swap commits!)
      const now =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      const curIdx = OUTDOOR_ORDER.indexOf(s.zone);
      if (
        !overlayLocked &&
        !activeCutscene.active &&
        !enteringRef.current &&
        now > zoneCooldownRef.current
      ) {
        if (av.x <= 18 && curIdx > 0) {
          const nextZone = OUTDOOR_ORDER[curIdx - 1];
          zoneCooldownRef.current = now + 700;
          pathQueueRef.current = [];
          pendingEdgeSpawnRef.current = {
            targetZone: nextZone,
            x: 564,
            y: 304,
            petX: 590,
            petY: 308,
            facing: 'left',
          };
          soundEngine.playClick();
          onChangeZoneRef.current(nextZone);
        } else if (av.x >= 622 && curIdx < OUTDOOR_ORDER.length - 1) {
          const nextZone = OUTDOOR_ORDER[curIdx + 1];
          const entryX = nextZone === 'market' ? 116 : nextZone === 'hotspring' ? 112 : 96;
          zoneCooldownRef.current = now + 700;
          pathQueueRef.current = [];
          pendingEdgeSpawnRef.current = {
            targetZone: nextZone,
            x: entryX,
            y: 304,
            petX: entryX - 26,
            petY: 308,
            facing: 'right',
          };
          soundEngine.playClick();
          onChangeZoneRef.current(nextZone);
        }
      }

      // Pet trails playfully behind character outdoors with Schmitt-trigger hysteresis & speed matching!
      const petExcited = performance.now() < petHeartUntilRef.current;
      const petColMap = getOutdoorPetCollision(s.zone, s.builtProjects);
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 92 },
        petColMap,
        petFollowMemRef.current,
        {
          offsetX: 36,
          offsetY: 4,
          yMin: 262,
          yMax: 344,
          maxSpeed: 120,
          dtSec,
          nowMs: timeMs,
          idleState: petExcited ? 'happy' : 'idle',
          usePathfinding: true,
          gridStep: 10,
          fallback: s.zone === 'hotspring' ? { x: 356, y: 274 } : undefined,
        }
      );
      if (s.zone === 'hotspring' && isInsideOnsenPool(pt.x, pt.y)) {
        // Safety clamp: keep companion pet dry on the hinoki deck (x >= 344) or south stone path (y >= 288)
        const distToDeck = Math.max(0, 344 - pt.x);
        const distToSouth = Math.max(0, 288 - pt.y);
        if (distToDeck <= distToSouth) {
          pt.x = Math.max(344, pt.x);
        } else {
          pt.y = Math.max(288, pt.y);
        }
      }

      // Draw crisp 2x HiDPI (1280x720) pixel frame + living micro-ecology & lighting overlay!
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
        renderOutdoorScene(ctx, {
          zone: s.zone,
          siteTitle: s.siteTitle,
          skyMode: s.skyMode,
          hovered: s.hovered,
          crops: s.crops,
          autoManaged: s.autoManaged,
          fishing: s.fishing,
          soaking: s.soaking,
          trainProgress: trainProgressRef.current,
          trainDocked: s.trainDocked,
          season: s.season,
          reducedMotion: isPixelcoreReducedMotion(),
          timeMs,
        });

        // Forest Station before/after purification exterior atmosphere (creeping rail-fog & red signal vs. golden lanterns & astral garland)
        if (s.zone === 'station') {
          drawStationPurificationOverlay(ctx, s.railwayPurified, s.skyMode, timeMs);
        }

        const tSec = timeMs / 1000;

        // Stepped 7/4-FPS pixel-art water ripples & shoreline swash layered cleanly over water basins (before Y-sorted actors!)
        if (s.zone === 'hotspring') {
          ctx.save();
          try {
            ctx.beginPath();
            ctx.ellipse(220, 245, 108, 33, 0, 0, Math.PI * 2);
            ctx.clip();
            drawSteppedPixelWaterSurface(
              ctx,
              { x: 112, y: 212, w: 216, h: 66, archetype: 'onsen', swashHeight: 6, pxSize: 2 },
              tSec
            );
            if (s.builtProjects.includes('sakura_gazebo')) {
              drawOnsenSakuraLanterns(ctx, s.skyMode, tSec);
            }
          } finally {
            ctx.restore();
          }
        } else if (s.zone === 'pond') {
          ctx.save();
          try {
            ctx.beginPath();
            ctx.ellipse(262, 253, 198, 41, 0, 0, Math.PI * 2);
            // Punch out the dry wooden pier deck so water shimmer never paints on top of dry pier planks
            ctx.rect(344, 190, 166, 77);
            ctx.clip('evenodd');
            drawSteppedPixelWaterSurface(
              ctx,
              { x: 64, y: 212, w: 396, h: 82, archetype: 'pond', swashHeight: 4, pxSize: 2 },
              tSec
            );
          } finally {
            ctx.restore();
          }
        }

        // Auto-undress when walking INTO the steaming Sakura Onsen pool, auto-redress when stepping OUT!
        const act = activeActionRef.current;
        const drawCharX = act ? act.x : av.x;
        const drawCharY = act ? act.y : av.y;
        const inOnsenWater =
          s.zone === 'hotspring' && (isInsideOnsenPool(drawCharX, drawCharY) || act?.kind === 'soak_bath');
        if (s.zone === 'hotspring' && inOnsenWater !== wasInOnsenWaterRef.current) {
          wasInOnsenWaterRef.current = inOnsenWater;
          if (inOnsenWater) {
            setSoaking(true);
            soundEngine.playHeal();
            const res = recordHotSpringSoak(12);
            const clueRes = discoverTreasureClue('hotspring_lantern');
            setHoneyCoins(res.coinsTotal);
            interactionVfxRef.current.spawnWarmEmbers(
              drawCharX,
              drawCharY - 14,
              6,
              res.coinsEarned >0 ?`+${res.coinsEarned} 蜜罐币`: undefined
            );
            if (clueRes.newlyFound) {
              setDialogue({
                speaker:'樱花露天温泉 · 发现星穹线索①！',
                emoji:'◆',
                text:`哗啦～ 步入热气腾腾的樱花温泉时，你瞥见石灯笼底座刻着：「${clueRes.clue?.clueText}」（已记入顶部 藏宝图！）`,
              });
            }
          } else {
            setSoaking(false);
            soundEngine.playClick();
          }
        }
        const effectiveCharacter = inOnsenWater ? { ...s.character, outfitStyle: 'none' as const } : s.character;
        const entities: Array<{ y: number; actor?: string; draw: () => void }> = [
          {
            y: pt.y,
            draw: () => drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs),
          },
          {
            y: drawCharY,
            draw: () => {
              if (shot) return;
              if (inOnsenWater && act?.kind !== 'soak_bath') {
                // Wading freely inside the steaming Sakura Onsen pool: bare animal / towel human clipped at knee waterline + shimmering water ripples!
                const wx = Math.round(drawCharX);
                const wy = Math.round(drawCharY);
                const waterLineY = wy - 11;
                ctx.save();
                try {
                  ctx.beginPath();
                  ctx.rect(wx - 34, wy - 64, 68, 53);
                  ctx.clip();
                  drawInteractiveWorldCharacter(
                    ctx,
                    drawCharX,
                    drawCharY,
                    effectiveCharacter,
                    act ? act.facing : av.facing,
                    !act && av.moving,
                    timeMs,
                    act
                  );
                } finally {
                  ctx.restore();
                }
                // Translucent turquoise thermal-water wading ripples + crisp white pixel shimmer
                const ripW = (av.moving ? 16 : 13) + Math.round(Math.sin(tSec * (av.moving ? 6.5 : 3.0)) * 2);
                ctx.save();
                try {
                  ctx.fillStyle = 'rgba(125, 211, 252, 0.56)';
                  ctx.fillRect(wx - ripW, waterLineY, ripW * 2, 3);
                  ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
                  ctx.fillRect(wx - ripW + 3, waterLineY, 7, 1);
                  ctx.fillRect(wx + 2, waterLineY + 1, 6, 1);
                  if (av.moving) {
                    // Crisp splash droplets while strolling through the hot spring!
                    const dropOff = Math.round(Math.sin(tSec * 9.5) * 3);
                    ctx.fillStyle = 'rgba(240, 249, 255, 0.85)';
                    ctx.fillRect(wx - ripW - 2, waterLineY - 2 + Math.abs(dropOff % 2), 2, 2);
                    ctx.fillRect(wx + ripW, waterLineY - 2 + Math.abs((dropOff + 1) % 2), 2, 2);
                  }
                } finally {
                  ctx.restore();
                }
              } else {
                drawInteractiveWorldCharacter(
                  ctx,
                  drawCharX,
                  drawCharY,
                  effectiveCharacter,
                  act ? act.facing : av.facing,
                  !act && av.moving,
                  timeMs,
                  act
                );
              }
            },
          },
        ];

        // Koi-Density interactive landmarks (benches & wishing fountain) depth-sorted seamlessly with characters!
        if (s.zone === 'yard') {
          entities.push({
            y: 258,
            draw: () => drawKoiWoodBench(ctx, 528, 266, 'park'),
          });
          if (s.builtProjects.includes('starlight_garland')) {
            entities.push({
              y: 234,
              draw: () => drawCourtyardStarlightGarland(ctx, s.skyMode, tSec, garlandModeRef.current),
            });
          }
          if (s.builtProjects.includes('golden_fountain')) {
            entities.push({
              y: 276,
              draw: () => drawCourtyardGoldenFountain(ctx, 122, 278, s.skyMode, tSec),
            });
          }
          if (s.builtProjects.includes('furry_golden_monument')) {
            entities.push({
              y: 276,
              draw: () => drawCourtyardGoldenMonument(ctx, 562, 278, s.skyMode, tSec),
            });
          }
        } else if (s.zone === 'farm') {
          entities.push({
            y: 244,
            draw: () => drawKoiWoodBench(ctx, 592, 252, 'park'),
          });
          // Animated crisp pixel Hen & hopping Baby Chick on left near the Red Barn (zero shadowBlur!)
          entities.push({
            y: 266,
            draw: () => {
              const peckCycle = (timeMs % 2400) / 2400;
              const isPecking = peckCycle > 0.65 && peckCycle < 0.85;
              const bob = Math.floor(timeMs / 420) % 2;
              const hx = 160;
              const hy = 260 + (isPecking ? 1.5 : bob * 0.5);
              ctx.save();
              try {
                ctx.fillStyle = 'rgba(11, 31, 20, 0.25)';
                ctx.fillRect(hx - 6, 266, 13, 2);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(hx - 2, 263, 1, 4);
                ctx.fillRect(hx + 2, 263, 1, 4);
                ctx.fillStyle = '#23140e';
                ctx.fillRect(hx - 6, hy - 5, 13, 9);
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(hx - 5, hy - 4, 11, 7);
                ctx.fillStyle = '#cbd5e1';
                ctx.fillRect(hx - 2, hy - 1, 6, 3);
                // Tail plumes
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(hx + 5, hy - 6, 3, 4);
                // Head + red comb + orange beak
                const headY = hy - (isPecking ? 2 : 6);
                ctx.fillStyle = '#23140e';
                ctx.fillRect(hx - 8, headY - 3, 6, 6);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(hx - 7, headY - 2, 4, 4);
                ctx.fillStyle = '#ef4444';
                ctx.fillRect(hx - 7, headY - 4, 3, 2);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(hx - 10, headY - 1, 2, 2);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(hx - 6, headY - 1, 1, 1);
                // Tiny hopping yellow chick beside hen
                const hopPhase = Math.max(0, Math.sin(timeMs / 240));
                const chickHop = hopPhase > 0.55 ? -Math.round((hopPhase - 0.55) * 7) : 0;
                const cx0 = 175;
                const cy0 = 263 + chickHop;
                ctx.fillStyle = 'rgba(11, 31, 20, 0.22)';
                ctx.fillRect(cx0 - 3, 266, 6, 2);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(cx0 - 1, 265, 1, 2);
                ctx.fillRect(cx0 + 1, 265, 1, 2);
                ctx.fillStyle = '#422006';
                ctx.fillRect(cx0 - 4, cy0 - 3, 8, 6);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(cx0 - 3, cy0 - 2, 6, 4);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(cx0 - 5, cy0, 2, 1);
                ctx.fillStyle = '#18181b';
                ctx.fillRect(cx0 - 2, cy0 - 1, 1, 1);
              } finally {
                ctx.restore();
              }
            },
          });
          entities.push({
            y: 334,
            draw: () =>
              drawFarmHoneyMillArchway(
                ctx,
                520,
                334,
                timeMs,
                hoveredTargetRef.current === 'farmHoneyMill',
                honeyMillClearedRef.current
              ),
          });
        } else if (s.zone === 'pond') {
          entities.push({
            y: 260,
            draw: () => drawKoiWoodBench(ctx, 414, 268, 'dock'),
          });
        } else if (s.zone === 'station') {
          const hasStationHdBackdrop = Boolean(
            getLoadedHdSceneImage(resolveSeasonalOutdoorSceneId('station', s.season)) ??
              getLoadedHdSceneImage('outdoor_station')
          );
          if (!hasStationHdBackdrop) {
            entities.push({
              y: 236,
              draw: () => drawKoiWoodBench(ctx, 258, 244, 'station'),
            });
          }
        } else if (s.zone === 'hotspring') {
          if (s.builtProjects.includes('sakura_gazebo')) {
            entities.push({
              y: 274,
              draw: () =>
                drawOnsenSakuraGazebo(
                  ctx,
                  HOTSPRING_GAZEBO_CX,
                  HOTSPRING_GAZEBO_BASE_Y,
                  s.skyMode,
                  tSec
                ),
            });
          }
          entities.push({
            y: 264,
            draw: () => drawKoiWoodBench(ctx, 444, 272, 'onsen'),
          });
        } else if (s.zone === 'market') {
          entities.push({
            y: 296,
            draw: () => drawCourtyardGoldenFountain(ctx, 378, 300, s.skyMode, tSec),
          });
          entities.push({
            y: 298,
            draw: () =>
              drawMarketZooGateArchway(
                ctx,
                s.zooCleared,
                s.skyMode,
                timeMs,
                s.hovered === 'marketZoo'
              ),
          });
          entities.push({
            y: 334,
            draw: () =>
              drawMarketMidnightCinemaArchway(
                ctx,
                486,
                334,
                timeMs,
                hoveredTargetRef.current === 'marketCinema',
                cinemaClearedRef.current
              ),
          });
        }

        for (const npc of npcsRef.current) {
          entities.push({
            y: npc.y,
            actor: NAMED_8F_NPC_SPECIES[npc.id],
            draw: () => {
              drawTownNpc(ctx, npc, timeMs, hoveredNpcIdRef.current === npc.id);
            },
          });
        }
        if (!shot && isStoryCutsceneActive()) {
          const stageExtras = buildCutsceneStageEntities({
            colMap,
            playerX: av.x,
            playerY: av.y,
            playerSpecies: s.character.species,
            existingActors: npcsRef.current.map((n) => ({ id: n.id, x: n.x, y: n.y })),
            timeMs,
            currentZone: s.zone,
          });
          for (const extra of stageExtras) {
            entities.push({
              y: extra.y,
              draw: () => extra.draw(ctx),
            });
          }
        }
        entities.sort((a, b) => a.y - b.y);
        for (const ent of entities) {
          if (shot && ent.actor) ctx = shot.layer(ent.actor);
          ent.draw();
          if (shot && ent.actor) ctx = shot.layer();
        }

        // Pixelcore 2D time-of-day lighting, sun/moon shafts, practical lantern/window pools & water speculars (640x360 world pass, before interactive Lore Scrolls, Main Story beacons & floating bubbles)
        applyPixelcoreSceneLighting(
          ctx,
          640,
          360,
          tSec,
          buildOutdoorPixelcoreLighting(
            s.zone,
            s.skyMode,
            s.trainDocked,
            s.railwayPurified,
            s.zooCleared
          )
        );

        if (!shot) {
          // 1. Draw uncollected Lore Scrolls / Book pickups cleanly lifted above any overlapping NPC nametag (e.g. 阿橘 in Yard, 叮当 in Night Market!)
          const lorePickups = activeZoneLorePickups;
          const hoverPt = hoverCanvasPosRef.current;
          for (const item of lorePickups) {
            const drawBaseY = resolveLiftedLoreBaseY(item.spot, npcsRef.current);
            const isHovered = Boolean(
              hoverPt &&
                Math.hypot(hoverPt.x - item.spot.x, hoverPt.y - (drawBaseY - 10)) <= 26
            );
            drawCanvasLorePickup(ctx, item.spot.x, drawBaseY, tSec, item.spot.shortLabel, isHovered);
          }

          // 2. Draw active Main Story ground spot (anchoring strictly on present story target NPC or cabin doorway — never over 阿东!)
          const resolvedBeacon = !activeCutscene.active
            ? resolveOutdoorStoryBeacon(s.zone, npcsRef.current, activeZoneStorySpot)
            : null;
          if (resolvedBeacon) {
            const { spot: activeSpot, x: beaconX, y: beaconY, shortLabel: beaconLabel, npcNear: npcNearStorySpot } =
              resolvedBeacon;
            const hasViewportClip = m.scrollW > m.clientW + 2;
            const visMinX = hasViewportClip
              ? (m.scrollL / m.scrollW) * 640
              : 0;
            const visMaxX = hasViewportClip
              ? ((m.scrollL + m.clientW) / m.scrollW) * 640
              : 640;
            if (npcNearStorySpot) {
              const sx = Math.round(beaconX);
              const sy = Math.round(beaconY);
              const pulse = 0.55 + 0.45 * Math.sin(tSec * 4.2);
              const gateReady = activeSpot.gateSatisfied;
              ctx.save();
              try {
                ctx.fillStyle = gateReady
                  ? `rgba(250, 204, 21, ${(0.16 + pulse * 0.14).toFixed(2)})`
                  : `rgba(56, 189, 248, ${(0.14 + pulse * 0.12).toFixed(2)})`;
                ctx.beginPath();
                ctx.ellipse(sx, sy, 18 + pulse * 2, 7 + pulse, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = gateReady ? '#fde047' : '#38bdf8';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(sx, sy, 16, 6, 0, 0, Math.PI * 2);
                ctx.stroke();
                for (let i = 0; i < 3; i++) {
                  const phase = (tSec * 0.8 + i * 0.33) % 1;
                  const mx = sx + Math.round(Math.sin(tSec * 2 + i * 2.1) * 10);
                  const my = Math.round(sy - phase * 26);
                  ctx.fillStyle = gateReady ? 'rgba(254, 240, 138, 0.85)' : 'rgba(186, 230, 253, 0.85)';
                  ctx.fillRect(mx, my, 2, 2);
                }
                // Raised 18px above standard y-50 so [!] diamond and pill sit cleanly above NPC nametags (y-56..y-40)
                drawCanvasQuestBeacon(ctx, sx, sy - 68, tSec, gateReady);
                ctx.font = 'bold 9.5px "Microsoft YaHei", sans-serif';
                const tagText = gateReady ? `主线 · ${beaconLabel}` : `主线前置 · ${beaconLabel}`;
                const tw = Math.ceil(measureOutdoorTextWidthCached(ctx, tagText)) + 12;
                const anchorVisible =
                  hasViewportClip && sx >= visMinX - 18 && sx <= visMaxX + 18;
                const minBx = anchorVisible ? Math.max(4, Math.ceil(visMinX + 4)) : 4;
                const maxBx = anchorVisible
                  ? Math.min(636 - tw, Math.floor(visMaxX - tw - 4))
                  : 636 - tw;
                const bx =
                  minBx <= maxBx
                    ? Math.max(minBx, Math.min(maxBx, Math.round(sx - tw / 2)))
                    : Math.max(4, Math.min(636 - tw, Math.round((minBx + maxBx) / 2)));
                let by = Math.max(4, sy - 90);
                if (
                  s.zone === 'yard' &&
                  bx + tw > 286 &&
                  bx < 354 &&
                  by + 15 > 158 &&
                  by < 252
                ) {
                  by = 146;
                }
                ctx.fillStyle = 'rgba(24, 14, 7, 0.86)';
                ctx.fillRect(bx, by, tw, 15);
                ctx.fillStyle = gateReady ? '#facc15' : '#38bdf8';
                ctx.fillRect(bx, by, tw, 1);
                ctx.fillRect(bx, by + 14, tw, 1);
                ctx.fillRect(bx, by, 1, 15);
                ctx.fillRect(bx + tw - 1, by, 1, 15);
                ctx.fillStyle = gateReady ? '#fef08a' : '#bae6fd';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(tagText, bx + tw / 2, by + 7.5);
              } finally {
                ctx.restore();
              }
            } else {
              const anchorVisible =
                hasViewportClip && beaconX >= visMinX - 18 && beaconX <= visMaxX + 18;
              drawCanvasStorySpot(
                ctx,
                beaconX,
                beaconY,
                tSec,
                beaconLabel,
                activeSpot.gateSatisfied,
                false,
                anchorVisible ? { minX: visMinX, maxX: visMaxX } : undefined
              );
            }
          }
        }

        // Physical interaction VFX (flying wishing coins, surging fountain jets, skipping stones,
        // acoustic bell rings, sakura petal showers, hearts, embers, floating pixel feedback pills!)
        interactionVfxRef.current.render(ctx, tSec);

        // Season-aware yard tree-shake particles (summer leaves & apples, autumn maple leaves, winter snowflakes)
        if (treeShakeParticlesRef.current.length > 0) {
          const dtSec = Math.min(0.05, dtMs / 1000);
          const nextTreeFx: SeasonTreeParticle[] = [];
          ctx.save();
          try {
            for (const p of treeShakeParticlesRef.current) {
              p.life += dtSec;
              if (p.life >= p.maxLife) continue;
              p.vy += p.gravity * dtSec;
              if (p.kind === 'apple') {
                p.x += p.vx * dtSec;
                p.y += p.vy * dtSec;
                if (p.y >= 246 && !p.bounced) {
                  p.y = 246;
                  p.vy = -Math.abs(p.vy) * 0.36;
                  p.vx *= 0.6;
                  p.bounced = true;
                } else if (p.y >= 246) {
                  p.y = 246;
                  p.vy = 0;
                  p.vx *= Math.pow(0.85, dtSec * 60);
                }
              } else {
                const sway = Math.sin(p.life * 4.4 + p.phase) * (p.kind === 'snow' ? 14 : 22);
                p.x += (p.vx + sway) * dtSec;
                p.y += p.vy * dtSec;
              }
              nextTreeFx.push(p);

              const fade = p.life > p.maxLife * 0.72 ? (p.maxLife - p.life) / (p.maxLife * 0.28) : 1;
              ctx.globalAlpha = Math.max(0, Math.min(1, fade));
              const ix = Math.round(p.x);
              const iy = Math.round(p.y);
              if (p.kind === 'apple') {
                ctx.fillStyle = '#7f1d1d';
                ctx.fillRect(ix - 2, iy - 2, 5, 5);
                ctx.fillStyle = p.color;
                ctx.fillRect(ix - 1, iy - 1, 3, 3);
                ctx.fillStyle = p.accent;
                ctx.fillRect(ix - 1, iy - 1, 1, 1);
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(ix, iy - 3, 2, 1);
              } else if (p.kind === 'snow') {
                ctx.fillStyle = p.color;
                if (p.size >= 2) {
                  ctx.fillRect(ix - 1, iy, 3, 1);
                  ctx.fillRect(ix, iy - 1, 1, 3);
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(ix, iy, 1, 1);
                } else {
                  ctx.fillRect(ix, iy, 2, 2);
                }
              } else if (p.kind === 'maple') {
                ctx.fillStyle = p.color;
                ctx.fillRect(ix - 1, iy, 3, 2);
                ctx.fillRect(ix, iy - 1, 2, 3);
                ctx.fillStyle = p.accent;
                ctx.fillRect(ix, iy, 1, 1);
              } else {
                ctx.fillStyle = p.color;
                ctx.fillRect(ix, iy, 3, 2);
                ctx.fillStyle = p.accent;
                ctx.fillRect(ix, iy, 1, 1);
              }
            }
          } finally {
            ctx.restore();
          }
          treeShakeParticlesRef.current = nextTreeFx;
        }

        // Autonomous cute companion pet speech/emote bubble (reacts to zone, weather, soaking & petting!)
        const isPettingNow = performance.now() < petHeartUntilRef.current;
        const petBubble = getActivePetBubbleText(
          {
            zone: s.zone,
            skyMode: s.skyMode,
            petName: s.pet.name,
            season: s.season,
            soaking: s.zone === 'hotspring' && s.soaking,
            musicOn: !s.bgmMuted,
            pettingActive: isPettingNow,
          },
          timeMs
        );
        if (petBubble) {
          drawPetSpeechBubble(ctx, pt.x, pt.y, petBubble, timeMs, isPettingNow);
        }

        // Player pixel emote pill + rising pixel particles (640x360 world pass, captured by Polaroid snapshots!)
        if (!shot && activeEmoteRef.current) {
          if (timeMs >= activeEmoteRef.current.expiresAt) {
            activeEmoteRef.current = null;
          } else {
            drawPlayerEmote(ctx, drawCharX, drawCharY, activeEmoteRef.current, timeMs);
          }
        }

        // Floating pixel Auto-Farm harvest/water popups right above tended crop plots (zero shadowBlur!)
        if (s.zone === 'farm' && farmPopupsRef.current.length > 0) {
          const nowP = performance.now();
          const alive: typeof farmPopupsRef.current = [];
          ctx.save();
          try {
            ctx.font = 'bold 6.2px "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const pop of farmPopupsRef.current) {
              const age = nowP - pop.createdAt;
              if (age > 1400) continue;
              alive.push(pop);
              const prog = age / 1400;
              const alpha = (prog < 0.15 ? prog / 0.15 : prog > 0.7 ? (1 - prog) / 0.3 : 1) * 0.9;
              const col = pop.plotIndex % 3;
              const row = Math.floor(pop.plotIndex / 3);
              const cx = 243 + col * 78;
              const cy = Math.round(212 + row * 30 - prog * 18);
              const tw = Math.ceil(measureOutdoorTextWidthCached(ctx, pop.text));
              const bw = Math.max(34, tw + 8);
              const bh = 10;
              const bx = Math.round(cx - bw / 2);
              const by = Math.round(cy - bh / 2);
              ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
              ctx.fillStyle = pop.border;
              ctx.fillRect(bx, by, bw, bh);
              ctx.fillStyle = pop.bg;
              ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
              ctx.fillStyle = pop.fg;
              ctx.fillText(pop.text, cx, cy + 0.5);
            }
          } finally {
            ctx.restore();
          }
          farmPopupsRef.current = alive;
        }

        // Native 1280x720 HiDPI crisp pixel-art atmosphere, koi fish, butterflies, sunbeams, rain & interactive fireworks!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderOutdoorHiResOverlay(ctx, {
          zone: s.zone,
          skyMode: s.zone === 'market' ? 'night' : s.skyMode,
          timeMs,
          musicPlaying: !s.bgmMuted,
          season: s.season,
        });
        updateAndRenderFireworks(ctx, HIRES_W, HIRES_H, dtMs);
        } finally {
          shot?.finish();
        }
      }
      } finally {
        inTick = false;
      }

      scheduleNext();
    };
    const syncLoopPauseState = () => {
      if (!mounted) return;
      if (isLoopPaused()) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingActionRef.current) pendingActionRef.current = null;
        avatarRef.current.moving = false;
        if (enteringRef.current) {
          clearPendingOutdoorTimers();
          setYardCharmToast(null);
          setLockHintToast(null);
          enteringRef.current = false;
          setEntering(false);
        }
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (!inTick && !raf) {
        lastFrameMsRef.current = performance.now();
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

  const handleSkyClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const loc = clientToSvgPoint(svg, e.clientX, e.clientY);
    if (!loc) return;
    launchFirework(loc.x / 640, loc.y / 360, undefined, !bgmStatus.muted);
  };

  const findHitNpcAtWorldPos = (locX: number, locY: number): TownNpcRuntime | null => {
    let best: TownNpcRuntime | null = null;
    let bestDist = Infinity;
    for (const n of npcsRef.current) {
      const dx = Math.abs(locX - n.x);
      // On the pond pier, prevent off-pier shoreline NPCs (e.g. 老木 on east shore or 团子 on south bank) from stealing pier clicks outside their tight sprite torso
      const offPierShoreNpc =
        zone === 'pond' && isOnPondPier(locX, locY) && !isOnPondPier(n.x, n.y);
      const inBox = offPierShoreNpc
        ? dx <= 14 && locY >= n.y - 44 && locY <= n.y + 8
        : dx <= 26 && locY >= n.y - 60 && locY <= n.y + 10;
      const dist = Math.hypot(locX - n.x, locY - (n.y - 22));
      if ((inBox || (!offPierShoreNpc && dist < 28)) && dist < bestDist) {
        best = n;
        bestDist = dist;
      }
    }
    return best;
  };

  const findHitNpcAtClient = (
    svg: SVGSVGElement,
    clientX: number,
    clientY: number
  ): TownNpcRuntime | null => {
    const loc = clientToSvgPoint(svg, clientX, clientY);
    if (!loc) return null;
    return findHitNpcAtWorldPos(loc.x, loc.y);
  };

  const triggerNpcInteraction = (hitNpc: TownNpcRuntime) => {
    if (!hintInteractedRef.current) {
      hintInteractedRef.current = true;
      if (hintWalkedRef.current) {
        dismissControlHint();
      }
    }
    const av = avatarRef.current;
    const side = av.x <= hitNpc.x ? -1 : 1;
    const meetX = Math.max(24, Math.min(616, hitNpc.x + side * 24));
    const meetY = hitNpc.y;
    walkThenTrigger(
      meetX,
      meetY,
      () => {
        // Intercept active Main Story quest NPC FIRST so story bubble opens cleanly without flashing an unrelated high-five toast (e.g. 阿东 vs 东东)!
        const activeStoryMarker = matchActiveMainStoryNpc(zone, hitNpc.id);
        const skipButlerProxy =
          zone === 'yard' &&
          hitNpc.id === 'fox_shopkeeper' &&
          Boolean(activeStoryMarker?.node.targetNpcIds.includes('dongdong')) &&
          !npcsRef.current.some((n) => n.id === 'dongdong' || n.id === 'cuicuisha');
        if (activeStoryMarker && activeStoryMarker.gateSatisfied && !skipButlerProxy) {
          soundEngine.playPageTurn();
          openMainStoryNode(activeStoryMarker.node.id, {
            xPct: (hitNpc.x / 640) * 100,
            yPct: (hitNpc.y / 360) * 100,
          });
          return;
        }

        const facingNpc: 'left' | 'right' = avatarRef.current.x <= hitNpc.x ? 'right' : 'left';
        const nowMs = performance.now();
        if (hitNpc.id === 'bear_scrub_master') {
          startPhysicalAction({
            kind: 'greet',
            x: avatarRef.current.x,
            y: avatarRef.current.y,
            facing: facingNpc,
            startedAt: nowMs,
            durationMs: 950,
            label:'与大熊师傅热血击掌',
            propId: 'bearMaster',
          });
          interactionVfxRef.current.spawnWarmEmbers(hitNpc.x, hitNpc.y - 6, 10);
          interactionVfxRef.current.spawnHeartBurst(
            hitNpc.x,
            hitNpc.y - 10,
            8,
            '大熊师傅：哈哈！击掌松松筋骨～'
          );
        } else if (hitNpc.id === 'fox_shopkeeper') {
          startPhysicalAction({
            kind: 'greet',
            x: avatarRef.current.x,
            y: avatarRef.current.y,
            facing: facingNpc,
            startedAt: nowMs,
            durationMs: 900,
            label:'与阿东元气击掌',
            propId: 'adong',
          });
          interactionVfxRef.current.spawnHeartBurst(
            hitNpc.x,
            hitNpc.y - 8,
            8,
            '阿东：击掌！今天也要元气满满～'
          );
        } else {
          startPhysicalAction({
            kind: 'greet',
            x: avatarRef.current.x,
            y: avatarRef.current.y,
            facing: facingNpc,
            startedAt: nowMs,
            durationMs: 900,
            label:`与${hitNpc.name}挥手打招呼`,
            propId: hitNpc.id,
          });
          interactionVfxRef.current.spawnHeartBurst(
            hitNpc.x,
            hitNpc.y - 8,
            7,
            `★ ${hitNpc.name}：击掌成功！元气满满～`
          );
        }

        const dlg = getNpcDialogue(hitNpc, skyMode);
        const friendId = resolveFriendBondId(hitNpc.id);
        let finalDialogueText = dlg.text;
        if (skyMode !== 'night') {
          const giftSuffixMatch = finalDialogueText.match(/（每日初次问候奖励：[^）]*）$/);
          const preservedGiftSuffix = giftSuffixMatch ? giftSuffixMatch[0] : '';
          if (
            hitNpc.id === 'calico_gardener' &&
            /这场细雨|绵绵细雨|下雨|听雨/.test(finalDialogueText)
          ) {
            finalDialogueText = `喵呜～微风吹过的时候最适合在花坛边打理花草，不管是晴天还是细雨，泥土松软、花瓣透亮的样子都让人想在树荫下打个盹喵～${preservedGiftSuffix}`;
          } else if (
            hitNpc.id === 'otter_painter' &&
            /下雨天|雨点|雨雾|下雨/.test(finalDialogueText)
          ) {
            finalDialogueText = `不管是晴天还是细雨，画水彩最迷人的都是水分与光影的晕染——微风拂过绒溪水面时，调出来的湖蓝色最有诗意啦！${preservedGiftSuffix}`;
          }
        }
        if (friendId) {
          const congratLine =
            getDynamicFriendCongratLine(friendId, character.nickname) ??
            getMainStoryFriendLine(friendId, character.nickname);
          if (congratLine) {
            const greetCount = friendCongratCountRef.current[friendId] ?? 0;
            friendCongratCountRef.current[friendId] = greetCount + 1;
            if (greetCount % 3 === 0) {
              const giftSuffix =
                dlg.dailyGiftCoins && dlg.dailyGiftCoins > 0
                  ? `（每日初次问候奖励：+${dlg.dailyGiftCoins} 蜜罐币已送达！）`
                  : '';
              finalDialogueText = `${congratLine}${giftSuffix}`;
            }
          }
        }
        // Joyful reactive true 8-frame cheer emote on named friends when greeted!
        triggerTownNpcReaction(hitNpc, 'cheer_joy', 2400);
        if (hitNpc.id === 'cuicuisha' || hitNpc.id === 'dongdong') {
          const partnerId = hitNpc.id === 'cuicuisha' ? 'dongdong' : 'cuicuisha';
          const partnerNpc = npcsRef.current.find((n) => n.id === partnerId);
          if (partnerNpc) triggerTownNpcReaction(partnerNpc, 'cheer_joy', 2400);
        }
        if (dlg.dailyGiftCoins && dlg.dailyGiftCoins > 0) {
          const credit = tryAddTownHoneyCoins(dlg.dailyGiftCoins, {
            skipArcadeMultiplier: true,
          });
          setHoneyCoins(credit.coins);
          if (credit.ok) {
            soundEngine.playSecretUnlock();
          } else {
            revertDailyNpcGift(dlg.dailyGiftPrevDate ?? null);
            finalDialogueText = finalDialogueText.replace(
              /（(?:温泉元气|每日初次)问候奖励：[^）]*）$/,
              '（钱包存档写入失败，本次问候奖励未入账，请清理存储空间后重新对话领取！）'
            );
            soundEngine.playHurt();
          }
        } else {
          soundEngine.playHeal();
        }
        const actionMap: Record<string, (() => void) | undefined> = {
          arcade: () => {
            setDialogue(null);
            onOpenArcade?.();
          },
          dungeon: () => {
            setDialogue(null);
            onChangeZone('dungeon');
          },
          map: () => {
            setDialogue(null);
            onOpenMap();
          },
          fireworks: () => {
            setDialogue(null);
            launchFireworkShow(6, !stateRef.current.bgmMuted);
          },
          guide: () => {
            setDialogue(null);
            onOpenGuide?.();
          },
          study: () => {
            setDialogue(null);
            if (onOpenCSQuiz) onOpenCSQuiz();
            else onOpenPomodoro?.();
          },
        };
        const seasideUnlocked = getWorldZoneLockInfo('seaside').unlocked;
        const auroraUnlocked = getWorldZoneLockInfo('aurora').unlocked;
        const mapleUnlocked = getWorldZoneLockInfo('maple_town').unlocked;
        const coralUnlocked = getWorldZoneLockInfo('coral_island').unlocked;
        const allOuterUnlocked =
          seasideUnlocked && auroraUnlocked && mapleUnlocked && coralUnlocked;

        const lockGiftSuffixMatch = finalDialogueText.match(/（每日初次问候奖励：[^）]*）$/);
        const preservedLockGiftSuffix = lockGiftSuffixMatch ? lockGiftSuffixMatch[0] : '';
        if (!allOuterUnlocked && /一键直达四大外域城镇/.test(finalDialogueText)) {
          finalDialogueText = `立正！森林车站时刻表已就位！打开世界地图可以查看小镇六大户外景区，并追踪海滨、极光雪松镇、赤枫古镇、珊瑚珍珠岛四大外域专线的解锁进度哦！${preservedLockGiftSuffix}`;
        } else if (!auroraUnlocked && /通往极光雪镇的专线也一路绿灯/.test(finalDialogueText)) {
          finalDialogueText = `雪夜执勤最考验意志力！道岔防冻装置运转正常，等推进主线解除北境迷雾后，通往极光雪松镇的专线就能准点发车啦！${preservedLockGiftSuffix}`;
        }

        let finalActionLabel = dlg.actionLabel;
        if (dlg.actionKey === 'map' && finalActionLabel) {
          if (!auroraUnlocked && /极光雪镇|极光雪松镇/.test(finalActionLabel)) {
            finalActionLabel = '查看世界地图与解锁进度';
          } else if (!mapleUnlocked && /赤枫古镇/.test(finalActionLabel)) {
            finalActionLabel = '查看世界地图与解锁进度';
          } else if (!seasideUnlocked && /海滨/.test(finalActionLabel)) {
            finalActionLabel = '查看世界地图与解锁进度';
          } else if (!coralUnlocked && /珊瑚/.test(finalActionLabel)) {
            finalActionLabel = '查看世界地图与解锁进度';
          } else if (
            !allOuterUnlocked &&
            zone === 'station' &&
            /世界地图传送|世界地图出发|打开世界地图/.test(finalActionLabel)
          ) {
            finalActionLabel = '查看世界地图与解锁进度';
          }
        }

        setDialogue({
          speaker: dlg.speaker,
          emoji: '◆',
          text: finalDialogueText,
          actionLabel: finalActionLabel,
          onAction: dlg.actionKey ? actionMap[dlg.actionKey] : undefined,
          npcId: hitNpc.id,
        });
      },
      36
    );
  };

  const handleStageSvgMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const targetEl = e.target as Element | null;
    if (targetEl?.closest?.('[data-outdoor-tag="true"]')) {
      hoveredNpcIdRef.current = null;
      hoverCanvasPosRef.current = null;
      return;
    }
    let rect = stageSvgRectRef.current;
    if (rect.width <= 0 || rect.height <= 0) {
      rect = refreshStageSvgRect(e.currentTarget);
    }
    if (rect.width <= 0 || rect.height <= 0) {
      hoveredNpcIdRef.current = null;
      hoverCanvasPosRef.current = null;
      return;
    }
    const locX = ((e.clientX - rect.left) / rect.width) * 640;
    const locY = ((e.clientY - rect.top) / rect.height) * 360;
    hoverCanvasPosRef.current = { x: locX, y: locY };
    const hitNpc = findHitNpcAtWorldPos(locX, locY);
    hoveredNpcIdRef.current = hitNpc ? hitNpc.id : null;
    if (hitNpc) {
      setHovered((prev) => (prev !== null ? null : prev));
    }
  };

  const isSceneClickBlocked = () =>
    Boolean(
      enteringRef.current ||
        dialogue ||
        emotePickerOpen ||
        activeCameo ||
        fishingModalOpen ||
        stationBoardOpen ||
        k404LoungeOpen ||
        entranceConfirm ||
        mobileMenuOpen ||
        externalDialogOpen
    ) ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    getFreshVisibleDialogs(true).some((el) => !el.closest('[data-outdoor-inline-dialog]')) ||
    getActiveStoryCutscene().active;

  const handleStageSvgClickCapture = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isSceneClickBlocked()) {
      e.stopPropagation();
      e.preventDefault();
      const onlyDialogueOpen =
        !enteringRef.current &&
        Boolean(dialogue) &&
        !emotePickerOpen &&
        !activeCameo &&
        !fishingModalOpen &&
        !stationBoardOpen &&
        !k404LoungeOpen &&
        !entranceConfirm &&
        !mobileMenuOpen &&
        !externalDialogOpen &&
        document.documentElement.dataset.titleScreenOpen !== 'true' &&
        !getFreshVisibleDialogs(true).some((el) => !el.closest('[data-outdoor-inline-dialog]')) &&
        !getActiveStoryCutscene().active;
      if (onlyDialogueOpen) {
        if (dialogueTypingRef.current) {
          setDialogueReveal((n) => n + 1);
        } else {
          soundEngine.playClick();
          setDialogue(null);
        }
      }
      return;
    }
    const targetEl = e.target as Element | null;
    // Explicit clickable floating tag pills & physical entrance portal archways always keep top priority
    if (
      targetEl?.closest?.('[data-outdoor-tag="true"]') ||
      targetEl?.closest?.('[data-outdoor-portal="true"]')
    ) {
      return;
    }
    // Direct overworld Lore Scroll pickups & golden [!] Main Story ground spots take top priority
    const loc = clientToSvgPoint(e.currentTarget, e.clientX, e.clientY);
    if (loc) {
      if (!getActiveStoryCutscene().active) {
        // Also support clicking lifted Lore Scrolls whose visual was raised above an NPC nameplate
        const lorePickups = getUncollectedLorePickupsForZone(zone);
        for (const item of lorePickups) {
          const liftedY = resolveLiftedLoreBaseY(item.spot, npcsRef.current);
          if (Math.hypot(loc.x - item.spot.x, loc.y - (liftedY - 10)) <= 24) {
            soundEngine.playSecretUnlock();
            triggerLorePickupInWorld(item.egg.id);
            e.stopPropagation();
            e.preventDefault();
            return;
          }
        }
        // Check resolved Main Story beacon (e.g. Yard cabin doorway `主线 · 敲门唤东东` or present 东东/脆脆鲨)
        const beacon = resolveOutdoorStoryBeacon(zone, npcsRef.current);
        if (beacon) {
          const hitCircle = Math.hypot(loc.x - beacon.x, loc.y - (beacon.y - 16)) <= 32;
          const hitBeaconTop =
            Math.abs(loc.x - beacon.x) <= 46 &&
            loc.y >= beacon.y - (beacon.npcNear ? 96 : 78) &&
            loc.y <= beacon.y - (beacon.npcNear ? 48 : 34);
          if (hitCircle || hitBeaconTop) {
            if (beacon.spot.gateSatisfied) {
              soundEngine.playPageTurn();
              openMainStoryNode(beacon.spot.node.id, {
                xPct: (beacon.x / 640) * 100,
                yPct: (beacon.y / 360) * 100,
              });
            } else if (beacon.spot.node.gate.type !== 'none') {
              soundEngine.playClick();
              triggerMainStoryWayfindZone(beacon.spot.node.gate.targetZone);
            }
            e.stopPropagation();
            e.preventDefault();
            return;
          }
        }
        const beaconRelocated = Boolean(
          beacon && (beacon.x !== beacon.spot.x || beacon.y !== beacon.spot.y)
        );
        if (!beaconRelocated && tryInteractZoneStoryOrLore(zone, loc.x, loc.y)) {
          e.stopPropagation();
          e.preventDefault();
          return;
        }
      }
    }
    // Standing or wandering Town NPCs ALWAYS win over underlying dock/bench/prop hitboxes!
    const hitNpc = findHitNpcAtClient(e.currentTarget, e.clientX, e.clientY);
    if (hitNpc) {
      e.stopPropagation();
      e.preventDefault();
      triggerNpcInteraction(hitNpc);
    }
  };

  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (isSceneClickBlocked()) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const loc = clientToSvgPoint(svg, e.clientX, e.clientY);
    if (!loc) return;
    // Clicking directly on a wandering Town NPC walks over for a physical high-five/wave + hearts + conversation!
    const hitNpc = findHitNpcAtClient(svg, e.clientX, e.clientY);
    if (hitNpc) {
      triggerNpcInteraction(hitNpc);
      return;
    }
    // Clicking directly on the roaming pet outdoors triggers physical cuddle hop + floating hearts!
    const petPos = petRef.current;
    if (Math.hypot(loc.x - petPos.x, loc.y - (petPos.y - 12)) < 26) {
      soundEngine.playCatMeow();
      petHeartUntilRef.current = performance.now() + 2200;
      petPos.state = 'happy';
      const facingPet: 'left' | 'right' = avatarRef.current.x <= petPos.x ? 'right' : 'left';
      startPhysicalAction({
        kind: 'pet_cuddle',
        x: avatarRef.current.x,
        y: avatarRef.current.y,
        facing: facingPet,
        startedAt: performance.now(),
        durationMs: 850,
        label:`摸摸${pet.name}`,
      });
      interactionVfxRef.current.spawnHeartBurst(petPos.x, petPos.y - 6, 6,`${pet.name}开心蹭蹭！`);
      return;
    }
    // Empty floor click immediately stands up / clears active pose before walking!
    if (activeActionRef.current || pendingActionRef.current) {
      clearActiveAction(true);
    }
    const colMap = getOutdoorZoneCollision(zone, stateRef.current.builtProjects);
    if (!isPositionWalkable(loc.x, loc.y, colMap)) {
      if (zone === 'pond' && loc.x < 495 && loc.y < 314) {
        soundEngine.playLampSwitch(false);
        setDialogue({
          speaker: '绒溪鱼塘',
          emoji:'◆',
          text: '池塘水很深，不能直接踩进水里哦！可以沿着右边的木栈桥走上去小坐打水漂或钓鱼～',
        });
        return;
      }
    }
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, loc.x, loc.y, colMap, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const handleEnterCabin = () => {
    if (enteringRef.current || entering) return;
    enteringRef.current = true;
    keysRef.current.clear();
    clearGamepadDirs();
    pathQueueRef.current = [];
    pendingActionRef.current = null;
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    setEntering(true);
    scheduleOutdoorTimeout(() => {
      enteringRef.current = false;
      setEntering(false);
      onChangeZone('living');
    }, 440);
  };

  const handleEnterBarn = () => {
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('barn');
  };

  const handleEnterWindmill = () => {
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('windmill');
  };

  const handleEnterTavern = () => {
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('tavern_interior');
  };

  const handleEnterMagicShop = () => {
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('magic_shop_interior');
  };

  const handleEnterRamen = () => {
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('ramen_interior');
  };

  // ---- ZONE 1: YARD (小屋庭院) PHYSICAL INTERACTIONS ----
  const handleShakeYardTree = () => {
    setDialogue(null);
    walkThenTrigger(490, 246, () => {
      const curSeason = stateRef.current.season;
      const meta = YARD_TREE_SEASON_META[curSeason];
      const charmClaim = claimDailyYardCharm();
      let blessedToday = false;
      if (charmClaim.claimed) {
        const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
        setHoneyCoins(credit.coins);
        if (credit.ok) {
          blessedToday = true;
          soundEngine.playEasterEggChime();
          interactionVfxRef.current.spawnSparkBurst(544, 188, '#fde047', 16);
          setYardCharmToast({ text: meta.blessingToast, coins: credit.appliedDelta });
        } else {
          restoreDailyYardCharm(charmClaim.prevValue);
          soundEngine.playHurt();
          setYardCharmToast({
            text: '钱包存档写入失败，今日摇树赐福奖励暂未入账，请清理存储空间后重试！',
            coins: 0,
          });
        }
        if (yardCharmTimerRef.current !== null) {
          window.clearTimeout(yardCharmTimerRef.current);
        }
        yardCharmTimerRef.current = window.setTimeout(() => {
          setYardCharmToast(null);
          yardCharmTimerRef.current = null;
        }, 3800);
      } else {
        soundEngine.playHeal();
      }
      const feedbackPill = blessedToday ? meta.blessingPill : meta.toastText;
      const pillTone = blessedToday ? '#fef08a' : meta.pillColor;
      startPhysicalAction({
        kind: 'shake_tree',
        x: 490,
        y: 246,
        facing: 'right',
        startedAt: performance.now(),
        durationMs: 950,
        label: meta.actionLabel,
        propId: 'sakuraTree',
      });
      if (curSeason === 'spring') {
        interactionVfxRef.current.spawnPetalShower(544, 210, 24, feedbackPill);
      } else if (curSeason === 'summer') {
        const leafCols = ['#22c55e', '#4ade80', '#16a34a', '#86efac'];
        for (let i = 0; i < 18; i++) {
          treeShakeParticlesRef.current.push({
            kind: 'leaf',
            x: 544 + (Math.random() - 0.5) * 74,
            y: 176 + (Math.random() - 0.5) * 32,
            vx: -10 + Math.random() * 24,
            vy: 14 + Math.random() * 16,
            gravity: 8,
            life: 0,
            maxLife: 1.7 + Math.random() * 0.9,
            color: leafCols[i % leafCols.length],
            accent: '#dcfce7',
            phase: Math.random() * 6.28,
            size: 2,
          });
        }
        for (let i = 0; i < 6; i++) {
          treeShakeParticlesRef.current.push({
            kind: 'apple',
            x: 522 + i * 9 + (Math.random() - 0.5) * 6,
            y: 178 + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 22,
            vy: -12 - Math.random() * 14,
            gravity: 135,
            life: 0,
            maxLife: 1.9 + Math.random() * 0.6,
            color: i % 2 === 0 ? '#ef4444' : '#dc2626',
            accent: '#fecaca',
            phase: Math.random() * 6.28,
            size: 3,
          });
        }
        interactionVfxRef.current.spawnFeedbackPill(544, 164, feedbackPill, pillTone);
      } else if (curSeason === 'autumn') {
        const mapleCols = ['#dc2626', '#ef4444', '#f97316', '#f59e0b', '#fde047'];
        for (let i = 0; i < 26; i++) {
          treeShakeParticlesRef.current.push({
            kind: 'maple',
            x: 544 + (Math.random() - 0.5) * 78,
            y: 174 + (Math.random() - 0.5) * 30,
            vx: -12 + Math.random() * 28,
            vy: 13 + Math.random() * 15,
            gravity: 6,
            life: 0,
            maxLife: 1.9 + Math.random() * 1.1,
            color: mapleCols[i % mapleCols.length],
            accent: '#fef08a',
            phase: Math.random() * 6.28,
            size: 2,
          });
        }
        interactionVfxRef.current.spawnFeedbackPill(544, 164, feedbackPill, pillTone);
      } else {
        const snowCols = ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc'];
        for (let i = 0; i < 26; i++) {
          treeShakeParticlesRef.current.push({
            kind: 'snow',
            x: 544 + (Math.random() - 0.5) * 78,
            y: 172 + (Math.random() - 0.5) * 32,
            vx: -8 + Math.random() * 18,
            vy: 10 + Math.random() * 14,
            gravity: 4,
            life: 0,
            maxLife: 2.0 + Math.random() * 1.1,
            color: snowCols[i % snowCols.length],
            accent: '#ffffff',
            phase: Math.random() * 6.28,
            size: i % 3 === 0 ? 2 : 1,
          });
        }
        interactionVfxRef.current.spawnFeedbackPill(544, 164, feedbackPill, pillTone);
      }
    });
  };

  const handleInteractYardFountain = () => {
    setDialogue(null);
    walkThenTrigger(
      158,
      288,
      () => {
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'coin_toss',
          x: 158,
          y: 288,
          facing: 'left',
          startedAt: performance.now(),
          durationMs: 1100,
          label: '向庭院星辉喷泉许愿',
          propId: 'yardFountain',
        });
        interactionVfxRef.current.spawnCoinToss(158, 288, 122, 258);
        scheduleOutdoorTimeout(() => {
          const reward = claimDailyActivityReward('landmark_fountain_wish', 8, 1);
          soundEngine.playHeal();
          if (reward.granted) {
            setHoneyCoins(reward.coinsTotal);
            interactionVfxRef.current.spawnSparkBurst(
              122,
              242,
              '#38bdf8',
              18,
              `星辉喷泉泛起七彩水花！每日许愿 +${reward.coinsEarned} 蜜罐币`
            );
          } else {
            interactionVfxRef.current.spawnSparkBurst(
              122,
              242,
              '#7dd3fc',
              14,
              '星辉水花映出温柔祝福，每日生活收益 +10% 持续生效中！'
            );
          }
        }, 680);
      },
      32
    );
  };

  const handleInteractYardMonument = () => {
    setDialogue(null);
    walkThenTrigger(
      526,
      288,
      () => {
        soundEngine.playSecretUnlock();
        triggerPlayerEmote('sparkle');
        const builtCount = builtProjects.length;
        interactionVfxRef.current.spawnSparkBurst(
          562,
          224,
          '#fde047',
          22,
          `福瑞荣耀金像熠熠生辉！（已竣工 ${builtCount}/5 座小镇地标）`
        );
        setDialogue({
          speaker: '福瑞荣耀金像',
          emoji:'◆',
          text: `镀金底座镌刻着小镇建设者的荣誉徽章（已落成 ${builtCount}/5 座繁荣地标）。当前已永久激活【全地牢冒险 +1 生命上限 & +10% 金币掉落】祝福！`,
          actionLabel: onOpenPassport ? '查看城镇繁荣手账' : undefined,
          onAction: onOpenPassport
            ? () => {
                setDialogue(null);
                onOpenPassport();
              }
            : undefined,
        });
      },
      34
    );
  };

  const handleCycleGarlandMode = () => {
    setDialogue(null);
    const nextMode = ((garlandModeRef.current + 1) % 3) as 0 | 1 | 2;
    setGarlandMode(nextMode);
    garlandModeRef.current = nextMode;
    soundEngine.playClick();
    const modeNames: Record<0 | 1 | 2, string> = {
      0: '暖金常亮模式',
      1: '星河呼吸模式',
      2: '夜市派对彩灯模式',
    };
    const sparkCols: Record<0 | 1 | 2, string> = {
      0: '#fde047',
      1: '#7dd3fc',
      2: '#f472b6',
    };
    interactionVfxRef.current.spawnSparkBurst(
      198,
      200,
      sparkCols[nextMode],
      14,
      `星穹暖灯串已切换为【${modeNames[nextMode]}】`
    );
    interactionVfxRef.current.spawnSparkBurst(442, 200, sparkCols[nextMode], 10);
  };

  const handleInteractSakuraGazebo = () => {
    setDialogue(null);
    walkThenTrigger(
      HOTSPRING_GAZEBO_CX,
      292,
      () => {
        soundEngine.playHeal();
        const reward = claimDailyActivityReward('landmark_gazebo_tea', 8, 1);
        startPhysicalAction({
          kind: 'sip_tea',
          x: HOTSPRING_GAZEBO_CX,
          y: 290,
          facing: 'left',
          startedAt: performance.now(),
          durationMs: 2600,
          label: '在樱花温泉茶亭品饮热抹茶',
          propId: 'sakuraGazebo',
          cupColor: '#4ade80',
        });
        if (reward.granted) {
          setHoneyCoins(reward.coinsTotal);
          interactionVfxRef.current.spawnSparkBurst(
            HOTSPRING_GAZEBO_CX,
            232,
            '#f9a8d4',
            18,
            `樱花树下慢品热抹茶！每日品茶 +${reward.coinsEarned} 蜜罐币（烹饪自动 +1 地牢便当）`
          );
        } else {
          interactionVfxRef.current.spawnSparkBurst(
            HOTSPRING_GAZEBO_CX,
            232,
            '#fbcfe8',
            14,
            '樱瓣随风落入茶盏，暖意绵长（烹饪自动 +1 份地牢行前便当生效中）'
          );
        }
      },
      36
    );
  };

  const handleSitYardBench = () => {
    setDialogue(null);
    walkThenTrigger(528, 274, () => {
      const meta = YARD_TREE_SEASON_META[stateRef.current.season];
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 528,
          y: 263,
          facing: 'left',
          startedAt: performance.now(),
          label: meta.benchLabel,
          propId: 'yardBench',
          secondaryLabel: meta.benchSecondary,
        },
        handleShakeYardTree
      );
      interactionVfxRef.current.spawnFeedbackPill(528, 232,'微风拂面，好惬意～', meta.pillColor);
    });
  };

  const handleTapMailbox = (openQuestsDirect = false) => {
    walkThenTrigger(
      398,
      278,
      () => {
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'pet_cuddle',
          x: 398,
          y: 278,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 700,
          label:'查看红邮筒',
          propId: 'mailbox',
        });
        interactionVfxRef.current.spawnSparkBurst(400, 244,'#fde047', 12,'信箱闪烁暖光！');
        if (openQuestsDirect && onOpenDailyQuests) {
          onOpenDailyQuests();
          return;
        }
        setDialogue({
          speaker: '门前小红邮筒',
          emoji:'◆',
          text: EDITION.hasStudyFeatures
            ? `叮咚！信箱里躺着新鲜来信～ 屋里共有 ${stats?.noteCount ?? 0} 篇笔记、${stats?.resourceCount ?? 0} 份资料、${stats?.gameCount ?? 0} 个游戏名片。想翻看访客留言还是每日悬赏？`
            : '叮咚！信箱里躺着新鲜来信～ 来自福瑞小镇访客们的明信片与今日悬赏委托都在这里，想翻看访客留言还是每日悬赏？',
          actionLabel: onOpenGuestbook
            ?'打开访客留言板'
            : onOpenDailyQuests
            ?'查看今日悬赏'
            : undefined,
          onAction: onOpenGuestbook
            ? () => {
                setDialogue(null);
                onOpenGuestbook();
              }
            : onOpenDailyQuests
            ? () => {
                setDialogue(null);
                onOpenDailyQuests();
              }
            : undefined,
        });
      },
      30
    );
  };

  // ---- ZONE 2: POND (绒溪鱼塘) PHYSICAL INTERACTIONS ----
  const handleSkipPondStone = () => {
    setDialogue(null);
    soundEngine.playClick();
    startPhysicalAction({
      kind: 'skip_stone',
      x: 398,
      y: 264,
      facing: 'left',
      startedAt: performance.now(),
      durationMs: 950,
      label:'池塘打水漂中',
      propId: 'pondBench',
    });
    interactionVfxRef.current.spawnSkipStone(386, 276, -1);
    scheduleOutdoorTimeout(() => soundEngine.playHeal(), 260);
  };

  const handleSitPondDock = () => {
    setDialogue(null);
    walkThenTrigger(414, 265, () => {
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 414,
          y: 265,
          facing: 'left',
          startedAt: performance.now(),
          label:'坐看锦鲤戏水',
          propId: 'pondBench',
          secondaryLabel:'打水漂',
        },
        handleSkipPondStone
      );
      interactionVfxRef.current.spawnFeedbackPill(414, 232,'脚尖轻点清凉池水～','#7dd3fc');
    });
  };

  // ---- ZONE 3: FARM (像素农场) PHYSICAL INTERACTIONS ----
  const handleSitFarmBench = () => {
    setDialogue(null);
    walkThenTrigger(592, 262, () => {
      soundEngine.playClick();
      startPhysicalAction({
        kind: 'sit',
        x: 592,
        y: 249,
        facing: 'left',
        startedAt: performance.now(),
        label:'农场长椅看风车',
        propId: 'farmBench',
      });
      interactionVfxRef.current.spawnFeedbackPill(592, 218,'悠闲看着风车缓缓转动～','#fef08a');
    });
  };

  const handlePetFarmChicken = () => {
    setDialogue(null);
    walkThenTrigger(166, 276, () => {
      soundEngine.playCatMeow();
      startPhysicalAction({
        kind: 'pet_cuddle',
        x: 166,
        y: 276,
        facing: 'left',
        startedAt: performance.now(),
        durationMs: 850,
        label:'逗逗农场小鸡',
      });
      interactionVfxRef.current.spawnHeartBurst(166, 256, 6,'咯咯哒！小鸡开心蹦起来啦～');
    });
  };

  const handleCropClick = (idx: number) => {
    const res = interactFarmPlot(idx);
    setFarmState(res.state);
    setHoneyCoins(res.coinsTotal);
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const plotCx = 243 + col * 78;
    const plotCy = 222 + row * 30;
    const etaText = res.remainingToMatureMs ? formatDurationZh(res.remainingToMatureMs) : '';
    const batchDurationText = formatDurationZh(
      getCropBatchDurationMs(res.crop, res.state.hasSprinkler)
    );
    if (res.action === 'watered') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnSparkBurst(plotCx, plotCy,'#38bdf8', 10,'清甜山泉浇灌！');
      setDialogue({
        speaker: `像素农场 · ${res.crop.name}`,
        emoji:'◆',
        text:
          res.plot.stage === 1
            ? `浇了清甜山泉水，「${res.crop.name}」顺利抽叶进入成长阶段啦！预计还需 ${etaText} 成熟（整批周期 ${batchDurationText}）～`
            : `「${res.crop.name}」已经结出饱满果实！快点击收获赚取 ${res.crop.sellCoins} 蜜罐币！`,
      });
    } else if (res.action === 'boosted') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnSparkBurst(plotCx, plotCy,'#7dd3fc', 10,'加速生长 -30分！');
      setDialogue({
        speaker: `像素农场 · 贴心浇水加速 (-30分)`,
        emoji: '✦',
        text: `给「${res.crop.name}」浇了一桶清甜山泉水，加速了 30 分钟生长！距离成熟预计还需 ${etaText}（开启「一键托管」后离线也会按 ${batchDurationText} 周期自动收卖补种）。`,
      });
    } else if (res.action === 'already_watered') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnFeedbackPill(plotCx, plotCy - 12,'土壤湿润润的～','#86efac');
      setDialogue({
        speaker: `像素农场 · ${res.crop.name}`,
        emoji:'◆',
        text: `这块田本阶段已经浇过水啦～土壤湿润润的，距离成熟预计还需 ${etaText}（安装洒水器可提速 1.5× 哦）。`,
      });
    } else if (res.action === 'harvested') {
      soundEngine.playSecretUnlock();
      interactionVfxRef.current.spawnSparkBurst(
        plotCx,
        plotCy,
        '#fde047',
        14,
        `★ ${res.crop.name}丰收 +${res.coinsEarned} 蜜罐币!`
      );
      setDialogue({
        speaker: `农场丰收！+${res.coinsEarned} 蜜罐币`,
        emoji: '★',
        text: `收获了成熟的「${res.crop.name}」（净赚 ${res.netCoins >= 0 ? `+${res.netCoins}` : res.netCoins} 蜜罐币）！已自动补种下一茬作物（预计 ${etaText} 后成熟，累计丰收 ${res.state.totalHarvested} 次）`,
      });
    }
  };

  const handleCastFishing = () => {
    clearActiveAction(true);
    soundEngine.playClick();
    setDialogue(null);
    setFishingModalOpen(true);
  };

  // ---- ZONE 5: HOTSPRING (樱花温泉) PHYSICAL INTERACTIONS ----
  const handleSitSpringBench = () => {
    setDialogue(null);
    walkThenTrigger(444, 282, () => {
      soundEngine.playHeal();
      startPhysicalAction(
        {
          kind: 'sip_tea',
          x: 444,
          y: 269,
          facing: 'left',
          startedAt: performance.now(),
          label:'泡完汤喝冰牛奶',
          propId: 'springBench',
          cupColor: '#fff7ed',
          secondaryLabel:'去泡温泉',
        },
        handleToggleSoak
      );
      interactionVfxRef.current.spawnFeedbackPill(444, 238,'冰镇果味牛奶好爽口！','#fef08a');
    });
  };

  const handleToggleSoak = () => {
    setDialogue(null);
    if (soaking || isInsideOnsenPool(avatarRef.current.x, avatarRef.current.y)) {
      clearActiveAction(true);
      // Walk smoothly out onto the right hinoki step deck (auto-redresses on exit!)
      walkThenTrigger(356, 266, () => {}, 10);
      return;
    }
    // Walk smoothly into the steaming Sakura Onsen pool center (auto-undresses on entry & stays freely walkable!)
    soundEngine.playWaterSplash();
    walkThenTrigger(220, 248, () => {}, 12);
  };

  const handleStargaze = () => {
    walkThenTrigger(
      458,
      242,
      () => {
        soundEngine.playSecretUnlock();
        const star = STAR_CONSTELLATIONS[Math.floor(Math.random() * STAR_CONSTELLATIONS.length)];
        const res = recordStarDiscovery(star.id);
        const clueRes = discoverTreasureClue('hotspring_lantern');
        setHoneyCoins(getTownHoneyCoins());
        startPhysicalAction(
          {
            kind: 'telescope_peek',
            x: 458,
            y: 242,
            facing: 'right',
            startedAt: performance.now(),
            label:`观星中 · ${star.name}`,
            propId: 'stargaze',
            secondaryLabel:'换颗星看',
          },
          handleStargaze
        );
        interactionVfxRef.current.spawnSparkBurst(
          488,
          160,
          '#fde047',
          12,
          `发现 ${star.name}！`
        );
        setDialogue({
          speaker: `观星发现：${star.name}${res.isNew ? ` (NEW +${star.rewardCoins} 蜜罐币)` : ''}`,
          emoji: '✦',
          text: `${star.desc}（已点亮 ${res.meta.discoveredStars.length}/${STAR_CONSTELLATIONS.length} 个像素星座！${clueRes.newlyFound ? ` 顺便记下了星穹线索①！` : ''}）`,
        });
      },
      34
    );
  };

  // ---- ZONE 4: STATION (森林车站) PHYSICAL INTERACTIONS ----
  const handleRingStationBell = () => {
    setDialogue(null);
    walkThenTrigger(
      318,
      258,
      () => {
        soundEngine.playBellChime();
        startPhysicalAction({
          kind: 'bell_ring',
          x: 318,
          y: 258,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 850,
          label:'敲响车站黄铜铃',
          propId: 'bell',
        });
        interactionVfxRef.current.spawnBellWave(318, 206,'叮当——信号传向森林！');
        handleSummonTrain();
      },
      28
    );
  };

  const handleSitStationBench = () => {
    setDialogue(null);
    walkThenTrigger(258, 256, () => {
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 258,
          y: 240,
          facing: 'right',
          startedAt: performance.now(),
          label:'月台候车听风中',
          propId: 'stationBench',
          secondaryLabel:'摇铃招车',
        },
        handleRingStationBell
      );
      interactionVfxRef.current.spawnFeedbackPill(258, 208,'悠闲等车听林间清风～','#bae6fd');
    });
  };

  const handleVisitStationAgent = () => {
    setDialogue(null);
    walkThenTrigger(
      232,
      258,
      () => {
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'greet',
          x: 232,
          y: 258,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 800,
          label:'与售票员阿鸮打招呼',
          propId: 'stationAgent',
        });
        interactionVfxRef.current.spawnSparkBurst(232, 198,'#fde047', 12,'阿鸮咔嚓盖好车票章！');
        setTrainSkin(getEquippedTrainSkin());
        setStationBoardOpen(true);
      },
      30
    );
  };

  const handleUseVendingMachine = () => {
    setDialogue(null);
    walkThenTrigger(
      417,
      264,
      () => {
        soundEngine.playSecretUnlock();
        const drinks: Array<{ name: string; color: string }> = [
          { name:'冰镇草莓牛奶', color:'#fbcfe8'},
          { name:'像素宇治抹茶', color:'#bbf7d0'},
          { name:'气泡柠檬苏打', color:'#fef08a'},
          { name:'热焦糖拿铁', color:'#fed7aa'},
        ];
        const picked = drinks[Math.floor(Math.random() * drinks.length)];
        interactionVfxRef.current.spawnSparkBurst(417, 232,'#38bdf8', 12,`掉落 ${picked.name}！`);
        startPhysicalAction({
          kind: 'sip_tea',
          x: 417,
          y: 266,
          facing: 'left',
          startedAt: performance.now(),
          label:`畅饮 ${picked.name}`,
          cupColor: picked.color,
        });
      },
      28
    );
  };

  // ---- ZONE 6: NIGHT MARKET (福瑞夜市) PHYSICAL INTERACTIONS ----
  const handleTossFountainCoin = () => {
    setDialogue(null);
    const standX = avatarRef.current.x <= 378 ? 332 : 424;
    const standY = 298;
    walkThenTrigger(
      standX,
      standY,
      () => {
        const faceDir: 'left' | 'right' = standX <= 378 ? 'right' : 'left';
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'coin_toss',
          x: standX,
          y: standY,
          facing: faceDir,
          startedAt: performance.now(),
          durationMs: 1100,
          label:'向星愿喷泉投币许愿',
          propId: 'fountain',
        });
        interactionVfxRef.current.spawnCoinToss(standX, standY, 378, 289);
        scheduleOutdoorTimeout(() => {
          soundEngine.playHeal();
          interactionVfxRef.current.spawnFeedbackPill(378, 242,'许愿币入池！好运+1','#7dd3fc');
        }, 720);
      },
      30
    );
  };

  const handleSipMarketBoba = () => {
    setDialogue(null);
    walkThenTrigger(
      135,
      252,
      () => {
        soundEngine.playHeal();
        const clueRes = discoverTreasureClue('market_riddle');
        startPhysicalAction(
          {
            kind: 'sip_tea',
            x: 135,
            y: 252,
            facing: 'right',
            startedAt: performance.now(),
            label:'逛夜市嗦珍珠奶茶中',
            propId: 'marketStall',
            cupColor: '#fde68a',
            secondaryLabel: onOpenKitchen ?'借灶台烹饪':'再来一碗',
          },
          () => {
            if (onOpenKitchen) {
              soundEngine.playClick();
              onOpenKitchen();
            } else {
              soundEngine.playHeal();
              interactionVfxRef.current.spawnHeartBurst(135, 224, 6,'热气腾腾猪骨拉面加满！');
            }
          }
        );
        interactionVfxRef.current.spawnHeartBurst(135, 224, 6,'夜市黑糖波霸好香甜！');
        if (clueRes.newlyFound) {
          setDialogue({
            speaker:'拉面馆 · 发现星穹线索③！',
            emoji:'◆',
            text:`蓝熊猫店长「拉面」递给你一杯热腾腾的黑糖波霸奶茶，还在杯套上写着秘密：「${clueRes.clue?.clueText}」（已自动记入 藏宝图！）`,
          });
        }
      },
      30
    );
  };

  const handleMarketLanternDance = () => {
    setDialogue(null);
    walkThenTrigger(
      268,
      304,
      () => {
        soundEngine.playHeal();
        startPhysicalAction(
          {
            kind: 'dance_groove',
            x: 268,
            y: 304,
            facing: 'right',
            startedAt: performance.now(),
            label:'夜市灯笼欢快起舞',
            propId: 'marketDance',
            secondaryLabel:'放烟花助兴',
          },
          () => {
            soundEngine.playSecretUnlock();
            launchFireworkShow(6, !stateRef.current.bgmMuted);
            interactionVfxRef.current.spawnSparkBurst(268, 274,'#fde047', 12,'夜市烟花秀绽放！');
          }
        );
        interactionVfxRef.current.spawnSparkBurst(268, 276,'#f472b6', 12,'霓虹灯笼舞步开跳！');
      },
      28
    );
  };

  const handleBoardDockedTrain = () => {
    clearActiveAction(true);
    const cleared = isRailwayUnlocked();
    const curSkin = getEquippedTrainSkin();
    setTrainSkin(curSkin);
    if (!cleared && skyMode === 'night') {
      soundEngine.playDoorOpen();
      onChangeZone('train');
      return;
    }
    // Always open the Forest Station multi-destination departure board so players can pick ANY rail destination!
    soundEngine.playClick();
    setStationBoardOpen(true);
  };

  const handleSummonTrain = () => {
    soundEngine.playDoorOpen();
    const clueRes = discoverTreasureClue('station_timetable');
    const cleared = isRailwayUnlocked();
    const curSkin = getEquippedTrainSkin();
    setTrainSkin(curSkin);

    // If a train is already docked at the platform, ringing the bell dispatches it smoothly!
    const curTrainPhase = trainPhaseRef.current;
    if (curTrainPhase === 'docked') {
      trainPhaseRef.current = 'departing';
      setTrainPhase('departing');
      setDialogue({
        speaker:'森林车站 · 列车鸣笛离站',
        emoji:'◆',
        text: '呜——哐当哐当～ 停靠在站台的列车缓缓驶离车站啦！随时可以再次摇铃召唤下一班进站停靠～',
      });
      return;
    }
    if (curTrainPhase === 'arriving') {
      return;
    }

    // Summon train from the left and brake smoothly to dock at platform!
    trainProgressRef.current = -122;
    trainPhaseRef.current = 'arriving';
    setTrainPhase('arriving');

    if (!cleared && stateRef.current.skyMode === 'night') {
      setDialogue({
        speaker:'午夜森林车站 · K404 次列车进站停靠！',
        emoji:'◆',
        text: clueRes.newlyFound
          ? `幽雾翻涌，蓝黑涂装的 K404 午夜列车正减速停靠站台！旧时刻表背面飘落星穹线索②：「${clueRes.clue?.clueText}」——列车停稳后直接点击车厢即可登车挑战规则怪谈支线！`
          : '铛——铛——夜雾中，诡异的「K404 次午夜列车」正缓缓减速停靠在站台右侧！车门亮灯后直接点击停靠的列车即可登车挑战（通关解锁超炫酷 404 星穹专列与豪华观景车厢！）。',
      });
      return;
    }
    const anyOuterTownUnlocked = (
      ['seaside', 'aurora', 'maple_town', 'coral_island'] as const
    ).some((z) => getWorldZoneLockInfo(z).unlocked);

    if (cleared && curSkin === 'k404_express') {
      setDialogue({
        speaker:'森林车站 · K404 星穹幻影专列进站停靠！',
        emoji:'◆',
        text: anyOuterTownUnlocked
          ? '紫金流光划破森林铁道！【K404 星穹幻影专列】正平稳减速停靠在站台右侧——停稳后点击车厢即可选择已开放的目的地或进入豪华观景车厢！'
          : '紫金流光划破森林铁道！【K404 星穹幻影专列】正平稳减速停靠在站台右侧——停稳后点击车厢即可查看外域专列解锁进度，或进入豪华观景车厢！',
      });
      return;
    }
    setDialogue({
      speaker: clueRes.newlyFound
        ? `${EDITION.isPureGame ? '福瑞森林车站' : '东东森林车站'} · 发现星穹线索②！`
        : `${EDITION.isPureGame ? '福瑞森林车站' : '东东森林车站'} · 联邦快线进站停靠`,
      emoji:'◆',
      text: clueRes.newlyFound
        ? anyOuterTownUnlocked
          ? `叮咚叮咚～ 复古观光专列正减速停靠站台！旧时刻表背面飘落星穹纸条：「${clueRes.clue?.clueText}」（已记入 藏宝图！）列车停稳后点击车厢即可选择已开放的外域城镇或查看线路解锁进度！`
          : `叮咚叮咚～ 复古观光专列正减速停靠站台！旧时刻表背面飘落星穹纸条：「${clueRes.clue?.clueText}」（已记入 藏宝图！）列车停稳后点击车厢即可查看外域专列时刻表与各城镇解锁进度！`
        : !cleared
          ? anyOuterTownUnlocked
            ? '叮咚叮咚～ 联邦观光专列正减速停靠站台右侧！停稳打开车门后，点击停靠的列车或售票窗即可选择已开放的外域目的地；把时间调成【星夜】再摇铃还能召来 K404 午夜列车！'
            : '叮咚叮咚～ 联邦观光专列正减速停靠站台右侧！停稳后点击车厢或售票窗即可查看外域线路时刻表与解锁进度（推进绒谷主线即可依次开通海滨镇等专列）；把时间调成【星夜】再摇铃还能召来 K404 午夜列车！'
          : anyOuterTownUnlocked
            ? '叮咚叮咚～ 联邦观光专列正平稳停靠站台右侧！点击车厢即可自由选择前往任意开放小镇；点击站牌还能随时切换成炫酷【K404 星穹专列】！'
            : '叮咚叮咚～ 联邦观光专列正平稳停靠站台右侧！点击车厢即可查看外域线路解锁进度或体验 K404 豪华观景车厢；点击站牌还能随时切换成炫酷【K404 星穹专列】！',
    });
  };

  const handleToggleStationSignboard = () => {
    const cleared = isRailwayUnlocked();
    const seasideUnlocked = getWorldZoneLockInfo('seaside').unlocked;
    if (cleared) {
      const next: TrainSkinId = getEquippedTrainSkin() === 'k404_express' ? 'normal' : 'k404_express';
      setEquippedTrainSkin(next);
      setTrainSkin(next);
      soundEngine.playSecretUnlock();
      interactionVfxRef.current.spawnSparkBurst(279, 192,'#fde047', 10, next ==='k404_express'?'切换404专列！':'切换观光列车！');
      setDialogue({
        speaker:'森林车站站牌 · 列车已切换',
        emoji: next === 'k404_express' ? '★' : '✦',
        text:
          next === 'k404_express'
            ?'已切换为【超炫酷 K404 星穹幻影专列】！现在摇铃进站、前往外域城镇以及乘车窗景全部升级为星金紫霓虹炫酷涂装！'
            :'已切换为【经典复古田园观光列车】！点击站牌随时可再换回炫酷 K404 星穹专列～',
      });
    } else {
      soundEngine.playClick();
      setDialogue({
        speaker:'森林车站站牌 · 时刻表',
        emoji: skyMode === 'night' ? '★' : '✦',
        text:
          skyMode === 'night'
            ? '站牌在夜色下渗出微弱暗红字迹：「00:00 · K404 次午夜列车（此刻摇铃即可召唤）」。通关 K404 诡异支线后，即可点击此站牌自由切换炫酷 404 专列皮肤！'
            : seasideUnlocked
              ? '当前班次：【普通观海列车（直达潮汐灯塔海滨镇）】。提示：把时间调到【星夜】并摇铃，将会召唤神秘的 K404 午夜列车支线；通关后可在此站牌自由切车！'
              : '当前班次：【外域观光专列 · 待发车（推进绒谷主线后依次开通海滨镇等外域线路）】。提示：把时间调到【星夜】并摇铃，将会召唤神秘的 K404 午夜列车支线；通关后可在此站牌自由切车！',
      });
    }
  };

  const handleEnterMarketZoo = () => {
    const lockInfo = getWorldZoneLockInfo('zoo_plaza');
    if (!lockInfo.unlocked) {
      soundEngine.playClick();
      setDialogue({
        speaker: '404 午夜动物园 · 尚未解锁',
        emoji: '◆',
        text: `拱门上的星轨封印仍在闪烁……${lockInfo.lockReason}`,
      });
      return;
    }
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    onChangeZone('zoo_plaza');
  };

  const handleOpenFarmHoneyMill = () => {
    clearActiveAction(true);
    soundEngine.playClick();
    setEntranceConfirm('honey_mill');
  };

  const handleOpenMarketCinema = () => {
    clearActiveAction(true);
    soundEngine.playClick();
    setEntranceConfirm('midnight_cinema');
  };

  // Stardew-style proximity-first E/F/Space/Enter interaction across all 6 outdoor zones
  quickInteractRef.current = () => {
    setEmotePickerOpen(false);
    if (!hintInteractedRef.current) {
      hintInteractedRef.current = true;
      if (hintWalkedRef.current) {
        dismissControlHint();
      }
    }

    const av = avatarRef.current;
    const target = resolveOutdoorQuickInteractTarget({
      zone,
      x: av.x,
      y: av.y,
      npcs: npcsRef.current,
      builtProjects,
      crops,
      trainDocked: trainPhase === 'docked',
      soaking,
      hasAquarium: Boolean(onOpenAquarium),
      cutsceneActive: getActiveStoryCutscene().active,
    });
    if (!target) return;

    if (target.kind === 'story_beacon') {
      const { beacon } = target;
      if (beacon.spot.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(beacon.spot.node.id, {
          xPct: (beacon.x / 640) * 100,
          yPct: (beacon.y / 360) * 100,
        });
      } else if (beacon.spot.node.gate.type !== 'none') {
        soundEngine.playClick();
        triggerMainStoryWayfindZone(beacon.spot.node.gate.targetZone);
      }
      return;
    }

    if (target.kind === 'lore_pickup') {
      soundEngine.playSecretUnlock();
      triggerLorePickupInWorld(target.eggId);
      return;
    }

    if (target.kind === 'npc') {
      triggerNpcInteraction(target.npc);
      return;
    }

    switch (target.id) {
      case 'cabin':
        handleEnterCabin();
        break;
      case 'dailyQuests':
        handleTapMailbox(false);
        break;
      case 'sakuraTree':
        handleShakeYardTree();
        break;
      case 'yardBench':
        handleSitYardBench();
        break;
      case 'yardFountain':
        handleInteractYardFountain();
        break;
      case 'yardMonument':
        handleInteractYardMonument();
        break;
      case 'yardGarland':
        handleCycleGarlandMode();
        break;
      case 'pondBench':
        handleSitPondDock();
        break;
      case 'pondFish':
        handleCastFishing();
        break;
      case 'aquarium':
        if (onOpenAquarium) {
          soundEngine.playClick();
          onOpenAquarium();
        }
        break;
      case 'barnDoor':
        handleEnterBarn();
        break;
      case 'windmillDoor':
        handleEnterWindmill();
        break;
      case 'farmBench':
        handleSitFarmBench();
        break;
      case 'farmChicken':
        handlePetFarmChicken();
        break;
      case 'farmStatus':
        if (target.cropPlotIndex !== undefined && target.cropPlotIndex >= 0) {
          handleCropClick(target.cropPlotIndex);
        }
        break;
      case 'farmHoneyMill':
        handleOpenFarmHoneyMill();
        break;
      case 'stationAgent':
        handleVisitStationAgent();
        break;
      case 'stationBench':
        handleSitStationBench();
        break;
      case 'stationSignboard':
        handleToggleStationSignboard();
        break;
      case 'stationBell':
        handleRingStationBell();
        break;
      case 'vending':
        handleUseVendingMachine();
        break;
      case 'dockedTrain':
        handleBoardDockedTrain();
        break;
      case 'onsen':
        handleToggleSoak();
        break;
      case 'springBench':
        handleSitSpringBench();
        break;
      case 'stargaze':
        handleStargaze();
        break;
      case 'sakuraGazebo':
        handleInteractSakuraGazebo();
        break;
      case 'marketRamenDoor':
        clearActiveAction(true);
        soundEngine.playDoorOpen();
        onChangeZone('ramen_interior');
        break;
      case 'marketKitchen':
        handleSipMarketBoba();
        break;
      case 'marketTavernDoor':
        clearActiveAction(true);
        soundEngine.playDoorOpen();
        onChangeZone('tavern_interior');
        break;
      case 'marketMagicShopDoor':
        clearActiveAction(true);
        soundEngine.playDoorOpen();
        onChangeZone('magic_shop_interior');
        break;
      case 'marketFountain':
        handleTossFountainCoin();
        break;
      case 'marketDance':
        handleMarketLanternDance();
        break;
      case 'marketZoo':
        handleEnterMarketZoo();
        break;
      case 'marketCinema':
        handleOpenMarketCinema();
        break;
    }
  };

  const weatherName = skyMode === 'day' ? '晴朗午后' : skyMode === 'sunset' ? '温柔黄昏' : '星空雨夜';
  const curIdx = OUTDOOR_ORDER.indexOf(zone);
  const leftZone = curIdx > 0 ? OUTDOOR_ORDER[curIdx - 1] : null;
  const rightZone = curIdx < OUTDOOR_ORDER.length - 1 ? OUTDOOR_ORDER[curIdx + 1] : null;

  const showAchBadge = unclaimedAchievements > 0 && !menuBadgeDismissed;
  const showFortuneBadge = dailyFortuneReady && !menuBadgeDismissed;
  const hasMobileBadge = showAchBadge || showFortuneBadge;

  const measureCompactOutdoorTagWidth = (text: string, fontSize = 5.0): number => {
    let units = 0;
    for (const ch of text) {
      units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.66 : fontSize * 1.18;
    }
    return Math.max(36, Math.ceil(units + 11));
  };

  const renderOutdoorTag = (opts: {
    id: string;
    cx: number;
    y: number;
    text: string;
    fill?: string;
    stroke?: string;
    textColor?: string;
    onClick?: () => void;
    pointer?: boolean;
  }) => {
    // Hide all in-world [E] interaction prompts while Main Story / Side Quest bubbles or NPC dialogs are open!
    if (storyCutsceneActive || dialogue) {
      return null;
    }
    // Hide the floating bench/chair label while the character is physically seated on that prop (never cover the character's face!)
    if (
      activeAction?.propId === opts.id &&
      (activeAction.kind === 'sit' || activeAction.kind === 'sip_tea')
    ) {
      return null;
    }
    const isHovered = hovered === opts.id;
    const isNearby = nearbyId === opts.id;
    if (!showAllTags && !isHovered && !isNearby) return null;
    if (
      visWorldX.clipped &&
      (opts.cx < visWorldX.min + 4 || opts.cx > visWorldX.max - 4)
    ) {
      return null;
    }
    const rawClean = stripLeadingEmoji(opts.text)
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    const cleanText = isNearby && !rawClean.startsWith('[E]') ? `[E] ${rawClean}` : rawClean;
    const emphasized = isHovered || isNearby;
    const fs = emphasized ? 4.4 : 4.0;
    const boxH = emphasized ? 9.2 : 8.4;
    const boxW = measureCompactOutdoorTagWidth(cleanText, fs) + 5.5;
    const minCx = visWorldX.clipped
      ? visWorldX.min + boxW / 2 + 6
      : Math.max(80, boxW / 2 + 16);
    const rightMargin = opts.cx >= 580 ? 6 : 16;
    const maxCx = visWorldX.clipped
      ? visWorldX.max - boxW / 2 - 6
      : 640 - Math.max(24, boxW / 2 + rightMargin);
    const clampedX =
      minCx <= maxCx
        ? Math.max(minCx, Math.min(maxCx, opts.cx))
        : (visWorldX.min + visWorldX.max) / 2;
    let clampedY = Math.max(4, Math.min(344, opts.y));
    if (
      visWorldX.clipped &&
      clampedY > 294 &&
      ((leftZone && clampedX - boxW / 2 < visWorldX.min + 52) ||
        (rightZone && clampedX + boxW / 2 > visWorldX.max - 52))
    ) {
      clampedY = 290;
    }
    // Ensure floating interaction pills never obscure a nearby NPC's nameplate (e.g. 叮当 in Night Market or 阿橘 in Yard)
    for (const npc of npcsRef.current) {
      const nameTop = npc.y - 58;
      const nameBottom = npc.y - 38;
      const horizOverlap = Math.abs(clampedX - npc.x) < boxW / 2 + 24;
      const vertOverlap = clampedY < nameBottom + 2 && clampedY + boxH + 3 > nameTop - 2;
      if (horizOverlap && vertOverlap) {
        const lifted = nameTop - boxH - 4;
        clampedY = lifted >= 6 ? lifted : Math.min(344, nameBottom + 4);
      }
    }
    const fill = opts.fill ?? '#fef3c7';
    const stroke = opts.stroke ?? '#78350f';
    const textColor = opts.textColor ?? '#451a03';
    const dotX = clampedX - boxW / 2 + 4.4;
    const dotY = clampedY + boxH / 2;
    return (
      <g
        key={`otag-${opts.id}`}
        data-outdoor-tag="true"
        className={opts.onClick ? 'cursor-pointer' : undefined}
        pointerEvents={opts.onClick ? 'all' : 'none'}
        onMouseEnter={opts.onClick ? () => setHovered(opts.id) : undefined}
        onMouseLeave={opts.onClick ? () => setHovered(null) : undefined}
        onClick={
          opts.onClick
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                opts.onClick!();
              }
            : undefined
        }
      >
        {opts.onClick && (
          <rect
            x={clampedX - boxW / 2 - 6}
            y={clampedY - 4}
            width={boxW + 12}
            height={boxH + 10}
            fill="transparent"
          />
        )}
        <rect
          x={clampedX - boxW / 2 + 1.1}
          y={clampedY + 1.2}
          width={boxW}
          height={boxH}
          rx="0"
          fill="#1a0d04"
          opacity="0.62"
          shapeRendering="crispEdges"
        />
        <rect
          x={clampedX - boxW / 2}
          y={clampedY}
          width={boxW}
          height={boxH}
          rx="0"
          fill={fill}
          fillOpacity={emphasized ? '0.99' : '0.95'}
          stroke={stroke}
          strokeWidth={emphasized ? '1.15' : '0.9'}
          shapeRendering="crispEdges"
        />
        <rect
          x={clampedX - boxW / 2 + 0.8}
          y={clampedY + 0.7}
          width={Math.max(2, boxW - 1.6)}
          height={0.7}
          fill="#ffffff"
          opacity="0.45"
        />
        <rect x={clampedX - boxW / 2 + 0.9} y={clampedY + 0.9} width={1} height={1} fill={stroke} opacity="0.7" />
        <rect x={clampedX + boxW / 2 - 1.9} y={clampedY + 0.9} width={1} height={1} fill={stroke} opacity="0.7" />
        {/* Crisp 4x4 pixel diamond accent dot */}
        <polygon
          points={`${dotX},${dotY - 2} ${dotX + 2},${dotY} ${dotX},${dotY + 2} ${dotX - 2},${dotY}`}
          fill={stroke}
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
        {opts.pointer !== false && (
          <polygon
            points={`${clampedX - 2.2},${clampedY + boxH} ${clampedX + 2.2},${clampedY + boxH} ${clampedX},${clampedY + boxH + 2.5}`}
            fill={stroke}
          />
        )}
        <text
          x={clampedX + 2.2}
          y={clampedY + boxH * 0.69}
          textAnchor="middle"
          fontSize={fs}
          fontWeight="800"
          fill={textColor}
          style={{ userSelect: 'none' }}
        >
          {cleanText}
        </text>
      </g>
    );
  };

  const celestialBox = getCelestialHitbox(zone, skyMode);
  const yardTreeMeta = YARD_TREE_SEASON_META[season];

  return (
    <div
      data-px-theme={zone === 'market' || zone === 'station' ? 'lantern' : 'cabin'}
      className={`game-no-select relative h-full w-full overflow-hidden bg-[#1a1410] ${entering ? 'anim-cabin-enter' : ''}`}
    >
      {/* Shared 16:9 stage: touch-pannable panorama on portrait phones, full zero-crop 16:9 contain on tablets/desktop/landscape (0px hitbox drift!) */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-[#593318]/75 md:shadow-[0_0_32px_rgba(0,0,0,0.65)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
        <canvas
          ref={canvasRef}
          data-webgl2-scene={zone === 'pond' || zone === 'hotspring' ? 'coastal_water' : 'vivid_outdoor'}
          width={HIRES_W}
          height={HIRES_H}
          onContextMenu={(e) => e.preventDefault()}
          className="pixel-art block h-full w-full"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Crisp interactive hitboxes & floating compact arcade-scale labels */}
        <svg
          ref={stageSvgRef}
          viewBox="0 0 640 360"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          onContextMenu={(e) => e.preventDefault()}
          onClickCapture={handleStageSvgClickCapture}
          onMouseEnter={(e) => {
            refreshStageSvgRect(e.currentTarget);
          }}
          onMouseMove={handleStageSvgMove}
          onMouseLeave={() => {
            hoveredNpcIdRef.current = null;
            hoverCanvasPosRef.current = null;
            setHovered(null);
          }}
        >
          {/* Open-sky click target: launches an interactive pixel firework right where you click! */}
          <rect
            x="0"
            y="0"
            width="640"
            height="200"
            fill="transparent"
            onClick={handleSkyClick}
            className="cursor-crosshair"
          />

          {/* Ground walk & NPC interaction click target */}
          <rect
            x="0"
            y="200"
            width="640"
            height="160"
            fill="transparent"
            onClick={handleGroundClick}
            onMouseLeave={() => {
              hoveredNpcIdRef.current = null;
            }}
            className="cursor-pointer"
          />

          {/* Sun/Moon weather click (dynamically aligned per zone & skyMode) */}
          <rect
            x={celestialBox.x}
            y={celestialBox.y}
            width={celestialBox.width}
            height={celestialBox.height}
            fill="transparent"
            className="cursor-pointer"
            onClick={() => {
              soundEngine.playClick();
              onCycleSky();
            }}
          />

          {/* YARD HITBOXES (1:1 synced with hiResOutdoorProps.ts 1280x720 ÷ 2) */}
          {zone === 'yard' && (
            <>
              {/* Timber Cabin + Oak Front Door (overlaps roof tag y=66 cleanly; trimmed left of Mailbox so Mailbox always wins clicks!) */}
              <rect
                x="214"
                y="64"
                width="212"
                height="186"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('cabin')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterCabin();
                }}
              />
              {/* Sculpted Sakura / Apple Tree (drawn cx=1088, groundY=464 -> cx=544, groundY=232) */}
              <rect
                x="496"
                y="138"
                width="96"
                height="96"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('sakuraTree')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleShakeYardTree}
              />
              {/* Koi-Density Cherry Wood Bench beneath Yard Tree (drawn cx=528, groundY=266) */}
              <rect
                x="500"
                y="246"
                width="50"
                height="26"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('yardBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitYardBench}
              />
              {/* Built Prosperity Landmarks in Courtyard (placed cleanly on lawn above dirt path, full click & E-key interaction!) */}
              {builtProjects.includes('golden_fountain') && (
                <rect
                  x="92"
                  y="210"
                  width="60"
                  height="70"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered('yardFountain')}
                  onMouseLeave={() => setHovered(null)}
                  onClick={handleInteractYardFountain}
                />
              )}
              {builtProjects.includes('furry_golden_monument') && (
                <rect
                  x="552"
                  y="206"
                  width="30"
                  height="72"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered('yardMonument')}
                  onMouseLeave={() => setHovered(null)}
                  onClick={handleInteractYardMonument}
                />
              )}
              {builtProjects.includes('starlight_garland') && (
                <>
                  <rect
                    x="188"
                    y="182"
                    width="20"
                    height="60"
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered('yardGarland')}
                    onMouseLeave={() => setHovered(null)}
                    onClick={handleCycleGarlandMode}
                  />
                  <rect
                    x="432"
                    y="182"
                    width="20"
                    height="60"
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered('yardGarland')}
                    onMouseLeave={() => setHovered(null)}
                    onClick={handleCycleGarlandMode}
                  />
                </>
              )}
              {/* Curved-Hood Red Pixel Mailbox rendered LAST among hitboxes in yard SVG for strict click priority above Cabin! */}
              <rect
                x="382"
                y="222"
                width="36"
                height="54"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('dailyQuests')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleTapMailbox(false);
                }}
              />
              {/* Dedicated Yard Tags SVG Group rendered AFTER all transparent prop hitboxes so prop rects never steal tag clicks */}
              <g data-outdoor-tags="yard">
                {renderOutdoorTag({
                  id: 'cabin',
                  cx: 320,
                  y: 66,
                  text:'推门进屋',
                  onClick: handleEnterCabin,
                })}
                {renderOutdoorTag({
                  id: 'sakuraTree',
                  cx: 544,
                  y: 126,
                  text: yardTreeMeta.tagText,
                  fill: yardTreeMeta.fill,
                  stroke: yardTreeMeta.stroke,
                  textColor: yardTreeMeta.textColor,
                  onClick: handleShakeYardTree,
                })}
                {renderOutdoorTag({
                  id: 'yardBench',
                  cx: 528,
                  y: 234,
                  text: yardTreeMeta.benchTagText,
                  fill: '#fef3c7',
                  stroke: '#78350f',
                  textColor: '#451a03',
                  onClick: handleSitYardBench,
                })}
                {builtProjects.includes('golden_fountain') &&
                  renderOutdoorTag({
                    id: 'yardFountain',
                    cx: 122,
                    y: 202,
                    text: '星辉喷泉 · 许愿',
                    fill: '#e0f2fe',
                    stroke: '#0369a1',
                    textColor: '#0c4a6e',
                    onClick: handleInteractYardFountain,
                  })}
                {builtProjects.includes('furry_golden_monument') &&
                  renderOutdoorTag({
                    id: 'yardMonument',
                    cx: 562,
                    y: 192,
                    text: '荣耀金像 · 瞻仰',
                    fill: '#fef3c7',
                    stroke: '#b45309',
                    textColor: '#78350f',
                    onClick: handleInteractYardMonument,
                  })}
                {builtProjects.includes('starlight_garland') &&
                  renderOutdoorTag({
                    id: 'yardGarland',
                    cx: 198,
                    y: 174,
                    text: '星穹灯串 · 切换光韵',
                    fill: '#fef9c3',
                    stroke: '#a16207',
                    textColor: '#713f12',
                    onClick: handleCycleGarlandMode,
                  })}
                {renderOutdoorTag({
                  id: 'dailyQuests',
                  cx: 400,
                  y: 208,
                  text: onOpenDailyQuests ? '邮筒·悬赏' : '门前邮筒',
                  stroke: '#7c2d12',
                  onClick: () => handleTapMailbox(Boolean(onOpenDailyQuests)),
                })}
              </g>
            </>
          )}

          {/* FARM HITBOXES */}
          {zone === 'farm' && (
            <>
              {crops.map((_, idx) => {
                const col = idx % 3;
                const row = Math.floor(idx / 3);
                return (
                  <rect
                    key={idx}
                    x={212 + col * 78}
                    y={210 + row * 30}
                    width="62"
                    height="24"
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() => handleCropClick(idx)}
                  />
                );
              })}
              {(() => {
                const farmSummary = getFarmGrowthSummary(farmState);
                return renderOutdoorTag({
                  id: 'farmStatus',
                  cx: 322,
                  y: 184,
                  text: farmState.autoManaged
                    ? `托管中·${farmSummary.shortLabel.trim()} +${farmState.autoEarnedCoins}币`
                    : farmSummary.readyCount > 0
                      ? `${farmSummary.shortLabel.trim()}·点击收获`
                      : `${farmSummary.shortLabel.trim()}·点击浇水`,
                  fill: farmState.autoManaged
                    ? '#dcfce7'
                    : farmSummary.readyCount > 0
                      ? '#fef08a'
                      : '#fef3c7',
                  stroke: farmState.autoManaged ? '#14532d' : '#78350f',
                  textColor: farmState.autoManaged ? '#14532d' : '#451a03',
                  pointer: false,
                });
              })()}
              {/* Red Barn Enterable Doorway (overlaps roof tag y=146 down to doorstep y=250; direct entry matching all other buildings!) */}
              <rect
                x="48"
                y="140"
                width="124"
                height="110"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('barnDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterBarn();
                }}
              />
              {renderOutdoorTag({
                id: 'barnDoor',
                cx: 112,
                y: 146,
                text:'推门进红谷仓',
                fill: '#fee2e2',
                stroke: '#991b1b',
                textColor: '#7f1d1d',
                onClick: handleEnterBarn,
              })}
              {/* Windmill Tower Enterable Doorway (drawn x=478..542, y=126..252 -> direct entry matching all other buildings!) */}
              <rect
                x="476"
                y="140"
                width="68"
                height="112"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('windmillDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterWindmill();
                }}
              />
              {renderOutdoorTag({
                id: 'windmillDoor',
                cx: 510,
                y: 194,
                text:'进入风车塔',
                fill: '#fef3c7',
                stroke: '#92400e',
                textColor: '#78350f',
                onClick: handleEnterWindmill,
              })}
              {/* Koi-Density Farm Bench in Windmill Meadow (drawn cx=592, groundY=252 — clear of barn door, chicks & NPC nameplates) */}
              <rect
                x="564"
                y="230"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('farmBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitFarmBench}
              />
              {renderOutdoorTag({
                id: 'farmBench',
                cx: 592,
                y: 219,
                text:'观风车长椅',
                onClick: handleSitFarmBench,
              })}
              {/* Animated Pixel Hen & Chick near left Red Barn (drawn cx=166, y=260..267) */}
              <rect
                x="148"
                y="246"
                width="38"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('farmChicken')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handlePetFarmChicken();
                }}
              />
              {renderOutdoorTag({
                id: 'farmChicken',
                cx: 166,
                y: 236,
                text:'逗小鸡',
                onClick: handlePetFarmChicken,
              })}
              {/* Windmill Honey Valley Physical Entrance Archway (drawn cx=520, baseY=334) */}
              <rect
                x="486"
                y="282"
                width="68"
                height="56"
                fill="transparent"
                data-outdoor-portal="true"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('farmHoneyMill')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenFarmHoneyMill();
                }}
              />
              {renderOutdoorTag({
                id: 'farmHoneyMill',
                cx: 508,
                y: 262,
                text: honeyMillCleared ? '风车蜜坊谷（已通关）' : '风车蜜坊谷 · 蜜酵案',
                fill: honeyMillCleared ? '#fef9c3' : '#fef3c7',
                stroke: honeyMillCleared ? '#ca8a04' : '#b45309',
                textColor: '#78350f',
                onClick: handleOpenFarmHoneyMill,
              })}
            </>
          )}

          {/* POND HITBOXES (1:1 synced with hiResOutdoorProps.ts) */}
          {zone === 'pond' && (
            <>
              {onOpenAquarium && (
                <rect
                  x="104"
                  y="196"
                  width="176"
                  height="94"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered('aquarium')}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenAquarium();
                  }}
                />
              )}
              {/* Dock Bench / Sitting Spot dangling legs over koi water (drawn cx=414, groundY=268) */}
              <rect
                x="386"
                y="244"
                width="54"
                height="30"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleSitPondDock();
                }}
              />
              {/* Fishing Pier Tackle & Casting Zone (right tackle + left pier deck x=344..386, y=244..272 + upper casting strip) */}
              <rect
                x="442"
                y="190"
                width="58"
                height="84"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondFish')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleCastFishing();
                }}
              />
              <rect
                x="344"
                y="244"
                width="42"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondFish')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleCastFishing();
                }}
              />
              <rect
                x="344"
                y="190"
                width="98"
                height="54"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondFish')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleCastFishing();
                }}
              />
              {renderOutdoorTag({
                id: 'pondBench',
                cx: 394,
                y: 230,
                text:'栈台小坐·打水漂',
                fill: '#e0f2fe',
                stroke: '#0369a1',
                textColor: '#0c4a6e',
                onClick: handleSitPondDock,
              })}
              {renderOutdoorTag({
                id: 'pondFish',
                cx: 506,
                y: 186,
                text:'垂钓栈台·钓鱼',
                fill: '#dbeafe',
                stroke: '#1d4ed8',
                textColor: '#1e3a8a',
                onClick: handleCastFishing,
              })}
              {onOpenAquarium &&
                renderOutdoorTag({
                  id: 'aquarium',
                  cx: 192,
                  y: 184,
                  text:'像素水族馆',
                  fill: '#cffafe',
                  stroke: '#0e7490',
                  textColor: '#164e63',
                  onClick: () => {
                    soundEngine.playClick();
                    onOpenAquarium();
                  },
                })}
            </>
          )}

          {/* STATION HITBOXES */}
          {zone === 'station' && (
            <>
              {/* Station Platform Waiting Bench (aligned 1:1 to HD baked waiting bench x=216..300, cx=258 — tag cleanly below bench!) */}
              <rect
                x="216"
                y="219"
                width="84"
                height="29"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitStationBench}
              />
              {renderOutdoorTag({
                id: 'stationBench',
                cx: 258,
                y: 250,
                text: '候车长椅',
                pointer: false,
                onClick: handleSitStationBench,
              })}

              {/* Station Signboard: Switch Train Skin (Normal <-> Ultra-Cool K404 Express) */}
              <rect
                x="264"
                y="172"
                width="30"
                height="36"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationSignboard')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleToggleStationSignboard}
              />
              {renderOutdoorTag({
                id: 'stationSignboard',
                cx: 279,
                y: 214,
                text: isRailwayUnlocked()
                  ? trainSkin === 'k404_express'
                    ? '站牌: 404专列'
                    : '站牌: 普通列车'
                  : '站牌时刻表',
                onClick: handleToggleStationSignboard,
              })}

              {/* Brass Station Bell: Physical paw swing + golden acoustic rings + Summons/Dispatches Train */}
              <rect
                x="300"
                y="186"
                width="36"
                height="40"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationBell')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleRingStationBell}
              />
              {renderOutdoorTag({
                id: 'stationBell',
                cx: 318,
                y: 170,
                text:
                  trainPhase === 'docked'
                    ?'摇铃发车离站'
                    : trainPhase === 'arriving'
                      ?'列车进站中…'
                      : !isRailwayUnlocked() && skyMode === 'night'
                        ?'摇铃招 K404'
                        :'摇铃召唤列车',
                onClick: handleRingStationBell,
              })}

              {/* Ticket Window & Koi-Density Owl Ticket Agent 阿鸮 (strictly ABOVE station bench & zone hitboxes!) */}
              <rect
                x="202"
                y="164"
                width="60"
                height="54"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationAgent')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleVisitStationAgent();
                }}
              />
              {renderOutdoorTag({
                id: 'stationAgent',
                cx: 232,
                y: 158,
                text: isRailwayUnlocked()
                  ? '站长阿鸮 · 专列售票'
                  : skyMode === 'night'
                    ? '诡异售票员 (K404)'
                    : '售票员阿鸮',
                onClick: handleVisitStationAgent,
              })}

              {/* Docked Train Click-to-Board Hitbox & Always-Visible Boarding Beacon! */}
              {trainPhase === 'docked' && (
                <>
                  <rect
                    x="448"
                    y="166"
                    width="174"
                    height="72"
                    rx="6"
                    fill="transparent"
                    stroke={hovered === 'dockedTrain' ? '#fde047' : 'transparent'}
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered('dockedTrain')}
                    onMouseLeave={() => setHovered(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBoardDockedTrain();
                    }}
                  />
                  {!storyCutsceneActive && !dialogue && (() => {
                    const cleared = isRailwayUnlocked();
                    const isEerie = !cleared && skyMode === 'night';
                    const isK404Exp = cleared && trainSkin === 'k404_express';
                    const seasideUnlocked = getWorldZoneLockInfo('seaside').unlocked;
                    const baseLabel = isEerie
                      ? '点击登车 · 进入K404'
                      : isK404Exp
                        ? '点击登车 · K404专列'
                        : seasideUnlocked
                          ? '点击登车 · 去海滨镇'
                          : '点击查看列车时刻表';
                    const label = nearbyId === 'dockedTrain' ? `[E] ${baseLabel}` : baseLabel;
                    const fs = hovered === 'dockedTrain' || nearbyId === 'dockedTrain' ? 5.6 : 5.2;
                    const boxH = 12.5;
                    const boxW = measureCompactOutdoorTagWidth(label, fs) + 6.5;
                    const cx = Math.max(Math.max(80, boxW / 2 + 16), Math.min(624 - boxW / 2, 532));
                    const ty = 152;
                    const fillCol = isEerie ? '#2e1065' : isK404Exp ? '#1e1b4b' : '#ecfdf5';
                    const strokeCol = isEerie ? '#f43f5e' : isK404Exp ? '#facc15' : '#059669';
                    const textCol = isEerie ? '#fecdd3' : isK404Exp ? '#fef08a' : '#065f46';
                    const dotX = cx - boxW / 2 + 5.2;
                    const dotY = ty + boxH / 2;
                    return (
                      <g
                        data-outdoor-tag="true"
                        className="anim-bob cursor-pointer"
                        onMouseEnter={() => setHovered('dockedTrain')}
                        onMouseLeave={() => setHovered(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBoardDockedTrain();
                        }}
                      >
                        <rect
                          x={cx - boxW / 2 + 1.1}
                          y={ty + 1.2}
                          width={boxW}
                          height={boxH}
                          rx="0"
                          fill="#09090b"
                          opacity="0.62"
                        />
                        <rect
                          x={cx - boxW / 2}
                          y={ty}
                          width={boxW}
                          height={boxH}
                          rx="0"
                          fill={fillCol}
                          stroke={strokeCol}
                          strokeWidth="1.1"
                        />
                        <rect
                          x={cx - boxW / 2 + 0.8}
                          y={ty + 0.7}
                          width={Math.max(2, boxW - 1.6)}
                          height={0.65}
                          fill="#ffffff"
                          opacity="0.35"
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
                          points={`${cx - 2.4},${ty + boxH} ${cx + 2.4},${ty + boxH} ${cx},${ty + boxH + 2.8}`}
                          fill={strokeCol}
                        />
                        <text
                          x={cx + 2.4}
                          y={ty + boxH * 0.7}
                          textAnchor="middle"
                          fontSize={fs}
                          fontWeight="900"
                          fill={textCol}
                          style={{ userSelect: 'none' }}
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })()}
                </>
              )}
              <rect
                x="390"
                y="180"
                width="54"
                height="70"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('vending')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleUseVendingMachine}
              />
              {renderOutdoorTag({
                id: 'vending',
                cx: 417,
                y: 170,
                text:'冰饮贩卖机',
                onClick: handleUseVendingMachine,
              })}
            </>
          )}

          {/* HOTSPRING HITBOXES (Pool interior is directly click-to-walkable — auto-undresses on entry!) */}
          {zone === 'hotspring' && (
            <>
              {renderOutdoorTag({
                id: 'onsen',
                cx: 220,
                y: 172,
                text: soaking ? '上岸自动穿衣' : '步入泡汤(+12币)',
                onClick: handleToggleSoak,
              })}
              {/* Koi-Density Hinoki Onsen Rest Bench (drawn cx=444, groundY=272) */}
              <rect
                x="416"
                y="250"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('springBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitSpringBench}
              />
              {/* Stargaze hilltop hitbox placed BEFORE Sakura Gazebo so upper-left gazebo clicks hit sakuraGazebo */}
              <rect
                x="388"
                y="144"
                width="132"
                height="90"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stargaze')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleStargaze}
              />
              {/* Built Sakura Onsen Tea Gazebo (stands proudly on the clean right meadow under the grand sakura tree) */}
              {builtProjects.includes('sakura_gazebo') && (
                <>
                  <rect
                    x="493"
                    y="174"
                    width="114"
                    height="102"
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered('sakuraGazebo')}
                    onMouseLeave={() => setHovered(null)}
                    onClick={handleInteractSakuraGazebo}
                  />
                  {renderOutdoorTag({
                    id: 'sakuraGazebo',
                    cx: HOTSPRING_GAZEBO_CX,
                    y: 166,
                    text: '樱花茶亭 · 品抹茶',
                    fill: '#fce7f3',
                    stroke: '#be185d',
                    textColor: '#831843',
                    onClick: handleInteractSakuraGazebo,
                  })}
                </>
              )}
              {renderOutdoorTag({
                id: 'springBench',
                cx: 444,
                y: 240,
                text:'休憩喝牛奶',
                fill: '#fff7ed',
                stroke: '#9a3412',
                textColor: '#7c2d12',
                onClick: handleSitSpringBench,
              })}
              {renderOutdoorTag({
                id: 'stargaze',
                cx: 454,
                y: 128,
                text:'山顶观星',
                onClick: handleStargaze,
              })}
            </>
          )}

          {/* NIGHT MARKET HITBOXES */}
          {zone === 'market' && (
            <>
              <rect
                x="114"
                y="122"
                width="100"
                height="124"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketKitchen')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSipMarketBoba}
              />
              {renderOutdoorTag({
                id: 'marketKitchen',
                cx: 162,
                y: 106,
                text: '拉面吧台·厨房',
                onClick: handleSipMarketBoba,
              })}
              {/* Enterable Windwhisper Tavern ( 风语酒馆 — overlaps roof tag y=94 down to doorstep y=248!) */}
              <rect
                x="240"
                y="92"
                width="148"
                height="156"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketTavernDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterTavern();
                }}
              />
              {renderOutdoorTag({
                id: 'marketTavernDoor',
                cx: 314,
                y: 94,
                text:'进风语酒馆',
                fill: '#ccfbf1',
                stroke: '#0f766e',
                textColor: '#134e4a',
                onClick: handleEnterTavern,
              })}
              {/* Enterable RF Cui Mingzhe Star-String Magic Shop Building (overlaps roof tag y=94 down to doorstep y=248!) */}
              <rect
                x="416"
                y="92"
                width="158"
                height="156"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketMagicShopDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterMagicShop();
                }}
              />
              {renderOutdoorTag({
                id: 'marketMagicShopDoor',
                cx: 500,
                y: 94,
                text:'进星弦魔法铺',
                fill: '#e0e7ff',
                stroke: '#3730a3',
                textColor: '#1e1b4b',
                onClick: handleEnterMagicShop,
              })}
              {/* Koi-Density Wishing Fountain ( 星愿喷泉, drawn cx=378, groundY=300) */}
              <rect
                x="342"
                y="250"
                width="72"
                height="56"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketFountain')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleTossFountainCoin();
                }}
              />
              {renderOutdoorTag({
                id: 'marketFountain',
                cx: 378,
                y: 240,
                text:'星愿喷泉·投币',
                fill: '#e0f2fe',
                stroke: '#0369a1',
                textColor: '#0c4a6e',
                onClick: handleTossFountainCoin,
              })}
              {/* Night Market Lantern Dance Plaza Spot (drawn cx=268, y=304; tag tucked cleanly below spot at y=318, clear of all NPC nameplates!) */}
              <rect
                x="244"
                y="286"
                width="48"
                height="40"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketDance')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  const hitNpc = svg ? findHitNpcAtClient(svg, e.clientX, e.clientY) : null;
                  if (hitNpc) {
                    triggerNpcInteraction(hitNpc);
                    return;
                  }
                  handleMarketLanternDance();
                }}
              />
              {renderOutdoorTag({
                id: 'marketDance',
                cx: 268,
                y: 280,
                text:'灯笼舞步',
                fill: '#fce7f3',
                stroke: '#be185d',
                textColor: '#831843',
                pointer: false,
                onClick: handleMarketLanternDance,
              })}
              {/* Midnight 404 Zoo Grand Plaza Portal Archway on far-right of Night Market (story-lock enforced!) */}
              {(() => {
                const zooLock = getWorldZoneLockInfo('zoo_plaza');
                return (
                  <>
                    <rect
                      x="582"
                      y="222"
                      width="56"
                      height="86"
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHovered('marketZoo')}
                      onMouseLeave={() => setHovered(null)}
                      onClick={handleEnterMarketZoo}
                    />
                    {renderOutdoorTag({
                      id: 'marketZoo',
                      cx: 610,
                      y: 234,
                      text: !zooLock.unlocked
                        ? '404动物园·锁'
                        : zooCleared
                          ? '404星海动物园'
                          : '404午夜动物园',
                      fill: !zooLock.unlocked ? '#1e293b' : zooCleared ? '#fef3c7' : '#1e1b4b',
                      stroke: !zooLock.unlocked ? '#94a3b8' : zooCleared ? '#d97706' : '#38bdf8',
                      textColor: !zooLock.unlocked ? '#cbd5e1' : zooCleared ? '#78350f' : '#e0f2fe',
                      onClick: handleEnterMarketZoo,
                    })}
                  </>
                );
              })()}
              {/* Enterable Ramen & Boba Shop Interior Doorway on left side of Night Market (overlaps tag y=174 down to doorstep y=248!) */}
              <rect
                x="48"
                y="172"
                width="62"
                height="76"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketRamenDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnterRamen();
                }}
              />
              {renderOutdoorTag({
                id: 'marketRamenDoor',
                cx: 79,
                y: 174,
                text:'进拉面馆内',
                fill: '#ffedd5',
                stroke: '#9a3412',
                textColor: '#7c2d12',
                onClick: handleEnterRamen,
              })}
              {/* Midnight Old Cinema Physical Entrance Archway (South-East Night Market Arcade Alley, cx=486, baseY=334) */}
              <rect
                x="454"
                y="276"
                width="64"
                height="60"
                fill="transparent"
                data-outdoor-portal="true"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketCinema')}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenMarketCinema();
                }}
              />
              {renderOutdoorTag({
                id: 'marketCinema',
                cx: 486,
                y: 268,
                text: cinemaCleared ? '午夜老影院（已谢幕）' : '午夜老影院 · 第13排',
                fill: cinemaCleared ? '#fef3c7' : '#3b0a1a',
                stroke: cinemaCleared ? '#d97706' : '#f59e0b',
                textColor: cinemaCleared ? '#78350f' : '#fef3c7',
                onClick: handleOpenMarketCinema,
              })}
            </>
          )}

        </svg>
        </div>
      </div>

      {/* Portrait-Mobile-Only Left/Right Edge Pan Chevrons */}
      {!dialogue &&
        !storyCutsceneActive &&
        !activeCameo &&
        !externalDialogOpen &&
        !fishingModalOpen &&
        !stationBoardOpen &&
        !k404LoungeOpen &&
        !entranceConfirm &&
        !mobileMenuOpen &&
        !emotePickerOpen &&
        canPan.left && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              panOutdoorBy(-1);
            }}
            aria-label="向左滑动查看场景"
            className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
          >
            ‹
          </button>
        )}
      {!dialogue &&
        !storyCutsceneActive &&
        !activeCameo &&
        !externalDialogOpen &&
        !fishingModalOpen &&
        !stationBoardOpen &&
        !k404LoungeOpen &&
        !entranceConfirm &&
        !mobileMenuOpen &&
        !emotePickerOpen &&
        canPan.right && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              panOutdoorBy(1);
            }}
            aria-label="向右滑动查看场景"
            className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
          >
            ›
          </button>
        )}

      {/* ========== VIEWPORT-SAFE WOODEN ROAD SIGNPOSTS (Tablets, Landscape & Desktop: fixed cleanly above bottom-left 系统设置 & bottom-right 动作 bars!) ========== */}
      {!dialogue && !storyCutsceneActive && leftZone && (
        <button
          type="button"
          onClick={() => {
            const now =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            zoneCooldownRef.current = now + 700;
            pathQueueRef.current = [];
            pendingEdgeSpawnRef.current = {
              targetZone: leftZone,
              x: 564,
              y: 304,
              petX: 590,
              petY: 308,
              facing: 'left',
            };
            soundEngine.playClick();
            onChangeZone(leftZone);
          }}
          title={`前往左侧区域：${ZONE_LABELS[leftZone]}`}
          className={`group fixed left-[max(0.75rem,var(--safe-left))] z-[15] hidden w-[11.5%] min-w-[84px] max-w-[126px] cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:block [@media(orientation:landscape)]:block ${
            zone === 'farm'
              ? 'bottom-[calc(8.4rem+var(--safe-bottom))] md:bottom-[max(5.25rem,calc(var(--safe-bottom)+4.75rem))]'
              : 'bottom-[calc(6.75rem+var(--safe-bottom))] md:bottom-[max(5rem,calc(var(--safe-bottom)+4.5rem))]'
          } [@media(max-height:460px)]:bottom-[calc(3.75rem+var(--safe-bottom))] [@media(max-height:460px)]:min-w-[74px]`}
        >
          <svg
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-auto w-full drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="64" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="66" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="66" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="72" y="34" width="2" height="28" fill="#593318" />
            <rect x="56" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="58" y="58" width="6" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="74" y="58" width="8" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="62" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="76" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-left wooden arrow board */}
            <polygon points="18,4 132,4 132,36 18,36 4,20" fill="#2b160a" />
            <polygon points="20,6 130,6 130,34 20,34 8,20" fill="#9a5e2f" />
            <polygon points="20,6 130,6 130,9 20,9 11,18" fill="#cfa06b" />
            <polygon points="20,31 130,31 130,34 20,34 11,22" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="18" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="24" y="7" width="22" height="2" fill="#e2e8f0" />
                <rect x="82" y="7" width="32" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="22,10 126,10 126,30 22,30 13,20" fill="#fef3c7" />
            <rect x="22" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="120" y="13" width="3" height="3" fill="#593318" />
            <rect x="120" y="24" width="3" height="3" fill="#593318" />
            <text
              x="73"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              ← {ZONE_SHORT_NAMES[leftZone]}
            </text>
          </svg>
        </button>
      )}
      {!dialogue && !storyCutsceneActive && rightZone && (
        <button
          type="button"
          onClick={() => {
            const now =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            const entryX = rightZone === 'market' ? 116 : rightZone === 'hotspring' ? 112 : 96;
            zoneCooldownRef.current = now + 700;
            pathQueueRef.current = [];
            pendingEdgeSpawnRef.current = {
              targetZone: rightZone,
              x: entryX,
              y: 304,
              petX: entryX - 26,
              petY: 308,
              facing: 'right',
            };
            soundEngine.playClick();
            onChangeZone(rightZone);
          }}
          title={`前往右侧区域：${ZONE_LABELS[rightZone]}`}
          className={`group fixed right-[max(0.75rem,var(--safe-right))] z-[15] hidden w-[11.5%] min-w-[84px] max-w-[126px] cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:block [@media(orientation:landscape)]:block ${
            zone === 'farm'
              ? 'bottom-[max(4.75rem,calc(var(--safe-bottom)+4.25rem))]'
              : 'bottom-[max(4.25rem,calc(var(--safe-bottom)+3.75rem))]'
          } [@media(max-height:460px)]:bottom-[calc(3.75rem+var(--safe-bottom))] [@media(max-height:460px)]:min-w-[74px]`}
        >
          <svg
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-auto w-full drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="60" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="62" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="62" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="68" y="34" width="2" height="28" fill="#593318" />
            <rect x="52" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="54" y="58" width="8" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="70" y="58" width="6" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="56" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="70" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-right wooden arrow board */}
            <polygon points="4,4 118,4 132,20 118,36 4,36" fill="#2b160a" />
            <polygon points="6,6 116,6 128,20 116,34 6,34" fill="#9a5e2f" />
            <polygon points="6,6 116,6 125,18 116,9 6,9" fill="#cfa06b" />
            <polygon points="6,31 116,31 125,22 116,34 6,34" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="4" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="14" y="7" width="28" height="2" fill="#e2e8f0" />
                <rect x="76" y="7" width="24" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="10,10 114,10 123,20 114,30 10,30" fill="#fef3c7" />
            <rect x="10" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="13" y="13" width="3" height="3" fill="#593318" />
            <rect x="13" y="24" width="3" height="3" fill="#593318" />
            <text
              x="63"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              {ZONE_SHORT_NAMES[rightZone]} →
            </text>
          </svg>
        </button>
      )}

      {/* ========== PORTRAIT-PHONE-ONLY FIXED ROAD SIGNPOSTS (Full-height panoramic scroll on narrow phones, hidden on tablets/landscape/desktop) ========== */}
      {!dialogue && !storyCutsceneActive && !activeAction && !(zone === 'hotspring' && soaking) && leftZone && (
        <button
          type="button"
          onClick={() => {
            const now =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            zoneCooldownRef.current = now + 700;
            pathQueueRef.current = [];
            pendingEdgeSpawnRef.current = {
              targetZone: leftZone,
              x: 564,
              y: 304,
              petX: 590,
              petY: 308,
              facing: 'left',
            };
            soundEngine.playClick();
            onChangeZone(leftZone);
          }}
          title={`前往左侧区域：${ZONE_LABELS[leftZone]}`}
          className="group fixed bottom-[calc(3.85rem+var(--safe-bottom))] left-[max(0.5rem,var(--safe-left))] z-10 cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:hidden [@media(orientation:landscape)]:hidden"
        >
          <svg
            width="92"
            height="46"
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-[46px] w-[92px] drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="64" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="66" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="66" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="72" y="34" width="2" height="28" fill="#593318" />
            <rect x="56" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="58" y="58" width="6" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="74" y="58" width="8" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="62" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="76" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-left wooden arrow board */}
            <polygon points="18,4 132,4 132,36 18,36 4,20" fill="#2b160a" />
            <polygon points="20,6 130,6 130,34 20,34 8,20" fill="#9a5e2f" />
            <polygon points="20,6 130,6 130,9 20,9 11,18" fill="#cfa06b" />
            <polygon points="20,31 130,31 130,34 20,34 11,22" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="18" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="24" y="7" width="22" height="2" fill="#e2e8f0" />
                <rect x="82" y="7" width="32" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="22,10 126,10 126,30 22,30 13,20" fill="#fef3c7" />
            <rect x="22" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="120" y="13" width="3" height="3" fill="#593318" />
            <rect x="120" y="24" width="3" height="3" fill="#593318" />
            <text
              x="73"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              ← {ZONE_SHORT_NAMES[leftZone]}
            </text>
          </svg>
        </button>
      )}
      {!dialogue && !storyCutsceneActive && !activeAction && !(zone === 'hotspring' && soaking) && rightZone && (
        <button
          type="button"
          onClick={() => {
            const now =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            const entryX = rightZone === 'market' ? 116 : rightZone === 'hotspring' ? 112 : 96;
            zoneCooldownRef.current = now + 700;
            pathQueueRef.current = [];
            pendingEdgeSpawnRef.current = {
              targetZone: rightZone,
              x: entryX,
              y: 304,
              petX: entryX - 26,
              petY: 308,
              facing: 'right',
            };
            soundEngine.playClick();
            onChangeZone(rightZone);
          }}
          title={`前往右侧区域：${ZONE_LABELS[rightZone]}`}
          className="group fixed right-[max(0.5rem,var(--safe-right))] bottom-[calc(3.85rem+var(--safe-bottom))] z-10 cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:hidden [@media(orientation:landscape)]:hidden"
        >
          <svg
            width="92"
            height="46"
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-[46px] w-[92px] drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="60" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="62" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="62" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="68" y="34" width="2" height="28" fill="#593318" />
            <rect x="52" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="54" y="58" width="8" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="70" y="58" width="6" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="56" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="70" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-right wooden arrow board */}
            <polygon points="4,4 118,4 132,20 118,36 4,36" fill="#2b160a" />
            <polygon points="6,6 116,6 128,20 116,34 6,34" fill="#9a5e2f" />
            <polygon points="6,6 116,6 125,18 116,9 6,9" fill="#cfa06b" />
            <polygon points="6,31 116,31 125,22 116,34 6,34" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="4" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="14" y="7" width="28" height="2" fill="#e2e8f0" />
                <rect x="76" y="7" width="24" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="10,10 114,10 123,20 114,30 10,30" fill="#fef3c7" />
            <rect x="10" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="13" y="13" width="3" height="3" fill="#593318" />
            <rect x="13" y="24" width="3" height="3" fill="#593318" />
            <text
              x="63"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              {ZONE_SHORT_NAMES[rightZone]} →
            </text>
          </svg>
        </button>
      )}

      {/* ========== MOBILE SINGLE-ROW PIXEL HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.45rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1.5 md:hidden">
        <div className="px-hud-bar min-w-0 flex-1 justify-between max-[420px]:!gap-1 max-[420px]:!px-1.5">
          <div className="flex min-w-0 items-center gap-1 max-[420px]:gap-0.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="px-btn shrink-0 max-[420px]:!gap-0.5 max-[420px]:!px-1.5"
              title="世界地图"
            >
              <PixelUiIcon name="map" size={14} />
              <span>地图</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (zone === 'yard') {
                  handleEnterCabin();
                } else {
                  soundEngine.playDoorOpen();
                  onChangeZone('living');
                }
              }}
              className="px-btn shrink-0 max-[420px]:!gap-0.5 max-[420px]:!px-1.5"
              title="进入小屋"
            >
              <PixelUiIcon name="door" size={14} />
              <span>进屋</span>
            </button>
            <span className="px-plate min-w-0 truncate max-[420px]:!gap-0.5 max-[420px]:!px-1.5">
              <span className="truncate">{ZONE_SHORT_NAMES[zone]}</span>
              <span className="opacity-45">·</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                <PixelUiIcon name="honey" size={12} />
                {honeyCoins}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 max-[420px]:gap-0.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                toggleShowAllTags();
              }}
              data-active={showAllTags ? 'true' : 'false'}
              aria-pressed={showAllTags}
              aria-label="切换标签显示"
              title={showAllTags ? '隐藏标签' : '显示标签'}
              className={`px-btn px-btn-icon max-[420px]:!px-1.5 ${showAllTags ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="compass" size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMobileMenuOpen((v) => !v);
              }}
              aria-label="功能菜单"
              aria-expanded={mobileMenuOpen}
              className="px-btn relative shrink-0 max-[420px]:!gap-0.5 max-[420px]:!px-1.5"
            >
              {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <PixelUiIcon name="menu" size={14} />}
              <span>菜单</span>
              {hasMobileBadge && !mobileMenuOpen && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-none border border-[#2a170b] bg-rose-500 animate-pulse" />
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
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/75 md:items-start md:justify-end md:bg-black/65 md:pt-[max(3.5rem,calc(var(--safe-top)+3rem))] md:pr-[max(0.875rem,var(--safe-right))] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setMobileMenuOpen(false))}
            role="dialog"
            aria-modal="true"
            aria-label="小镇菜单"
            data-outdoor-inline-dialog="mobile-menu"
          >
            <div
              data-no-fullscreen="true"
              className="px-modal safe-pb !animate-none !opacity-100 !bg-[#f6e6c4] !text-[#3b210e] max-h-[min(86dvh,calc(100dvh-24px))] md:max-h-[calc(100dvh-4.5rem)] w-full max-w-md [@media(max-height:520px)]:max-h-[calc(100dvh-16px)] [@media(max-height:520px)]:max-w-lg"
              style={{ backgroundColor: '#f6e6c4', opacity: 1, animation: 'none' }}
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-modal-head flex-nowrap">
              <div className="flex min-w-0 items-center gap-2 text-xs font-black tracking-wide sm:text-sm">
                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <PixelUiIcon name="compass" size={15} />
                  <span>小镇行囊</span>
                </span>
                <span className="px-plate shrink-0">
                  <PixelUiIcon name="honey" size={12} />
                  <span className="tabular-nums">{honeyCoins}</span>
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

            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f6e6c4]">
              <div
                ref={menuScrollRef}
                style={
                  canScrollMenuDown
                    ? {
                        maskImage:
                          'linear-gradient(to bottom, black 0px, black calc(100% - 22px), transparent 100%)',
                        WebkitMaskImage:
                          'linear-gradient(to bottom, black 0px, black calc(100% - 22px), transparent 100%)',
                      }
                    : undefined
                }
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#f6e6c4] p-3 [@media(max-height:520px)]:p-2"
              >
                {hasMobileBadge && (
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-2 border-rose-400/70 bg-rose-50/95 px-2.5 py-2 text-[11px] font-black text-rose-950 shadow-xs [@media(max-height:520px)]:mb-1.5 [@media(max-height:520px)]:py-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                    <span>待领提醒：</span>
                    {showAchBadge && onOpenTrophyHall && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          soundEngine.playClick();
                          onOpenTrophyHall();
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
              <div className="grid grid-cols-3 gap-2 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:[&_.px-tile-btn]:min-h-[48px] [@media(max-height:520px)]:[&_.px-tile-btn]:py-1">
                {onOpenArcade && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenArcade();
                    }}
                    className="px-tile-btn px-tile-violet"
                  >
                    <PixelUiIcon name="arcade" size={20} />
                    <span>游艺厅</span>
                  </button>
                )}
                {EDITION.hasStudyFeatures && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      navigate('/notes');
                    }}
                    className="px-tile-btn px-tile-sky"
                  >
                    <PixelUiIcon name="notes" size={20} />
                    <span>学习笔记</span>
                  </button>
                )}
                {onOpenTrophyHall && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenTrophyHall();
                    }}
                    className="px-tile-btn px-tile-amber"
                  >
                    <PixelUiIcon name="trophy" size={20} />
                    <span>成就殿堂</span>
                    {showAchBadge && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center border-2 border-[#2a170b] bg-[#e83b4a] px-1 text-[10px] font-black tabular-nums text-white">
                        {unclaimedAchievements}
                      </span>
                    )}
                  </button>
                )}
                {onOpenDailyFortune && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyFortune();
                    }}
                    className="px-tile-btn px-tile-rose"
                  >
                    <PixelUiIcon name="fortune" size={20} />
                    <span>每日签筒</span>
                    {showFortuneBadge && (
                      <span className="absolute top-1 right-1 flex h-4 items-center justify-center border-2 border-[#2a170b] bg-[#e83b4a] px-1 text-[10px] leading-none font-black text-white animate-pulse">
                        免费
                      </span>
                    )}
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
                    className="px-tile-btn px-tile-coral"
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
                    className="px-tile-btn px-tile-teal"
                  >
                    <PixelUiIcon name="passport" size={20} />
                    <span>居民护照</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="px-tile-btn px-tile-rose"
                >
                  <PixelUiIcon name="dressup" size={20} />
                  <span>角色换装</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playCatMeow();
                    if (onOpenPetCare) onOpenPetCare();
                    else onOpenStudio('pet');
                  }}
                  className="px-tile-btn px-tile-coral"
                >
                  <PixelUiIcon name="pet" size={20} />
                  <span>萌宠小屋</span>
                </button>
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpen3DViewer('avatar');
                    }}
                    className="px-tile-btn px-tile-violet"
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
                  className="px-tile-btn px-tile-sky"
                >
                  <PixelUiIcon
                    name={skyMode === 'day' ? 'sun' : skyMode === 'sunset' ? 'sunset' : 'rain'}
                    size={20}
                  />
                  <span>{weatherName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSeason(cycleTownSeason());
                  }}
                  className="px-tile-btn px-tile-emerald"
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
                      photo.request(canvasRef.current, ZONE_LABELS[zone], onTakePhoto);
                    }}
                    className="px-tile-btn px-tile-amber"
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
                    className="px-tile-btn px-tile-violet"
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
                  className="px-tile-btn px-tile-teal"
                >
                  <PixelUiIcon name={bgmStatus.muted ? 'mute' : 'jukebox'} size={20} />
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
                    className="px-tile-btn px-tile-amber"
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
                    className="px-tile-btn px-tile-emerald"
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
                    className="px-tile-btn px-tile-sky"
                  >
                    <PixelUiIcon name="guide" size={20} />
                    <span>漫游指南</span>
                  </button>
                )}
                {EDITION.hasStudyFeatures && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      navigate('/resources');
                    }}
                    className="px-tile-btn px-tile-teal"
                  >
                    <PixelUiIcon name="books" size={20} />
                    <span>资料库</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    launchFireworkShow(6, !bgmStatus.muted);
                  }}
                  className="px-tile-btn px-tile-coral"
                >
                  <PixelUiIcon name="firework" size={20} />
                  <span>放烟花</span>
                </button>
                {EDITION.hasAdminFeatures && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      navigate('/admin');
                    }}
                    className="px-tile-btn px-tile-amber"
                  >
                    <PixelUiIcon name="admin" size={20} />
                    <span>屋主后台</span>
                  </button>
                )}
              </div>
              </div>
              {canScrollMenuDown && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap border border-[#8c5a2b]/80 bg-[#fff7dc]/95 px-2 py-0.5 text-[10px] font-black text-[#5c3012] shadow-xs"
                >
                  ↓ 下滑查看更多
                </div>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* ========== DESKTOP SLIM PIXEL TOP-LEFT HUD (>= 768px) ========== */}
      <div className="px-hud-bar fixed top-[max(0.75rem,var(--safe-top))] left-[max(0.75rem,var(--safe-left))] z-20 hidden md:inline-flex [@media(max-height:460px)]:top-[max(0.5rem,var(--safe-top))] [@media(max-height:460px)]:left-[max(0.5rem,var(--safe-left))]">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="px-btn"
          title="打开世界地图"
        >
          <PixelUiIcon name="map" size={14} />
          <span>地图</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (zone === 'yard') {
              handleEnterCabin();
            } else {
              soundEngine.playDoorOpen();
              onChangeZone('living');
            }
          }}
          className="px-btn"
          title="进入小屋"
        >
          <PixelUiIcon name="door" size={14} />
          <span>进屋</span>
        </button>

        {zone !== 'yard' && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeZone('yard');
            }}
            className="px-btn"
            title="返回小屋庭院"
          >
            <span>回庭院</span>
          </button>
        )}

        <span
          title={`当前位置 · 称号：${equippedTitleLabel || '绒谷初访者'}`}
          className="px-plate"
        >
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name={ZONE_ICONS[zone]} size={13} />
            <span>{ZONE_LABELS[zone]}</span>
          </span>
          <span className="opacity-45">·</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <PixelUiIcon name="honey" size={12} />
            <span>{honeyCoins}</span>
          </span>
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
      <div className="px-hud-bar fixed top-[max(0.75rem,var(--safe-top))] right-[max(0.75rem,var(--safe-right))] z-20 hidden md:inline-flex [@media(max-height:460px)]:top-[max(0.5rem,var(--safe-top))] [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))]">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            toggleShowAllTags();
          }}
          data-active={showAllTags ? 'true' : 'false'}
          aria-pressed={showAllTags}
          title={showAllTags ? '隐藏场景标签' : '显示场景标签'}
          aria-label="切换标签显示"
          className={`px-btn px-btn-icon ${showAllTags ? 'px-btn-accent' : ''}`}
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
          <PixelUiIcon name={bgmStatus.muted ? 'mute' : 'music'} size={14} />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMobileMenuOpen((v) => !v);
          }}
          aria-expanded={mobileMenuOpen}
          title="打开小镇行囊菜单"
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

      {/* Global MainStoryTrackerHud is now mounted in CabinPage across all 6 regions */}

      {/* Cozy Once-Per-Day Yard Tree Blessing Flavor Toast (non-blocking, zero NPC/quest overlap) */}
      {zone === 'yard' && yardCharmToast && !dialogue && (
        <div
          role="status"
          aria-live="polite"
          className="stardew-wood pointer-events-none fixed bottom-[calc(7.25rem+var(--safe-bottom))] left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 px-3 py-1.5 max-md:bottom-[calc(10.5rem+var(--safe-bottom))] md:bottom-[max(3.5rem,calc(var(--safe-bottom)+3rem))] [@media(max-height:460px)]:bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]"
        >
          <PixelUiIcon name="sparkle" size={14} />
          <span className="truncate text-xs font-black text-[#451a03]">{yardCharmToast.text}</span>
          {yardCharmToast.coins > 0 && (
            <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#b45309] bg-[#fef08a] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#78350f]">
              <PixelUiIcon name="honey" size={12} />
              <span>+{yardCharmToast.coins} 蜜罐币</span>
            </span>
          )}
        </div>
      )}

      {/* Subtle Dismissible 1-Line Courtyard Keyboard Control Hint Pill */}
      {zone === 'yard' &&
        !controlHintDismissed &&
        !dialogue &&
        !activeAction &&
        !activeCameo &&
        !storyCutsceneActive &&
        !fishingModalOpen &&
        !stationBoardOpen &&
        !k404LoungeOpen &&
        !entranceConfirm &&
        !mobileMenuOpen &&
        !emotePickerOpen &&
        !externalDialogOpen && (
        <div
          role="status"
          className="fixed bottom-[max(0.875rem,var(--safe-bottom))] left-1/2 z-20 hidden max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 border border-[#c9a36a]/55 bg-[#1b120b]/82 px-3 py-1 text-[11px] font-bold tracking-wide text-[#f6e6c4] shadow-lg md:flex [@media(max-height:460px)]:hidden"
        >
          <span className="whitespace-nowrap">
            WASD 移动 · Shift 奔跑 · E 对话/交互 · M 地图 · F1 设置
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              dismissControlHint();
            }}
            aria-label="关闭操作提示"
            title="关闭操作提示"
            className="flex h-4 w-4 shrink-0 items-center justify-center text-[#e5c999]/80 transition hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Sleek Bottom-Center Persistent Physical Pose Pill (never overlaps mobile bottom dock or FarmSeedBar!) */}
      {!dialogue &&
        activeAction &&
        activeAction.durationMs === undefined &&
        (activeAction.kind === 'sit' ||
          activeAction.kind === 'sip_tea' ||
          activeAction.kind === 'soak_bath' ||
          activeAction.kind === 'warm_hands' ||
          activeAction.kind === 'dance_groove' ||
          activeAction.kind === 'telescope_peek') && (
          <div
            className="stardew-wood fixed bottom-[max(0.875rem,var(--safe-bottom))] left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]"
          >
            <PixelUiIcon name="sparkle" size={12} />
            <span className="truncate text-xs font-black text-[var(--px-fg)]">
              {stripLeadingEmoji(activeAction.label)}
            </span>
            {zone === 'market' && activeAction.propId === 'marketStall' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  const ramianLv = getFriendBondInfo('ramian').level;
                  const mingsuLv = getFriendBondInfo('mingsu').level;
                  const res = triggerFriendCameo('market_ramen_stall_rivalry', {
                    secretConditionMet: skyMode === 'night' || (ramianLv >= 3 && mingsuLv >= 3),
                  });
                  setActiveCameo(res);
                  setHoneyCoins(getTownHoneyCoins());
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#b45309] bg-[#fde047] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#451a03] transition hover:brightness-105"
              >
                <PixelUiIcon name="firework" size={11} />
                <span>汤头擂台彩蛋</span>
              </button>
            )}
            {zone === 'hotspring' &&
              (activeAction.propId === 'springBench' ||
                activeAction.propId === 'sakuraGazebo' ||
                activeAction.kind === 'soak_bath') && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    const res = triggerFriendCameo('onsen_sakura_steam_banter', {
                      secretConditionMet: skyMode === 'sunset' || skyMode === 'night',
                    });
                    setActiveCameo(res);
                    setHoneyCoins(getTownHoneyCoins());
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#be185d] bg-[#fce7f3] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#831843] transition hover:brightness-105"
                >
                  <PixelUiIcon name="spring" size={11} />
                  <span>雾气茶局彩蛋</span>
                </button>
              )}
            {zone === 'station' && activeAction.propId === 'stationBench' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  const res = triggerFriendCameo('station_midnight_clock_watch', {
                    secretConditionMet: skyMode === 'night' || isRailwayUnlocked(),
                  });
                  setActiveCameo(res);
                  setHoneyCoins(getTownHoneyCoins());
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#b45309] bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#451a03] transition hover:bg-[#fde68a]"
              >
                <PixelUiIcon name="clock" size={11} />
                <span>站台听钟彩蛋</span>
              </button>
            )}
            {activeAction.secondaryLabel && secondaryActionHandlerRef.current && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  secondaryActionHandlerRef.current?.();
                }}
                className="stardew-btn shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap"
              >
                {stripLeadingEmoji(activeAction.secondaryLabel)}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                clearActiveAction(true);
              }}
              className="shrink-0 rounded-full border border-[#8c4a18]/70 bg-[#fff7dc] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#7c2d12] transition hover:bg-[#fde68a]"
            >
              起身
            </button>
          </div>
        )}

      {/* Hot Spring Free-Wading Action Pill (Onsen Sakura Steam Banter Cameo + Step Out) */}
      {!dialogue && !activeAction && zone === 'hotspring' && soaking && (
        <div className="stardew-wood fixed bottom-[max(0.875rem,var(--safe-bottom))] left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <PixelUiIcon name="spring" size={12} />
          <span className="truncate text-xs font-black text-[#451a03]">
            樱花露天泡汤中
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playSecretUnlock();
              const res = triggerFriendCameo('onsen_sakura_steam_banter', {
                secretConditionMet: skyMode === 'sunset' || skyMode === 'night',
              });
              setActiveCameo(res);
              setHoneyCoins(getTownHoneyCoins());
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#be185d] bg-[#fce7f3] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#831843] transition hover:brightness-105"
          >
            <PixelUiIcon name="spring" size={11} />
            <span>雾气茶局彩蛋</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              handleToggleSoak();
            }}
            className="shrink-0 rounded-full border border-[#8c4a18]/70 bg-[#fff7dc] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#7c2d12] transition hover:bg-[#fde68a]"
          >
            上岸
          </button>
        </div>
      )}

      {/* Share the picker across keyboard and touch layouts. */}
      {!dialogue && !storyCutsceneActive && emotePickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="角色动作与表情"
          data-outdoor-inline-dialog="emote-picker"
          className={`stardew-wood fixed right-[max(0.75rem,var(--safe-right))] bottom-[calc(max(0.75rem,var(--safe-bottom))+3rem)] z-30 flex max-h-[calc(100%-96px)] w-40 flex-col gap-1 overflow-y-auto overscroll-contain p-1.5 [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))] [@media(max-height:460px)]:bottom-[calc(max(0.5rem,var(--safe-bottom))+2.75rem)] ${soaking || fishingModalOpen ? 'hidden md:flex' : ''}`}
        >
          <div className="flex items-center justify-between gap-1 border-b border-[#b07b3c]/45 px-1 pb-1">
            <span className="truncate text-[10px] font-black text-[var(--px-muted)]">动作与表情</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setEmotePickerOpen(false);
              }}
              aria-label="关闭动作与表情"
              className="px-close !h-5 !w-5 !min-h-0 !min-w-0 shrink-0 !p-0"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {PLAYER_EMOTES.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => triggerPlayerEmote(em.id)}
              className="px-btn shrink-0 justify-between px-2 py-1 text-left max-md:!min-h-9"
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
      {!dialogue && !storyCutsceneActive && (
        <div className="px-hud-bar fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.75rem,var(--safe-bottom))] z-20 inline-flex [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))] [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))]">
          <div className={soaking || fishingModalOpen ? 'relative hidden md:block' : 'relative'}>
            <button
              type="button"
              data-outdoor-emote-toggle="true"
              onClick={() => {
                soundEngine.playClick();
                setEmotePickerOpen((v) => !v);
              }}
              data-active={emotePickerOpen}
              title="角色真8帧动作 & 表情 (1-7)"
              aria-label="角色动作与表情"
              aria-expanded={emotePickerOpen}
              className="px-btn gap-1 px-2 max-md:!min-h-[34px]"
            >
              <PixelUiIcon name="emote" size={14} />
              <span className="text-[11px] font-black">动作</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              quickInteractRef.current();
            }}
            className="px-btn !min-h-[34px] px-3 md:!hidden"
          >
            <span>互动</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              launchFireworkShow(6, !bgmStatus.muted);
            }}
            title="放烟花"
            aria-label="放烟花"
            className="px-btn px-btn-icon max-md:!hidden"
          >
            <PixelUiIcon name="firework" size={14} />
          </button>
        </div>
      )}

      {dialogue && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={stripLeadingEmoji(dialogue.speaker)}
          data-outdoor-inline-dialog="dialogue"
          data-gamepad-scope="modal"
          onClick={() => {
            if (dialogueTyping) {
              setDialogueReveal((n) => n + 1);
            } else {
              setDialogue(null);
            }
          }}
          className="stardew-wood fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.85rem,var(--safe-bottom))] left-[max(0.75rem,var(--safe-left))] z-30 mx-auto max-h-[calc(100dvh-56px)] max-w-xl cursor-pointer overflow-y-auto overscroll-contain px-3 py-2.5 sm:right-[max(1rem,var(--safe-right))] sm:bottom-[max(1.1rem,var(--safe-bottom))] sm:left-[max(1rem,var(--safe-left))] sm:px-4 sm:py-3 [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))] [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5"
        >
          <div className="flex items-start gap-3">
            <PixelPortrait
              npcId={dialogue.npcId}
              speakerName={dialogue.speaker}
              expression={dialogue.expression}
              dialogueText={dialogue.text}
              size="md"
              tone="wood"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 border-b border-[#b07b3c]/45 pb-1">
                <span
                  className={`truncate text-xs font-black tracking-wide ${
                    zone === 'market' || zone === 'station'
                      ? 'text-[var(--px-accent)]'
                      : 'text-[#7c370f]'
                  }`}
                >
                  {stripLeadingEmoji(dialogue.speaker)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dialogueTyping) {
                      setDialogueReveal((n) => n + 1);
                    } else {
                      setDialogue(null);
                    }
                  }}
                  className="anim-bob appearance-none shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[10px] font-black text-[var(--px-muted)]"
                >
                  {dialogueTyping ? '▸ 跳过' : '▼ 关闭'}
                </button>
              </div>
              <p className="mt-1.5 min-h-[2.25rem] text-xs leading-relaxed font-bold text-[var(--px-fg)] sm:text-[13px]">
                <PixelTypewriterText
                  text={dialogue.text}
                  speakerId={dialogue.npcId ?? dialogue.speaker}
                  revealSignal={dialogueReveal}
                  onTypingStateChange={setDialogueTyping}
                />
              </p>
              {dialogue.npcId && (
                <FriendGiftBar
                  npcId={dialogue.npcId}
                  onGiftGiven={(res) => {
                    setHoneyCoins(getTownHoneyCoins());
                    setDialogue((prev) =>
                      prev
                        ? {
                            ...prev,
                            text: res.replyText,
                            expression: res.leveledUp ? 'surprised' : 'happy',
                          }
                        : prev
                    );
                    const targetNpc = npcsRef.current.find((n) => n.id === dialogue.npcId);
                    if (targetNpc) {
                      const reactPose =
                        res.reactionAction === 'sip_tea'
                          ? 'hold_item'
                          : res.reactionAction === 'dance_groove'
                            ? 'dance_b'
                            : 'cheer_joy';
                      triggerTownNpcReaction(targetNpc, reactPose, 3200);
                      interactionVfxRef.current.spawnHeartBurst(
                        targetNpc.x,
                        targetNpc.y - 22,
                        res.leveledUp ? 12 : 7,
                        res.leveledUp ?`羁绊 Lv.${res.newLevel}!`:'开心收礼！'
                      );
                    }
                  }}
                />
              )}
              {(() => {
                const dialogueFriendId = dialogue.npcId
                  ? resolveFriendBondId(dialogue.npcId)
                  : null;
                const isLockDialogue =
                  dialogue.speaker.includes('尚未解锁') || dialogue.speaker.includes('未解锁');
                const showYardDuoCameo =
                  zone === 'yard' &&
                  (dialogueFriendId === 'dongdong' || dialogueFriendId === 'cuicuisha');
                const showOutdoorTeaCameo =
                  dialogueFriendId === 'mingsu' || dialogueFriendId === 'lingxun';
                const showMarketRivalryCameo =
                  zone === 'market' &&
                  !isLockDialogue &&
                  (dialogueFriendId === 'ramian' ||
                    dialogueFriendId === 'mingsu' ||
                    dialogue.npcId === 'ramian' ||
                    dialogue.npcId === 'mingsu' ||
                    dialogue.speaker.includes('拉面') ||
                    dialogue.speaker.includes('汤头'));
                const showOnsenBanterCameo = zone === 'hotspring' && !isLockDialogue;
                const showStationClockCameo = zone === 'station' && !isLockDialogue;
                const hasActionBtn = Boolean(dialogue.actionLabel && dialogue.onAction);

                if (
                  !hasActionBtn &&
                  !showYardDuoCameo &&
                  !showOutdoorTeaCameo &&
                  !showMarketRivalryCameo &&
                  !showOnsenBanterCameo &&
                  !showStationClockCameo
                ) {
                  return null;
                }

                return (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {hasActionBtn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dialogue.onAction?.();
                        }}
                        className="stardew-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-black"
                      >
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>{stripLeadingEmoji(dialogue.actionLabel!)}</span>
                      </button>
                    )}

                    {showYardDuoCameo && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const res = triggerFriendCameo('yard_dongdong_cuicuisha_duo');
                          setDialogue(null);
                          setActiveCameo(res);
                          setHoneyCoins(getTownHoneyCoins());
                        }}
                        className="inline-flex items-center gap-1 border-2 border-[#b45309] bg-[#fde047] px-2.5 py-0.5 text-[11px] font-black text-[#451a03] shadow-[0_0_10px_rgba(250,204,21,0.55)] transition hover:brightness-105 active:translate-y-[1px]"
                      >
                        <PixelUiIcon name="heart" size={12} />
                        <span>双狐彩蛋</span>
                      </button>
                    )}

                    {showOutdoorTeaCameo && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const res = triggerFriendCameo('yard_mingsu_lingxun_tea', {
                            secretConditionMet: skyMode === 'sunset' || skyMode === 'night',
                          });
                          setDialogue(null);
                          setActiveCameo(res);
                          setHoneyCoins(getTownHoneyCoins());
                        }}
                        className="inline-flex items-center gap-1 border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-black text-[#451a03] shadow-[0_0_10px_rgba(245,158,11,0.45)] transition hover:bg-[#fde68a] active:translate-y-[1px]"
                      >
                        <PixelUiIcon name="sunset" size={12} />
                        <span>慢聊彩蛋</span>
                      </button>
                    )}

                    {showMarketRivalryCameo && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playSecretUnlock();
                          const ramianLv = getFriendBondInfo('ramian').level;
                          const mingsuLv = getFriendBondInfo('mingsu').level;
                          const res = triggerFriendCameo('market_ramen_stall_rivalry', {
                            secretConditionMet:
                              skyMode === 'night' || (ramianLv >= 3 && mingsuLv >= 3),
                          });
                          setDialogue(null);
                          setActiveCameo(res);
                          setHoneyCoins(getTownHoneyCoins());
                        }}
                        className="inline-flex items-center gap-1 border-2 border-[#b45309] bg-[#fde047] px-2.5 py-0.5 text-[11px] font-black text-[#451a03] shadow-[0_0_10px_rgba(250,204,21,0.5)] transition hover:brightness-105 active:translate-y-[1px]"
                      >
                        <PixelUiIcon name="firework" size={12} />
                        <span>汤头擂台彩蛋</span>
                      </button>
                    )}

                    {showOnsenBanterCameo && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playSecretUnlock();
                          const res = triggerFriendCameo('onsen_sakura_steam_banter', {
                            secretConditionMet: skyMode === 'sunset' || skyMode === 'night',
                          });
                          setDialogue(null);
                          setActiveCameo(res);
                          setHoneyCoins(getTownHoneyCoins());
                        }}
                        className="inline-flex items-center gap-1 border-2 border-[#be185d] bg-[#fce7f3] px-2.5 py-0.5 text-[11px] font-black text-[#831843] shadow-[0_0_10px_rgba(244,114,182,0.45)] transition hover:brightness-105 active:translate-y-[1px]"
                      >
                        <PixelUiIcon name="spring" size={12} />
                        <span>雾气茶局彩蛋</span>
                      </button>
                    )}

                    {showStationClockCameo && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playSecretUnlock();
                          const res = triggerFriendCameo('station_midnight_clock_watch', {
                            secretConditionMet: skyMode === 'night' || isRailwayUnlocked(),
                          });
                          setDialogue(null);
                          setActiveCameo(res);
                          setHoneyCoins(getTownHoneyCoins());
                        }}
                        className="inline-flex items-center gap-1 border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-black text-[#451a03] shadow-[0_0_10px_rgba(245,158,11,0.45)] transition hover:bg-[#fde68a] active:translate-y-[1px]"
                      >
                        <PixelUiIcon name="clock" size={12} />
                        <span>站台听钟彩蛋</span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
      {zone === 'farm' &&
        !dialogue &&
        !storyCutsceneActive &&
        !activeCameo &&
        !externalDialogOpen &&
        !mobileMenuOpen &&
        !emotePickerOpen && (
        <FarmSeedBar
          farmState={farmState}
          honeyCoins={honeyCoins}
          onSelectSeed={(cropId) => {
            soundEngine.playClick();
            setFarmState(selectFarmSeed(cropId));
          }}
          onFarmStateChange={(nextState) => {
            setFarmState(nextState);
            setHoneyCoins(getTownHoneyCoins());
          }}
          onToggleAutoFarm={() => {
            const next = toggleAutoFarm();
            setFarmState(next);
            if (next.autoManaged) {
              soundEngine.playSecretUnlock();
              const immediate = tickAutoFarm(Date.now());
              setFarmState(immediate.state);
              setHoneyCoins(immediate.coinsTotal);
              if (immediate.events.length > 0) {
                pushFarmEvents(immediate.events);
              }
            } else {
              soundEngine.playClick();
            }
          }}
          onBuySprinkler={() => {
            const res = buyAutoSprinkler();
            setFarmState(res.state);
            setHoneyCoins(res.coinsLeft);
            if (res.ok && !res.alreadyOwned) {
              soundEngine.playSecretUnlock();
              setDialogue({
                speaker: '自动山泉洒水器已安装！',
                emoji:'◆',
                text: res.state.autoManaged
                  ? '洒水器已与「一键托管」联动生效，作物实时生长速度永久提升 1.5×，躺着赚蜜罐币更快啦！'
                  : '自动山泉洒水器已启动，所有作物实时生长速度永久提升 1.5×；搭配旁边的「一键托管」还能享 1.5× 极速全自动种收卖哦！',
              });
            } else if (res.insufficientCoins) {
              soundEngine.playClick();
              showLockHintToast(`需要 ${res.cost} 蜜罐币购买自动山泉洒水器（当前 ${res.coinsLeft} 蜜罐币，安装后 1.5× 加速生长）`);
            }
          }}
        />
      )}

      <FishingMiniGameModal
        open={fishingModalOpen}
        onClose={() => {
          setFishingModalOpen(false);
          setHoneyCoins(getTownHoneyCoins());
        }}
        onOpenAquarium={onOpenAquarium}
        onFishCaught={(fishName, coins) => {
          setHoneyCoins(getTownHoneyCoins());
          setDialogue({
            speaker: `钓获 ${fishName}！+${coins} 蜜罐币`,
            emoji:'◆',
            text: `太棒啦！成功钓起「${fishName}」并赚得 +${coins} 蜜罐币！可以继续挑战解锁全部 16 种鱼类图鉴～`,
          });
        }}
      />

      {/* ========== FOREST STATION TICKET AGENT 阿鸮 & TRAIN DISPATCH BOARD ========== */}
      {zone === 'station' && stationBoardOpen && (() => {
        const trainSave = loadAnomalyTrainSave();
        const cleared = isRailwayUnlocked();
        const activeSkin = getEquippedTrainSkin();
        const isNight = skyMode === 'night';
        const lockSeaside = getWorldZoneLockInfo('seaside');
        const lockAurora = getWorldZoneLockInfo('aurora');
        const lockMaple = getWorldZoneLockInfo('maple_town');
        const lockCoral = getWorldZoneLockInfo('coral_island');
        const lockTrain = getWorldZoneLockInfo('train');
        const anyOuterUnlocked =
          lockSeaside.unlocked ||
          lockAurora.unlocked ||
          lockMaple.unlocked ||
          lockCoral.unlocked;
        const allOuterUnlocked =
          lockSeaside.unlocked &&
          lockAurora.unlocked &&
          lockMaple.unlocked &&
          lockCoral.unlocked;
        const handleSelectStationDest = (
          destZone: WorldZone,
          destLabel: string,
          lockInfo: { unlocked: boolean; lockReason: string }
        ) => {
          if (!lockInfo.unlocked) {
            soundEngine.playClick();
            showLockHintToast(`尚未解锁「${destLabel}」：${lockInfo.lockReason}`);
            return;
          }
          soundEngine.playDoorOpen();
          setStationBoardOpen(false);
          onChangeZone(destZone);
        };
        if (typeof document === 'undefined') return null;
        return createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="森林车站铁路售票处"
            data-outdoor-inline-dialog="station-board"
            data-px-theme="train"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/75"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setStationBoardOpen(false))}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal game-no-select max-h-[calc(100dvh-20px)] w-full max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap">
                <div className="flex min-w-0 items-center gap-2 text-xs font-black sm:text-sm">
                  <PixelUiIcon name="compass" size={16} />
                  <span className="truncate">{cleared ? '站长阿鸮 · 铁路售票处' : '售票员阿鸮 · 森林车站'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStationBoardOpen(false)}
                  className="px-close"
                  aria-label="关闭售票窗"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                <div className="px-card p-2.5 text-[11px] leading-relaxed">
                  {cleared
                    ? anyOuterUnlocked
                      ? '「迷雾彻底散去啦！自由选择已开放目的地，也可随时换乘 K404 星穹专列！」'
                      : '「K404 迷雾已散去！推进绒谷主线即可依次开通外域专列，你现在也能随时登上 K404 豪华观景车厢！」'
                    : isNight
                      ? anyOuterUnlocked
                        ? '「……入夜后摇铃会唤来 404 号午夜旧列车。已开通路线免费出票；若踏上 K404 支线，请守好车厢守则。」'
                        : '「……入夜后摇铃会唤来 404 号午夜旧列车。外域专列随主线推进逐线开通；若踏上 K404 支线，请守好车厢守则。」'
                      : anyOuterUnlocked
                        ? '「已开通的外域观光专列免费乘车。切记别在星夜去摇站台铜铃，否则 404 号列车会进站……」'
                        : '「外域观光专列会在推进绒谷主线后依次开通，开通后均可免费乘车。切记别在星夜去摇站台铜铃，否则 404 号列车会进站……」'}
                </div>

              {/* Train Skin Switcher Bar (Unlocked after K404 side-quest!) */}
              {cleared && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-2 border-fuchsia-400/50 bg-fuchsia-950/35 px-3 py-2">
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-fuchsia-100">
                    <PixelUiIcon name="map" size={13} />
                    <span>当前乘车涂装：</span>
                    <span className="ml-0.5 text-amber-300">
                      {activeSkin === 'k404_express' ? 'K404 星穹幻影专列（炫酷版）' : '经典田园观光列车'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setEquippedTrainSkin('normal');
                        setTrainSkin('normal');
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-black transition ${
                        activeSkin === 'normal'
                          ? 'border-sky-300 bg-sky-600 text-white'
                          : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-[var(--px-muted)] hover:border-sky-400'
                      }`}
                    >
                      <PixelUiIcon name="compass" size={12} />
                      <span>普通列车</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSecretUnlock();
                        setEquippedTrainSkin('k404_express');
                        setTrainSkin('k404_express');
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-black transition ${
                        activeSkin === 'k404_express'
                          ? 'border-amber-300 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                          : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-[var(--px-muted)] hover:border-fuchsia-400'
                      }`}
                    >
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>K404 炫酷专列</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 space-y-2.5 pr-1">
                {/* FEDERATION RAIL NETWORK: 4 OPEN DESTINATION TOWNS */}
                <div className="inline-flex items-center gap-1 text-[11px] font-black tracking-wide text-amber-300/90">
                  <PixelUiIcon name="map" size={13} />
                  <span>
                    {allOuterUnlocked
                      ? '绒星联邦铁路网 · 选择乘车目的地（全线免费发车）'
                      : anyOuterUnlocked
                        ? '绒星联邦铁路网 · 选择已开通目的地（免费发车）'
                        : '绒星联邦铁路网 · 线路时刻表与解锁进度（开通后免费发车）'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {/* 1. Seaside Town */}
                  <button
                    type="button"
                    onClick={() => handleSelectStationDest('seaside', '潮汐灯塔海滨镇', lockSeaside)}
                    className={`flex items-start gap-2.5 border-2 p-2.5 text-left transition ${
                      lockSeaside.unlocked
                        ? 'border-cyan-400/80 bg-gradient-to-r from-cyan-950/90 via-sky-950/90 to-indigo-950/85 hover:border-cyan-300 hover:brightness-110'
                        : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] opacity-75 hover:border-amber-400/60'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-cyan-400/40 bg-cyan-900/40">
                      <PixelUiIcon name={lockSeaside.unlocked ? 'summer' : 'lock'} size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-cyan-100">潮汐灯塔海滨镇</span>
                        {lockSeaside.unlocked ? (
                          <span className="rounded bg-cyan-500/25 px-1 py-0.5 text-[10px] font-black text-cyan-200">
                            海滨干线
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1 py-0.5 text-[10px] font-black text-amber-200">
                            <PixelUiIcon name="lock" size={9} />
                            <span>未解锁</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                        {lockSeaside.unlocked
                          ? '金色沙滩赶海、栈桥海钓、海獭小馆与《雾海灯塔》副本。'
                          : lockSeaside.lockReason}
                      </p>
                    </div>
                  </button>

                  {/* 2. Aurora Pine Snow Town */}
                  <button
                    type="button"
                    onClick={() => handleSelectStationDest('aurora', '极光雪松镇', lockAurora)}
                    className={`flex items-start gap-2.5 border-2 p-2.5 text-left transition ${
                      lockAurora.unlocked
                        ? 'border-sky-400/80 bg-gradient-to-r from-[var(--px-badge-bg)] via-sky-950/90 to-indigo-950/85 hover:border-sky-300 hover:brightness-110'
                        : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] opacity-75 hover:border-amber-400/60'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-sky-400/40 bg-sky-900/40">
                      <PixelUiIcon name={lockAurora.unlocked ? 'winter' : 'lock'} size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-sky-100">极光雪松镇</span>
                        {lockAurora.unlocked ? (
                          <span className="rounded bg-sky-500/25 px-1 py-0.5 text-[10px] font-black text-sky-200">
                            北境雪线
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1 py-0.5 text-[10px] font-black text-amber-200">
                            <PixelUiIcon name="lock" size={9} />
                            <span>未解锁</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                        {lockAurora.unlocked
                          ? '极光飘带、热可可木屋、冰湖滑冰与《暴风雪山庄》推理副本。'
                          : lockAurora.lockReason}
                      </p>
                    </div>
                  </button>

                  {/* 3. Maple Autumn Town */}
                  <button
                    type="button"
                    onClick={() => handleSelectStationDest('maple_town', '赤枫古镇', lockMaple)}
                    className={`flex items-start gap-2.5 border-2 p-2.5 text-left transition ${
                      lockMaple.unlocked
                        ? 'border-orange-400/80 bg-gradient-to-r from-amber-950/90 via-orange-950/85 to-rose-950/85 hover:border-orange-300 hover:brightness-110'
                        : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] opacity-75 hover:border-amber-400/60'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-orange-400/40 bg-orange-900/40">
                      <PixelUiIcon name={lockMaple.unlocked ? 'autumn' : 'lock'} size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-orange-100">赤枫古镇</span>
                        {lockMaple.unlocked ? (
                          <span className="rounded bg-orange-500/25 px-1 py-0.5 text-[10px] font-black text-orange-200">
                            赤枫高原线
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1 py-0.5 text-[10px] font-black text-amber-200">
                            <PixelUiIcon name="lock" size={9} />
                            <span>未解锁</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                        {lockMaple.unlocked
                          ? '丹枫锦鲤桥、天灯放飞、鲷鱼烧与《赤枫百鬼夜行》副本。'
                          : lockMaple.lockReason}
                      </p>
                    </div>
                  </button>

                  {/* 4. Coral Pearl Island */}
                  <button
                    type="button"
                    onClick={() => handleSelectStationDest('coral_island', '珊瑚珍珠岛', lockCoral)}
                    className={`flex items-start gap-2.5 border-2 p-2.5 text-left transition ${
                      lockCoral.unlocked
                        ? 'border-teal-400/80 bg-gradient-to-r from-teal-950/90 via-emerald-950/85 to-cyan-950/85 hover:border-teal-300 hover:brightness-110'
                        : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] opacity-75 hover:border-amber-400/60'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-teal-400/40 bg-teal-900/40">
                      <PixelUiIcon name={lockCoral.unlocked ? 'sun' : 'lock'} size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-teal-100">珊瑚珍珠岛</span>
                        {lockCoral.unlocked ? (
                          <span className="rounded bg-teal-500/25 px-1 py-0.5 text-[10px] font-black text-teal-200">
                            海铁联运线
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1 py-0.5 text-[10px] font-black text-amber-200">
                            <PixelUiIcon name="lock" size={9} />
                            <span>未解锁</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--px-muted)]">
                        {lockCoral.unlocked
                          ? '荧光蓝海环礁、彩羽椰汁吧、潜水拾珠与《星潮幽灵船》副本。'
                          : lockCoral.lockReason}
                      </p>
                    </div>
                  </button>
                </div>

                {/* EXTRA UNLOCKABLE INTERIOR SCENE: K404 Starlight Luxury Lounge */}
                {cleared && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      setStationBoardOpen(false);
                      setK404LoungeOpen(true);
                    }}
                    className="flex w-full items-start gap-3 border-2 border-amber-400/80 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/80 to-indigo-950/90 p-3 text-left transition hover:border-amber-300 hover:brightness-110"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-amber-300/60 bg-violet-900/60">
                      <PixelUiIcon name="sparkle" size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-amber-200">
                          登车进入 · K404 星穹幻影豪华观景车厢
                        </span>
                        <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                          支线通关专属内部场景
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-fuchsia-100/85">
                        净化后的紫金丝绒星穹观景车厢！全景极光星海车窗、复古星辉留声机，每日免费品尝星穹特调饮品（+12 蜜罐币）！
                      </p>
                    </div>
                  </button>
                )}

                {/* SIDE QUEST: K404 Rule-Horror Train */}
                <button
                  type="button"
                  onClick={() =>
                    handleSelectStationDest('train', 'K404 午夜规则怪谈列车', lockTrain)
                  }
                  className={`flex w-full items-start gap-3 border-2 p-3 text-left transition ${
                    lockTrain.unlocked
                      ? 'border-rose-500/70 bg-gradient-to-r from-rose-950/85 via-[var(--px-badge-bg)] to-indigo-950/85 hover:border-rose-400 hover:brightness-110'
                      : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] opacity-75 hover:border-amber-400/60'
                  }`}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-rose-400/50 bg-rose-900/50">
                    <PixelUiIcon name="skull" size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-rose-100">
                        [诡异支线] K404 次 · 午夜规则怪谈列车
                      </span>
                      <span className="rounded bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                        {cleared ? '已净化 · 可重温收集' : '通关解锁炫酷404专列+豪华车厢'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--px-muted)]">
                      高自由度中式微恐规则怪谈支线（不卡主线进度、无贴脸吓人）· 6 节可漫步车厢、真假守则推理与 3 重结局。
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-bold tabular-nums text-amber-200/90">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="book" size={12} />
                        <span>异常档案 {trainSave.discoveredAnomalies.length}/18</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="trophy" size={12} />
                        <span>结局 {trainSave.unlockedEndings.length}/3</span>
                      </span>
                      {trainSave.checkpointCarriage > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name="map" size={12} />
                          <span>检查点：0{trainSave.checkpointCarriage + 1}号车厢</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)] pt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStationBoardOpen(false);
                      handleSummonTrain();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-950/60 px-2.5 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-900/70"
                  >
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>{!cleared && isNight ? '摇铃召唤 K404' : '摇铃看车进站'}</span>
                  </button>
                  {!cleared && !isNight && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onCycleSky();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-950/60 px-2.5 py-1.5 text-xs font-black text-indigo-200 hover:bg-indigo-900/70"
                      title="切换昼夜时间（夜晚摇铃会召唤 K404 午夜列车）"
                    >
                      <PixelUiIcon name="sunset" size={13} />
                      <span>切换时间</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setStationBoardOpen(false)}
                  className="px-btn"
                >
                  留在站台
                </button>
              </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {k404LoungeOpen && (
        <K404LuxuryLoungeModal
          open={k404LoungeOpen}
          character={character}
          pet={pet}
          currentZone="station"
          onClose={() => {
            setK404LoungeOpen(false);
            setHoneyCoins(getTownHoneyCoins());
          }}
          onTravelTo={(target) => {
            setK404LoungeOpen(false);
            onChangeZone(target);
          }}
        />
      )}

      {entranceConfirm &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const isCinema = entranceConfirm === 'midnight_cinema';
            const cleared = isCinema ? cinemaCleared : honeyMillCleared;
            const modalTitle = isCinema
              ? cleared
                ? '午夜老影院（已谢幕）· 胶片第 13 排'
                : '《午夜加映 · 胶片第 13 排》'
              : cleared
                ? '风车蜜坊谷（已通关）· 百年蜜酵案'
                : '《百年蜜酵失窃案 · 风车蜜坊谷》';
            const badgeText = isCinema
              ? cleared
                ? '已谢幕 · 可重温'
                : '三重视界推理副本'
              : cleared
                ? '已通关 · 可重温'
                : '阳光治愈法庭推理';
            const teaserText = isCinema
              ? cleared
                ? '错接的午夜银盐胶片已重新对齐，老放映员默片先生在红绒帷幕后向你致意。你可以随时穿过跑马灯拱门，重温黑白默片、霓虹街机与童话绘本三重视界交织的影院奇案！'
                : '福瑞夜市东南巷口的 1950 年代复古跑马灯拱门悄然亮起，红丝绒帷幕微启，银幕深处传来 18 帧老胶片的沙沙转动声——在三重视界滤镜间穿梭，揭开第 13 排失踪放映员的真相……'
              : cleared
                ? '百年蜜酵失窃案已圆满落幕，金槐花香与温暖琥珀蜜香重新漫过整个风车蜜坊谷！随时可穿过谷地拱桥重温暖心推理法庭与秘酿小游戏！'
                : '风车草甸南端藏着一座缠满金槐花的原木拱门，微风送来甘甜的百年蜜酵香气——传说中福瑞小镇「蜜罐币」起源地的酿蜜秘方离奇失踪，一场零惊吓的阳光法庭推理正等你开庭！';
            const featureTags: ReadonlyArray<{ icon: PixelUiIconName; label: string }> = isCinema
              ? [
                  { icon: 'sparkle', label: '三重视界滤镜' },
                  { icon: 'compass', label: '五室银幕搜证' },
                  { icon: cleared ? 'trophy' : 'book', label: cleared ? '谢幕放映章' : '胶片剪辑解谜' },
                ]
              : [
                  { icon: 'honey', label: '蜜罐币起源地' },
                  { icon: 'compass', label: '蜜香寻迹搜证' },
                  { icon: cleared ? 'trophy' : 'sparkle', label: cleared ? '蜜坊大侦探' : '逆转开庭指证' },
                ];
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={modalTitle}
                data-outdoor-inline-dialog="entrance-confirm"
                className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
                onMouseDown={handleBackdropMouseDown}
                onClick={(e) =>
                  handleBackdropClick(e, () => {
                    soundEngine.playClick();
                    setEntranceConfirm(null);
                  })
                }
              >
                <div
                  data-px-theme={isCinema ? 'lantern' : 'cabin'}
                  data-no-fullscreen="true"
                  className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-modal-head shrink-0 flex-nowrap gap-2">
                    <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                      <PixelUiIcon name={isCinema ? 'sparkle' : 'honey'} size={15} className="shrink-0" />
                      <span className="truncate">{modalTitle}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setEntranceConfirm(null);
                      }}
                      aria-label="关闭"
                      className="px-close shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4 text-[var(--px-fg)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-black ${
                          cleared
                            ? isCinema
                              ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                              : 'border-amber-600/80 bg-amber-100 text-amber-900'
                            : isCinema
                              ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                              : 'border-amber-500/70 bg-amber-500/20 text-amber-900'
                        }`}
                      >
                        <PixelUiIcon name={cleared ? 'trophy' : 'sparkle'} size={11} />
                        <span>{badgeText}</span>
                      </span>
                      <span className="text-[10px] font-bold text-[var(--px-muted)]">
                        {isCinema ? '位置：福瑞夜市东南巷口' : '位置：像素农场风车草甸南端'}
                      </span>
                    </div>

                    <div className="px-card p-3 text-xs leading-relaxed font-semibold">
                      {teaserText}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                      {featureTags.map((tag) => (
                        <div
                          key={tag.label}
                          className="px-card inline-flex items-center justify-center gap-1 px-2 py-2"
                        >
                          <PixelUiIcon name={tag.icon} size={13} />
                          <span>{tag.label}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        ref={entranceConfirmDefaultBtnRef}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setEntranceConfirm(null);
                        }}
                        className="px-btn px-3.5 py-1.5 text-xs"
                      >
                        {isCinema ? '先逛福瑞夜市' : '先逛像素农场'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetZone = entranceConfirm;
                          setEntranceConfirm(null);
                          soundEngine.playDoorOpen();
                          onChangeZone(targetZone);
                        }}
                        className="px-btn px-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                      >
                        <PixelUiIcon name={cleared ? 'sparkle' : 'door'} size={13} />
                        <span>
                          {isCinema
                            ? cleared
                              ? '重返第 13 排'
                              : '检票步入影院'
                            : cleared
                              ? '重游风车蜜坊谷'
                              : '穿过拱桥探案'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      <FriendCameoDialogCard
        result={activeCameo}
        onClose={() => {
          setActiveCameo(null);
          setHoneyCoins(getTownHoneyCoins());
        }}
      />

      {/* Non-blocking Main Story Lock / Hint Toast Banner (floats cleanly above Station Board & HUD) */}
      {lockHintToast &&
        !dialogue &&
        !activeCameo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            data-px-theme={zone === 'market' || zone === 'station' ? 'lantern' : 'cabin'}
            className="pointer-events-none fixed bottom-[max(1.25rem,var(--safe-bottom))] left-1/2 z-[80] w-[min(calc(100%-1.5rem),460px)] -translate-x-1/2 max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(max-height:460px)]:bottom-[calc(3.5rem+var(--safe-bottom))]"
          >
            <div className="px-hud-bar w-full justify-center gap-1.5 border-amber-400/90 px-3.5 py-2 text-center text-xs font-black text-[var(--px-fg)] shadow-xl">
              <PixelUiIcon name="lock" size={13} className="shrink-0" />
              <span>{lockHintToast}</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
