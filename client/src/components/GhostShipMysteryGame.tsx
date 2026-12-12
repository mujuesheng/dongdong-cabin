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
import { addTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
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
  recordGhostShipMinigame,
  recordGhostShipTestimony,
  resolveGhostShipChapter,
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
  SHIP_H,
  SHIP_W,
  renderGhostShipDeck,
  type GhostShipHatchIndicator,
  type GhostShipRenderActor,
  type GhostShipRenderState,
} from '../lib/ghostShipRenderer';
import {
  approachMechanismProgress,
  cancelCinematicShot,
  createCinematicCameraState,
  stepCinematicCamera,
  triggerCinematicShot,
  type CinematicCameraState,
} from '../lib/cinematicCamera';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { MysteryMinigameModal, type MysteryMinigameId } from './MysteryInteractiveMinigames';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';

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

/**
 * Exact 1:1 logical 640×360 bounding boxes aligned to each prop's rendered pixels
 * in `ghostShipRenderer.ts` (HiRes 1280×720 coordinates ÷ 2).
 */
const PROP_SPRITE_BOUNDS: Record<string, SpriteRect> = {
  // quarterdeck: carved wooden helm wheel + brass binnacle (HiRes x=504..640, y=316..516)
  hs_wheel_notch_clue: { x: 252, y: 158, w: 68, h: 100 },
  // captain_cabin: walnut captain's desk + open logbook + globe + spyglass (HiRes x=300..528, y=360..516)
  hs_torn_logbook_clue: { x: 150, y: 180, w: 114, h: 78 },
  // captain_cabin: iron-bound antique sea chest + coral glass bottle (HiRes x=618..760, y=380..516)
  hs_coral_bottle_clue: { x: 309, y: 190, w: 71, h: 68 },
  // chart_room: giant brass armillary astrolabe + drafting table silver pin (HiRes x=452..700, y=156..516)
  hs_star_chart_pin: { x: 226, y: 78, w: 124, h: 180 },
  // cargo_hold: oak gantry + suspended bronze ship's bell (HiRes x=480..620, y=274..516)
  hs_pearl_ship_bell: { x: 240, y: 137, w: 70, h: 121 },
  // compass_vault: mosaic dais + iridescent pearl clam altar + star-core (HiRes x=502..770, y=306..516)
  hs_pearl_compass_core: { x: 251, y: 153, w: 134, h: 105 },
};

/** Exact 1:1 logical 640×360 sprite boxes for interactive physical deck mechanisms */
const DECK_MECHANISM_BOUNDS: Partial<
  Record<
    GhostShipDeckId,
    { id: 'mech_sail_halyard' | 'mech_bell_cord'; rect: SpriteRect; emoji: string; label: string }
  >
> = {
  // quarterdeck: mainmast halyard pulley block, cleat & brass pull ring (HiRes x=388..436, y=380..516)
  quarterdeck: {
    id: 'mech_sail_halyard',
    rect: { x: 194, y: 190, w: 24, h: 68 },
    emoji: '⛵',
    label: '拉起主桅扬帆索',
  },
  // cargo_hold: braided 铜钟暗索 cord & gleaming brass pull ring (HiRes x=428..464, y=364..452)
  cargo_hold: {
    id: 'mech_bell_cord',
    rect: { x: 214, y: 182, w: 18, h: 44 },
    emoji: '🔔',
    label: '铜钟暗索拉绳',
  },
};

/** Exact 1:1 logical 640×360 fitted 2D hitboxes for 2 playable 16+ Taboo Jumpscare Death Traps */
const DECK_TABOO_TRAP_BOUNDS: Partial<
  Record<
    GhostShipDeckId,
    {
      id: 'trap_ship_cursed_chest' | 'trap_ship_abyssal_chains';
      deathId: HorrorDeathId;
      rect: SpriteRect;
      emoji: string;
      label: string;
    }
  >
> = {
  // captain_cabin: dark iron-bound red-lacquered Envoy chest dripping dried crimson wax seals (x≈466, y≈226)
  captain_cabin: {
    id: 'trap_ship_cursed_chest',
    deathId: 'ship_cursed_chest',
    rect: { x: 441, y: 204, w: 50, h: 49 },
    emoji: '⚠️',
    label: '禁忌 · 血封红漆木箱',
  },
  // cargo_hold: red-rusted deck bilge wheel valve oozing black seawater on left floor (x≈118, y≈236)
  cargo_hold: {
    id: 'trap_ship_abyssal_chains',
    deathId: 'ship_abyssal_chains',
    rect: { x: 96, y: 217, w: 44, h: 41 },
    emoji: '⚠️',
    label: '禁忌 · 锈蚀漏水暗阀',
  },
};

