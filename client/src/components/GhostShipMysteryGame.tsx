import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  Lock,
  MessageCircle,
  RotateCcw,
  ScrollText,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { loadGameSettings } from '../lib/gameSettings';
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import {
  setInstanceAmbientMuted,
  startInstanceAmbient,
  stopInstanceAmbient,
  syncInstanceAmbientVolume,
  unlockInstanceAmbient,
} from '../lib/instanceAmbientAudio';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { worldBgmEngine } from '../lib/worldBgm';
import {
  StorySpeakerPortrait,
  resolvePlayerPortraitSpeakerId,
} from './PixelPortrait';
import {
  STUDIO_DUNGEON_FALLBACK_TRACKS,
  STUDIO_WORLD_TRACKS,
} from '../lib/studioMusicCatalog';
import {
  horrorAudio,
  loadHorrorDeaths,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import {
  ACT2_CABIN_CLUE_IDS,
  ASTROLABE_ALIGNED_BEATS,
  ASTROLABE_ALIGNED_REPEAT_BEATS,
  ASTROLABE_LOCKED_BEATS,
  ASTROLABE_PREGAME_BEATS,
  COMPASS_VAULT_UNLOCK_BEATS,
  DAWN_DEPARTURE_FINALE_BEATS,
  GHOST_SHIP_CLUES,
  GHOST_SHIP_CREW_RECORDS,
  GHOST_SHIP_DECKS,
  GHOST_SHIP_DECK_ORDER,
  GHOST_SHIP_ENDING_META,
  GHOST_SHIP_INTRO_BEATS,
  GHOST_SHIP_LOBBY_META,
  HELM_CALIBRATED_REPEAT_BEATS,
  HELM_LOCKED_BEATS,
  HELM_PREGAME_BEATS,
  HELM_STORM_BREAK_BEATS,
  UPPER_DECK_CLUE_IDS,
  isGhostShipCleared,
  loadGhostShipSave,
  recordGhostShipClear,
  recordGhostShipClue,
  recordGhostShipTestimony,
  resolveGhostShipChapter,
  saveGhostShipSave,
  trySaveGhostShipSave,
  type GhostShipClueTag,
  type GhostShipDeckDef,
  type GhostShipDeckId,
  type GhostShipHotspotDef,
  type GhostShipSave,
  type GhostShipSfxCue,
  type GhostShipStageCue,
  type GhostShipStoryBeat,
} from '../lib/ghostShipScript';
import {
  SHIP_FLOOR_Y,
  getShipFloorY,
  SHIP_H,
  SHIP_W,
  disposeGhostShipRendererCaches,
  renderGhostShipDeck,
  type GhostShipHatchIndicator,
  type GhostShipRenderActor,
  type GhostShipRenderState,
} from '../lib/ghostShipRenderer';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { disposeMysteryCastSpriteCache } from '../lib/mysteryCastSprites';
import {
  approachMechanismProgress,
  cancelCinematicShot,
  createCinematicCameraState,
  screenToCinematicWorld,
  stepCinematicCamera,
  triggerCinematicShot,
  type CinematicCameraState,
} from '../lib/cinematicCamera';
import {
  computeLinearDoorDirection,
  renderCanvasWayfinder,
  type WayfinderDoorSide,
  type WayfinderDoorTarget,
  type WayfinderPropTarget,
} from '../lib/mysteryWayfinder';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { MysteryMinigameModal, type MysteryMinigameId } from './MysteryInteractiveMinigames';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';
import { PixelUiIcon } from './PixelUiIcons';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';

function getInitialTypedChars(textLen: number): number {
  if (textLen <= 0) return 0;
  return loadGameSettings().typewriterSpeed === 'instant' ? textLen : Math.min(textLen, 8);
}

function getTypewriterCharMs(): number {
  const speed = loadGameSettings().typewriterSpeed;
  if (speed === 'instant') return 0;
  if (speed === 'fast') return 6;
  return 12;
}

export { loadGhostShipSave, isGhostShipCleared };

export interface GhostShipMysteryGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'hotspot'
  | 'helm_pregame'
  | 'helm_postgame'
  | 'astrolabe_pregame'
  | 'astrolabe_postgame'
  | 'vault_unlock'
  | 'finale';

interface LiveShipActorState extends GhostShipRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveShipState {
  deckId: GhostShipDeckId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitDeck: GhostShipDeckId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveShipActorState[];
  stageCue: GhostShipStageCue;
  dawnProgress: number;
  dawnAnimating: boolean;
  compassLit: boolean;
  cinematicCam: CinematicCameraState;
  horrorIntensity: number;
  sailGoldenUnfurl: number;
  sailGoldenTarget: boolean;
  bellPulled: number;
  bellRingTimer: number;
  vaultHatchSlide: number;
  vaultHatchTarget: boolean;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
}

interface SpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const HIT_PAD = 7;
const MORSE_LAMP_STORAGE_KEY = 'dongdong_ghost_ship_morse_lamp_v1';

function loadMorseLampSolved(): boolean {
  try {
    return localStorage.getItem(MORSE_LAMP_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readMorseLampRaw(): string | null {
  try {
    return localStorage.getItem(MORSE_LAMP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveMorseLampSolved(): boolean {
  try {
    localStorage.setItem(MORSE_LAMP_STORAGE_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function restoreMorseLampRaw(prev: string | null): void {
  try {
    if (prev === null) {
      localStorage.removeItem(MORSE_LAMP_STORAGE_KEY);
    } else {
      localStorage.setItem(MORSE_LAMP_STORAGE_KEY, prev);
    }
  } catch {
    // ignore storage errors
  }
}

const COMPACT_DECK_LABELS: Record<GhostShipDeckId, string> = {
  quarterdeck: '主甲板·舵楼',
  captain_cabin: '船长密室',
  chart_room: '星图观测舱',
  cargo_hold: '底层货舱',
  compass_vault: '珍珠祭台',
};

const GHOST_SHIP_VOYAGE_RULES: readonly {
  no: number;
  title: string;
  tag: '禁忌' | '高危' | '规程' | '守则';
  text: string;
}[] = [
  {
    no: 1,
    title: '船长密室红漆木箱禁忌',
    tag: '禁忌',
    text: '甲板二船长密室右侧的血封红漆木箱封存沉船怨念，切勿因好奇擅自撬启未登记箱锁。',
  },
  {
    no: 2,
    title: '底层货舱暗阀禁忌',
    tag: '禁忌',
    text: '甲板四底层货舱左侧的锈蚀漏水暗阀直通暗海铁链，未查清底舱水密门真相前切忌强行旋动。',
  },
  {
    no: 3,
    title: '双机关联动开舱规程',
    tag: '规程',
    text: '船底珍珠罗盘祭台的水密铁门受主甲板方向舵与观测舱黄铜星盘双重联锁，须先搜集上层物证并逐一校准。',
  },
  {
    no: 4,
    title: '证物与船员证言互证',
    tag: '守则',
    text: '各层甲板的船员各执一词，请结合火漆日志、珊瑚密瓶与铜铃记录交叉核验，勿轻信单方托词。',
  },
];

/**
 * Exact 1:1 logical 640×360 bounding boxes aligned to each prop's rendered pixels
 * in `ghostShipRenderer.ts` (HiRes 1280×720 coordinates ÷ 2).
 */
const PROP_SPRITE_BOUNDS: Record<string, SpriteRect> = {
  // quarterdeck: carved wooden helm wheel + oak binnacle pedestal (HiRes cx=468, y=316..596)
  hs_wheel_notch_clue: { x: 200, y: 158, w: 70, h: 140 },
  // captain_cabin: left half of central walnut captain's desk + sealed/open logbook
  hs_torn_logbook_clue: { x: 244, y: 214, w: 84, h: 82 },
  // captain_cabin: right half of central walnut captain's desk + glowing coral glass bottle
  hs_coral_bottle_clue: { x: 332, y: 214, w: 66, h: 82 },
  // chart_room: framed wall star chart + brass armillary astrolabe + drafting table
  hs_star_chart_pin: { x: 216, y: 112, w: 180, h: 180 },
  // cargo_hold: real HD suspended bronze ship's bell under deck timber beam
  hs_pearl_ship_bell: { x: 336, y: 84, w: 56, h: 86 },
  // compass_vault: ornate stone mosaic altar + luminous pearl compass core
  hs_pearl_compass_core: { x: 250, y: 158, w: 140, h: 128 },
};

function makePropWayfinderTarget(
  hotspotId: keyof typeof PROP_SPRITE_BOUNDS,
  label: string,
  accentHex: string
): WayfinderPropTarget {
  const r = PROP_SPRITE_BOUNDS[hotspotId];
  return {
    x: Math.round(r.x + r.w / 2),
    y: r.y,
    label,
    accentHex,
  };
}

interface GhostShipWayfinderInfo {
  objectiveKey: string;
  targetDeckId: GhostShipDeckId | null;
  targetDeckName: string | null;
  doorSide: WayfinderDoorSide | null;
  doorTarget: WayfinderDoorTarget | null;
  propTarget: WayfinderPropTarget | null;
  hintTier1: string;
  hintTier2: string;
}

function resolveGhostShipWayfinder(params: {
  deckId: GhostShipDeckId;
  sessionClues: string[];
  helmCalibrated: boolean;
  astrolabeAligned: boolean;
  vaultUnlocked: boolean;
}): GhostShipWayfinderInfo {
  const { deckId, sessionClues, helmCalibrated, astrolabeAligned, vaultUnlocked } = params;
  const hasLogbook = sessionClues.includes('torn_logbook_clue');
  const hasBottle = sessionClues.includes('coral_bottle_clue');
  const hasBell = sessionClues.includes('pearl_ship_bell');
  const hasCore = sessionClues.includes('pearl_compass_core');

  let objectiveKey = 'finale';
  let targetDeckId: GhostShipDeckId | null = null;
  let prop: WayfinderPropTarget | null = null;
  let hintTier1 ='所有铁证与珍珠星核已集齐，点击右下角「破晓星潮启航大结局」见证全员和解！';
  let hintTier2 ='点击右下角金色按钮「破晓星潮启航大结局」即可触发终章破晓演绎！';

  if (!hasLogbook) {
    objectiveKey = 'act2_logbook';
    targetDeckId = 'captain_cabin';
    prop = makePropWayfinderTarget('hs_torn_logbook_clue', '火漆航海日志', '#fbbf24');
    hintTier1 ='暗线提示：船长油灯密室的书案上摊着一本火漆被撬改过的皮面航海日志。';
    hintTier2 ='精准位置：前往【甲板二 · 船长油灯密室】左侧书案，点击「撕裂的火漆航海日志」！';
  } else if (!hasBottle) {
    objectiveKey = 'act2_bottle';
    targetDeckId = 'captain_cabin';
    prop = makePropWayfinderTarget('hs_coral_bottle_clue', '珊瑚瓶密约', '#fbbf24');
    hintTier1 ='暗线提示：船长书桌右侧摆着一只发光的珊瑚软木塞玻璃瓶，里面卷着半张焦黑保单。';
    hintTier2 ='精准位置：在【甲板二 · 船长油灯密室】船长书桌右侧，点击「珊瑚密封瓶密约」！';
  } else if (!helmCalibrated) {
    objectiveKey = 'act3_helm';
    targetDeckId = 'quarterdeck';
    prop = makePropWayfinderTarget('hs_wheel_notch_clue', '星潮黄铜舵', '#38bdf8');
    hintTier1 ='暗线提示：血契阴谋已现！回到主甲板亲手转动卡死的黄铜方向舵，把航向扳回 S 24°。';
    hintTier2 ='精准位置：返回【甲板一 · 星潮主甲板】中央舵楼，点击「星潮黄铜方向舵」完成转舵机关！';
  } else if (!astrolabeAligned && (deckId !== 'cargo_hold' || hasBell)) {
    objectiveKey = 'act4_astrolabe';
    targetDeckId = 'chart_room';
    prop = makePropWayfinderTarget('hs_star_chart_pin', '黄铜星盘三环', '#fbbf24');
    hintTier1 ='暗线提示：鬼雾散开后观测舱的巨型星盘卡榫已松动，对齐三道金环即可解码底舱封印。';
    hintTier2 ='精准位置：前往【甲板三 · 星图导航观测舱】中央，点击「黄铜星盘三环机关」对齐天顶！';
  } else if (!hasBell) {
    objectiveKey = 'act4_bell';
    targetDeckId = 'cargo_hold';
    prop = makePropWayfinderTarget('hs_pearl_ship_bell', '水密门与铜铃', '#22d3ee');
    hintTier1 ='暗线提示：底层货舱的水密铁门内侧留有异常划痕，查验铁门与铜铃可听铁锚讲述最后三分钟。';
    hintTier2 ='精准位置：前往【甲板四 · 底层橡木货舱】中央，点击「水密铁门与珍珠铜铃」！';
  } else if (!astrolabeAligned) {
    objectiveKey = 'act4_astrolabe';
    targetDeckId = 'chart_room';
    prop = makePropWayfinderTarget('hs_star_chart_pin', '黄铜星盘三环', '#fbbf24');
    hintTier1 ='暗线提示：底舱水密门的真相已浮出水面，还差对齐观测舱星盘三环来开启船底暗库。';
    hintTier2 ='精准位置：前往【甲板三 · 星图导航观测舱】中央，点击「黄铜星盘三环机关」！';
  } else if (vaultUnlocked && !hasCore) {
    objectiveKey = 'act5_core';
    targetDeckId = 'compass_vault';
    prop = makePropWayfinderTarget('hs_pearl_compass_core', '珍珠星核祭台', '#fbbf24');
    hintTier1 ='暗线提示：水密铁舱门已滑开，前往最右侧透明船底祭台启封珍珠星核与血契原卷。';
    hintTier2 ='精准位置：步入【甲板五 · 船底珍珠罗盘祭台】中央，点击「珍珠星核与沉海铁证」！';
  }

  const targetDeckName = targetDeckId ? COMPACT_DECK_LABELS[targetDeckId] : null;
  const doorSide = computeLinearDoorDirection(GHOST_SHIP_DECK_ORDER, deckId, targetDeckId);
  const doorTarget: WayfinderDoorTarget | null =
    doorSide && targetDeckName
      ? {
          side: doorSide,
          targetRoomName: targetDeckName,
        }
      : null;
  const propTarget: WayfinderPropTarget | null =
    targetDeckId === deckId && prop ? prop : null;

  return {
    objectiveKey,
    targetDeckId,
    targetDeckName,
    doorSide,
    doorTarget,
    propTarget,
    hintTier1,
    hintTier2,
  };
}

/** Exact 1:1 logical 640×360 sprite boxes for interactive physical deck mechanisms (HD calibrated) */
const DECK_MECHANISM_BOUNDS: Partial<
  Record<
    GhostShipDeckId,
    { id: 'mech_sail_halyard' | 'mech_bell_cord'; rect: SpriteRect; glyph: string; label: string }
  >
> = {
  // quarterdeck: mainmast halyard pulley winch anchored right beside real HD mainmast
  quarterdeck: {
    id: 'mech_sail_halyard',
    rect: { x: 310, y: 200, w: 36, h: 98 },
    glyph: '✦',
    label: '拉起主桅扬帆索',
  },
  // cargo_hold: braided 铜钟暗索 cord & gleaming brass pull ring hanging directly below real HD bronze bell
  cargo_hold: {
    id: 'mech_bell_cord',
    rect: { x: 344, y: 174, w: 40, h: 98 },
    glyph: '✦',
    label: '铜钟暗索拉绳',
  },
};

/** Exact 1:1 logical 640×360 fitted 2D hitboxes for 2 playable 16+ Taboo Jumpscare Death Traps (HD calibrated) */
const DECK_TABOO_TRAP_BOUNDS: Partial<
  Record<
    GhostShipDeckId,
    {
      id: 'trap_ship_cursed_chest' | 'trap_ship_abyssal_chains';
      deathId: HorrorDeathId;
      rect: SpriteRect;
      glyph: string;
      label: string;
    }
  >
> = {
  // captain_cabin: dark iron-bound red-lacquered Envoy chest resting on right cabin floor (x=446..504, y=220..286)
  captain_cabin: {
    id: 'trap_ship_cursed_chest',
    deathId: 'ship_cursed_chest',
    rect: { x: 446, y: 220, w: 58, h: 66 },
    glyph: '◆',
    label: '禁忌 · 血封红漆木箱',
  },
  // cargo_hold: red-rusted deck bilge wheel valve on left coiled anchor chains & wet deck (x=162..234, y=238..296)
  cargo_hold: {
    id: 'trap_ship_abyssal_chains',
    deathId: 'ship_abyssal_chains',
    rect: { x: 162, y: 238, w: 72, h: 58 },
    glyph: '◆',
    label: '禁忌 · 锈蚀漏水暗阀',
  },
};

function getHotspotSpriteBox(
  hs: GhostShipHotspotDef,
  actors: readonly LiveShipActorState[],
  deckId?: GhostShipDeckId
): SpriteRect {
  if (hs.kind === 'crew' && hs.id.startsWith('hs_talk_')) {
    const actorId = hs.id.slice('hs_talk_'.length);
    const actor = actors.find((a) => a.id === actorId && a.visible);
    if (actor) {
      // Unified 72×96 NPC sprite drawn at scale 1.5 -> 54×72 logical px anchored at feet (actor.x, actor.y + floorDeltaY)
      const floorDeltaY = deckId ? getShipFloorY(deckId) - SHIP_FLOOR_Y : 0;
      return {
        x: Math.round(actor.x - 24),
        y: Math.round(actor.y + floorDeltaY - 72),
        w: 48,
        h: 72,
      };
    }
  }
  const exact = PROP_SPRITE_BOUNDS[hs.id];
  if (exact) return exact;
  return {
    x: Math.round(hs.x - hs.w / 2),
    y: Math.round(hs.y - hs.h / 2),
    w: Math.round(hs.w),
    h: Math.round(hs.h),
  };
}

function hitTestSpriteBox(
  pt: { x: number; y: number },
  box: SpriteRect,
  pad = HIT_PAD
): boolean {
  return (
    pt.x >= box.x - pad &&
    pt.x <= box.x + box.w + pad &&
    pt.y >= box.y - pad &&
    pt.y <= box.y + box.h + pad
  );
}

function buildActorsForDeck(deck: GhostShipDeckDef): LiveShipActorState[] {
  return deck.cast.map((c) => {
    // Keep Red Fox Mate beside the antique chest in captain_cabin so the right-side blood-sealed Envoy chest (x≈466) stays 100% unobstructed
    const initX = deck.id === 'captain_cabin' && c.id === 'chiwei' ? 408 : c.x;
    return {
      id: c.id,
      name: c.name,
      title: c.roleTitle,
      species: c.species,
      x: initX,
      y: c.y,
      targetX: initX,
      facing: c.facing,
      pose: c.pose ?? 'idle',
      emote: c.emote ?? 'none',
      outfitColor: c.outfitColor,
      visible: !c.hiddenInitially,
      walking: false,
      isSpeaking: false,
      hopOffset: 0,
      hopTimer: 0,
      hopDuration: 0.32,
      vx: 0,
      squashY: 1,
    };
  });
}

function resolveShipHorrorTarget(params: {
  cluesFound: number;
  helmCalibrated: boolean;
  astrolabeAligned: boolean;
  hasBell: boolean;
  vaultUnlocked: boolean;
}): number {
  const { cluesFound, helmCalibrated, astrolabeAligned, hasBell, vaultUnlocked } = params;
  // Act 1 (cluesFound === 0 & no mechanisms solved): clean moonlit deck with ZERO initial bloodstains!
  if (cluesFound === 0 && !helmCalibrated && !astrolabeAligned) return 0;
  // Late Act 4 / Act 5 Climax: astrolabe aligned, watertight bell/door revealed, or vault unlocked
  if (astrolabeAligned || hasBell || vaultUnlocked) return 0.88;
  // Act 3 / Early Act 4: helm broken free & phantom armada revealed beyond the mist
  if (helmCalibrated) return 0.55;
  // Act 2: subtle maritime dread creeps in as logbook forgery & sea-pact bottle are discovered
  return 0.25;
}

function createDeckLiveState(
  deck: GhostShipDeckDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  compassLit = false,
  mechOpts?: {
    sailGoldenOpen?: boolean;
    bellPulledOpen?: boolean;
    vaultHatchOpen?: boolean;
    vaultHatchAnimateFromZero?: boolean;
    horrorIntensity?: number;
  }
): LiveShipState {
  const sailOpen = Boolean(mechOpts?.sailGoldenOpen);
  const bellOpen = Boolean(mechOpts?.bellPulledOpen);
  const hatchOpen = Boolean(mechOpts?.vaultHatchOpen);
  return {
    deckId: deck.id,
    playerX: spawnX ?? deck.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingExitDeck: null,
    pendingExitFromSide: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForDeck(deck),
    stageCue: deck.id === 'quarterdeck' ? 'starlight_sail' : 'none',
    dawnProgress: 0,
    dawnAnimating: false,
    compassLit,
    cinematicCam: createCinematicCameraState(),
    horrorIntensity: mechOpts?.horrorIntensity ?? 0,
    sailGoldenUnfurl: sailOpen ? 1 : 0,
    sailGoldenTarget: sailOpen,
    bellPulled: bellOpen ? 1 : 0,
    bellRingTimer: 0,
    vaultHatchSlide: hatchOpen && !mechOpts?.vaultHatchAnimateFromZero ? 1 : 0,
    vaultHatchTarget: hatchOpen,
  };
}

function getClueTagBadgeStyle(tag: GhostShipClueTag): string {
  switch (tag) {
    case 'pearl_core':
      return 'border-amber-300/75 bg-amber-900/75 text-amber-100';
    case 'bell':
      return 'border-cyan-300/65 bg-cyan-950/75 text-cyan-200';
    case 'astrolabe':
      return 'border-indigo-400/55 bg-indigo-950/75 text-indigo-200';
    case 'bottle':
      return 'border-rose-400/55 bg-rose-950/75 text-rose-200';
    case 'logbook':
      return 'border-amber-400/50 bg-amber-950/70 text-amber-200';
    case 'helm':
    default:
      return 'border-sky-400/55 bg-sky-950/75 text-sky-200';
  }
}

export function GhostShipMysteryGame({
  character,
  onExit,
  onCleared,
}: GhostShipMysteryGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<GhostShipSave>(() => loadGhostShipSave());
  const [deckId, setDeckId] = useState<GhostShipDeckId>('quarterdeck');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<GhostShipStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<GhostShipHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Session clues, testimonies & 2 interactive mini-games tracking
  const [sessionClues, setSessionClues] = useState<string[]>(() => loadGhostShipSave().discoveredClues);
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadGhostShipSave().collectedTestimonies
  );
  const [helmCalibrated, setHelmCalibrated] = useState<boolean>(() =>
    Boolean(loadGhostShipSave().completedMinigames?.includes('ghost_helm_wheel'))
  );
  const [astrolabeAligned, setAstrolabeAligned] = useState<boolean>(() =>
    Boolean(loadGhostShipSave().completedMinigames?.includes('ghost_astrolabe_dial'))
  );
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(null);
  const [visitedCabin, setVisitedCabin] = useState<boolean>(false);
  const [vaultUnlockPlayed, setVaultUnlockPlayed] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [sailMechanismOpen, setSailMechanismOpen] = useState<boolean>(() =>
    Boolean(loadGhostShipSave().completedMinigames?.includes('ghost_helm_wheel'))
  );
  const [bellMechanismPulled, setBellMechanismPulled] = useState<boolean>(() =>
    Boolean(loadGhostShipSave().discoveredClues?.includes('pearl_ship_bell'))
  );
  // Default FALSE so players genuinely explore the 1280×720 ship artwork without spoiler beacons
  const [showHints, setShowHints] = useState(false);
  // Shared Wayfinder (default ON so players never get lost across the 5 galleon decks)
  const [showWayfinder, setShowWayfinder] = useState(true);
  // Bonus puzzle: 船首信号灯 · 冥海摩斯应答 (`ship_morse_lamp`)
  const [morseLampSolved, setMorseLampSolved] = useState<boolean>(() => loadMorseLampSolved());

  // 16+ Taboo Death Traps & Fatal-Ending Codex State
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [recordedDeaths, setRecordedDeaths] = useState<HorrorDeathId[]>(() => loadHorrorDeaths());

  // Pearl Nautical Notebook modal, mobile menu & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backlog = useStoryBacklog(240);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'crew' | 'rules'>('clues');
  const [clueFilter, setClueFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state (100% local ./music/ tracks only!)
  const [muted, setMuted] = useState(() => worldBgmEngine.getStatus().muted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const characterRef = useRef(character);
  characterRef.current = character;
  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    const bgmStatus = worldBgmEngine.getStatus();
    setInstanceAmbientMuted(nextMuted);
    bgmPlayerRef.current?.setMuted(Boolean(nextMuted || bgmStatus.externalMuted), 0.12);
    if (nextMuted) {
      horrorAudio.stopAll();
    } else {
      unlockInstanceAmbient();
      bgmPlayerRef.current?.unlock();
    }
    if (bgmStatus.muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
  }, []);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveShipState>(createDeckLiveState(GHOST_SHIP_DECKS.quarterdeck));
  const kbLeftKeysRef = useRef<Set<string>>(new Set());
  const kbRightKeysRef = useRef<Set<string>>(new Set());
  const touchLeftPointersRef = useRef<Set<number>>(new Set());
  const touchRightPointersRef = useRef<Set<number>>(new Set());
  const syncWalkInputs = useCallback(() => {
    liveRef.current.keyLeft =
      kbLeftKeysRef.current.size > 0 || touchLeftPointersRef.current.size > 0;
    liveRef.current.keyRight =
      kbRightKeysRef.current.size > 0 || touchRightPointersRef.current.size > 0;
  }, []);
  const clearAllWalkInputs = useCallback(() => {
    kbLeftKeysRef.current.clear();
    kbRightKeysRef.current.clear();
    touchLeftPointersRef.current.clear();
    touchRightPointersRef.current.clear();
    liveRef.current.keyLeft = false;
    liveRef.current.keyRight = false;
  }, []);
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const onSaveSlotChangedRef = useRef<() => void>(() => {});
  const hintPulseUntilRef = useRef<number>(0);
  const elapsedSecRef = useRef<number>(0);
  const hintTierRef = useRef<{ key: string; tier: number }>({ key: '', tier: 0 });

  // Live synced refs for 60fps loop & atomic cutscene callbacks (prevents stale closures / soft-locks!)
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const activeBeatsRef = useRef<GhostShipStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const typedCharsRef = useRef<number>(typedChars);
  typedCharsRef.current = typedChars;
  const cutsceneOriginRef = useRef<CutsceneOrigin>(cutsceneOrigin);
  cutsceneOriginRef.current = cutsceneOrigin;
  const activeHotspotRef = useRef<GhostShipHotspotDef | null>(activeHotspot);
  activeHotspotRef.current = activeHotspot;
  const vaultUnlockPlayedRef = useRef<boolean>(vaultUnlockPlayed);
  vaultUnlockPlayedRef.current = vaultUnlockPlayed;
  const activeMinigameRef = useRef<MysteryMinigameId | null>(activeMinigame);
  activeMinigameRef.current = activeMinigame;
  const activeDeathIdRef = useRef<HorrorDeathId | null>(activeDeathId);
  activeDeathIdRef.current = activeDeathId;
  const showNotebookRef = useRef<boolean>(showNotebook);
  showNotebookRef.current = showNotebook;
  const showBacklogRef = useRef<boolean>(showBacklog);
  showBacklogRef.current = showBacklog;
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const helmCalibratedRef = useRef<boolean>(helmCalibrated);
  helmCalibratedRef.current = helmCalibrated;
  const astrolabeAlignedRef = useRef<boolean>(astrolabeAligned);
  astrolabeAlignedRef.current = astrolabeAligned;
  const sailMechanismOpenRef = useRef<boolean>(sailMechanismOpen);
  sailMechanismOpenRef.current = sailMechanismOpen;
  const bellMechanismPulledRef = useRef<boolean>(bellMechanismPulled);
  bellMechanismPulledRef.current = bellMechanismPulled;
  const showHintsRef = useRef<boolean>(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef<boolean>(showWayfinder);
  showWayfinderRef.current = showWayfinder;
  const morseLampSolvedRef = useRef<boolean>(morseLampSolved);
  morseLampSolvedRef.current = morseLampSolved;
  const vaultHatchRevealPlayedRef = useRef<boolean>(false);
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    mobileMenuOpen;

  const shipDeathCount = useMemo(
    () =>
      (recordedDeaths.includes('ship_cursed_chest') ? 1 : 0) +
      (recordedDeaths.includes('ship_abyssal_chains') ? 1 : 0),
    [recordedDeaths]
  );

  // Keep local death codex count in sync after HorrorDeathSequenceModal records a fatal taboo
  useEffect(() => {
    const syncId = window.setTimeout(() => {
      setRecordedDeaths(loadHorrorDeaths());
    }, 60);
    return () => window.clearTimeout(syncId);
  }, [activeDeathId]);

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentDeck = GHOST_SHIP_DECKS[deckId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '星潮旅人';

  const currentDeckClues = useMemo(
    () => GHOST_SHIP_CLUES.filter((c) => c.deckId === deckId),
    [deckId]
  );
  const currentDeckFoundCount = useMemo(
    () => currentDeckClues.filter((c) => sessionClues.includes(c.id)).length,
    [currentDeckClues, sessionClues]
  );
  const currentDeckCleared =
    currentDeckClues.length > 0 &&
    currentDeckFoundCount >= currentDeckClues.length &&
    (deckId !== 'quarterdeck' || helmCalibrated) &&
    (deckId !== 'chart_room' || astrolabeAligned);

  const act2CluesDone = useMemo(
    () => ACT2_CABIN_CLUE_IDS.every((id) => sessionClues.includes(id)),
    [sessionClues]
  );
  const upperCluesFoundCount = useMemo(
    () => UPPER_DECK_CLUE_IDS.filter((id) => sessionClues.includes(id)).length,
    [sessionClues]
  );
  const vaultUnlocked =
    upperCluesFoundCount >= UPPER_DECK_CLUE_IDS.length && helmCalibrated && astrolabeAligned;
  const allSixCluesFound =
    vaultUnlocked && GHOST_SHIP_CLUES.every((c) => sessionClues.includes(c.id));

  const vaultUnlockedRef = useRef(vaultUnlocked);
  vaultUnlockedRef.current = vaultUnlocked;

  const chapterInfo = useMemo(
    () =>
      resolveGhostShipChapter({
        deckId,
        sessionClues,
        helmCalibrated,
        astrolabeAligned,
        visitedCabin,
        inIntro: stageMode === 'cutscene' && cutsceneOrigin === 'intro',
      }),
    [astrolabeAligned, cutsceneOrigin, deckId, helmCalibrated, sessionClues, stageMode, visitedCabin]
  );

  const wayfinderInfo = useMemo(
    () =>
      resolveGhostShipWayfinder({
        deckId,
        sessionClues,
        helmCalibrated,
        astrolabeAligned,
        vaultUnlocked,
      }),
    [astrolabeAligned, deckId, helmCalibrated, sessionClues, vaultUnlocked]
  );
  const wayfinderInfoRef = useRef<GhostShipWayfinderInfo>(wayfinderInfo);
  wayfinderInfoRef.current = wayfinderInfo;

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentDeck.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentDeck, nearbyHotspotId]
  );

  const clearTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (finaleTimerRef.current !== null) {
      window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = null;
    }
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3400) => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToast({ id, text, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur && cur.id === id ? null : cur));
      }, durationMs);
    },
    []
  );

  const playCueSfx = useCallback(
    (cue?: GhostShipSfxCue) => {
      if (mutedRef.current || !cue) return;
      try {
        switch (cue) {
          case 'door':
            horrorAudio.playWoodDoorCreak();
            break;
          case 'chime':
            horrorAudio.playGlassChime();
            break;
          case 'dawn':
          case 'sparkle':
            soundEngine.playSecretUnlock();
            break;
          case 'paper':
            horrorAudio.playPaperRustle();
            break;
          case 'click':
          default:
            horrorAudio.playButtonPress();
            break;
        }
      } catch {
        // Ignore restricted WebAudio errors so SFX never blocks cutscene progression
      }
    },
    []
  );

  // ---- Progressive 2-Tier Puzzle Hint Handler (提示) ----
  const triggerProgressiveHint = useCallback(() => {
    const wf = wayfinderInfoRef.current;
    hintPulseUntilRef.current = performance.now() + 8500;
    const prev = hintTierRef.current;
    const nextTier = prev.key === wf.objectiveKey ? (prev.tier === 1 ? 2 : 1) : 1;
    hintTierRef.current = { key: wf.objectiveKey, tier: nextTier };
    if (!mutedRef.current) {
      try {
        horrorAudio.playGlassChime();
      } catch {
        // ignore audio errors
      }
    }
    pushToast(nextTier === 1 ? wf.hintTier1 : wf.hintTier2, 'clue', 4800);
  }, [pushToast]);

  // ---- Audio Player Lifecycle (100% Local ./music/ BGM Only!) ----
  useEffect(() => {
    const initialBgm = worldBgmEngine.getStatus();
    const initialEffectiveMuted = Boolean(initialBgm.muted || initialBgm.externalMuted);
    const player = new StudioAudioPlayer({
      volume: initialBgm.volume,
      volumeCeiling: 0.25,
      muted: initialEffectiveMuted,
    });
    bgmPlayerRef.current = player;
    let lastGlobalMuted = initialBgm.muted;
    const unsubBgm = worldBgmEngine.subscribe((status) => {
      player.setVolume(status.volume, 0.08);
      if (status.muted !== lastGlobalMuted) {
        lastGlobalMuted = status.muted;
        mutedRef.current = status.muted;
        setMuted(status.muted);
        if (status.muted) {
          horrorAudio.stopAll();
        }
      }
      const effectiveMuted = Boolean(mutedRef.current || status.muted || status.externalMuted);
      const scaledAmbientVol = Math.max(0, Math.min(1, status.volume * 0.9));
      player.setMuted(effectiveMuted, 0.12);
      syncInstanceAmbientVolume(scaledAmbientVol);
      setInstanceAmbientMuted(Boolean(mutedRef.current || status.muted));
    });
    const onSlotChanged = () => {
      onSaveSlotChangedRef.current();
    };
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      unsubBgm();
      clearTimers();
      horrorAudio.dispose();
      bgmPlayerRef.current?.dispose(0.15);
      bgmPlayerRef.current = null;
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
    };
  }, [clearTimers]);

  useEffect(
    () => () => {
      disposeGhostShipRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    },
    []
  );

  useEffect(() => {
    const player = bgmPlayerRef.current;
    if (!player) return;
    const status = worldBgmEngine.getStatus();
    const effectiveMuted = Boolean(muted || status.muted || status.externalMuted);
    const scaledAmbientVol = Math.max(0, Math.min(1, status.volume * 0.9));
    player.setMuted(effectiveMuted, 0.15);
    syncInstanceAmbientVolume(scaledAmbientVol);
    setInstanceAmbientMuted(Boolean(muted || status.muted));
    if (phase === 'playing') {
      if (!effectiveMuted) {
        player.unlock();
        unlockInstanceAmbient();
      }
      startInstanceAmbient('ghostship', scaledAmbientVol);
      const useSunriseSeaside = cutsceneOrigin === 'finale';
      player.play(
        useSunriseSeaside
          ? {
              id: 'ghost-ship-pearl-seaside',
              primaryUrl: STUDIO_WORLD_TRACKS.seaside.localPath,
              fallbackUrl: STUDIO_DUNGEON_FALLBACK_TRACKS.explore.localPath,
            }
          : {
              id: 'ghost-ship-abyss-deep-haze',
              primaryUrl: STUDIO_DUNGEON_FALLBACK_TRACKS.explore.localPath,
              fallbackUrl: STUDIO_WORLD_TRACKS.train.localPath,
            },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [cutsceneOrigin, muted, phase]);

  const handleExitShip = useCallback(() => {
    if (
      phaseRef.current === 'playing' &&
      (finaleTimerRef.current !== null || liveRef.current.dawnAnimating)
    ) {
      return;
    }
    clearTimers();
    horrorAudio.stopAll();
    bgmPlayerRef.current?.stop(0.18);
    stopInstanceAmbient(0.25);
    if (!mutedRef.current) soundEngine.playDoorOpen();
    onExit();
  }, [clearTimers, onExit]);

  // ---- Apply Beat Choreography & Compute Floating Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: GhostShipStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.deckId === 'quarterdeck' ? 'starlight_sail' : 'none');

      for (const a of s.actors) {
        a.isSpeaking = Boolean(beat && beat.speakerId === a.id);
      }

      if (!beat) {
        setBubbleAnchor(null);
        return;
      }

      playCueSfx(beat.sfxCue);

      if (beat.actions) {
        for (const act of beat.actions) {
          if (act.actorId === 'player') {
            if (typeof act.moveToX === 'number') {
              s.walkTargetX = Math.max(66, Math.min(574, act.moveToX));
            }
            if (act.facing) s.playerFacing = act.facing;
            if (act.hop) {
              s.playerHopTimer = 0.3;
              s.playerHopDuration = 0.3;
            }
            continue;
          }
          const target = s.actors.find((a) => a.id === act.actorId);
          if (!target) continue;
          if (act.show) target.visible = true;
          if (act.hide) target.visible = false;
          if (typeof act.moveToX === 'number') {
            const maxActorX = s.deckId === 'captain_cabin' && act.actorId === 'chiwei' ? 416 : 574;
            target.targetX = Math.max(66, Math.min(maxActorX, act.moveToX));
          }
          if (act.facing) target.facing = act.facing;
          if (act.pose) target.pose = act.pose;
          if (act.emote !== undefined) target.emote = act.emote;
          if (act.hop) {
            target.hopTimer = 0.34;
            target.hopDuration = 0.34;
          }
        }
      }

      const curFloorY = getShipFloorY(s.deckId);
      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: curFloorY - 90 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - SHIP_FLOOR_Y) - 86 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  // ---- Start Cutscene Helper (Synchronously updates refs + React state to prevent soft-locks!) ----
  const launchCutscene = useCallback(
    (
      origin: CutsceneOrigin,
      beats: GhostShipStoryBeat[],
      hotspot: GhostShipHotspotDef | null = null
    ) => {
      const s = liveRef.current;
      s.pendingHotspotId = null;
      s.pendingExitDeck = null;
      s.pendingExitFromSide = null;
      clearAllWalkInputs();

      if (
        origin === 'intro' ||
        origin === 'hotspot' ||
        origin === 'helm_pregame' ||
        origin === 'astrolabe_pregame'
      ) {
        cancelCinematicShot(s.cinematicCam);
      }

      if (!beats.length) {
        activeHotspotRef.current = null;
        activeBeatsRef.current = [];
        beatIndexRef.current = 0;
        typedCharsRef.current = 0;
        stageModeRef.current = 'explore';
        setActiveHotspot(null);
        setActiveBeats([]);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('explore');
        try {
          applyBeatChoreography(null);
        } catch {
          // ignore choreography errors
        }
        return;
      }

      const initialTyped = getInitialTypedChars(beats[0]?.text.length ?? 0);
      activeHotspotRef.current = hotspot;
      cutsceneOriginRef.current = origin;
      activeBeatsRef.current = beats;
      beatIndexRef.current = 0;
      typedCharsRef.current = initialTyped;
      stageModeRef.current = 'cutscene';

      setActiveHotspot(hotspot);
      setCutsceneOrigin(origin);
      setActiveBeats(beats);
      setBeatIndex(0);
      setTypedChars(initialTyped);
      setStageMode('cutscene');
      try {
        applyBeatChoreography(beats[0] ?? null);
      } catch {
        // ignore choreography/audio errors
      }
    },
    [applyBeatChoreography, clearAllWalkInputs]
  );

  // ---- Physical Environmental Mechanisms & Cinematic Close-Up Directors ----
  const triggerQuarterdeckSailMechanism = useCallback(() => {
    const s = liveRef.current;
    if (s.deckId !== 'quarterdeck') return;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;

    // Gate winch on Act 2 Captain's Cabin evidence (or calibrated helm) so Act 1 cannot prematurely unfurl golden sails!
    const cabinProofReady =
      helmCalibratedRef.current ||
      ACT2_CABIN_CLUE_IDS.every((id) => sessionCluesRef.current.includes(id));
    if (!cabinProofReady) {
      if (!mutedRef.current) {
        horrorAudio.playMetalClank();
      }
      pushToast(
        '主桅扬帆绞盘被锈蚀舵销死死卡住——请先前往「甲板二 · 船长油灯密室」查清火漆航海日志与珊瑚瓶密约！',
        'info',
        3600
      );
      return;
    }

    // Guard: once already raised / unfurled (>= 0.92), NEVER snap progress back to 0 or repeat close-up zoom!
    if (sailMechanismOpenRef.current || s.sailGoldenTarget || s.sailGoldenUnfurl >= 0.92) {
      if (!mutedRef.current) {
        horrorAudio.playMetalClank();
      }
      pushToast('主桅金帆已满胀锁定，舵销早已彻底弹开！','info', 2600);
      return;
    }

    s.sailGoldenTarget = true;
    setSailMechanismOpen(true);
    sailMechanismOpenRef.current = true;

    triggerCinematicShot(s.cinematicCam, {
      focusX: 312,
      focusY: 170,
      zoom: 1.58,
      durationSec: 2.8,
      shakeAmp: 3.2,
      caption: '「咔嚓！断舵铁锁崩裂，三桅幽帆轰然满胀转金，劈开三十年冥海鬼雾！」',
      accentHex: '#fbbf24',
      shotKey: 'quarterdeck_sail_halyard',
    });

    if (!mutedRef.current) {
      horrorAudio.playLeverPull();
      horrorAudio.playMetalClank();
    }
    koiRef.current?.burst(312 / SHIP_W, 170 / SHIP_H, '#fbbf24', { count: 28, speed: 145 });
    pushToast('主桅扬帆索已拉起！舵销解锁，三桅幽帆满胀转金！','unlock', 3400);
  }, [pushToast]);

  const triggerCargoBellMechanism = useCallback(() => {
    const s = liveRef.current;
    if (s.deckId !== 'cargo_hold') return;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;

    // Strict one-shot latch: once pulled (>= 0.92), NEVER reset progress to 0, NEVER replay pull animation or repeat close-up zoom!
    if (bellMechanismPulledRef.current || s.bellPulled >= 0.92) {
      if (!mutedRef.current) {
        horrorAudio.playMetalClank();
      }
      pushToast('铜钟暗索已拉紧锁死，水密底舱的青铜共鸣早已开启！','info', 2400);
      return;
    }

    setBellMechanismPulled(true);
    bellMechanismPulledRef.current = true;
    s.bellRingTimer = 3.0;
    s.bellPulled = Math.max(s.bellPulled, 0.25);

    triggerCinematicShot(s.cinematicCam, {
      focusX: 364,
      focusY: 128,
      zoom: 1.6,
      durationSec: 2.5,
      shakeAmp: 2.6,
      caption: '「铛——！水密舱铜钟暗索猛然拽响并彻底锁死，青铜金波荡遍荧光底舱！」',
      accentHex: '#fbbf24',
      shotKey: 'cargo_bell_cord_pull',
    });

    if (!mutedRef.current) {
      horrorAudio.playMetalClank();
      horrorAudio.playClockToll();
    }
    koiRef.current?.burst(364 / SHIP_W, 128 / SHIP_H, '#fbbf24', { count: 24, speed: 125 });
    pushToast('铜钟暗索已拉响锁死！青铜声浪激起满舱星光共鸣！','clue', 3000);
  }, [pushToast]);

  const triggerVaultHatchRevealShot = useCallback(
    (s: LiveShipState) => {
      // Guard: once watertight bulkhead door has parted (>= 0.92), NEVER snap back to 0 or repeat zoom!
      if (vaultHatchRevealPlayedRef.current || s.vaultHatchSlide >= 0.92) {
        s.vaultHatchTarget = true;
        return;
      }
      s.vaultHatchTarget = true;
      vaultHatchRevealPlayedRef.current = true;
      triggerCinematicShot(s.cinematicCam, {
        focusX: 522,
        focusY: 226,
        zoom: 1.72,
        durationSec: 2.9,
        shakeAmp: 3.8,
        caption: '「哐当——血盐封印崩裂，水密铁舱门缓缓向两侧滑开，冥海深渊与珍珠祭台蓝光倾泻而出！」',
        accentHex: '#22d3ee',
        shotKey: 'vault_hatch_reveal',
      });
      if (!mutedRef.current) {
        horrorAudio.playLockUnlock();
        horrorAudio.playHeavyStoneSlide(2.2);
      }
      koiRef.current?.burst(522 / SHIP_W, 226 / SHIP_H, '#22d3ee', { count: 30, speed: 140 });
    },
    []
  );

  // ---- Deck Transition ----
  const enterDeck = useCallback(
    (
      nextDeckId: GhostShipDeckId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      const target = GHOST_SHIP_DECKS[nextDeckId];
      if (target.lockedUntilFiveClues && !vaultUnlockedRef.current) {
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pushToast('请先完成前四幕推理与双实感机关校准，开启船底水密祭台！','info', 3400);
        return;
      }

      // Cleanly cancel any active close-up camera shot before switching decks!
      cancelCinematicShot(liveRef.current.cinematicCam);
      const preservedHorror = liveRef.current.horrorIntensity;

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 546;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 94;
        facing = 'right';
      }

      if (nextDeckId === 'captain_cabin') {
        setVisitedCabin(true);
      }

      const coreSeen = sessionCluesRef.current.includes('pearl_compass_core');
      const shouldPlayVaultHatchReveal =
        nextDeckId === 'cargo_hold' &&
        vaultUnlockedRef.current &&
        !vaultHatchRevealPlayedRef.current;

      liveRef.current = createDeckLiveState(target, spawnX, facing, coreSeen, {
        sailGoldenOpen: sailMechanismOpenRef.current || helmCalibratedRef.current,
        bellPulledOpen: bellMechanismPulledRef.current,
        vaultHatchOpen: vaultUnlockedRef.current,
        vaultHatchAnimateFromZero: shouldPlayVaultHatchReveal,
        horrorIntensity: preservedHorror,
      });
      activeHotspotRef.current = null;
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setDeckId(nextDeckId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      applyBeatChoreography(null);

      if (shouldPlayVaultHatchReveal) {
        triggerVaultHatchRevealShot(liveRef.current);
      }

      if (!opts.silent) {
        if (!mutedRef.current) horrorAudio.playWoodDoorCreak();
        pushToast(`步入 ${target.fullTitle}`,'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast, triggerVaultHatchRevealShot]
  );

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (finaleTimerRef.current !== null || liveRef.current.dawnAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.dawnAnimating = false;
      activeMinigameRef.current = null;
      activeDeathIdRef.current = null;
      showNotebookRef.current = false;
      showBacklogRef.current = false;
      modalOpenRef.current = false;
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      setPhase('lobby');
    },
    [clearAllWalkInputs, clearTimers]
  );

  const handleRequestExitConfirm = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) {
      return;
    }
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
    clearAllWalkInputs();
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  onSaveSlotChangedRef.current = () => {
    handleConfirmReturnToLobby(true);
    horrorAudio.stopAll();
    const freshSave = loadGhostShipSave();
    setSave(freshSave);
    setSessionClues(freshSave.discoveredClues);
    sessionCluesRef.current = freshSave.discoveredClues;
    setSessionTestimonies(freshSave.collectedTestimonies);
    sessionTestimoniesRef.current = freshSave.collectedTestimonies;
    const nextHelm = Boolean(freshSave.completedMinigames?.includes('ghost_helm_wheel'));
    const nextAstrolabe = Boolean(freshSave.completedMinigames?.includes('ghost_astrolabe_dial'));
    const nextBell = Boolean(freshSave.discoveredClues?.includes('pearl_ship_bell'));
    setHelmCalibrated(nextHelm);
    helmCalibratedRef.current = nextHelm;
    setAstrolabeAligned(nextAstrolabe);
    astrolabeAlignedRef.current = nextAstrolabe;
    setSailMechanismOpen(nextHelm);
    sailMechanismOpenRef.current = nextHelm;
    setBellMechanismPulled(nextBell);
    bellMechanismPulledRef.current = nextBell;
    const nextMorse = loadMorseLampSolved();
    setMorseLampSolved(nextMorse);
    morseLampSolvedRef.current = nextMorse;
    setVaultUnlockPlayed(false);
    vaultUnlockPlayedRef.current = false;
    vaultHatchRevealPlayedRef.current = false;
    setVisitedCabin(false);
    hintTierRef.current = { key: '', tier: 0 };
    hintPulseUntilRef.current = 0;
    setActiveHotspot(null);
    activeHotspotRef.current = null;
    setNearbyHotspotId(null);
    setActiveBeats([]);
    activeBeatsRef.current = [];
    setBeatIndex(0);
    beatIndexRef.current = 0;
    setTypedChars(0);
    typedCharsRef.current = 0;
    setRecordedDeaths(loadHorrorDeaths());
    setEarnedFirstClearCoins(0);
    backlog.clearEntries();
    setClueFilter('all');
    setToast(null);
  };

  // ---- Start Nautical Thriller Run ----
  const startExploration = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      clearAllWalkInputs();
      setExitConfirmOpen(false);
      setMobileMenuOpen(false);
      setActiveDeathId(null);
      activeDeathIdRef.current = null;
      const loaded = loadGhostShipSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      const initialHelm = resetSession
        ? false
        : Boolean(loaded.completedMinigames?.includes('ghost_helm_wheel'));
      const initialAstrolabe = resetSession
        ? false
        : Boolean(loaded.completedMinigames?.includes('ghost_astrolabe_dial'));

      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;
      setHelmCalibrated(initialHelm);
      helmCalibratedRef.current = initialHelm;
      setSailMechanismOpen(initialHelm);
      sailMechanismOpenRef.current = initialHelm;
      const initialBellPulled = !resetSession && initialClues.includes('pearl_ship_bell');
      setBellMechanismPulled(initialBellPulled);
      bellMechanismPulledRef.current = initialBellPulled;
      setAstrolabeAligned(initialAstrolabe);
      astrolabeAlignedRef.current = initialAstrolabe;
      activeMinigameRef.current = null;
      setActiveMinigame(null);

      const upperAlreadyDone =
        initialHelm &&
        initialAstrolabe &&
        UPPER_DECK_CLUE_IDS.every((id) => initialClues.includes(id));
      vaultUnlockPlayedRef.current = upperAlreadyDone;
      setVaultUnlockPlayed(upperAlreadyDone);
      vaultUnlockedRef.current = upperAlreadyDone;
      vaultHatchRevealPlayedRef.current = upperAlreadyDone;

      const isFreshRun =
        resetSession || (initialClues.length === 0 && !initialHelm && !initialAstrolabe);
      const spawnDeckId: GhostShipDeckId = isFreshRun
        ? 'quarterdeck'
        : (resolveGhostShipWayfinder({
            deckId: 'quarterdeck',
            sessionClues: initialClues,
            helmCalibrated: initialHelm,
            astrolabeAligned: initialAstrolabe,
            vaultUnlocked: upperAlreadyDone,
          }).targetDeckId ?? (upperAlreadyDone ? 'compass_vault' : 'quarterdeck'));
      const spawnDeck = GHOST_SHIP_DECKS[spawnDeckId];

      setVisitedCabin(
        !resetSession &&
          (spawnDeckId === 'captain_cabin' ||
            initialClues.includes('torn_logbook_clue') ||
            initialClues.includes('coral_bottle_clue'))
      );

      cancelCinematicShot(liveRef.current.cinematicCam);
      const initialHorror = resolveShipHorrorTarget({
        cluesFound: initialClues.length,
        helmCalibrated: initialHelm,
        astrolabeAligned: initialAstrolabe,
        hasBell: initialClues.includes('pearl_ship_bell'),
        vaultUnlocked: upperAlreadyDone,
      });

      liveRef.current = createDeckLiveState(
        spawnDeck,
        spawnDeck.defaultSpawnX,
        'right',
        initialClues.includes('pearl_compass_core'),
        {
          sailGoldenOpen: initialHelm,
          bellPulledOpen: initialBellPulled,
          vaultHatchOpen: upperAlreadyDone,
          horrorIntensity: initialHorror,
        }
      );
      activeHotspotRef.current = null;
      showNotebookRef.current = false;
      showBacklogRef.current = false;
      modalOpenRef.current = false;
      phaseRef.current = 'playing';
      setDeckId(spawnDeckId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setShowBacklog(false);
      backlog.clearEntries();
      setPhase('playing');

      if (isFreshRun) {
        launchCutscene('intro', GHOST_SHIP_INTRO_BEATS, null);
      } else {
        activeBeatsRef.current = [];
        beatIndexRef.current = 0;
        typedCharsRef.current = 0;
        stageModeRef.current = 'explore';
        setActiveBeats([]);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumedChapter = resolveGhostShipChapter({
          deckId: spawnDeckId,
          sessionClues: initialClues,
          helmCalibrated: initialHelm,
          astrolabeAligned: initialAstrolabe,
          visitedCabin:
            spawnDeckId === 'captain_cabin' ||
            initialClues.includes('torn_logbook_clue') ||
            initialClues.includes('coral_bottle_clue'),
          inIntro: false,
        });
        pushToast(`继续航程 · ${resumedChapter.pill}`,'info', 3000);
      }
    },
    [applyBeatChoreography, backlog.clearEntries, clearAllWalkInputs, clearTimers, launchCutscene, pushToast]
  );

  // ---- Launch Act 5 Sunrise Star-Tide Departure Finale ----
  const startDawnFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    setExitConfirmOpen(false);
    const s = liveRef.current;
    cancelCinematicShot(s.cinematicCam);
    const preservedHorror = s.horrorIntensity;
    if (s.deckId !== 'compass_vault') {
      liveRef.current = createDeckLiveState(GHOST_SHIP_DECKS.compass_vault, 286, 'right', true, {
        sailGoldenOpen: true,
        bellPulledOpen: true,
        vaultHatchOpen: true,
        horrorIntensity: preservedHorror,
      });
      setDeckId('compass_vault');
    } else {
      s.compassLit = true;
    }
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitDeck = null;

    launchCutscene('finale', DAWN_DEPARTURE_FINALE_BEATS, null);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 32, speed: 140 });
  }, [launchCutscene]);

  const finalizeVictoryEnding = useCallback(() => {
    if (finaleTimerRef.current !== null) return;
    const prevSave = loadGhostShipSave();
    const { save: updated, isFirstClear, persisted } = recordGhostShipClear();
    backlog.pushEntry({
      speaker: '终章解锁',
      text: `达成结局「${GHOST_SHIP_ENDING_META.title}」：${GHOST_SHIP_ENDING_META.subtitle}`,
      chapter: GHOST_SHIP_DECKS.compass_vault.name,
      tag: 'system',
    });
    if (!persisted) {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次通关进度与奖励暂未入账，请清理空间后重试。',
        'info',
        4800
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(GHOST_SHIP_LOBBY_META.firstClearReward, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(updated);
        setEarnedFirstClearCoins(credit.appliedDelta);
      } else {
        const rolledBack = saveGhostShipSave({
          ...updated,
          rewardClaimed: prevSave.rewardClaimed,
        });
        setSave(rolledBack);
        setEarnedFirstClearCoins(0);
        pushToast(
          '钱包存档写入失败，首次通关奖励暂未入账（可清理存储空间后再次通关领取）！',
          'info',
          4600
        );
      }
      onCleared?.();
    } else {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      onCleared?.();
    }

    if (!mutedRef.current) soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.45, 48);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      activeMinigameRef.current = null;
      activeDeathIdRef.current = null;
      showNotebookRef.current = false;
      showBacklogRef.current = false;
      modalOpenRef.current = false;
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      liveRef.current.dawnAnimating = false;
      setPhase('ending');
    }, 950);
  }, [backlog.pushEntry, onCleared, pushToast]);

  const handleOpenMorseLamp = useCallback(
    (fromMobileMenu = false) => {
      const otherModalOpen =
        showNotebookRef.current ||
        showBacklogRef.current ||
        exitConfirmOpen ||
        activeMinigameRef.current !== null ||
        activeDeathIdRef.current !== null;
      if (
        phaseRef.current !== 'playing' ||
        stageModeRef.current !== 'explore' ||
        (fromMobileMenu ? otherModalOpen : modalOpenRef.current) ||
        finaleTimerRef.current !== null ||
        liveRef.current.dawnAnimating
      ) {
        return;
      }
      if (fromMobileMenu) {
        setMobileMenuOpen(false);
      }
      const s = liveRef.current;
      if (!mutedRef.current) {
        try {
          soundEngine.playClick();
        } catch {
          // ignore
        }
      }
      cancelCinematicShot(s.cinematicCam);
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitDeck = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      activeMinigameRef.current = 'ship_morse_lamp';
      modalOpenRef.current = true;
      setActiveMinigame('ship_morse_lamp');
    },
    [exitConfirmOpen]
  );

  // ---- Trigger Hotspot (Narrative Clue, Crew Testimony, or Interactive Minigame) ----
  const startHotspotCutscene = useCallback(
    (hs: GhostShipHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      clearAllWalkInputs();
      const s = liveRef.current;
      const box = getHotspotSpriteBox(hs, s.actors, s.deckId);
      const centerX = box.x + box.w / 2;
      const centerY = box.y + box.h / 2;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitDeck = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = centerX >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      // Material-accurate foley SFX upon interacting with nautical artifacts & mechanisms
      if (!mutedRef.current) {
        if (hs.id === 'hs_torn_logbook_clue' || hs.id === 'hs_star_chart_pin') {
          horrorAudio.playPaperRustle();
        } else if (hs.id === 'hs_coral_bottle_clue' || hs.id === 'hs_pearl_compass_core') {
          horrorAudio.playGlassChime();
        } else if (hs.id === 'hs_pearl_ship_bell') {
          horrorAudio.playMetalClank();
          horrorAudio.playClockToll();
        } else if (hs.id === 'hs_wheel_notch_clue') {
          horrorAudio.playMetalClank();
        }
      }

      // Special Interactive Minigame ①: Ship Helm Wheel (Act 3)
      if (hs.minigameId === 'ghost_helm_wheel') {
        const cabinProofReady = ACT2_CABIN_CLUE_IDS.every((id) =>
          sessionCluesRef.current.includes(id)
        );
        if (!cabinProofReady) {
          koiRef.current?.burst(centerX / SHIP_W, Math.max(0.2, centerY / SHIP_H), '#38bdf8', {
            count: 14,
            speed: 95,
          });
          launchCutscene('hotspot', HELM_LOCKED_BEATS, null);
          return;
        }
        if (!helmCalibratedRef.current) {
          koiRef.current?.burst(centerX / SHIP_W, Math.max(0.2, centerY / SHIP_H), '#fbbf24', {
            count: 22,
            speed: 120,
          });
          launchCutscene('helm_pregame', HELM_PREGAME_BEATS, hs);
          return;
        }
        launchCutscene('hotspot', HELM_CALIBRATED_REPEAT_BEATS, null);
        return;
      }

      // Special Interactive Minigame ②: Celestial Astrolabe Dial (Act 4)
      if (hs.minigameId === 'ghost_astrolabe_dial') {
        if (!helmCalibratedRef.current) {
          koiRef.current?.burst(centerX / SHIP_W, Math.max(0.2, centerY / SHIP_H), '#818cf8', {
            count: 14,
            speed: 95,
          });
          launchCutscene('hotspot', ASTROLABE_LOCKED_BEATS, null);
          return;
        }
        if (!astrolabeAlignedRef.current) {
          koiRef.current?.burst(centerX / SHIP_W, Math.max(0.2, centerY / SHIP_H), '#fbbf24', {
            count: 22,
            speed: 120,
          });
          launchCutscene('astrolabe_pregame', ASTROLABE_PREGAME_BEATS, hs);
          return;
        }
        launchCutscene('hotspot', ASTROLABE_ALIGNED_REPEAT_BEATS, null);
        return;
      }

      if (hs.clueId === 'pearl_compass_core') {
        s.compassLit = true;
      }

      koiRef.current?.burst(
        centerX / SHIP_W,
        Math.max(0.2, centerY / SHIP_H),
        hs.kind === 'crew' ? '#22d3ee' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      launchCutscene('hotspot', hs.beats, hs);
    },
    [clearAllWalkInputs, launchCutscene]
  );

  // ---- Interactive Minigame Completion & Close Handlers ----
  const handleMinigameComplete = useCallback(
    (gameId: MysteryMinigameId) => {
      activeMinigameRef.current = null;
      modalOpenRef.current =
        showNotebookRef.current || showBacklogRef.current || activeDeathIdRef.current !== null;
      setActiveMinigame(null);

      if (gameId === 'ship_morse_lamp') {
        const firstSolve = !loadMorseLampSolved() && !morseLampSolvedRef.current;
        let awardedCoins = 0;
        if (firstSolve) {
          const prevRaw = readMorseLampRaw();
          if (!saveMorseLampSolved()) {
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '存档写入失败，船首信号灯解谜奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            return;
          }
          const credit = tryAddTownHoneyCoins(30, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            restoreMorseLampRaw(prevRaw);
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '钱包存档写入失败，船首信号灯解谜奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            return;
          }
          awardedCoins = credit.appliedDelta;
        } else {
          saveMorseLampSolved();
        }
        morseLampSolvedRef.current = true;
        setMorseLampSolved(true);
        if (!mutedRef.current) {
          try {
            horrorAudio.playLockUnlock();
            horrorAudio.playGlassChime();
            soundEngine.playSecretUnlock();
          } catch {
            // ignore audio errors
          }
        }
        koiRef.current?.burst(0.24, 0.34, '#38bdf8', { count: 32, speed: 145 });
        pushToast(
          firstSolve
            ?`船首摩斯信号应答成功！+${awardedCoins} 蜜罐币 —— 暗海深处百艘幽灵战舰齐闪惨白回电：「·-· -- ··· 冥海已认主，星潮静候破晓！」`
            :'船首信号灯再度闪耀！暗海百艘幽灵舰齐齐回闪幽光：「·-· -- ··· 归航航道静默守望中……」',
          'unlock',
          4600
        );
        backlog.pushEntry({
          speaker: '船首信号灯',
          text: '船首摩斯信号应答成功，暗海深处幽灵战舰齐闪回电：「冥海已认主，星潮静候破晓！」',
          chapter: GHOST_SHIP_DECKS.quarterdeck.name,
          tag: 'clue',
        });
        return;
      }

      if (gameId === 'ghost_helm_wheel') {
        const curSave = loadGhostShipSave();
        const prevMinigames = curSave.completedMinigames ?? [];
        const nextPersistedMinigames = prevMinigames.includes('ghost_helm_wheel')
          ? prevMinigames
          : ([...prevMinigames, 'ghost_helm_wheel'] as NonNullable<
              GhostShipSave['completedMinigames']
            >);
        const nextPersistedClues = curSave.discoveredClues.includes('wheel_notch_clue')
          ? curSave.discoveredClues
          : [...curSave.discoveredClues, 'wheel_notch_clue'];
        const { save: atomicSave, persisted } = trySaveGhostShipSave({
          ...curSave,
          completedMinigames: nextPersistedMinigames,
          discoveredClues: nextPersistedClues,
        });
        setSave(persisted ? atomicSave : curSave);

        setHelmCalibrated(true);
        helmCalibratedRef.current = true;
        setSailMechanismOpen(true);
        sailMechanismOpenRef.current = true;

        let nextClues = sessionCluesRef.current;
        if (!nextClues.includes('wheel_notch_clue')) {
          nextClues = [...nextClues, 'wheel_notch_clue'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          const helmClue = GHOST_SHIP_CLUES.find((c) => c.id === 'wheel_notch_clue');
          if (helmClue) {
            backlog.pushEntry({
              speaker: '航海铁证',
              text: `收录铁证【${helmClue.title}】：${helmClue.summary}`,
              chapter: helmClue.deckLabel,
              tag: 'clue',
            });
          }
        }

        const s = liveRef.current;
        // Guard: NEVER snap sailGoldenUnfurl back to 0 if player already raised the halyard (>= 0.92)!
        if (s.sailGoldenUnfurl < 0.92) {
          s.sailGoldenTarget = true;
        }
        // Avoid zoomed camera shot colliding with the immediate post-minigame cutscene speech bubble
        cancelCinematicShot(s.cinematicCam);

        if (!mutedRef.current) {
          horrorAudio.playLeverPull();
          horrorAudio.playMetalClank();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.45, 0.42, '#fbbf24', { count: 34, speed: 150 });
        pushToast(
          persisted
            ? '星潮舵破雾归位！鬼雾散去，百艘幽灵舰队在暗海中现形！'
            : '星潮舵破雾归位！但本地存档写入失败（存储空间不足），本步进度暂仅在当前会话生效。',
          persisted ? 'unlock' : 'info',
          persisted ? 3800 : 4800
        );
        launchCutscene('helm_postgame', HELM_STORM_BREAK_BEATS, null);
        return;
      }

      if (gameId === 'ghost_astrolabe_dial') {
        const curSave = loadGhostShipSave();
        const prevMinigames = curSave.completedMinigames ?? [];
        const nextPersistedMinigames = prevMinigames.includes('ghost_astrolabe_dial')
          ? prevMinigames
          : ([...prevMinigames, 'ghost_astrolabe_dial'] as NonNullable<
              GhostShipSave['completedMinigames']
            >);
        const nextPersistedClues = curSave.discoveredClues.includes('star_chart_pin')
          ? curSave.discoveredClues
          : [...curSave.discoveredClues, 'star_chart_pin'];
        const { save: atomicSave, persisted } = trySaveGhostShipSave({
          ...curSave,
          completedMinigames: nextPersistedMinigames,
          discoveredClues: nextPersistedClues,
        });
        setSave(persisted ? atomicSave : curSave);

        setAstrolabeAligned(true);
        astrolabeAlignedRef.current = true;

        let nextClues = sessionCluesRef.current;
        if (!nextClues.includes('star_chart_pin')) {
          nextClues = [...nextClues, 'star_chart_pin'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          const starClue = GHOST_SHIP_CLUES.find((c) => c.id === 'star_chart_pin');
          if (starClue) {
            backlog.pushEntry({
              speaker: '航海铁证',
              text: `收录铁证【${starClue.title}】：${starClue.summary}`,
              chapter: starClue.deckLabel,
              tag: 'clue',
            });
          }
        }

        const s = liveRef.current;
        const allUpperNow =
          helmCalibratedRef.current &&
          UPPER_DECK_CLUE_IDS.every((id) => nextClues.includes(id));
        if (allUpperNow && s.deckId === 'cargo_hold') {
          s.vaultHatchTarget = true;
          vaultHatchRevealPlayedRef.current = true;
        }
        // Avoid zoomed camera shot colliding with the immediate post-minigame cutscene speech bubble
        cancelCinematicShot(s.cinematicCam);

        if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.46, 0.42, '#fbbf24', { count: 34, speed: 150 });
        pushToast(
          persisted
            ? '血蚀星盘三环归位天顶！底舱血盐暗码已破解！'
            : '血蚀星盘三环归位天顶！但本地存档写入失败（存储空间不足），本步进度暂仅在当前会话生效。',
          persisted ? 'unlock' : 'info',
          persisted ? 3800 : 4800
        );
        launchCutscene('astrolabe_postgame', ASTROLABE_ALIGNED_BEATS, null);
      }
    },
    [backlog.pushEntry, launchCutscene, pushToast]
  );

  const handleMinigameClose = useCallback(() => {
    activeMinigameRef.current = null;
    modalOpenRef.current =
      showNotebookRef.current || showBacklogRef.current || activeDeathIdRef.current !== null;
    stageModeRef.current = 'explore';
    setActiveMinigame(null);
    setStageMode('explore');
    pushToast('已暂离机关操作，随时可再次点击该装置继续校准','info', 2800);
  }, [pushToast]);

  // ---- Advance Dialogue Beat (100% Ref-Authoritative & Soft-Lock-Proof!) ----
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

  const advanceBeat = useCallback(() => {
    if (phaseRef.current !== 'playing' || stageModeRef.current !== 'cutscene') return;
    if (
      activeMinigameRef.current !== null ||
      activeDeathIdRef.current !== null ||
      showNotebookRef.current ||
      showBacklogRef.current
    ) {
      return;
    }

    const beats = activeBeatsRef.current;
    const curIdx = beatIndexRef.current;
    const beat = beats[curIdx] ?? null;

    if (!beat) {
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      try {
        applyBeatChoreography(null);
      } catch {
        // ignore
      }
      return;
    }

    const beatTextLen = beat.text.length;
    if (typedCharsRef.current < beatTextLen) {
      typedCharsRef.current = beatTextLen;
      setTypedChars(beatTextLen);
      return;
    }

    if (curIdx + 1 < beats.length) {
      const nextIdx = curIdx + 1;
      const nextInitialTyped = getInitialTypedChars(beats[nextIdx]?.text.length ?? 0);
      beatIndexRef.current = nextIdx;
      typedCharsRef.current = nextInitialTyped;
      setBeatIndex(nextIdx);
      setTypedChars(nextInitialTyped);
      if (!mutedRef.current) {
        try {
          soundEngine.playClick();
        } catch {
          // ignore WebAudio failures
        }
      }
      try {
        applyBeatChoreography(beats[nextIdx] ?? null);
      } catch {
        // Never allow choreography/SFX error to stall beat advancement
      }
      return;
    }

    // Current cutscene completed!
    if (!mutedRef.current) {
      try {
        soundEngine.playClick();
      } catch {
        // ignore WebAudio failures
      }
    }
    try {
      applyBeatChoreography(null);
    } catch {
      // ignore
    }

    const origin = cutsceneOriginRef.current;
    const finishedHs = activeHotspotRef.current;

    if (origin === 'finale') {
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      finalizeVictoryEnding();
      return;
    }

    // Pre-game storm dialogue finished -> launch Mini-Game ① (`ghost_helm_wheel`)
    if (origin === 'helm_pregame') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      activeHotspotRef.current = null;
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      activeMinigameRef.current = 'ghost_helm_wheel';
      modalOpenRef.current = true;
      setActiveHotspot(null);
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      setActiveMinigame('ghost_helm_wheel');
      return;
    }

    // Pre-game astrolabe dialogue finished -> launch Mini-Game ② (`ghost_astrolabe_dial`)
    if (origin === 'astrolabe_pregame') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      activeHotspotRef.current = null;
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      activeMinigameRef.current = 'ghost_astrolabe_dial';
      modalOpenRef.current = true;
      setActiveHotspot(null);
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      setActiveMinigame('ghost_astrolabe_dial');
      return;
    }

    // Post-game Storm-Break 10-beat cutscene finished -> Act 4 opens!
    if (origin === 'helm_postgame') {
      pushToast(
        '第 4/5 幕开启！前往「星图观测舱」校准星盘，并探查「底层橡木货舱」水密铁门！',
        'unlock',
        4200
      );
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      return;
    }

    // Post-game Astrolabe alignment cutscene finished -> check if Compass Vault now unlocks!
    if (origin === 'astrolabe_postgame') {
      const allUpperNow =
        helmCalibratedRef.current &&
        astrolabeAlignedRef.current &&
        UPPER_DECK_CLUE_IDS.every((id) => sessionCluesRef.current.includes(id));
      if (allUpperNow && !vaultUnlockPlayedRef.current) {
        vaultUnlockPlayedRef.current = true;
        setVaultUnlockPlayed(true);
        vaultUnlockedRef.current = true;
        if (liveRef.current.deckId === 'cargo_hold') {
          triggerVaultHatchRevealShot(liveRef.current);
        }
        koiRef.current?.burst(0.86, 0.52, '#22d3ee', { count: 28, speed: 130 });
        launchCutscene('vault_unlock', COMPASS_VAULT_UNLOCK_BEATS, null);
        return;
      }
      pushToast('星盘暗码已破！前往「底层橡木货舱」查验水密隔门与珍珠铜铃！','clue', 3800);
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      return;
    }

    if (origin === 'hotspot' && finishedHs) {
      activeHotspotRef.current = null;
      setActiveHotspot(null);

      let nextClues = sessionCluesRef.current;
      let justFoundNewClue = false;
      if (finishedHs.clueId && !nextClues.includes(finishedHs.clueId)) {
        nextClues = [...nextClues, finishedHs.clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordGhostShipClue(finishedHs.clueId));
        justFoundNewClue = true;
        const clueMeta = GHOST_SHIP_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(`铁证收录 · ${clueMeta.title}`,'clue', 3400);
          backlog.pushEntry({
            speaker: '航海铁证',
            text: `收录铁证【${clueMeta.title}】：${clueMeta.summary}`,
            chapter: clueMeta.deckLabel,
            tag: 'clue',
          });
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordGhostShipTestimony(finishedHs.testimonyId));
        const tMeta = GHOST_SHIP_CREW_RECORDS.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`证言已归档：${tMeta.name}（${tMeta.role}）`,'info', 2800);
          backlog.pushEntry({
            speaker: '船员证言归档',
            text: `已归档 ${tMeta.name}（${tMeta.role}）的关键证言。`,
            chapter: tMeta.deckLabel,
            tag: 'clue',
          });
        }
      }

      // Trigger Act 3 callout right when BOTH Act 2 Captain's Cabin clues are uncovered!
      if (
        justFoundNewClue &&
        !helmCalibratedRef.current &&
        ACT2_CABIN_CLUE_IDS.every((id) => nextClues.includes(id))
      ) {
        pushToast(
          '第 3/5 幕开启！亡潮血契暗谋已现——返回「甲板一 · 星潮主甲板」手划转动方向舵！',
          'unlock',
          4400
        );
      }

      // Check 1: Collected the 6th clue (Pearl Star-Core + Confession Ledger)? Launch Act 5 Finale!
      const allSixNow =
        helmCalibratedRef.current &&
        astrolabeAlignedRef.current &&
        GHOST_SHIP_CLUES.every((c) => nextClues.includes(c.id));
      if (allSixNow && finishedHs.clueId === 'pearl_compass_core') {
        startDawnFinale();
        return;
      }

      // Check 2: Collected all 5 upper-deck clues + both minigames? Unlock Underwater Compass Vault!
      const allUpperNow =
        helmCalibratedRef.current &&
        astrolabeAlignedRef.current &&
        UPPER_DECK_CLUE_IDS.every((id) => nextClues.includes(id));
      if (allUpperNow && !vaultUnlockPlayedRef.current) {
        vaultUnlockPlayedRef.current = true;
        setVaultUnlockPlayed(true);
        vaultUnlockedRef.current = true;
        if (liveRef.current.deckId === 'cargo_hold') {
          triggerVaultHatchRevealShot(liveRef.current);
        }
        koiRef.current?.burst(0.86, 0.52, '#22d3ee', { count: 28, speed: 130 });
        launchCutscene('vault_unlock', COMPASS_VAULT_UNLOCK_BEATS, null);
        return;
      }

      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      return;
    }

    if (origin === 'vault_unlock') {
      pushToast(
        '第 5/5 幕开启！「甲板五 · 船底珍珠罗盘祭台」水密暗门已解锁！',
        'unlock',
        4400
      );
      activeBeatsRef.current = [];
      beatIndexRef.current = 0;
      typedCharsRef.current = 0;
      stageModeRef.current = 'explore';
      setActiveBeats([]);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('explore');
      return;
    }

    activeBeatsRef.current = [];
    beatIndexRef.current = 0;
    typedCharsRef.current = 0;
    stageModeRef.current = 'explore';
    setActiveBeats([]);
    setBeatIndex(0);
    setTypedChars(0);
    setStageMode('explore');
  }, [
    applyBeatChoreography,
    backlog.pushEntry,
    finalizeVictoryEnding,
    launchCutscene,
    pushToast,
    startDawnFinale,
    triggerVaultHatchRevealShot,
  ]);

  const isBlockingExternalDialog = useCallback((dlg: Element) => {
    if (
      dlg.getAttribute('aria-modal') === 'false' ||
      dlg.hasAttribute('data-no-scrim') ||
      dlg.hasAttribute('data-cameo-dialog') ||
      Boolean(dlg.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
    ) {
      return false;
    }
    const root = rootRef.current;
    return !root || (!root.contains(dlg) && !dlg.contains(root));
  }, []);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [showNotebook, mobileMenuOpen, exitConfirmOpen]);

  const hasCachedExternalDialog = useCallback(() => {
    return getCachedVisibleDialogs(true).some(isBlockingExternalDialog);
  }, [isBlockingExternalDialog]);

  const hasFreshExternalDialog = useCallback(() => {
    return getFreshVisibleDialogs(true).some(isBlockingExternalDialog);
  }, [isBlockingExternalDialog]);

  // ---- Typewriter Effect (pause-aware on hidden tab / external dialog occlusion) ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const textLen = fullBeatText.length;
    const initialChars = getInitialTypedChars(textLen);
    const charMs = getTypewriterCharMs();
    if (charMs <= 0 || initialChars >= textLen) {
      typedCharsRef.current = textLen;
      setTypedChars(textLen);
      return;
    }
    const initialNext =
      typedCharsRef.current >= textLen ? textLen : Math.max(typedCharsRef.current, initialChars);
    typedCharsRef.current = initialNext;
    setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, initialChars)));

    let elapsedMs = 0;
    let lastTickMs = performance.now();
    let isOccluded = hasCachedExternalDialog();
    let paused = document.hidden || isOccluded;
    let id: number | null = null;

    const stopTimer = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };

    const tickTypewriter = () => {
      if (paused) return;
      const now = performance.now();
      elapsedMs += Math.min(100, Math.max(0, now - lastTickMs));
      lastTickMs = now;
      const target = Math.min(
        textLen,
        Math.max(initialChars, initialChars + Math.floor(elapsedMs / charMs))
      );
      const nextRef =
        typedCharsRef.current >= textLen ? textLen : Math.max(typedCharsRef.current, target);
      typedCharsRef.current = nextRef;
      setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, target)));
      if (nextRef >= textLen || target >= textLen) {
        stopTimer();
      }
    };

    const syncPause = () => {
      isOccluded = hasCachedExternalDialog();
      const nextPaused = document.hidden || isOccluded;
      if (nextPaused) {
        if (!paused) {
          const now = performance.now();
          elapsedMs += Math.min(100, Math.max(0, now - lastTickMs));
          paused = true;
        }
        stopTimer();
      } else {
        paused = false;
        lastTickMs = performance.now();
        if (id === null && typedCharsRef.current < textLen) {
          id = window.setInterval(tickTypewriter, 24);
        }
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(syncPause);
    document.addEventListener('visibilitychange', syncPause);
    if (!paused && typedCharsRef.current < textLen) {
      id = window.setInterval(tickTypewriter, 24);
    }
    return () => {
      unsubDialogs();
      document.removeEventListener('visibilitychange', syncPause);
      stopTimer();
    };
  }, [phase, stageMode, currentBeat, beatIndex, fullBeatText, hasCachedExternalDialog]);

  // ---- Auto-Record Active Dialogue Beats into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    backlog.pushEntry({
      speaker: isPlayer ? playerDisplayName : (currentBeat.speakerName || '旁白'),
      speakerId: isPlayer ? resolvePlayerPortraitSpeakerId(character.species) : isNarrator ? undefined : currentBeat.speakerId,
      text: currentBeat.text,
      chapter: currentDeck.name,
      tag: 'dialogue',
    });
  }, [phase, stageMode, currentBeat, currentDeck, playerDisplayName, character.species, backlog.pushEntry]);

  const closeHeaderDetails = useCallback(() => {
    headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
      el.removeAttribute('open');
    });
  }, []);

  // Pause held walk keys & touch D-pad inputs when leaving explore mode or opening any modal/exit-confirm overlay
  useEffect(() => {
    if (
      stageMode === 'explore' &&
      !showBacklog &&
      !showNotebook &&
      !exitConfirmOpen &&
      !mobileMenuOpen &&
      activeMinigame === null &&
      activeDeathId === null
    ) {
      return;
    }
    clearAllWalkInputs();
  }, [
    stageMode,
    showBacklog,
    showNotebook,
    exitConfirmOpen,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    clearAllWalkInputs,
  ]);

  const blurFocusedHudControl = useCallback((): boolean => {
    const active = document.activeElement as HTMLElement | null;
    const root = rootRef.current;
    if (!active || !root || !root.contains(active)) return false;
    if (active.closest('[role="dialog"]')) return false;
    if (
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT' ||
      active.isContentEditable
    ) {
      return false;
    }
    const hudBtn = active.closest('button, summary, [role="button"]') as HTMLElement | null;
    if (hudBtn && root.contains(hudBtn) && !hudBtn.closest('[role="dialog"]')) {
      active.blur();
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / Tab / H / L / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        (hasFreshExternalDialog() && !isElementTopmostDialog(rootRef.current))
      ) {
        return;
      }
      if (showBacklog) {
        // StoryBacklogModal owns fullscreen-first Escape & L while open (avoids double-toggle race)
        return;
      }
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat || e.defaultPrevented) return;
        const fullscreenModal = document.querySelector<HTMLElement>(
          '.px-modal[data-px-fullscreen="true"]'
        );
        if (fullscreenModal) {
          e.preventDefault();
          const fsBtn = fullscreenModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            fullscreenModal.removeAttribute('data-px-fullscreen');
            window.requestAnimationFrame(() => {
              window.dispatchEvent(new Event('resize'));
            });
          }
          return;
        }
        if (
          activeDeathId !== null ||
          (phaseRef.current === 'playing' &&
            (finaleTimerRef.current !== null || liveRef.current.dawnAnimating))
        ) {
          return;
        }
        if (activeMinigame !== null) return;
        if (exitConfirmOpen) {
          e.preventDefault();
          setExitConfirmOpen(false);
          return;
        }
        if (showNotebook) {
          e.preventDefault();
          setShowNotebook(false);
          return;
        }
        if (mobileMenuOpen) {
          e.preventDefault();
          setMobileMenuOpen(false);
          return;
        }
        const openHeaderDetails = headerRef.current?.querySelectorAll('details[open]');
        if (openHeaderDetails && openHeaderDetails.length > 0) {
          e.preventDefault();
          openHeaderDetails.forEach((el) => el.removeAttribute('open'));
          return;
        }
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          handleRequestExitConfirm();
          return;
        }
        if (phaseRef.current === 'lobby' || phaseRef.current === 'ending') {
          e.preventDefault();
          handleExitShip();
          return;
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;
      if (finaleTimerRef.current !== null) return;

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (inInput) return;
      const inInteractiveControl = Boolean(
        target?.closest('button, a[href], summary, [role="button"]')
      );

      if (activeDeathId !== null || activeMinigame !== null) return;

      if (exitConfirmOpen) {
        if (
          !inInteractiveControl &&
          !e.repeat &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          e.key === 'Enter'
        ) {
          e.preventDefault();
          handleConfirmReturnToLobby();
        }
        return;
      }

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'h' || e.key === 'H')
      ) {
        if (modalOpenRef.current || liveRef.current.dawnAnimating) return;
        e.preventDefault();
        closeHeaderDetails();
        triggerProgressiveHint();
        return;
      }

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'l' || e.key === 'L')
      ) {
        if (
          activeMinigame !== null ||
          activeDeathId !== null ||
          liveRef.current.dawnAnimating ||
          showNotebook ||
          mobileMenuOpen
        ) {
          return;
        }
        e.preventDefault();
        closeHeaderDetails();
        setShowBacklog((v) => !v);
        return;
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key === 'Tab' &&
        !liveRef.current.dawnAnimating &&
        !showNotebook &&
        !mobileMenuOpen &&
        activeMinigame === null &&
        activeDeathId === null &&
        !showBacklog
      ) {
        e.preventDefault();
        if (e.repeat) return;
        closeHeaderDetails();
        if (!mutedRef.current) horrorAudio.playPaperRustle();
        setShowNotebook(true);
        return;
      }

      if (modalOpenRef.current) return;

      if (stageModeRef.current === 'cutscene') {
        const blurredHud = e.key === ' ' ? blurFocusedHudControl() : false;
        if ((e.key === ' ' || e.key === 'Enter') && inInteractiveControl && !blurredHud) {
          return;
        }
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          e.stopPropagation();
          if (e.repeat) return;
          advanceBeat();
        }
        return;
      }

      if (liveRef.current.dawnAnimating) return;

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        const blurredHud = e.key === ' ' ? blurFocusedHudControl() : false;
        if ((e.key === ' ' || e.key === 'Enter') && inInteractiveControl && !blurredHud) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        const deck = GHOST_SHIP_DECKS[s.deckId];
        if (s.nearbyHotspotId) {
          const hs = deck.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
        const nextHs = deck.hotspots.find((h) => {
          if (h.minigameId === 'ghost_helm_wheel') return !helmCalibratedRef.current;
          if (h.minigameId === 'ghost_astrolabe_dial') return !astrolabeAlignedRef.current;
          if (h.clueId) return !sessionCluesRef.current.includes(h.clueId);
          if (h.testimonyId) return !sessionTestimoniesRef.current.includes(h.testimonyId);
          return false;
        });
        if (nextHs) {
          const box = getHotspotSpriteBox(nextHs, s.actors, s.deckId);
          s.walkTargetX = Math.max(66, Math.min(574, Math.round(box.x + box.w / 2)));
          s.pendingHotspotId = nextHs.id;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.delete(e.key.toLowerCase());
        syncWalkInputs();
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        kbRightKeysRef.current.delete(e.key.toLowerCase());
        syncWalkInputs();
      }
    };

    const onBlur = () => {
      clearAllWalkInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearAllWalkInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    activeDeathId,
    activeMinigame,
    advanceBeat,
    blurFocusedHudControl,
    clearAllWalkInputs,
    closeHeaderDetails,
    exitConfirmOpen,
    handleConfirmReturnToLobby,
    handleExitShip,
    handleRequestExitConfirm,
    hasFreshExternalDialog,
    mobileMenuOpen,
    showBacklog,
    showNotebook,
    startHotspotCutscene,
    syncWalkInputs,
    triggerProgressiveHint,
  ]);

  // ---- Main 60 FPS Animation & 2x HiDPI Render Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = elapsedSecRef.current;
    let disposed = false;
    let isOccluded = hasCachedExternalDialog();

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccluded) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSec += dt;
      elapsedSecRef.current = elapsedSec;
      const tSec = elapsedSec;
      const s = liveRef.current;
      const deck = GHOST_SHIP_DECKS[s.deckId];

      // 1. Player movement & hop arc
      let moveDir = 0;
      if (stageModeRef.current === 'explore' && !modalOpenRef.current) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(58, Math.min(582, s.playerX + moveDir * 176 * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current) {
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.playerWalking = false;

          if (stageModeRef.current === 'explore') {
            if (s.pendingExitDeck) {
              const nextD = s.pendingExitDeck;
              const fromS = s.pendingExitFromSide;
              s.pendingExitDeck = null;
              s.pendingExitFromSide = null;
              enterDeck(nextD, { fromSide: fromS });
            } else if (s.pendingHotspotId) {
              const targetHs = deck.hotspots.find((h) => h.id === s.pendingHotspotId);
              s.pendingHotspotId = null;
              if (targetHs) {
                startHotspotCutscene(targetHs);
              }
            }
          }
        } else {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), 192 * dt);
          s.playerX = Math.max(58, Math.min(582, s.playerX + step));
          s.playerFacing = diff < 0 ? 'left' : 'right';
          s.playerWalking = true;
        }
      } else {
        s.playerWalking = false;
      }

      if (s.playerHopTimer > 0) {
        s.playerHopTimer = Math.max(0, s.playerHopTimer - dt);
      }
      const playerHopY =
        s.playerHopTimer > 0
          ? Math.sin((1 - s.playerHopTimer / Math.max(0.01, s.playerHopDuration)) * Math.PI) * 14
          : 0;

      // 2. Smooth crew actor animations
      for (const a of s.actors) {
        const dx = a.targetX - a.x;
        if (Math.abs(dx) > 1.5) {
          const step = Math.sign(dx) * Math.min(Math.abs(dx), 136 * dt);
          a.x += step;
          a.vx = step / Math.max(0.001, dt);
          a.facing = dx >= 0 ? 'right' : 'left';
          a.walking = true;
        } else {
          a.x = a.targetX;
          a.vx = 0;
          a.walking = false;
        }
        if (a.hopTimer > 0) {
          a.hopTimer = Math.max(0, a.hopTimer - dt);
          const p = 1 - a.hopTimer / Math.max(0.01, a.hopDuration);
          a.hopOffset = Math.sin(p * Math.PI) * 15;
          a.squashY = 1 + Math.sin(p * Math.PI) * 0.1;
        } else {
          a.hopOffset = 0;
          a.squashY = 1;
        }
      }

      // 3. Nearby hotspot detection in explore mode
      let closestId: string | null = null;
      if (stageModeRef.current === 'explore') {
        let bestDist = 76;
        for (const h of deck.hotspots) {
          const box = getHotspotSpriteBox(h, s.actors, s.deckId);
          const d = Math.abs(s.playerX - (box.x + box.w / 2));
          if (d < bestDist) {
            bestDist = d;
            closestId = h.id;
          }
        }
      }
      if (closestId !== s.nearbyHotspotId) {
        s.nearbyHotspotId = closestId;
        setNearbyHotspotId(closestId);
      }

      // 4. Dawn finale light progression + Cinematic Camera & Physical Mechanism Animation!
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.24);
      }

      stepCinematicCamera(s.cinematicCam, dt);
      // Smoothly ramp progressive maritime horror escalation (0 on Act 1 -> 0.25 -> 0.55 -> 0.88)
      const targetHorror = resolveShipHorrorTarget({
        cluesFound: sessionCluesRef.current.length,
        helmCalibrated: helmCalibratedRef.current,
        astrolabeAligned: astrolabeAlignedRef.current,
        hasBell: sessionCluesRef.current.includes('pearl_ship_bell'),
        vaultUnlocked: vaultUnlockedRef.current,
      });
      s.horrorIntensity += (targetHorror - s.horrorIntensity) * Math.min(1, dt * 2.2);
      if (Math.abs(targetHorror - s.horrorIntensity) < 0.002) {
        s.horrorIntensity = targetHorror;
      }
      s.sailGoldenUnfurl = approachMechanismProgress(
        s.sailGoldenUnfurl,
        s.sailGoldenTarget || sailMechanismOpenRef.current || helmCalibratedRef.current,
        dt,
        0.48
      );
      if (s.bellRingTimer > 0) {
        s.bellRingTimer = Math.max(0, s.bellRingTimer - dt);
      }
      // Strict one-shot latch: once bell cord is pulled, stay permanently pulled (1.0) and never snap back!
      s.bellPulled = approachMechanismProgress(
        s.bellPulled,
        bellMechanismPulledRef.current,
        dt,
        1.8
      );
      s.vaultHatchSlide = approachMechanismProgress(
        s.vaultHatchSlide,
        s.vaultHatchTarget || vaultUnlockedRef.current,
        dt,
        0.42
      );

      // 5. Render crisp 1280x720 (640x360 @ 2x) moonlit galleon canvas
      const drawStage = () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        try {
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: GhostShipRenderActor[] = s.actors.filter((a) => a.visible);
          const liveBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(liveBeat && liveBeat.speakerId === 'player');

          const wfForHatches = wayfinderInfoRef.current;
          const wayfinderActive =
            stageModeRef.current === 'explore' &&
            !s.cinematicCam.active &&
            (showWayfinderRef.current || now < hintPulseUntilRef.current);
          const hatches: GhostShipHatchIndicator[] = deck.exits.map((ex) => {
            const locked = Boolean(ex.requiresVaultUnlock && !vaultUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetDeck === 'compass_vault' && vaultUnlockedRef.current,
              hideLabel: Boolean(wayfinderActive && wfForHatches.doorTarget?.side === ex.side),
            };
          });

          const deckMech = DECK_MECHANISM_BOUNDS[s.deckId];
          const deckTrap = DECK_TABOO_TRAP_BOUNDS[s.deckId];
          const exploreHotspots =
            stageModeRef.current === 'explore' && !s.cinematicCam.active
              ? [
                  ...deck.hotspots.map((h) => {
                    const completed =
                      h.minigameId === 'ghost_helm_wheel'
                        ? helmCalibratedRef.current
                        : h.minigameId === 'ghost_astrolabe_dial'
                          ? astrolabeAlignedRef.current
                          : Boolean(
                              (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                                (h.testimonyId &&
                                  sessionTestimoniesRef.current.includes(h.testimonyId))
                            );
                    const box = getHotspotSpriteBox(h, s.actors, s.deckId);
                    return {
                      id: h.id,
                      kind: h.kind,
                      x: box.x,
                      y: box.y,
                      w: box.w,
                      h: box.h,
                      emoji: h.kind === 'crew' ? '✦' : '◆',
                      label: h.label,
                      completed,
                    };
                  }),
                  ...(deckMech
                    ? [
                        {
                          id: deckMech.id,
                          kind: 'clue' as const,
                          x: deckMech.rect.x,
                          y: deckMech.rect.y,
                          w: deckMech.rect.w,
                          h: deckMech.rect.h,
                          emoji: deckMech.glyph,
                          label:
                            deckMech.id === 'mech_sail_halyard' && sailMechanismOpenRef.current
                              ? '主桅金帆索（已锁）'
                              : deckMech.id === 'mech_bell_cord' && bellMechanismPulledRef.current
                                ? '铜钟暗索（已拉）'
                                : deckMech.label,
                          completed:
                            deckMech.id === 'mech_sail_halyard'
                              ? sailMechanismOpenRef.current
                              : bellMechanismPulledRef.current,
                        },
                      ]
                    : []),
                  ...(deckTrap
                    ? [
                        {
                          id: deckTrap.id,
                          kind: 'taboo' as const,
                          x: deckTrap.rect.x,
                          y: deckTrap.rect.y,
                          w: deckTrap.rect.w,
                          h: deckTrap.rect.h,
                          emoji: deckTrap.glyph,
                          label: deckTrap.label,
                          completed:
                            deckTrap.deathId === 'ship_cursed_chest'
                              ? helmCalibratedRef.current
                              : astrolabeAlignedRef.current,
                        },
                      ]
                    : []),
                ]
              : [];

          const renderState: GhostShipRenderState = {
            deckId: s.deckId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character: characterRef.current,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            actors: visibleActors,
            // Hide clue/crew beacons during active cutscenes & close-up cinematics!
            hotspots: exploreHotspots,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX:
              stageModeRef.current === 'explore' && !s.cinematicCam.active ? s.walkTargetX : null,
            hatches: stageModeRef.current === 'explore' && !s.cinematicCam.active ? hatches : [],
            vaultUnlocked: vaultUnlockedRef.current,
            compassLit: s.compassLit,
            stageCue: s.stageCue,
            dawnProgress: s.dawnProgress,
            cinematicCam: s.cinematicCam,
            sailGoldenUnfurl: s.sailGoldenUnfurl,
            bellPulled: s.bellPulled,
            vaultHatchSlide: s.vaultHatchSlide,
            logbookSolved: sessionCluesRef.current.includes('torn_logbook_clue'),
            helmCalibrated: helmCalibratedRef.current,
            astrolabeAligned: astrolabeAlignedRef.current,
            showHints: showHintsRef.current,
            horrorIntensity: s.horrorIntensity,
          };

          renderGhostShipDeck(ctx, renderState);

          // Shared Diegetic Canvas Wayfinder & Progressive Hint Beacon (Explore Mode only, crisp integer pixel fills)
          if (stageModeRef.current === 'explore' && !s.cinematicCam.active) {
            const strongPulse = now < hintPulseUntilRef.current;
            const wf = wayfinderInfoRef.current;
            if (showWayfinderRef.current || strongPulse) {
              renderCanvasWayfinder(ctx, SHIP_W, SHIP_H, tSec, {
                enabled: true,
                doorTarget: wf.doorTarget,
                propTarget: wf.propTarget,
                strongPulse,
              });
            }
          }

        } finally {
          ctx.restore();
        }
      };
      drawStage();

      if (!disposed && !document.hidden && !isOccluded) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const pauseLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const schedule = () => {
      if (disposed || document.hidden || isOccluded || rafId !== 0) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const syncOcclusion = () => {
      isOccluded = hasCachedExternalDialog();
      if (document.hidden || isOccluded) {
        pauseLoop();
      } else {
        schedule();
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(syncOcclusion);
    document.addEventListener('visibilitychange', syncOcclusion);
    syncOcclusion();
    return () => {
      disposed = true;
      unsubDialogs();
      document.removeEventListener('visibilitychange', syncOcclusion);
      pauseLoop();
    };
  }, [
    enterDeck,
    hasCachedExternalDialog,
    phase,
    playerDisplayName,
    startHotspotCutscene,
  ]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * SHIP_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SHIP_H;
    return screenToCinematicWorld(liveRef.current.cinematicCam, sx, sy, SHIP_W, SHIP_H);
  };

  // ---- Unified Priority Pointer Hit-Testing (Unsolved Mechanisms & Active Mini-Games ALWAYS Win!) ----
  type PointerHitCandidate =
    | { kind: 'mech'; id: 'mech_sail_halyard' | 'mech_bell_cord'; priority: number; dist: number }
    | { kind: 'trap'; id: string; deathId: HorrorDeathId; priority: number; dist: number }
    | { kind: 'hotspot'; id: string; hotspot: GhostShipHotspotDef; box: SpriteRect; priority: number; dist: number }
    | { kind: 'exit'; exit: GhostShipDeckDef['exits'][number]; priority: number; dist: number };

  const resolveDeckPointerTarget = (
    pt: { x: number; y: number },
    s: LiveShipState
  ): PointerHitCandidate | null => {
    const deck = GHOST_SHIP_DECKS[s.deckId];
    const candidates: PointerHitCandidate[] = [];
    const distToBoxCenter = (box: SpriteRect) =>
      Math.hypot(pt.x - (box.x + box.w / 2), pt.y - (box.y + box.h / 2));

    // 1. Hotspots: Active Mini-Game Triggers (Priority 4) > Unsolved Clues/Crew (Priority 3) > Completed (Priority 1)
    for (const h of deck.hotspots) {
      const box = getHotspotSpriteBox(h, s.actors, s.deckId);
      const isActiveMinigame =
        (h.minigameId === 'ghost_helm_wheel' && !helmCalibratedRef.current) ||
        (h.minigameId === 'ghost_astrolabe_dial' && !astrolabeAlignedRef.current);
      const pad = isActiveMinigame ? HIT_PAD + 4 : HIT_PAD;
      if (!hitTestSpriteBox(pt, box, pad)) continue;

      const isCompleted =
        h.minigameId === 'ghost_helm_wheel'
          ? helmCalibratedRef.current
          : h.minigameId === 'ghost_astrolabe_dial'
            ? astrolabeAlignedRef.current
            : Boolean(
                (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                  (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId))
              );
      const priority = isActiveMinigame ? 4 : isCompleted ? 1 : 3;
      candidates.push({
        kind: 'hotspot',
        id: h.id,
        hotspot: h,
        box,
        priority,
        dist: distToBoxCenter(box),
      });
    }

    // 2. Physical One-Shot Deck Mechanisms: Unsolved (Priority 4) > Already Latched (Priority 1)
    const deckMech = DECK_MECHANISM_BOUNDS[s.deckId];
    if (deckMech && hitTestSpriteBox(pt, deckMech.rect, HIT_PAD)) {
      const mechDone =
        deckMech.id === 'mech_sail_halyard'
          ? sailMechanismOpenRef.current || s.sailGoldenTarget || s.sailGoldenUnfurl >= 0.92
          : bellMechanismPulledRef.current || s.bellPulled >= 0.92;
      candidates.push({
        kind: 'mech',
        id: deckMech.id,
        priority: mechDone ? 1 : 4,
        dist: distToBoxCenter(deckMech.rect),
      });
    }

    // 3. 16+ Taboo Death Traps: Active (Priority 2) > Neutralized (Priority 1)
    const deckTrap = DECK_TABOO_TRAP_BOUNDS[s.deckId];
    if (deckTrap && hitTestSpriteBox(pt, deckTrap.rect, HIT_PAD)) {
      const neutralized =
        deckTrap.deathId === 'ship_cursed_chest'
          ? helmCalibratedRef.current
          : astrolabeAlignedRef.current;
      candidates.push({
        kind: 'trap',
        id: deckTrap.id,
        deathId: deckTrap.deathId,
        priority: neutralized ? 1 : 2,
        dist: distToBoxCenter(deckTrap.rect),
      });
    }

    // 4. Deck Exit Hatches: Unlocked (Priority 2) > Locked (Priority 1) — aligned to HD doors & cargo vault bulkhead
    for (const ex of deck.exits) {
      const hatchBox: SpriteRect =
        ex.side === 'left'
          ? { x: 10, y: 150, w: 62, h: 136 }
          : s.deckId === 'cargo_hold' && ex.targetDeck === 'compass_vault'
            ? { x: 472, y: 172, w: 84, h: 120 }
            : { x: SHIP_W - 72, y: 150, w: 62, h: 136 };
      if (!hitTestSpriteBox(pt, hatchBox, 6)) continue;
      const locked = Boolean(ex.requiresVaultUnlock && !vaultUnlockedRef.current);
      candidates.push({
        kind: 'exit',
        exit: ex,
        priority: locked ? 1 : 2,
        dist: distToBoxCenter(hatchBox),
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.dist - b.dist));
    return candidates[0];
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const best = resolveDeckPointerTarget(pt, s);
    s.hoveredHotspotId =
      best && best.kind !== 'exit' ? best.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    blurFocusedHudControl();
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    if (liveRef.current.dawnAnimating) return;

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;

    const best = resolveDeckPointerTarget(pt, s);
    if (best) {
      if (best.kind === 'exit') {
        const ex = best.exit;
        if (ex.requiresVaultUnlock && !vaultUnlockedRef.current) {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast('请先完成前四幕推理并校准方向舵与星盘，开启船底水密祭台！','info', 3200);
          return;
        }
        const hatchX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - hatchX) <= 74) {
          enterDeck(ex.targetDeck, { fromSide: ex.side });
        } else {
          s.walkTargetX = hatchX;
          s.pendingExitDeck = ex.targetDeck;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
        }
        return;
      }

      if (best.kind === 'mech') {
        if (best.id === 'mech_sail_halyard') {
          triggerQuarterdeckSailMechanism();
        } else {
          triggerCargoBellMechanism();
        }
        return;
      }

      if (best.kind === 'trap') {
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
        if (best.deathId === 'ship_cursed_chest') {
          if (!helmCalibratedRef.current) {
            cancelCinematicShot(s.cinematicCam);
            if (!mutedRef.current) horrorAudio.playTabooWarning();
            backlog.pushEntry({
              speaker: '禁忌记录',
              text: '触发 16+ 禁忌死局：误触特使血封木箱，沉船怨念反噬，时光回溯。',
              chapter: GHOST_SHIP_DECKS[s.deckId].name,
              tag: 'system',
            });
            setActiveDeathId('ship_cursed_chest');
          } else {
            if (!mutedRef.current) horrorAudio.playMetalClank();
            pushToast('方向舵已破雾归位，特使血封木箱上的沉船怨念已被星潮金光镇压！','info', 3200);
          }
        } else if (best.deathId === 'ship_abyssal_chains') {
          if (!astrolabeAlignedRef.current) {
            cancelCinematicShot(s.cinematicCam);
            if (!mutedRef.current) horrorAudio.playTabooWarning();
            backlog.pushEntry({
              speaker: '禁忌记录',
              text: '触发 16+ 禁忌死局：底舱暗阀失控，深渊铁链拖入暗海，时光回溯。',
              chapter: GHOST_SHIP_DECKS[s.deckId].name,
              tag: 'system',
            });
            setActiveDeathId('ship_abyssal_chains');
          } else {
            if (!mutedRef.current) horrorAudio.playMetalClank();
            pushToast('星盘三环已对齐，底舱暗阀水压已安全泄除，深渊铁链不再蠢动！','info', 3200);
          }
        }
        return;
      }

      if (best.kind === 'hotspot') {
        const targetX = Math.max(66, Math.min(574, best.box.x + best.box.w / 2));
        if (Math.abs(s.playerX - targetX) <= 76) {
          startHotspotCutscene(best.hotspot);
        } else {
          s.walkTargetX = targetX;
          s.pendingHotspotId = best.hotspot.id;
          s.pendingExitDeck = null;
        }
        return;
      }
    }

    // Empty deck floor/wall -> simply walk player there, never accidentally trigger any switch or clue
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;
  };

  // ---- Shared 珍珠航海手账 (Pearl Nautical Evidence & Crew Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : sessionClues;
    const displayTestimonies = phase === 'lobby' ? save.collectedTestimonies : sessionTestimonies;
    const totalClues = GHOST_SHIP_CLUES.length;
    const verifiedCount = GHOST_SHIP_CLUES.filter((c) => displayClues.includes(c.id)).length;
    const pendingCount = Math.max(0, totalClues - verifiedCount);
    const cluePct = totalClues > 0 ? Math.round((verifiedCount / totalClues) * 100) : 0;
    const allComplete = totalClues > 0 && verifiedCount >= totalClues;
    const filteredClues = GHOST_SHIP_CLUES.map((clue) => ({
      clue,
      found: displayClues.includes(clue.id),
    })).filter((item) => {
      if (clueFilter === 'verified') return item.found;
      if (clueFilter === 'pending') return !item.found;
      return true;
    });
    const ruleBorderStyle: Record<'禁忌' | '高危' | '规程' | '守则', string> = {
      禁忌: '!border-rose-400/80 bg-rose-950/20',
      高危: '!border-amber-400/80 bg-amber-950/20',
      规程: '!border-sky-400/70',
      守则: '!border-cyan-300/75',
    };
    const ruleBadgeStyle: Record<'禁忌' | '高危' | '规程' | '守则', string> = {
      禁忌: 'border-rose-400/80 bg-rose-950/85 text-rose-200',
      高危: 'border-amber-400/80 bg-amber-950/85 text-amber-200',
      规程: 'border-sky-400/75 bg-sky-950/80 text-sky-200',
      守则: 'border-cyan-300/75 bg-cyan-950/80 text-cyan-200',
    };

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="珍珠航海手账与案情卷宗"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const shouldClose = backdropDownRef.current && e.target === e.currentTarget;
          backdropDownRef.current = false;
          if (shouldClose) setShowNotebook(false);
        }}
      >
        <div
          className="px-modal max-h-[96%] w-full max-w-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="compass" size={16} className="shrink-0" />
              <span className="truncate text-sm font-black tracking-wide">
                珍珠航海手账 · 案情卷宗
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              aria-label="关闭"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Pinned Evidence Progress Bar */}
          <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 [@media(max-height:660px)]:py-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--px-fg)]">
                <PixelUiIcon name={allComplete ? 'check' : 'notes'} size={12} />
                <span>
                  已收录证物 {verifiedCount}/{totalClues} · {cluePct}%
                </span>
              </span>
              {allComplete ? (
                <span className="inline-flex items-center border border-emerald-400/70 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                  ✓ 全案证物齐备
                </span>
              ) : (
                <span className="tabular-nums text-[10px] text-[var(--px-muted)]">
                  已查明 {verifiedCount} · 待勘查 {pendingCount}
                </span>
              )}
            </div>
            <div className="px-bar mt-1 h-2 w-full">
              <div
                className={`px-bar-fill transition-all duration-300 ${
                  allComplete
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300'
                }`}
                style={{ width: `${cluePct}%` }}
              />
            </div>
          </div>

          {/* Tabs + Compact 1-Line Clue Filter Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs [@media(max-height:660px)]:py-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNotebookTab('clues')}
                data-active={notebookTab === 'clues'}
                className={`px-btn inline-flex items-center gap-1 tabular-nums !min-h-[28px] !px-2 !py-0.5 !text-xs ${
                  notebookTab === 'clues' ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name="notes" size={12} />
                <span>沉船物证（{verifiedCount}/{totalClues}）</span>
              </button>
              <button
                type="button"
                onClick={() => setNotebookTab('crew')}
                data-active={notebookTab === 'crew'}
                className={`px-btn inline-flex items-center gap-1 tabular-nums !min-h-[28px] !px-2 !py-0.5 !text-xs ${
                  notebookTab === 'crew' ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name="compass" size={12} />
                <span>船员证言（{displayTestimonies.length}/{GHOST_SHIP_CREW_RECORDS.length}）</span>
              </button>
              <button
                type="button"
                onClick={() => setNotebookTab('rules')}
                data-active={notebookTab === 'rules'}
                className={`px-btn inline-flex items-center gap-1 tabular-nums !min-h-[28px] !px-2 !py-0.5 !text-xs ${
                  notebookTab === 'rules' ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name="warning" size={12} />
                <span>航海戒律（{GHOST_SHIP_VOYAGE_RULES.length}条）</span>
              </button>
            </div>
            {notebookTab === 'clues' && (
              <div className="flex items-center gap-1 text-[11px]" role="group" aria-label="证物筛选">
                {(
                  [
                    { id: 'all', label: `全部 ${totalClues}` },
                    { id: 'verified', label: `已查明 ${verifiedCount}` },
                    { id: 'pending', label: `待勘查 ${pendingCount}` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setClueFilter(f.id)}
                    data-active={clueFilter === f.id}
                    className={`px-btn tabular-nums !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                      clueFilter === f.id ? 'px-btn-accent' : ''
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs sm:p-3 [@media(max-height:660px)]:p-2.5">
            {notebookTab === 'clues' ? (
              filteredClues.length === 0 ? (
                <div className="px-card p-4 text-center text-xs text-[var(--px-muted)]">
                  {clueFilter === 'pending'
                    ? '✓ 全案证物齐备，已无待勘查的沉船物证！'
                    : '尚未归档任何沉船物证，请随主线探索各层甲板。'}
                </div>
              ) : (
                filteredClues.map(({ clue, found }) => (
                  <div
                    key={clue.id}
                    className={`px-card p-2.5 ${found ? '' : 'opacity-75'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-black text-[var(--px-badge-fg)]">
                        <span className="border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[10px] tabular-nums">
                          #{String(clue.index).padStart(2, '0')}
                        </span>
                        <PixelUiIcon name={found ? 'notes' : 'lock'} size={12} />
                        <span>
                          {found
                            ? `物证 · ${clue.title}`
                            : '待勘验物证'}
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {found ? (
                          <span className="inline-flex shrink-0 items-center border border-emerald-400/65 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                            ✓ 已核实
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center border border-amber-400/55 bg-amber-950/65 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                            待勘查
                          </span>
                        )}
                        {found && (
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] font-black ${getClueTagBadgeStyle(clue.tag)}`}
                          >
                            {clue.tagLabel}
                          </span>
                        )}
                        <span className="px-plate !py-0.5 !text-[10px]">
                          {clue.deckLabel}
                        </span>
                      </div>
                    </div>
                    {found ? (
                      <>
                        <p className="mt-1.5 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-1 font-bold text-[var(--px-fg)]">
                          {clue.inscription}
                        </p>
                        <p className="mt-1 leading-relaxed text-[var(--px-fg)]">{clue.summary}</p>
                        <p className="mt-1 flex items-start gap-1 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                          <PixelUiIcon name="sparkle" size={12} className="mt-0.5" />
                          <span>推理结论：{clue.voyageNote}</span>
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-[var(--px-muted)]">
                        随主线推进前往「{clue.deckLabel}」勘验或校准机关即可归档此项铁证。
                      </p>
                    )}
                  </div>
                ))
              )
            ) : notebookTab === 'crew' ? (
              GHOST_SHIP_CREW_RECORDS.map((m) => {
                const heard = displayTestimonies.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`px-card p-2.5 ${heard ? '' : 'opacity-75'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="compass" size={12} />
                        <span>
                          {m.name} · {m.role}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        {heard ? (
                          <span className="inline-flex shrink-0 items-center border border-emerald-400/65 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                            ✓ 已核实
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center border border-amber-400/55 bg-amber-950/65 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                            待勘查
                          </span>
                        )}
                        <span className="px-plate !py-0.5 !text-[10px]">
                          {m.deckLabel}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 text-[var(--px-fg)]">{m.bio}</p>
                    {heard ? (
                      <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="emote" size={12} className="mt-0.5" />
                        <span>关键证言：{m.testimony}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                        在「{m.deckLabel}」与这位船员对质交谈即可记录其证言。
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="space-y-2">
                {GHOST_SHIP_VOYAGE_RULES.map((rule) => (
                  <div
                    key={rule.no}
                    className={`px-card !border-2 p-2.5 ${ruleBorderStyle[rule.tag]}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider tabular-nums ${ruleBadgeStyle[rule.tag]}`}
                        >
                          规则 {String(rule.no).padStart(2, '0')}
                        </span>
                        <span className="font-black text-[var(--px-badge-fg)]">
                          {rule.title}
                        </span>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center border px-1.5 py-0.5 text-[10px] font-black ${ruleBadgeStyle[rule.tag]}`}
                      >
                        {rule.tag}
                      </span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-[var(--px-fg)]">
                      {rule.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: LOBBY PHASE (Strictly Spoiler-Free Suspenseful Briefing!)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    const completedMinigames = save.completedMinigames ?? [];
    const hasMidRun =
      !save.cleared && (savedClueCount > 0 || completedMinigames.length > 0);

    return (
      <div
        ref={rootRef}
        data-px-theme="ghostship"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#040a18] via-[#0a1d3a] to-[#040c1a] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          {/* Header with Prominent Top-Left 返回 Button */}
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="compass" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                  《{GHOST_SHIP_LOBBY_META.title}》
                </h1>
                {save.cleared && (
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-xs !text-emerald-300">
                    <PixelUiIcon name="check" size={12} />
                    <span>已通关</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-2.5 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814]">
              <img
                src="./scenes/hd/mystery_ghostship.webp"
                alt="《幽灵海盗船 · 星潮号》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-36 w-full object-cover sm:h-40 [@media(min-height:461px)_and_(max-height:640px)]:h-32 [@media(max-height:460px)]:h-24"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2 left-3">
                <span className="text-xs font-bold tracking-wide text-cyan-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {GHOST_SHIP_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise Premise */}
            <div className="px-card p-2.5 text-[13px] leading-relaxed sm:p-3">
              <p>{GHOST_SHIP_LOBBY_META.premise}</p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startExploration(save.cleared || !hasMidRun)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Anchor className="h-4 w-4" />
                <span>
                  {hasMidRun
                    ? '继续深海调查'
                    : save.cleared
                      ? '重温星潮五幕'
                      : '登船查案'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotebookTab('clues');
                  setShowNotebook(true);
                }}
                className="px-btn !min-h-[40px] !py-2 !text-xs"
              >
                <ScrollText className="h-4 w-4" />
                <span>航海手账 ({savedClueCount}/{GHOST_SHIP_CLUES.length})</span>
              </button>
            </div>

            {/* Progressive Disclosure: Crew & 5 Decks Drawer (Default Collapsed) */}
            <details className="px-card mt-2.5 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[var(--px-accent)]" />
                  <span>涉案船员与 5 层甲板情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {GHOST_SHIP_CREW_RECORDS.map((member) => (
                    <div
                      key={member.id}
                      className="rounded border border-[var(--px-card-border)] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[var(--px-badge-fg)]">{member.name}</span>
                        <span className="text-xs text-[var(--px-accent)]">{member.role}</span>
                      </div>
                      <p className="mt-1 text-xs leading-snug text-[var(--px-muted)]">{member.bio}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {GHOST_SHIP_DECK_ORDER.map((did) => {
                    const d = GHOST_SHIP_DECKS[did];
                    return (
                      <div
                        key={did}
                        className="rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center"
                      >
                        <div className="text-xs font-bold text-[var(--px-accent)]">{d.deckTag}</div>
                        <div className="truncate text-xs text-[var(--px-fg)]">{d.name}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </details>
          </div>
        </div>

        {renderNotebookModal()}
      </div>
    );
  }

  // ============================================================================
  // RENDER: SUNRISE STAR-TIDE DEPARTURE FINALE PHASE
  // ============================================================================
  if (phase === 'ending') {
    const minigamesDoneCount = (helmCalibrated ? 1 : 0) + (astrolabeAligned ? 1 : 0);
    return (
      <div
        ref={rootRef}
        data-px-theme="ghostship"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0d1d3a] via-[#262542] to-[#0a1222] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate !h-9 !w-9 shrink-0 justify-center !p-0">
                <PixelUiIcon name="trophy" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-black sm:text-lg">
                  {GHOST_SHIP_ENDING_META.title}
                </h2>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-[10px]">
                  <PixelUiIcon name="crown" size={11} />
                  <span>{GHOST_SHIP_ENDING_META.badge}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            <p className="mb-2 text-xs font-bold text-[var(--px-muted)]">
              {GHOST_SHIP_ENDING_META.subtitle}
            </p>
            <div className="px-card space-y-1.5 p-2.5 text-xs leading-relaxed sm:p-3 sm:text-sm">
              {GHOST_SHIP_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">五幕主线 · 双机关</div>
                <div className="text-sm font-black text-[var(--px-badge-fg)]">
                  5/5 幕 · {minigamesDoneCount}/2 机关
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">星潮船员证言</div>
                <div className="text-sm font-black text-[var(--px-accent)]">
                  {sessionTestimonies.length} / {GHOST_SHIP_CREW_RECORDS.length}
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">
                  {earnedFirstClearCoins > 0 ? '首次通关奖励' : '已领取首通奖励'}
                </div>
                <div className="inline-flex items-center justify-center gap-1 text-sm font-black text-amber-300">
                  {earnedFirstClearCoins > 0 ? (
                    <span>+{earnedFirstClearCoins}</span>
                  ) : (
                    <>
                      <PixelUiIcon name="check" size={12} />
                      <span>200</span>
                    </>
                  )}
                  <PixelUiIcon name="honey" size={13} />
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startExploration(true)}
                className="px-btn !min-h-[36px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重温星潮五幕航程
              </button>
              <button
                type="button"
                onClick={handleExitShip}
                className="px-btn px-btn-accent !min-h-[36px] !py-2 !text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回珊瑚珍珠岛
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (5-Act Nautical Thriller + Dual Interactive Minigames)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(24, Math.min(76, (bubbleAnchor.x / SHIP_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(22, Math.min(64, ((SHIP_H - bubbleAnchor.y) / SHIP_H) * 100 + 2))
    : 36;

  const leftExit = currentDeck.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentDeck.exits.find((e) => e.side === 'right') ?? null;
  const crossDeckTargetId: GhostShipDeckId | null =
    !allSixCluesFound &&
    wayfinderInfo.targetDeckId &&
    wayfinderInfo.targetDeckId !== deckId &&
    (!GHOST_SHIP_DECKS[wayfinderInfo.targetDeckId].lockedUntilFiveClues || vaultUnlocked)
      ? wayfinderInfo.targetDeckId
      : null;

  const nearbyActionLabel = nearbyHotspot
    ? nearbyHotspot.minigameId === 'ghost_helm_wheel' && act2CluesDone && !helmCalibrated
      ? '手划转动星潮方向舵'
      : nearbyHotspot.minigameId === 'ghost_astrolabe_dial' && helmCalibrated && !astrolabeAligned
        ? '对齐黄铜星盘三环'
        : nearbyHotspot.label
    : '';

  return (
    <div
      ref={rootRef}
      data-px-theme="ghostship"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#040914] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <header
        ref={headerRef}
        className="px-stage-header relative z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1 px-2 py-1.5 text-[11px] sm:px-2.5 max-md:hidden [@media(max-height:540px)]:hidden"
      >
        {/* Left: 返回 + Dynamic 5-Act Chapter Progress Plate + Current-Deck Clue Progress Badge */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            title="离开星潮幽灵船并返回大厅或珊瑚珍珠岛"
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>

          {/* Dynamic 5-Act Story Chapter Progress Plate */}
          <span
            title={chapterInfo.title}
            className="px-plate inline-flex min-w-0 max-w-[178px] shrink items-center gap-1 whitespace-nowrap"
          >
            <BookOpen className="h-3 w-3 shrink-0 text-[var(--px-accent)]" />
            <span className="truncate">{chapterInfo.pill}</span>
          </span>

          <span
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !text-[10px] ${
              currentDeckCleared
                ? '!border-emerald-400/65 !bg-emerald-950/60 !text-emerald-300'
                : ''
            }`}
            title={
              currentDeckCleared
                ? '当前舱室线索已全部查清'
                : `当前舱室线索进度 ${currentDeckFoundCount}/${currentDeckClues.length}`
            }
          >
            {currentDeckCleared ? (
              <span>✓ 本区已查清</span>
            ) : (
              <>
                <PixelUiIcon name="notes" size={12} />
                <span>线索 {currentDeckFoundCount}/{currentDeckClues.length}</span>
              </>
            )}
          </span>
        </div>

        {/* Center: Compact 5-Deck Galleon Navigator Strip (Desktop >= 1280px) */}
        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          {GHOST_SHIP_DECK_ORDER.map((did) => {
            const d = GHOST_SHIP_DECKS[did];
            const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
            const active = did === deckId;
            const isRecommended = wayfinderInfo.targetDeckId === did && !active;
            const deckClues = GHOST_SHIP_CLUES.filter((c) => c.deckId === did);
            const allDeckDone =
              deckClues.length > 0 &&
              deckClues.every((c) => sessionClues.includes(c.id)) &&
              (did !== 'quarterdeck' || helmCalibrated) &&
              (did !== 'chart_room' || astrolabeAligned);
            return (
              <button
                key={did}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterDeck(did)}
                data-active={active}
                className={`px-btn shrink-0 !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                } disabled:opacity-60`}
                title={
                  locked
                    ? '完成前四幕推理与双实感机关校准后解锁船底珍珠罗盘祭台'
                    : `前往 ${d.fullTitle}`
                }
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5 shrink-0" />
                ) : allDeckDone ? (
                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${isRecommended ? 'animate-pulse bg-amber-300' : 'bg-amber-400'}`}
                  />
                )}
                <span>{COMPACT_DECK_LABELS[did]}</span>
              </button>
            );
          })}
        </div>

        {/* Right: 提示 + 手账 + 回放 + 工具菜单 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              triggerProgressiveHint();
            }}
            className="px-btn px-btn-accent shrink-0"
            title="获取渐进式解谜提示并脉冲高亮当前目标 (H)"
          >
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="sparkle" size={13} />
              <span>提示</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              if (!mutedRef.current) {
                try {
                  horrorAudio.playPaperRustle();
                } catch {
                  // ignore
                }
              }
              setShowNotebook(true);
            }}
            className="px-btn shrink-0"
            title="打开珍珠航海手账查看物证与证言 (Tab)"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">手账</span>
          </button>

          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => {
              closeHeaderDetails();
              setShowBacklog(true);
            }}
            variant="mystery"
          />

          <details className="relative z-40">
            <summary className="px-btn shrink-0 cursor-pointer list-none">
              <PixelUiIcon name="settings" size={13} />
              <span>工具</span>
              <span className="text-[10px] opacity-75">▾</span>
            </summary>
            <div className="px-card absolute right-0 mt-1.5 flex w-44 flex-col gap-1 p-2 shadow-xl">
              <div className="flex items-center justify-between border-b border-[var(--px-card-border)] px-1.5 pb-1.5 text-xs font-bold text-[var(--px-muted)]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="skull" size={12} />
                  <span>死局收录</span>
                </span>
                <span className={shipDeathCount > 0 ? 'text-rose-300' : ''}>{shipDeathCount}/2</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowWayfinder((v) => !v);
                }}
                className={`px-btn !justify-between !text-xs ${showWayfinder ? 'px-btn-accent' : ''}`}
              >
                <span>路径指引</span>
                <span>{showWayfinder ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowHints((v) => !v);
                }}
                className={`px-btn !justify-between !text-xs ${showHints ? 'px-btn-accent' : ''}`}
              >
                <span>线索框</span>
                <span>{showHints ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                data-bgm-mute-toggle="true"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  handleToggleMute();
                }}
                className="px-btn !justify-start !text-xs"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muted ? '开启声音' : '静音'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  handleConfirmReturnToLobby();
                }}
                className="px-btn !justify-start !text-xs"
              >
                <PixelUiIcon name="guide" size={13} />
                <span>返回大厅</span>
              </button>
            </div>
          </details>
        </div>
      </header>

      {/* GOLDEN NEXT-STEP NARRATIVE DIRECTIVE BANNER (Zero Stage Overlap; hidden on mobile/compact fullscreen) */}
      <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-center text-[11px] font-bold text-[var(--px-badge-fg)] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="play" size={12} />
            <span>{chapterInfo.pill} · 剧情演绎中（点击画面或按 Space 继续）</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="sparkle" size={12} />
            <span>{chapterInfo.hint.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '')}</span>
          </span>
        )}
      </div>

      {/* TABLET COMPACT DECK SWITCHER STRIP (768px..1279px & >540px tall; hidden on mobile/compact fullscreen) */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2 py-1 xl:hidden max-md:hidden [@media(max-height:540px)]:hidden">
        {GHOST_SHIP_DECK_ORDER.map((did) => {
          const d = GHOST_SHIP_DECKS[did];
          const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
          const active = did === deckId;
          const isRecommended = wayfinderInfo.targetDeckId === did && !active;
          const deckClues = GHOST_SHIP_CLUES.filter((c) => c.deckId === did);
          const allDeckDone =
            deckClues.length > 0 &&
            deckClues.every((c) => sessionClues.includes(c.id)) &&
            (did !== 'quarterdeck' || helmCalibrated) &&
            (did !== 'chart_room' || astrolabeAligned);
          return (
            <button
              key={did}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterDeck(did)}
              data-active={active}
              className={`px-btn shrink-0 !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
              }`}
            >
              <PixelUiIcon
                name={locked ? 'lock' : allDeckDone ? 'check' : isRecommended ? 'star' : 'compass'}
                size={12}
              />
              <span>{COMPACT_DECK_LABELS[did]}</span>
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 MOONLIT GALLEON PIXEL THEATER STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040812] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-cyan-400/45 bg-[#060c18] shadow-[0_0_40px_rgba(0,0,0,0.8)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
            <canvas
              ref={canvasRef}
              data-webgl2-scene="horror_mystery"
              width={SHIP_W * 2}
              height={SHIP_H * 2}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                liveRef.current.hoveredHotspotId = null;
              }}
              onClick={handleCanvasClick}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art h-full w-full cursor-pointer"
            />

            {/* Toast Pill (Shifts cleanly away from top-center narrator dialogue header when active) */}
            {toast && (
              <div
                className={`pointer-events-none absolute left-1/2 z-30 max-w-[90cqw] -translate-x-1/2 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.8)] transition-all duration-150 ${
                  stageMode === 'cutscene' && currentBeat && bubbleMode && (isNarratorBeat || !bubbleAnchor)
                    ? 'bottom-3 max-md:portrait:bottom-auto max-md:portrait:top-2'
                    : 'top-2 max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
                } ${
                  toast.tone === 'unlock'
                    ? 'border-emerald-400/75 bg-emerald-950/92 text-emerald-100'
                    : toast.tone === 'clue'
                      ? 'border-amber-400/75 bg-amber-950/92 text-amber-100'
                      : 'border-cyan-400/60 bg-[#081220]/90 text-cyan-100'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* CRISP FLOATING SPEECH BUBBLE ABOVE ACTIVE SPEAKER (100% Full Text Visible, Never Clipped!) */}
            {stageMode === 'cutscene' && currentBeat && bubbleMode && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  advanceBeat();
                }}
                className="absolute z-20 cursor-pointer transition-all duration-150 max-md:portrait:hidden"
                style={
                  isNarratorBeat || !bubbleAnchor
                    ? {
                        left: '50%',
                        top: 'max(7%, 38px)',
                        transform: 'translateX(-50%)',
                        width: 'min(420px, 84cqw)',
                      }
                    : {
                        left: `${bubbleLeftPct}%`,
                        bottom: `${bubbleBottomPct}%`,
                        transform: `translateX(-${bubbleLeftPct}%)`,
                        maxWidth: 'min(340px, 66cqw)',
                        minWidth: 'min(164px, 38cqw)',
                      }
                }
              >
                <div
                  className={`max-h-[64cqh] overflow-y-auto border-2 px-3 py-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] ${
                    isNarratorBeat
                      ? 'border-cyan-400/70 bg-[#0b1b36]/95 text-cyan-100'
                      : 'border-[#164e63] bg-[#f8fafc]/97 text-[#0f172a]'
                  }`}
                  style={{
                    fontSize: 'clamp(10px, 1.85cqw, 12.5px)',
                    lineHeight: 1.4,
                    maxHeight:
                      isNarratorBeat || !bubbleAnchor
                        ? 'min(64cqh, calc(100cqh - 46px))'
                        : `min(64cqh, ${Math.max(46, 94 - bubbleBottomPct)}cqh)`,
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <StorySpeakerPortrait
                      speakerId={
                        currentBeat.speakerId === 'player'
                          ? resolvePlayerPortraitSpeakerId(character.species)
                          : currentBeat.speakerId
                      }
                      speakerName={resolvedSpeakerName}
                      dialogueText={fullBeatText}
                      typedLength={typedChars}
                      isNarrator={isNarratorBeat}
                      size="xs"
                      tone="sky"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                            isNarratorBeat
                              ? 'bg-cyan-500/20 text-cyan-200'
                              : 'bg-[#164e63] text-[#a5f3fc]'
                          }`}
                        >
                          {resolvedSpeakerName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <StoryBacklogTriggerButton
                            count={backlog.count}
                            onClick={() => setShowBacklog(true)}
                            variant="compact"
                            className="!px-1.5 !py-0.5 !text-[10px]"
                          />
                          <span className="text-[0.8em] opacity-65">
                            {isTypewriterDone ? '▼' : '…'}
                          </span>
                        </div>
                      </div>
                      <p className="min-h-[2.6em] font-bold break-words whitespace-pre-wrap">{typedText}</p>
                    </div>
                  </div>
                </div>
                {!isNarratorBeat && bubbleAnchor && (
                  <div
                    className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#164e63] bg-[#f8fafc]"
                    style={{ left: `${bubbleLeftPct}%` }}
                  />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE (Full Text Visible, Never Clipped!) */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  advanceBeat();
                }}
                className="absolute right-3 bottom-2.5 left-3 z-20 max-h-[64cqh] cursor-pointer overflow-y-auto border-2 border-cyan-400/80 bg-[#071417]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
              >
                <div className="flex items-start gap-2.5">
                  <StorySpeakerPortrait
                    speakerId={
                      currentBeat.speakerId === 'player'
                        ? resolvePlayerPortraitSpeakerId(character.species)
                        : currentBeat.speakerId
                    }
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="sm"
                    tone="sky"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-cyan-300">
                      <span>{resolvedSpeakerName}</span>
                      <div className="flex items-center gap-2">
                        <StoryBacklogTriggerButton
                          count={backlog.count}
                          onClick={() => setShowBacklog(true)}
                          variant="compact"
                          className="!px-1.5 !py-0.5 !text-[10px]"
                        />
                        <span className="text-[10px] text-slate-400">
                          {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                        </span>
                      </div>
                    </div>
                    <p
                      className="mt-1 min-h-[2.6em] font-bold break-words whitespace-pre-wrap text-slate-50"
                      style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                    >
                      {typedText}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DOCKED PORTRAIT VISUAL-NOVEL DIALOGUE & EXPLORE DECK */}
        <div className="hidden max-md:portrait:flex min-h-0 flex-1 w-full flex-col">
          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-cyan-400/75 bg-[#07141d]/96 p-3 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cyan-400/25 pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <StorySpeakerPortrait
                    speakerId={
                      currentBeat.speakerId === 'player'
                        ? resolvePlayerPortraitSpeakerId(character.species)
                        : currentBeat.speakerId
                    }
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="sm"
                    tone="sky"
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block max-w-full truncate rounded px-2 py-0.5 text-xs font-black ${
                        isNarratorBeat
                          ? 'bg-cyan-500/20 text-cyan-200'
                          : 'bg-[#164e63] text-[#a5f3fc]'
                      }`}
                    >
                      {resolvedSpeakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-cyan-200/70 tabular-nums">
                      {beatIndex + 1}/{Math.max(1, activeBeats.length)}
                    </div>
                  </div>
                </div>
                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                  <StoryBacklogTriggerButton
                    count={backlog.count}
                    onClick={() => setShowBacklog(true)}
                    variant="compact"
                  />
                </div>
              </div>

              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-2">
                <p className="text-[13px] leading-relaxed font-bold break-words whitespace-pre-wrap text-slate-50">
                  {typedText}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-cyan-400/25 pt-2">
                <span className="text-[11px] font-bold text-cyan-200/65">轻触推进剧情</span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !px-3.5 !py-1.5 active:scale-95"
                >
                  {isTypewriterDone ? (
                    <span className="inline-flex items-center gap-1">
                      <span>继续</span>
                      <PixelUiIcon name="play" size={10} />
                    </span>
                  ) : (
                    <span>显示全文</span>
                  )}
                </button>
              </div>
            </div>
          ) : stageMode === 'explore' ? (
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col justify-start overflow-y-auto pb-20">
              <div className="flex flex-col gap-2 border-2 border-cyan-400/50 bg-[#07141d]/94 p-3 [@media(max-height:500px)]:p-2 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-cyan-200">
                    {chapterInfo.pill} · {COMPACT_DECK_LABELS[deckId]}
                  </span>
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px]">
                    <span>
                      线索 {sessionClues.length}/{GHOST_SHIP_CLUES.length}
                    </span>
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-cyan-50/90">
                  <PixelUiIcon name="sparkle" size={13} className="mt-0.5 shrink-0" />
                  <span>
                    {chapterInfo.hint.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '')}
                  </span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyan-400/20 pt-2 text-[10px] font-bold text-cyan-200/70">
                  <span>死局 {shipDeathCount}/2</span>
                  <span>点击甲板器物或使用下方按键移动</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* MOBILE / COMPACT FULLSCREEN FLOATING HUD + TOP-RIGHT ≡ 更多 MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact Exit + Current Act/Deck Badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-92px)] items-center gap-1">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-float-pill inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] font-black active:scale-95"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>返回</span>
          </button>
          <span className="px-plate min-w-0 truncate !py-1 !text-[10px]">
            <span className="shrink-0">{chapterInfo.pill}</span>
            <span className="truncate opacity-85">· {COMPACT_DECK_LABELS[deckId]}</span>
          </span>
        </div>

        {/* Top-Right Single ≡ 更多 Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`px-float-pill fixed top-[max(0.375rem,var(--safe-top))] right-[max(0.375rem,var(--safe-right))] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black active:scale-95 ${
            mobileMenuOpen ? 'z-[55]' : 'z-30'
          }`}
          aria-expanded={mobileMenuOpen}
          aria-label="更多菜单"
        >
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name={mobileMenuOpen ? 'quit' : 'menu'} size={13} />
            <span>{mobileMenuOpen ? '收起' : '更多'}</span>
          </span>
        </button>

        {/* Scrollable Dropdown Menu + Backdrop */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-[#06050c]/75"
              onMouseDown={(e) => {
                backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
              }}
              onClick={(e) => {
                const shouldClose = backdropDownRef.current && e.target === e.currentTarget;
                backdropDownRef.current = false;
                if (shouldClose) setMobileMenuOpen(false);
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="快捷菜单"
              onMouseDown={() => {
                backdropDownRef.current = false;
              }}
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-48px)] w-[min(320px,calc(100%-16px))] overflow-x-hidden overflow-y-auto p-2.5 text-xs"
            >
              {/* Current Narrative Cue & Death Codex Status */}
              <div className="px-card mb-2 min-w-0 overflow-hidden px-2.5 py-1.5 text-[11px] leading-snug">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="truncate font-black text-[var(--px-badge-fg)]">{chapterInfo.pill}</span>
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] !text-rose-300">
                    <PixelUiIcon name="skull" size={12} />
                    <span>死局 {shipDeathCount}/2</span>
                  </span>
                </div>
                <p className="flex w-full min-w-0 items-start gap-1 text-[10px] text-[var(--px-fg)]">
                  <PixelUiIcon
                    name={stageMode === 'cutscene' ? 'play' : 'sparkle'}
                    size={12}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {stageMode === 'cutscene'
                      ? '剧情演绎中（点击画面或右下角继续）'
                      : chapterInfo.hint.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '')}
                  </span>
                </p>
              </div>

              {/* 5-Deck Galleon Switcher */}
              <div className="mb-2.5">
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                  <PixelUiIcon name="compass" size={12} />
                  <span>船舱甲板切换</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {GHOST_SHIP_DECK_ORDER.map((did) => {
                    const d = GHOST_SHIP_DECKS[did];
                    const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
                    const active = did === deckId;
                    const isRecommended = wayfinderInfo.targetDeckId === did && !active;
                    const deckClues = GHOST_SHIP_CLUES.filter((c) => c.deckId === did);
                    const allDeckDone =
                      deckClues.length > 0 &&
                      deckClues.every((c) => sessionClues.includes(c.id)) &&
                      (did !== 'quarterdeck' || helmCalibrated) &&
                      (did !== 'chart_room' || astrolabeAligned);
                    return (
                      <button
                        key={did}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => {
                          enterDeck(did);
                          setMobileMenuOpen(false);
                        }}
                        data-active={active}
                        className={`px-btn min-w-0 w-full overflow-hidden !justify-start disabled:opacity-50 ${
                          active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        }`}
                      >
                        <PixelUiIcon
                          name={locked ? 'lock' : allDeckDone ? 'check' : isRecommended ? 'star' : 'compass'}
                          size={12}
                          className="shrink-0"
                        />
                        <span className="truncate">{COMPACT_DECK_LABELS[did]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exploration Aids & Display Toggles */}
              <div className="mb-2.5">
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                  <PixelUiIcon name="compass" size={12} />
                  <span>探索辅助与显示</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowWayfinder((v) => !v)}
                    data-active={showWayfinder}
                    className={`px-btn min-w-0 w-full overflow-hidden !justify-start ${showWayfinder ? 'px-btn-accent' : ''}`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="compass" size={13} className="shrink-0" />
                      <span className="truncate">指引：{showWayfinder ? '开' : '关'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerProgressiveHint();
                      setMobileMenuOpen(false);
                    }}
                    className="px-btn px-btn-accent min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="sparkle" size={13} className="shrink-0" />
                      <span className="truncate">渐进提示</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHints((v) => !v)}
                    data-active={showHints}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="notes" size={13} className="shrink-0" />
                      <span className="truncate">线索框：{showHints ? '开' : '关'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBubbleMode((v) => !v)}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="emote" size={13} className="shrink-0" />
                      <span className="truncate">{bubbleMode ? '气泡模式' : '字幕模式'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    data-bgm-mute-toggle="true"
                    onClick={handleToggleMute}
                    className="px-btn col-span-2 min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name={muted ? 'mute' : 'volume'} size={13} className="shrink-0" />
                      <span className="truncate">
                        {muted ? '配乐音效：已静音（点击开启）' : '配乐音效：开启中（点击静音）'}
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              {/* Notebook, Bonus Mechanisms & Navigation */}
              <div className="space-y-1.5 border-t-2 border-[var(--px-ink)] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!mutedRef.current) {
                      try {
                        horrorAudio.playPaperRustle();
                      } catch {
                        // ignore
                      }
                    }
                    setMobileMenuOpen(false);
                    setShowNotebook(true);
                  }}
                  className="px-btn min-w-0 w-full overflow-hidden !justify-between"
                >
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <PixelUiIcon name="book" size={13} className="shrink-0" />
                    <span className="truncate">珍珠航海手账</span>
                  </span>
                  <span className="shrink-0 text-[10px] opacity-85">
                    {sessionClues.length}/{GHOST_SHIP_CLUES.length}
                  </span>
                </button>

                <StoryBacklogTriggerButton
                  count={backlog.count}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowBacklog(true);
                  }}
                  variant="mystery"
                  className="w-full justify-center py-1.5"
                />

                {stageMode === 'explore' && deckId === 'quarterdeck' && (
                  <button
                    type="button"
                    onClick={() => handleOpenMorseLamp(true)}
                    className={`px-btn min-w-0 w-full overflow-hidden !justify-between ${morseLampSolved ? '' : 'px-btn-accent'}`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name={morseLampSolved ? 'check' : 'wand'} size={13} className="shrink-0" />
                      <span className="truncate">{morseLampSolved ? '冥海信号已应答' : '船首摩斯信号灯'}</span>
                    </span>
                    {morseLampSolved ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-emerald-300">
                        <span>已领取</span>
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px]">
                        <span>+30</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                    )}
                  </button>
                )}

                {stageMode === 'explore' && showHints && deckId === 'quarterdeck' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      triggerQuarterdeckSailMechanism();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="compass" size={13} className="shrink-0" />
                      <span className="truncate">{sailMechanismOpen ? '主桅金帆已满胀' : '拉起主桅扬帆索 / 解锁舵销'}</span>
                    </span>
                  </button>
                )}

                {stageMode === 'explore' && showHints && deckId === 'cargo_hold' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      triggerCargoBellMechanism();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="sparkle" size={13} className="shrink-0" />
                      <span className="truncate">{bellMechanismPulled ? '铜钟暗索已锁死' : '拉响水密舱铜钟暗索'}</span>
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleConfirmReturnToLobby()}
                    className="px-btn min-w-0 w-full overflow-hidden"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="books" size={13} className="shrink-0" />
                      <span className="truncate">副本简介</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleExitShip();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !text-rose-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="door" size={13} className="shrink-0" />
                      <span className="truncate">返回珊瑚岛</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Floating Minimal Controls (Overlaying bottom edge without consuming vertical height!) */}
        {!activeMinigame &&
          !showNotebook &&
          !showBacklog &&
          !exitConfirmOpen &&
          !activeDeathId &&
          (stageMode === 'cutscene' ? (
          bubbleMode ? (
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 inline-flex items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)]/95 px-2 py-1 shadow-[3px_3px_0_0_rgba(6,5,12,0.8)] max-md:portrait:hidden">
              <span className="font-mono text-[10px] font-black text-[var(--px-fg)]/80 tabular-nums">
                {beatIndex + 1}/{Math.max(1, activeBeats.length)}
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  advanceBeat();
                }}
                className="px-btn px-btn-accent !min-h-[26px] !px-2.5 !py-0.5 !text-[11px] active:scale-95"
              >
                {isTypewriterDone ? (
                  <span className="inline-flex items-center gap-1">
                    <span>继续</span>
                    <PixelUiIcon name="play" size={10} />
                  </span>
                ) : (
                  <span>显示全文</span>
                )}
              </button>
            </div>
          ) : null
        ) : (
          <>
            {/* Bottom-Left Compact Floating Walk & Hatch Pills */}
            <div className="fixed bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.5rem,var(--safe-left))] z-30 flex items-center gap-1 max-sm:portrait:flex-col-reverse max-sm:portrait:items-start [@media(max-height:540px)_and_(orientation:landscape)]:flex-col-reverse [@media(max-height:540px)_and_(orientation:landscape)]:items-start">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="向左走"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                    touchLeftPointersRef.current.add(e.pointerId);
                    syncWalkInputs();
                    liveRef.current.walkTargetX = null;
                  }}
                  onPointerUp={(e) => {
                    touchLeftPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onPointerCancel={(e) => {
                    touchLeftPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onLostPointerCapture={(e) => {
                    touchLeftPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className="px-btn px-btn-icon touch-none select-none !h-10 !w-10 [@media(max-height:540px)_and_(orientation:landscape)]:!h-8 [@media(max-height:540px)_and_(orientation:landscape)]:!w-8"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="向右走"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                    touchRightPointersRef.current.add(e.pointerId);
                    syncWalkInputs();
                    liveRef.current.walkTargetX = null;
                  }}
                  onPointerUp={(e) => {
                    touchRightPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onPointerCancel={(e) => {
                    touchRightPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onLostPointerCapture={(e) => {
                    touchRightPointersRef.current.delete(e.pointerId);
                    syncWalkInputs();
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className="px-btn px-btn-icon touch-none select-none !h-10 !w-10 [@media(max-height:540px)_and_(orientation:landscape)]:!h-8 [@media(max-height:540px)_and_(orientation:landscape)]:!w-8"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {(leftExit || rightExit) && (
                <div className="flex items-center gap-1">
                  {leftExit && (
                    <button
                      type="button"
                      aria-label={`前往${leftExit.label}`}
                      onClick={() => enterDeck(leftExit.targetDeck, { fromSide: 'left' })}
                      className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                        showWayfinder && wayfinderInfo.doorSide === 'left' ? 'px-btn-accent' : ''
                      }`}
                    >
                      <span>←</span>
                      <DoorOpen className="h-3 w-3" />
                    </button>
                  )}
                  {rightExit && (
                    <button
                      type="button"
                      aria-label={
                        rightExit.requiresVaultUnlock && !vaultUnlocked
                          ? `${rightExit.label}（未解锁）`
                          : `前往${rightExit.label}`
                      }
                      onClick={() => enterDeck(rightExit.targetDeck, { fromSide: 'right' })}
                      className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                        rightExit.requiresVaultUnlock && !vaultUnlocked
                          ? 'opacity-50'
                          : showWayfinder && wayfinderInfo.doorSide === 'right'
                            ? 'px-btn-accent'
                            : ''
                      }`}
                    >
                      <DoorOpen className="h-3 w-3" />
                      {rightExit.requiresVaultUnlock && !vaultUnlocked ? (
                        <PixelUiIcon name="lock" size={12} />
                      ) : (
                        <span>→</span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom-Right Compact Floating Interact / Cross-Deck / Finale Pill */}
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(56%,calc(100%-204px))] max-sm:portrait:max-w-[calc(100%-116px)] flex-wrap items-center justify-end gap-1">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className="px-btn px-btn-accent active:scale-95"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span className="max-w-[120px] truncate">{nearbyActionLabel}</span>
                </button>
              )}
              {!nearbyHotspot && crossDeckTargetId && (
                <button
                  type="button"
                  onClick={() => enterDeck(crossDeckTargetId)}
                  className="px-btn px-btn-accent active:scale-95"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="compass" size={13} />
                    <span>去「{COMPACT_DECK_LABELS[crossDeckTargetId]}」→</span>
                  </span>
                </button>
              )}
              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="px-btn px-btn-accent active:scale-95"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>破晓大结局</span>
                </button>
              )}
            </div>
          </>
        ))}
      </div>
      )}

      {/* SLIM BOTTOM ACTION BAR (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <footer className="px-stage-header relative z-30 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">{resolvedSpeakerName || currentDeck.name}</span>
              <span className="shrink-0 text-[var(--px-muted)]">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                key="cutscene-bubble-mode-btn"
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  setBubbleMode((v) => !v);
                }}
                className="px-btn"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                key="cutscene-advance-btn"
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  advanceBeat();
                }}
                className="px-btn px-btn-accent"
              >
                <span>{isTypewriterDone ?'继续':'显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Left: Touch Walk D-Pad + Left/Right Cabin Hatch Transitions (Wayfinder Highlighted!) */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="向左走"
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                  touchLeftPointersRef.current.add(e.pointerId);
                  syncWalkInputs();
                  liveRef.current.walkTargetX = null;
                }}
                onPointerUp={(e) => {
                  touchLeftPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onPointerCancel={(e) => {
                  touchLeftPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onLostPointerCapture={(e) => {
                  touchLeftPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="px-btn px-btn-icon touch-none select-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="向右走"
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                  touchRightPointersRef.current.add(e.pointerId);
                  syncWalkInputs();
                  liveRef.current.walkTargetX = null;
                }}
                onPointerUp={(e) => {
                  touchRightPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onPointerCancel={(e) => {
                  touchRightPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onLostPointerCapture={(e) => {
                  touchRightPointersRef.current.delete(e.pointerId);
                  syncWalkInputs();
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="px-btn px-btn-icon touch-none select-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(leftExit.targetDeck, { fromSide: 'left' })}
                  className={`px-btn ${
                    showWayfinder && wayfinderInfo.doorSide === 'left' ? 'px-btn-accent' : ''
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(rightExit.targetDeck, { fromSide: 'right' })}
                  className={`px-btn ${
                    rightExit.requiresVaultUnlock && !vaultUnlocked
                      ? 'opacity-50'
                      : showWayfinder && wayfinderInfo.doorSide === 'right'
                        ? 'px-btn-accent'
                        : ''
                  }`}
                >
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    {rightExit.requiresVaultUnlock && !vaultUnlocked && (
                      <PixelUiIcon name="lock" size={12} />
                    )}
                    <span>{rightExit.label} →</span>
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right: Bonus Morse Lamp (quarterdeck) + Physical Mechanism (Hints ON) + Contextual Inspect + Always-On Cross-Deck Wayfinder CTA + Dawn Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {deckId === 'quarterdeck' && (
                <button
                  type="button"
                  onClick={() => handleOpenMorseLamp(false)}
                  title="船首信号灯 · 冥海摩斯应答（额外隐藏机关 · 首破奖励 +30 蜜罐币）"
                  className={`px-btn ${morseLampSolved ? '' : 'px-btn-accent'}`}
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={morseLampSolved ? 'check' : 'wand'} size={13} />
                    <span>{morseLampSolved ? '冥海信号已应答' : '船首摩斯信号灯'}</span>
                  </span>
                </button>
              )}

              {showHints && deckId === 'quarterdeck' && (
                <button
                  type="button"
                  onClick={triggerQuarterdeckSailMechanism}
                  title={
                    sailMechanismOpen
                      ? '主桅金帆已满胀锁定'
                      : '拉起主桅扬帆索并解锁舵销，触发金帆满胀特写镜头'
                  }
                  className={`px-btn ${sailMechanismOpen ? '' : 'px-btn-accent'}`}
                >
                  <PixelUiIcon name="compass" size={13} />
                  <span className="hidden sm:inline">
                    {sailMechanismOpen ? '主桅金帆已满胀' : '拉起主桅扬帆索 / 解锁舵销'}
                  </span>
                  <span className="sm:hidden">{sailMechanismOpen ? '金帆已扬' : '扬帆索'}</span>
                </button>
              )}

              {showHints && deckId === 'cargo_hold' && (
                <button
                  type="button"
                  onClick={triggerCargoBellMechanism}
                  title={
                    bellMechanismPulled
                      ? '水密舱铜钟暗索已拉紧锁死'
                      : '拉响水密舱铜钟暗索，近景特写青铜船钟与共鸣金波'
                  }
                  className={`px-btn ${bellMechanismPulled ? '' : 'px-btn-accent'}`}
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span className="hidden sm:inline">
                    {bellMechanismPulled ? '铜钟暗索已锁死' : '拉响水密舱铜钟暗索'}
                  </span>
                  <span className="sm:hidden">{bellMechanismPulled ? '已拉钟' : '拉铜钟'}</span>
                </button>
              )}

              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>{nearbyActionLabel}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {crossDeckTargetId && (
                <button
                  type="button"
                  onClick={() => enterDeck(crossDeckTargetId)}
                  title={`一键前往 ${GHOST_SHIP_DECKS[crossDeckTargetId].fullTitle}`}
                  className="px-btn px-btn-accent"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="compass" size={13} />
                    <span>前往「{COMPACT_DECK_LABELS[crossDeckTargetId]}」→</span>
                  </span>
                </button>
              )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>破晓星潮启航大结局</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {renderNotebookModal()}

      {/* Safe Escape Confirm Overlay (Return to Lobby / Town) */}
      {exitConfirmOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06050c]/80"
          role="dialog"
          aria-modal="true"
          aria-label="确认返回大厅"
          onMouseDown={(e) => {
            backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const shouldClose = backdropDownRef.current && e.target === e.currentTarget;
            backdropDownRef.current = false;
            if (shouldClose) setExitConfirmOpen(false);
          }}
        >
          <div
            data-no-fullscreen="true"
            className="px-modal flex max-h-full w-full max-w-md flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head shrink-0 flex-nowrap">
              <div className="flex min-w-0 items-center gap-1.5">
                <PixelUiIcon name="warning" size={15} className="shrink-0" />
                <span className="truncate text-sm font-black tracking-wide">确认返回大厅</span>
              </div>
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
              <p className="px-card p-3 leading-relaxed text-[var(--px-fg)]">
                返回大厅或小镇？当前房间的未结算线索进度将暂存/重置
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  className="px-btn !min-h-[34px]"
                >
                  <span>继续探索</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Esc]</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmReturnToLobby()}
                  className="px-btn px-btn-accent !min-h-[34px]"
                >
                  <span>返回大厅</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Enter]</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) {
                      return;
                    }
                    setExitConfirmOpen(false);
                    handleExitShip();
                  }}
                  className="px-btn !min-h-[34px] !text-rose-200"
                >
                  <span>返回小镇</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        title="幽灵帆船 · 珍珠星潮号"
        entries={backlog.entries}
        theme="mystery"
      />

      <MysteryMinigameModal
        gameId={activeMinigame}
        onComplete={handleMinigameComplete}
        onClose={handleMinigameClose}
        muted={muted}
      />

      <HorrorDeathSequenceModal
        deathId={activeDeathId}
        character={character}
        muted={muted}
        onRetry={() => {
          clearAllWalkInputs();
          activeDeathIdRef.current = null;
          modalOpenRef.current =
            showNotebookRef.current || showBacklogRef.current || activeMinigameRef.current !== null;
          setActiveDeathId(null);
          setRecordedDeaths(loadHorrorDeaths());
        }}
        onExit={handleExitShip}
      />
    </div>
  );
}