function getHotspotSpriteBox(
  hs: GhostShipHotspotDef,
  actors: readonly LiveShipActorState[]
): SpriteRect {
  if (hs.kind === 'crew' && hs.id.startsWith('hs_talk_')) {
    const actorId = hs.id.slice('hs_talk_'.length);
    const actor = actors.find((a) => a.id === actorId && a.visible);
    if (actor) {
      // Unified 72×96 NPC sprite drawn at scale 1.5 -> 54×72 logical px anchored at feet (actor.x, actor.y)
      return {
        x: Math.round(actor.x - 24),
        y: Math.round(actor.y - 72),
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

  // 16+ Taboo Death Traps & Fatal-Ending Codex State
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [recordedDeaths, setRecordedDeaths] = useState<HorrorDeathId[]>(() => loadHorrorDeaths());

  // Pearl Nautical Notebook modal & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'crew'>('clues');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state (100% local ./music/ tracks only!)
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveShipState>(createDeckLiveState(GHOST_SHIP_DECKS.quarterdeck));
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);

  // Live synced refs for 60fps loop & callbacks
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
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
  const vaultHatchRevealPlayedRef = useRef<boolean>(false);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showNotebook || activeMinigame !== null || activeDeathId !== null;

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
      if (muted || !cue) return;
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
    },
    [muted]
  );

  // ---- Audio Player Lifecycle (100% Local ./music/ BGM Only!) ----
  useEffect(() => {
    bgmPlayerRef.current = new StudioAudioPlayer({ volume: 0.25 });
    return () => {
      clearTimers();
      bgmPlayerRef.current?.stop(0.15);
      bgmPlayerRef.current = null;
    };
  }, [clearTimers]);

  useEffect(() => {
    const player = bgmPlayerRef.current;
    if (!player) return;
    player.setMuted(muted, 0.15);
    if (phase === 'playing') {
      if (!muted) player.unlock();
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
    }
  }, [cutsceneOrigin, deckId, muted, phase]);

  const handleExitShip = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    soundEngine.playDoorOpen();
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

      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: SHIP_FLOOR_Y - 68 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: sp.y - 58 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  // ---- Start Cutscene Helper ----
  const launchCutscene = useCallback(
    (
      origin: CutsceneOrigin,
      beats: GhostShipStoryBeat[],
      hotspot: GhostShipHotspotDef | null = null
    ) => {
      setActiveHotspot(hotspot);
      setCutsceneOrigin(origin);
      setActiveBeats(beats);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(beats[0] ?? null);
    },
    [applyBeatChoreography]
  );

  // ---- Physical Environmental Mechanisms & Cinematic Close-Up Directors ----
  const triggerQuarterdeckSailMechanism = useCallback(() => {
    const s = liveRef.current;
    if (s.deckId !== 'quarterdeck') return;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;

    // Guard: once already raised / unfurled (>= 0.92), NEVER snap progress back to 0 or repeat close-up zoom!
    if (sailMechanismOpenRef.current || s.sailGoldenTarget || s.sailGoldenUnfurl >= 0.92) {
      if (!muted) {
        horrorAudio.playMetalClank();
      }
      pushToast('⛵ 主桅金帆已满胀锁定，舵销早已彻底弹开！', 'info', 2600);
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

    if (!muted) {
      horrorAudio.playLeverPull();
      horrorAudio.playMetalClank();
    }
    koiRef.current?.burst(312 / SHIP_W, 170 / SHIP_H, '#fbbf24', { count: 28, speed: 145 });
    pushToast('⛵ 主桅扬帆索已拉起！舵销解锁，三桅幽帆满胀转金！', 'unlock', 3400);
  }, [muted, pushToast]);

  const triggerCargoBellMechanism = useCallback(() => {
    const s = liveRef.current;
    if (s.deckId !== 'cargo_hold') return;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;

    // Strict one-shot latch: once pulled (>= 0.92), NEVER reset progress to 0, NEVER replay pull animation or repeat close-up zoom!
    if (bellMechanismPulledRef.current || s.bellPulled >= 0.92) {
      if (!muted) {
        horrorAudio.playMetalClank();
      }
      pushToast('🔔 铜钟暗索已拉紧锁死，水密底舱的青铜共鸣早已开启！', 'info', 2400);
      return;
    }

    setBellMechanismPulled(true);
    bellMechanismPulledRef.current = true;
    s.bellRingTimer = 3.0;
    s.bellPulled = Math.max(s.bellPulled, 0.25);

    triggerCinematicShot(s.cinematicCam, {
      focusX: 274,
      focusY: 184,
      zoom: 1.6,
      durationSec: 2.5,
      shakeAmp: 2.6,
      caption: '「铛——！水密舱铜钟暗索猛然拽响并彻底锁死，青铜金波荡遍荧光底舱！」',
      accentHex: '#fbbf24',
      shotKey: 'cargo_bell_cord_pull',
    });

    if (!muted) {
      horrorAudio.playMetalClank();
      horrorAudio.playClockToll();
    }
    koiRef.current?.burst(274 / SHIP_W, 180 / SHIP_H, '#fbbf24', { count: 24, speed: 125 });
    pushToast('🔔 铜钟暗索已拉响锁死！青铜声浪激起满舱星光共鸣！', 'clue', 3000);
  }, [muted, pushToast]);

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
      if (!muted) {
        horrorAudio.playLockUnlock();
        horrorAudio.playHeavyStoneSlide(2.2);
      }
      koiRef.current?.burst(522 / SHIP_W, 226 / SHIP_H, '#22d3ee', { count: 30, speed: 140 });
    },
    [muted]
  );

  // ---- Deck Transition ----
  const enterDeck = useCallback(
    (
      nextDeckId: GhostShipDeckId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = GHOST_SHIP_DECKS[nextDeckId];
      if (target.lockedUntilFiveClues && !vaultUnlockedRef.current) {
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pushToast('🔒 请先完成前四幕推理与双实感机关校准，开启船底水密祭台！', 'info', 3400);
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
      setDeckId(nextDeckId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (shouldPlayVaultHatchReveal) {
        triggerVaultHatchRevealShot(liveRef.current);
      }

      if (!opts.silent) {
        if (!mutedRef.current) horrorAudio.playWoodDoorCreak();
        pushToast(`🏴‍☠️ 步入 ${target.fullTitle}`, 'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast, triggerVaultHatchRevealShot]
  );

  // ---- Start Nautical Thriller Run ----
  const startExploration = useCallback(
    (resetSession: boolean) => {
      clearTimers();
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
      setActiveMinigame(null);
      setVisitedCabin(
        !resetSession &&
          (initialClues.includes('torn_logbook_clue') || initialClues.includes('coral_bottle_clue'))
      );

      const upperAlreadyDone =
        initialHelm &&
        initialAstrolabe &&
        UPPER_DECK_CLUE_IDS.every((id) => initialClues.includes(id));
      setVaultUnlockPlayed(upperAlreadyDone);
      vaultUnlockedRef.current = upperAlreadyDone;
      vaultHatchRevealPlayedRef.current = upperAlreadyDone;

      cancelCinematicShot(liveRef.current.cinematicCam);
      const initialHorror = resolveShipHorrorTarget({
        cluesFound: initialClues.length,
        helmCalibrated: initialHelm,
        astrolabeAligned: initialAstrolabe,
        hasBell: initialClues.includes('pearl_ship_bell'),
        vaultUnlocked: upperAlreadyDone,
      });

      liveRef.current = createDeckLiveState(
        GHOST_SHIP_DECKS.quarterdeck,
        GHOST_SHIP_DECKS.quarterdeck.defaultSpawnX,
        'right',
        initialClues.includes('pearl_compass_core'),
        {
          sailGoldenOpen: initialHelm,
          bellPulledOpen: initialBellPulled,
          vaultHatchOpen: upperAlreadyDone,
          horrorIntensity: initialHorror,
        }
      );
      setDeckId('quarterdeck');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setPhase('playing');

      if (resetSession || (initialClues.length === 0 && !initialHelm && !initialAstrolabe)) {
        launchCutscene('intro', GHOST_SHIP_INTRO_BEATS, null);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumedChapter = resolveGhostShipChapter({
          deckId: 'quarterdeck',
          sessionClues: initialClues,
          helmCalibrated: initialHelm,
          astrolabeAligned: initialAstrolabe,
          visitedCabin:
            initialClues.includes('torn_logbook_clue') || initialClues.includes('coral_bottle_clue'),
          inIntro: false,
        });
        pushToast(`📖 继续航程 · ${resumedChapter.pill}`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, launchCutscene, pushToast]
  );

  // ---- Launch Act 5 Sunrise Star-Tide Departure Finale ----
  const startDawnFinale = useCallback(() => {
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
    const { save: updated, isFirstClear } = recordGhostShipClear();
    setSave(updated);
    if (isFirstClear) {
      addTownHoneyCoins(GHOST_SHIP_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(GHOST_SHIP_LOBBY_META.firstClearReward);
      onCleared?.();
    } else {
      setEarnedFirstClearCoins(0);
    }

    soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.45, 48);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      setPhase('ending');
    }, 950);
  }, [onCleared]);

  // ---- Trigger Hotspot (Narrative Clue, Crew Testimony, or Interactive Minigame) ----
  const startHotspotCutscene = useCallback(
    (hs: GhostShipHotspotDef) => {
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitDeck = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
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
          koiRef.current?.burst(hs.x / SHIP_W, Math.max(0.2, hs.y / SHIP_H), '#38bdf8', {
            count: 14,
            speed: 95,
          });
          launchCutscene('hotspot', HELM_LOCKED_BEATS, null);
          return;
        }
        if (!helmCalibratedRef.current) {
          koiRef.current?.burst(hs.x / SHIP_W, Math.max(0.2, hs.y / SHIP_H), '#fbbf24', {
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
          koiRef.current?.burst(hs.x / SHIP_W, Math.max(0.2, hs.y / SHIP_H), '#818cf8', {
            count: 14,
            speed: 95,
          });
          launchCutscene('hotspot', ASTROLABE_LOCKED_BEATS, null);
          return;
        }
        if (!astrolabeAlignedRef.current) {
          koiRef.current?.burst(hs.x / SHIP_W, Math.max(0.2, hs.y / SHIP_H), '#fbbf24', {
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
        hs.x / SHIP_W,
        Math.max(0.2, hs.y / SHIP_H),
        hs.kind === 'crew' ? '#22d3ee' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      launchCutscene('hotspot', hs.beats, hs);
    },
    [launchCutscene]
  );

  // ---- Interactive Minigame Completion & Close Handlers ----
  const handleMinigameComplete = useCallback(
    (gameId: MysteryMinigameId) => {
      setActiveMinigame(null);

      if (gameId === 'ghost_helm_wheel') {
        setHelmCalibrated(true);
        helmCalibratedRef.current = true;
        setSailMechanismOpen(true);
        sailMechanismOpenRef.current = true;
        setSave(recordGhostShipMinigame('ghost_helm_wheel'));

        let nextClues = sessionCluesRef.current;
        if (!nextClues.includes('wheel_notch_clue')) {
          nextClues = [...nextClues, 'wheel_notch_clue'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordGhostShipClue('wheel_notch_clue'));
        }

        const s = liveRef.current;
        // Guard: NEVER snap sailGoldenUnfurl back to 0 if player already raised the halyard (>= 0.92)!
        if (s.sailGoldenUnfurl < 0.92) {
          s.sailGoldenTarget = true;
        }
        triggerCinematicShot(s.cinematicCam, {
          focusX: 286,
          focusY: 192,
          zoom: 1.58,
          durationSec: 2.8,
          shakeAmp: 3.4,
          caption: '「咔嚓！断舵铁锁崩裂，鬼雾结界骤然撕开——亡潮冥海与幽灵舰队现形！」',
          accentHex: '#ef4444',
          shotKey: 'helm_wheel_solved',
        });

        if (!mutedRef.current) {
          horrorAudio.playLeverPull();
          horrorAudio.playMetalClank();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.45, 0.42, '#fbbf24', { count: 34, speed: 150 });
        pushToast('☸️ 星潮舵破雾归位！鬼雾散去，百艘幽灵舰队在暗海中现形！', 'unlock', 3800);
        launchCutscene('helm_postgame', HELM_STORM_BREAK_BEATS, null);
        return;
      }

      if (gameId === 'ghost_astrolabe_dial') {
        setAstrolabeAligned(true);
        astrolabeAlignedRef.current = true;
        setSave(recordGhostShipMinigame('ghost_astrolabe_dial'));

        let nextClues = sessionCluesRef.current;
        if (!nextClues.includes('star_chart_pin')) {
          nextClues = [...nextClues, 'star_chart_pin'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordGhostShipClue('star_chart_pin'));
        }

        const s = liveRef.current;
        const allUpperNow =
          helmCalibratedRef.current &&
          UPPER_DECK_CLUE_IDS.every((id) => nextClues.includes(id));
        if (allUpperNow && s.deckId === 'cargo_hold') {
          triggerVaultHatchRevealShot(s);
        } else {
          triggerCinematicShot(s.cinematicCam, {
            focusX: 288,
            focusY: 138,
            zoom: 1.56,
            durationSec: 2.6,
            shakeAmp: 2.8,
            caption: '「咔嗒！黄铜星盘三环归位天顶，底舱水密铁门血盐暗锁应声弹开！」',
            accentHex: '#22d3ee',
            shotKey: 'astrolabe_eclipse_reveal',
          });
        }

        if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.46, 0.42, '#fbbf24', { count: 34, speed: 150 });
        pushToast('⭐ 血蚀星盘三环归位天顶！赤尾留下的底舱血盐暗码已破解！', 'unlock', 3800);
        launchCutscene('astrolabe_postgame', ASTROLABE_ALIGNED_BEATS, null);
      }
    },
    [launchCutscene, pushToast, triggerVaultHatchRevealShot]
  );

  const handleMinigameClose = useCallback(() => {
    setActiveMinigame(null);
    setStageMode('explore');
    pushToast('⚙️ 已暂离机关操作，随时可再次点击该装置继续校准', 'info', 2800);
  }, [pushToast]);

  // ---- Advance Dialogue Beat ----
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

  const advanceBeat = useCallback(() => {
    if (phaseRef.current !== 'playing' || stageModeRef.current !== 'cutscene') return;
    if (!currentBeat) {
      setStageMode('explore');
      applyBeatChoreography(null);
      return;
    }

    if (!isTypewriterDone) {
      setTypedChars(fullBeatText.length);
      return;
    }

    soundEngine.playClick();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(0);
      applyBeatChoreography(activeBeats[nextIdx]);
      return;
    }

    // Current cutscene completed!
    applyBeatChoreography(null);

    if (cutsceneOrigin === 'finale') {
      setStageMode('explore');
      finalizeVictoryEnding();
      return;
    }

    // Pre-game storm dialogue finished -> launch Mini-Game ① (`ghost_helm_wheel`)
    if (cutsceneOrigin === 'helm_pregame') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      setActiveHotspot(null);
      setActiveBeats([]);
      setStageMode('explore');
      setActiveMinigame('ghost_helm_wheel');
      return;
    }

    // Pre-game astrolabe dialogue finished -> launch Mini-Game ② (`ghost_astrolabe_dial`)
    if (cutsceneOrigin === 'astrolabe_pregame') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      setActiveHotspot(null);
      setActiveBeats([]);
      setStageMode('explore');
      setActiveMinigame('ghost_astrolabe_dial');
      return;
    }

    // Post-game Storm-Break 10-beat cutscene finished -> Act 4 opens!
    if (cutsceneOrigin === 'helm_postgame') {
      pushToast(
        '📖 第 4/5 幕开启！前往「星图观测舱」校准星盘，并探查「底层橡木货舱」水密铁门！',
        'unlock',
        4200
      );
      setStageMode('explore');
      return;
    }

    // Post-game Astrolabe alignment cutscene finished -> check if Compass Vault now unlocks!
    if (cutsceneOrigin === 'astrolabe_postgame') {
      const allUpperNow =
        helmCalibratedRef.current &&
        astrolabeAlignedRef.current &&
        UPPER_DECK_CLUE_IDS.every((id) => sessionCluesRef.current.includes(id));
      if (allUpperNow && !vaultUnlockPlayed) {
        setVaultUnlockPlayed(true);
        vaultUnlockedRef.current = true;
        if (liveRef.current.deckId === 'cargo_hold') {
          triggerVaultHatchRevealShot(liveRef.current);
        }
        koiRef.current?.burst(0.86, 0.52, '#22d3ee', { count: 28, speed: 130 });
        launchCutscene('vault_unlock', COMPASS_VAULT_UNLOCK_BEATS, null);
        return;
      }
      pushToast('🔔 星盘暗码已破！前往「底层橡木货舱」查验水密隔门与珍珠铜铃！', 'clue', 3800);
      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'hotspot' && activeHotspot) {
      const finishedHs = activeHotspot;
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
          pushToast(`🧭 铁证收录 · ${clueMeta.title}`, 'clue', 3400);
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordGhostShipTestimony(finishedHs.testimonyId));
        const tMeta = GHOST_SHIP_CREW_RECORDS.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`💬 证言已归档：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
        }
      }

      // Trigger Act 3 callout right when BOTH Act 2 Captain's Cabin clues are uncovered!
      if (
        justFoundNewClue &&
        !helmCalibratedRef.current &&
        ACT2_CABIN_CLUE_IDS.every((id) => nextClues.includes(id))
      ) {
        pushToast(
          '📖 第 3/5 幕开启！亡潮血契暗谋已现——返回「甲板一 · 星潮主甲板」手划转动方向舵！',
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
      if (allUpperNow && !vaultUnlockPlayed) {
        setVaultUnlockPlayed(true);
        vaultUnlockedRef.current = true;
        if (liveRef.current.deckId === 'cargo_hold') {
          triggerVaultHatchRevealShot(liveRef.current);
        }
        koiRef.current?.burst(0.86, 0.52, '#22d3ee', { count: 28, speed: 130 });
        launchCutscene('vault_unlock', COMPASS_VAULT_UNLOCK_BEATS, null);
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'vault_unlock') {
      pushToast(
        '🔑 第 5/5 幕开启！「甲板五 · 船底珍珠罗盘祭台」水密暗门已解锁！',
        'unlock',
        4400
      );
      setStageMode('explore');
      return;
    }

    setStageMode('explore');
  }, [
    activeBeats,
    activeHotspot,
    applyBeatChoreography,
    beatIndex,
    currentBeat,
    cutsceneOrigin,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    launchCutscene,
    pushToast,
    startDawnFinale,
    triggerVaultHatchRevealShot,
    vaultUnlockPlayed,
  ]);

  // ---- Typewriter Effect ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    if (typedChars >= fullBeatText.length) return;
    const id = window.setTimeout(() => {
      setTypedChars((c) => Math.min(fullBeatText.length, c + 2));
    }, 22);
    return () => window.clearTimeout(id);
  }, [phase, stageMode, currentBeat, typedChars, fullBeatText.length]);

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / Tab / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        if (activeMinigame !== null) {
          handleMinigameClose();
          return;
        }
        if (showNotebook) {
          setShowNotebook(false);
          return;
        }
        if (phaseRef.current === 'lobby') {
          e.preventDefault();
          handleExitShip();
          return;
        }
      }

      if (phaseRef.current !== 'playing') return;

      if (e.key === 'Tab' && activeMinigame === null && activeDeathId === null) {
        e.preventDefault();
        if (!mutedRef.current) horrorAudio.playPaperRustle();
        setShowNotebook((v) => !v);
        return;
      }

      if (modalOpenRef.current) return;

      if (stageModeRef.current === 'cutscene') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          advanceBeat();
        }
        return;
      }

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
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
          s.walkTargetX = Math.max(66, Math.min(574, nextHs.x));
          s.pendingHotspotId = nextHs.id;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = false;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeDeathId,
    activeMinigame,
    advanceBeat,
    handleExitShip,
    handleMinigameClose,
    showNotebook,
    startHotspotCutscene,
  ]);

  // ---- Main 60 FPS Animation & 2x HiDPI Render Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now / 1000;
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
          const d = Math.abs(s.playerX - h.x);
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
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: GhostShipRenderActor[] = s.actors.filter((a) => a.visible);
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(activeBeats[beatIndex] && activeBeats[beatIndex].speakerId === 'player');

          const hatches: GhostShipHatchIndicator[] = deck.exits.map((ex) => {
            const locked = Boolean(ex.requiresVaultUnlock && !vaultUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetDeck === 'compass_vault' && vaultUnlockedRef.current,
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
                    const box = getHotspotSpriteBox(h, s.actors);
                    return {
                      id: h.id,
                      kind: h.kind,
                      x: box.x,
                      y: box.y,
                      w: box.w,
                      h: box.h,
                      emoji: h.emoji,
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
                          emoji: deckMech.emoji,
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
                          emoji: deckTrap.emoji,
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
            character,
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
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeBeats, beatIndex, character, enterDeck, phase, playerDisplayName, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * SHIP_W,
      y: ((e.clientY - rect.top) / rect.height) * SHIP_H,
    };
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
      const box = getHotspotSpriteBox(h, s.actors);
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

    // 4. Deck Exit Hatches: Unlocked (Priority 2) > Locked (Priority 1)
    for (const ex of deck.exits) {
      const hatchBox: SpriteRect =
        ex.side === 'left'
          ? { x: 8, y: 152, w: 36, h: 116 }
          : s.deckId === 'cargo_hold' && ex.targetDeck === 'compass_vault'
            ? { x: 522, y: 140, w: 110, h: 128 }
            : { x: SHIP_W - 44, y: 152, w: 36, h: 116 };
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
    if (modalOpenRef.current) return;

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;

    const best = resolveDeckPointerTarget(pt, s);
    if (best) {
      if (best.kind === 'exit') {
        const ex = best.exit;
        if (ex.requiresVaultUnlock && !vaultUnlockedRef.current) {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast('🔒 请先完成前四幕推理并校准方向舵与星盘，开启船底水密祭台！', 'info', 3200);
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
            setActiveDeathId('ship_cursed_chest');
          } else {
            if (!mutedRef.current) horrorAudio.playMetalClank();
            pushToast('🛡️ 方向舵已破雾归位，特使血封木箱上的沉船怨念已被星潮金光镇压！', 'info', 3200);
          }
        } else if (best.deathId === 'ship_abyssal_chains') {
          if (!astrolabeAlignedRef.current) {
            cancelCinematicShot(s.cinematicCam);
            if (!mutedRef.current) horrorAudio.playTabooWarning();
            setActiveDeathId('ship_abyssal_chains');
          } else {
            if (!mutedRef.current) horrorAudio.playMetalClank();
            pushToast('🛡️ 星盘三环已对齐，底舱暗阀水压已安全泄除，深渊铁链不再蠢动！', 'info', 3200);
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

  // ---- Shared 🧭 珍珠航海手账 (Pearl Nautical Evidence & Crew Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-cyan-400/60 bg-slate-950 text-cyan-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-cyan-400/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-cyan-300" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                🧭 珍珠航海手账 · 案情卷宗
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-950/75 px-2 py-1 text-xs font-black text-cyan-100 hover:bg-cyan-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>关闭</span>
            </button>
          </div>

          <div className="flex gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'clues'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              📜 沉船物证（{sessionClues.length}/{GHOST_SHIP_CLUES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('crew')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'crew'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              ⚓ 船员证言（{sessionTestimonies.length}/{GHOST_SHIP_CREW_RECORDS.length}）
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? GHOST_SHIP_CLUES.map((clue) => {
                  const found = sessionClues.includes(clue.id);
                  return (
                    <div
                      key={clue.id}
                      className={`rounded-lg border p-2.5 ${
                        found
                          ? 'border-cyan-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/40 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-black text-amber-200">
                          {found
                            ? `${clue.emoji} 物证 #${clue.index} · ${clue.title}`
                            : `🔒 物证 #${clue.index} · 待勘验`}
                        </span>
                        <div className="flex items-center gap-1">
                          {found && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${getClueTagBadgeStyle(clue.tag)}`}
                            >
                              {clue.tagLabel}
                            </span>
                          )}
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {clue.deckLabel}
                          </span>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1.5 rounded border border-slate-700/80 bg-slate-950/75 px-2 py-1 font-bold text-cyan-200">
                            {clue.inscription}
                          </p>
                          <p className="mt-1 leading-relaxed text-slate-200">{clue.summary}</p>
                          <p className="mt-1 rounded bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200">
                            💡 推理结论：{clue.voyageNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          随主线推进前往「{clue.deckLabel}」勘验或校准机关即可归档此项铁证。
                        </p>
                      )}
                    </div>
                  );
                })
              : GHOST_SHIP_CREW_RECORDS.map((m) => {
                  const heard = sessionTestimonies.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-2.5 ${
                        heard
                          ? 'border-cyan-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-cyan-200">
                          ⚓ {m.name} · {m.role}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {m.deckLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{m.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 rounded bg-cyan-950/55 px-2 py-1 text-[11px] text-cyan-100">
                          💬 关键证言：{m.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{m.deckLabel}」与这位船员对质交谈即可记录其证言。
                        </p>
                      )}
                    </div>
                  );
                })}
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
    const hasMidRun =
      !save.cleared &&
      (savedClueCount > 0 || (save.completedMinigames?.length ?? 0) > 0) &&
      savedClueCount < GHOST_SHIP_CLUES.length;

    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#040a18] via-[#0a1d3a] to-[#040c1a] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-cyan-400/45 bg-slate-950/92 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 返回珊瑚岛 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 shadow hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回珊瑚岛</span>
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-950 text-xl">
                🏴‍☠️
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-100 sm:text-xl">
                    《{GHOST_SHIP_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                      ✓ 已破晓通关
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">{GHOST_SHIP_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Strictly Spoiler-Free High-Seas Suspense Premise */}
          <div className="mt-3 rounded-xl border border-cyan-400/30 bg-gradient-to-r from-slate-900/95 via-[#0c2344] to-teal-950/45 p-3 text-xs leading-relaxed text-slate-100">
            <p>{GHOST_SHIP_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GHOST_SHIP_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200"
                >
                  ⚓ {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Spoiler-Free 5 Bespoke Furry Crew Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <Users className="h-3.5 w-3.5 text-cyan-300" />
              <span>星潮号涉案船员档案（5 位毛绒海员 · 零剧透档案）</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {GHOST_SHIP_CREW_RECORDS.map((member) => (
                <div
                  key={member.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-200">{member.name}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-200">
                      {member.role}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">{member.bio}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExploration(!hasMidRun)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-cyan-300/85 bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Anchor className="h-4 w-4" />
              <span>
                {hasMidRun
                  ? '继续五幕深海调查'
                  : save.cleared
                    ? '重温星潮五幕悬疑剧场'
                    : '踏上幽光舷梯 · 登船查案'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookTab('clues');
                setShowNotebook(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-slate-800"
            >
              <ScrollText className="h-4 w-4" />
              <span>🧭 查阅珍珠航海手账</span>
            </button>
          </div>

          {/* 5 Interconnected Galleon Decks Preview Strip */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {GHOST_SHIP_DECK_ORDER.map((did) => {
              const d = GHOST_SHIP_DECKS[did];
              return (
                <div
                  key={did}
                  className="rounded-lg border border-slate-800 bg-slate-900/75 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-cyan-300">{d.deckTag}</div>
                  <div className="truncate text-[10px] text-slate-200">{d.name}</div>
                </div>
              );
            })}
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
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#0d1d3a] via-[#262542] to-[#0a1222] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-slate-900 via-[#14223d] to-slate-950 p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回珊瑚岛</span>
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/60 bg-slate-900 text-2xl">
                {GHOST_SHIP_ENDING_META.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-amber-200 sm:text-xl">
                    {GHOST_SHIP_ENDING_META.title}
                  </h2>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    🏅 {GHOST_SHIP_ENDING_META.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{GHOST_SHIP_ENDING_META.subtitle}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
            {GHOST_SHIP_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">五幕主线 · 双机关</div>
              <div className="text-sm font-black text-amber-300">
                5/5 幕 · {minigamesDoneCount}/2 机关
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">星潮船员证言</div>
              <div className="text-sm font-black text-cyan-300">
                {sessionTestimonies.length} / {GHOST_SHIP_CREW_RECORDS.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/45 bg-amber-950/45 p-2 text-center">
              <div className="text-[10px] text-amber-200">
                {earnedFirstClearCoins > 0 ? '首次通关奖励' : '已领取首通奖励'}
              </div>
              <div className="text-sm font-black text-amber-300">
                {earnedFirstClearCoins > 0 ? `+${earnedFirstClearCoins} 🍯` : '✓ 200 🍯'}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExploration(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/55 bg-slate-900 px-3 py-2.5 text-xs font-bold text-cyan-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重温星潮五幕航程
            </button>
            <button
              type="button"
              onClick={handleExitShip}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-400 to-yellow-300 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-105"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回珊瑚珍珠岛
            </button>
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
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / SHIP_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((SHIP_H - bubbleAnchor.y) / SHIP_H) * 100 + 8))
    : 64;

  const leftExit = currentDeck.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentDeck.exits.find((e) => e.side === 'right') ?? null;

  const nearbyActionLabel = nearbyHotspot
    ? nearbyHotspot.minigameId === 'ghost_helm_wheel' && act2CluesDone && !helmCalibrated
      ? '手划转动星潮方向舵'
      : nearbyHotspot.minigameId === 'ghost_astrolabe_dial' && helmCalibrated && !astrolabeAligned
        ? '对齐黄铜星盘三环'
        : nearbyHotspot.label
    : '';

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#040914] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (返回珊瑚岛 + 📖 5-Act Chapter Progress Pill + 5-Deck Navigator + Notebook) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Prominent 返回珊瑚岛 + Dynamic 5-Act Chapter Progress Pill */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitShip}
            title="离开星潮幽灵船并返回珊瑚珍珠岛"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/75 bg-amber-950/85 px-2.5 py-1 font-black text-amber-100 hover:bg-amber-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回珊瑚岛</span>
          </button>

          {/* Dynamic 5-Act Story Chapter Progress Capsule */}
          <span
            title={chapterInfo.title}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-950/90 via-amber-900/70 to-cyan-950/85 px-2.5 py-0.5 font-black text-amber-100 shadow-xs"
          >
            <BookOpen className="h-3 w-3 text-amber-300" />
            <span>📖 {chapterInfo.pill}</span>
          </span>

          <span className="hidden shrink-0 rounded-md border border-cyan-400/35 bg-cyan-950/75 px-2 py-0.5 font-bold text-cyan-200 xl:inline-flex">
            {currentDeck.deckTag} · {currentDeck.name}
          </span>
        </div>

        {/* Center: Quick 5-Deck Galleon Navigator Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 lg:flex">
          {GHOST_SHIP_DECK_ORDER.map((did) => {
            const d = GHOST_SHIP_DECKS[did];
            const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
            const active = did === deckId;
            const isRecommended = chapterInfo.recommendedDeck === did && !active;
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
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-cyan-300 bg-cyan-500/20 text-cyan-100'
                    : locked
                      ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                      : isRecommended
                        ? 'border-amber-300/80 bg-amber-500/20 text-amber-100'
                        : allDeckDone
                          ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/50'
                } disabled:opacity-60`}
                title={
                  locked
                    ? '完成前四幕推理与双实感机关校准后解锁船底珍珠罗盘祭台'
                    : `前往 ${d.fullTitle}`
                }
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : allDeckDone ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isRecommended ? 'animate-pulse bg-amber-300' : 'bg-amber-400'}`}
                  />
                )}
                <span>{d.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: 💀 死局 X/2 Pill + 🔍 提示框 Toggle + Pearl Nautical Notebook + Audio Mute + Lobby */}
        <div className="flex items-center gap-1">
          <span
            title="本副本已触发的 16+ 禁忌死局结局收录进度"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/60 bg-rose-950/80 px-2 py-1 font-black text-rose-200"
          >
            <span>💀 死局 {shipDeathCount}/2</span>
          </span>

          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 font-bold transition ${
              showHints
                ? 'border-amber-300/85 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
                : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:border-cyan-400/50 hover:text-slate-200'
            }`}
            title={showHints ? '隐藏场景线索与机关提示框' : '显示场景线索与机关提示框'}
          >
            <span>🔍</span>
            <span>提示框</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!mutedRef.current) horrorAudio.playPaperRustle();
              setShowNotebook(true);
            }}
            className="flex items-center gap-1 rounded-md border border-cyan-400/55 bg-slate-900/90 px-2 py-1 font-bold text-cyan-100 hover:bg-slate-800"
            title="打开珍珠航海手账查看物证与证言 (Tab)"
          >
            <Compass className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">航海手账</span>
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-200 hover:bg-slate-800"
            title={muted ? '开启音乐与音效' : '静音'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              clearTimers();
              setActiveMinigame(null);
              setPhase('lobby');
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-300 hover:bg-slate-800"
          >
            简介
          </button>
        </div>
      </header>

      {/* GOLDEN NEXT-STEP NARRATIVE DIRECTIVE BANNER (Zero Stage Overlap) */}
      <div
        className={`shrink-0 border-b px-3 py-1 text-center text-[11px] font-bold [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
          stageMode === 'cutscene'
            ? 'border-cyan-500/35 bg-gradient-to-r from-[#071428] via-[#0f294d] to-[#071428] text-cyan-100'
            : 'border-amber-400/40 bg-gradient-to-r from-[#1a1307] via-[#2b1e0a] to-[#1a1307] text-amber-100'
        }`}
      >
        {stageMode === 'cutscene' ? (
          <span>
            🎬 {chapterInfo.pill} · 剧情演绎中（点击画面或按 Space 继续）
          </span>
        ) : (
          <span>{chapterInfo.hint}</span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT DECK SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800/60 bg-slate-950/90 px-2 py-1 lg:hidden">
        {GHOST_SHIP_DECK_ORDER.map((did) => {
          const d = GHOST_SHIP_DECKS[did];
          const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
          const active = did === deckId;
          const isRecommended = chapterInfo.recommendedDeck === did && !active;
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
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                active
                  ? 'border-cyan-300 bg-cyan-500/20 text-cyan-100'
                  : locked
                    ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                    : isRecommended
                      ? 'border-amber-300/80 bg-amber-500/20 text-amber-100'
                      : allDeckDone
                        ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {locked ? '🔒' : allDeckDone ? '✓' : isRecommended ? '★' : '•'} {d.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 MOONLIT GALLEON PIXEL THEATER STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040812] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-cyan-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.8)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
            width={SHIP_W * 2}
            height={SHIP_H * 2}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              liveRef.current.hoveredHotspotId = null;
            }}
            onClick={handleCanvasClick}
            className="pixel-art h-full w-full cursor-pointer"
          />

          {/* Top-Center Toast Pill */}
          {toast && (
            <div
              className={`pointer-events-none absolute top-2 left-1/2 z-30 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-black shadow-lg backdrop-blur-xs ${
                toast.tone === 'unlock'
                  ? 'border-emerald-400/75 bg-emerald-950/92 text-emerald-100'
                  : toast.tone === 'clue'
                    ? 'border-amber-400/75 bg-amber-950/92 text-amber-100'
                    : 'border-cyan-400/60 bg-slate-950/90 text-cyan-100'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* CRISP FLOATING SPEECH BUBBLE ABOVE ACTIVE SPEAKER (Zero Overlap!) */}
          {stageMode === 'cutscene' && currentBeat && bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute z-20 cursor-pointer transition-all duration-150"
              style={
                isNarratorBeat || !bubbleAnchor
                  ? {
                      left: '50%',
                      top: '8%',
                      transform: 'translateX(-50%)',
                      width: 'min(380px, 80cqw)',
                    }
                  : {
                      left: `${bubbleLeftPct}%`,
                      bottom: `${bubbleBottomPct}%`,
                      transform: 'translateX(-50%)',
                      maxWidth: 'min(290px, 50cqw)',
                      minWidth: 'min(156px, 34cqw)',
                    }
              }
            >
              <div
                className={`no-scrollbar max-h-[9em] overflow-hidden rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.65)] ${
                  isNarratorBeat
                    ? 'border-cyan-400/70 bg-[#0b1b36]/95 text-cyan-100'
                    : 'border-[#164e63] bg-[#f8fafc]/97 text-[#0f172a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
              >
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
                  <span className="text-[0.8em] opacity-65">
                    {isTypewriterDone ? '▼' : '…'}
                  </span>
                </div>
                <p className="font-bold break-words">{typedText}</p>
              </div>
              {!isNarratorBeat && bubbleAnchor && (
                <div className="mx-auto -mt-0.5 h-2 w-2 rotate-45 border-r-2 border-b-2 border-[#164e63] bg-[#f8fafc]" />
              )}
            </div>
          )}

          {/* OPTIONAL CLASSIC SUBTITLE MODE */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-cyan-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs font-black text-cyan-300">
                <span>{resolvedSpeakerName}</span>
                <span className="text-[10px] text-slate-400">
                  {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed font-bold text-slate-50 sm:text-sm">
                {typedText}
              </p>
            </div>
          )}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Cabin Hatch Buttons + Contextual Inspect / Chapter CTA) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-cyan-200/90">
              <span className="truncate">{resolvedSpeakerName || currentDeck.name}</span>
              <span className="shrink-0 text-slate-400">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-400/60"
              >
                <MessageCircle className="h-3.5 w-3.5 text-cyan-300" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/80 bg-cyan-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-cyan-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Left: Touch Walk D-Pad + Left/Right Cabin Hatch Transitions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="向左走"
                onPointerDown={() => {
                  liveRef.current.keyLeft = true;
                  liveRef.current.walkTargetX = null;
                }}
                onPointerUp={() => {
                  liveRef.current.keyLeft = false;
                }}
                onPointerLeave={() => {
                  liveRef.current.keyLeft = false;
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-cyan-400 active:text-slate-950"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="向右走"
                onPointerDown={() => {
                  liveRef.current.keyRight = true;
                  liveRef.current.walkTargetX = null;
                }}
                onPointerUp={() => {
                  liveRef.current.keyRight = false;
                }}
                onPointerLeave={() => {
                  liveRef.current.keyRight = false;
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-cyan-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(leftExit.targetDeck, { fromSide: 'left' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-400/60"
                >
                  <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(rightExit.targetDeck, { fromSide: 'right' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    rightExit.requiresVaultUnlock && !vaultUnlocked
                      ? 'border-slate-800 bg-slate-900/60 text-slate-500'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/60'
                  }`}
                >
                  <span className="hidden sm:inline">
                    {rightExit.requiresVaultUnlock && !vaultUnlocked ? '🔒 ' : ''}
                    {rightExit.label} →
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
                </button>
              )}
            </div>

            {/* Right: Physical Mechanism Button (Hints ON only) + Contextual Inspect / Minigame Trigger / Chapter Quick-Jump / Dawn Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {showHints && deckId === 'quarterdeck' && (
                <button
                  type="button"
                  onClick={triggerQuarterdeckSailMechanism}
                  title={
                    sailMechanismOpen
                      ? '主桅金帆已满胀锁定'
                      : '拉起主桅扬帆索并解锁舵销，触发金帆满胀特写镜头'
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-black shadow-sm ${
                    sailMechanismOpen
                      ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                      : 'border-amber-300/80 bg-amber-950/90 text-amber-100 hover:bg-amber-900'
                  }`}
                >
                  <span>⛵</span>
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
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-black shadow-sm ${
                    bellMechanismPulled
                      ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                      : 'border-amber-300/80 bg-amber-950/90 text-amber-100 hover:bg-amber-900'
                  }`}
                >
                  <span>🔔</span>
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
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.kind === 'crew'
                      ? 'border-cyan-300 bg-cyan-300 hover:bg-cyan-200'
                      : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyActionLabel}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyHotspot &&
                !allSixCluesFound &&
                chapterInfo.recommendedDeck &&
                chapterInfo.recommendedCta && (
                  <button
                    type="button"
                    onClick={() => enterDeck(chapterInfo.recommendedDeck!)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300/90 bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                  >
                    <span>{chapterInfo.recommendedCta}</span>
                  </button>
                )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 破晓星潮启航大结局</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {renderNotebookModal()}

      <MysteryMinigameModal
        gameId={activeMinigame}
        onComplete={handleMinigameComplete}
        onClose={handleMinigameClose}
      />

      <HorrorDeathSequenceModal
        deathId={activeDeathId}
        character={character}
        onRetry={() => {
          setActiveDeathId(null);
          setRecordedDeaths(loadHorrorDeaths());
        }}
        onExit={handleExitShip}
      />
    </div>
  );
}
