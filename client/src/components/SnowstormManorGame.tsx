import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  Snowflake,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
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
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  CLOCK_CONFRONTATION_BEATS,
  CLOCK_LEADIN_BEATS,
  CLOCK_PRELIM_BEATS,
  DAWN_DEDUCTION_BEATS,
  MANOR_ACTS,
  MANOR_CLUES,
  MANOR_ENDING_META,
  MANOR_INTRO_BEATS,
  MANOR_LOBBY_META,
  MANOR_ROOMS,
  MANOR_ROOM_ORDER,
  MANOR_TESTIMONIES,
  RADIO_LEADIN_BEATS,
  RADIO_TWIST_BEATS,
  loadSnowstormManorSave,
  recordSnowstormManorClear,
  recordSnowstormManorClue,
  recordSnowstormManorMinigame,
  recordSnowstormManorTestimony,
  saveSnowstormManorSave,
  tryRecordSnowstormManorMinigame,
  type ManorHotspotDef,
  type ManorRoomDef,
  type ManorRoomId,
  type ManorSfxCue,
  type ManorStageCue,
  type ManorStoryBeat,
  type SnowstormManorSave,
} from '../lib/snowstormManorScript';
import {
  DINING_POISON_WINE_RECT,
  HALL_FIREPLACE_HAUNT_RECT,
  MANOR_FLOOR_Y,
  getManorFloorY,
  MANOR_H,
  MANOR_W,
  STUDY_FIREBOX_RECT,
  disposeSnowstormManorRendererCaches,
  getManorDoorRect,
  getManorHotspotRect,
  getManorMechanismRects,
  hitTestManorRect,
  renderSnowstormManorRoom,
  type ManorDoorIndicator,
  type ManorRenderState,
} from '../lib/snowstormManorRenderer';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { disposeMysteryCastSpriteCache } from '../lib/mysteryCastSprites';
import {
  horrorAudio,
  loadHorrorDeaths,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';
import {
  approachMechanismProgress,
  cancelCinematicShot,
  createCinematicCameraState,
  stepCinematicCamera,
  triggerCinematicShot,
  type CinematicCameraState,
} from '../lib/cinematicCamera';
import {
  createHorrorChaseState,
  disposeHorrorChaseAudio,
  renderHorrorChaseOverlay,
  resetHorrorChase,
  spawnHorrorChaser,
  stepHorrorChase,
  stopActiveHorrorChaseVoices,
  type HorrorChaseState,
} from '../lib/horrorChaseEngine';
import type { StoryRenderActor } from '../lib/storyTheaterTypes';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';
import {
  computeLinearDoorDirection,
  renderCanvasWayfinder,
  type WayfinderDoorTarget,
  type WayfinderPropTarget,
} from '../lib/mysteryWayfinder';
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

export interface SnowstormManorGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

const MANOR_DEATH_IDS: readonly HorrorDeathId[] = [
  'manor_poison_wine',
  'manor_chimney_blade',
  'manor_fireplace_stalker',
];

/** Upper mantel & flue rect used for re-reading `hs_hearth_flue` once discovered, cleanly separated from `HALL_FIREPLACE_HAUNT_RECT` below! */
const HALL_HEARTH_FLUE_DISCOVERED_RECT = { x: 255, y: 152, w: 112, h: 46 };

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'hotspot'
  | 'radio_leadin'
  | 'radio_twist'
  | 'clock_prelim'
  | 'clock_leadin'
  | 'clock_confrontation'
  | 'finale';

interface LiveActorState extends StoryRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveManorState {
  roomId: ManorRoomId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitRoom: ManorRoomId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  pendingMechanism: 'bookshelf' | 'cask' | 'poison_wine' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: ManorStageCue;
  dawnProgress: number;
  dawnAnimating: boolean;
  hollowCaskOpened: boolean;
  cinematicCam: CinematicCameraState;
  chase: HorrorChaseState;
  horrorIntensity: number;
  bookshelfPulled: boolean;
  bookshelfSlide: number;
  cellarHatchOpen: number;
  caskPulled: boolean;
  caskSlide: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
}

function buildActorsForRoom(room: ManorRoomDef): LiveActorState[] {
  return room.cast.map((c) => ({
    id: c.id,
    name: c.name,
    title: c.roleTitle,
    species: c.species,
    x: c.x,
    y: c.y,
    targetX: c.x,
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
    vy: 0,
    squashY: 1,
  }));
}

function createRoomLiveState(
  room: ManorRoomDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  hollowCaskOpened = false,
  mechanisms: {
    bookshelfPulled?: boolean;
    cellarHatchOpen?: number;
    caskPulled?: boolean;
    horrorIntensity?: number;
  } = {}
): LiveManorState {
  const bookshelfPulled = Boolean(mechanisms.bookshelfPulled);
  const caskPulled = Boolean(mechanisms.caskPulled || hollowCaskOpened);
  return {
    roomId: room.id,
    playerX: spawnX ?? room.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingExitRoom: null,
    pendingExitFromSide: null,
    pendingMechanism: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForRoom(room),
    stageCue: room.id === 'hall' ? 'hearth_warm' : 'none',
    dawnProgress: 0,
    dawnAnimating: false,
    hollowCaskOpened,
    cinematicCam: createCinematicCameraState(),
    chase: createHorrorChaseState(),
    horrorIntensity: mechanisms.horrorIntensity ?? 0,
    bookshelfPulled,
    bookshelfSlide: bookshelfPulled ? 1 : 0,
    cellarHatchOpen: mechanisms.cellarHatchOpen ?? 0,
    caskPulled,
    caskSlide: caskPulled ? 1 : 0,
  };
}

function computeHorrorIntensity(clues: string[], minigames: string[]): number {
  if (clues.length === 0 && minigames.length === 0) return 0;
  if (
    minigames.includes('manor_clock_deduction') ||
    clues.includes('clue_frozen_clock') ||
    clues.length >= 4
  ) {
    return 1.0;
  }
  if (
    minigames.includes('manor_radio_tuner') ||
    clues.includes('clue_snipped_wire') ||
    clues.length >= 3
  ) {
    return 0.85;
  }
  if (clues.includes('clue_study_draft') || clues.length >= 2) {
    return 0.55;
  }
  return 0.25;
}

function computeCurrentAct(
  clues: string[],
  minigames: string[]
): 1 | 2 | 3 | 4 | 5 {
  const clockDone =
    minigames.includes('manor_clock_deduction') ||
    clues.includes('clue_frozen_clock');
  if (clockDone) return 5;
  const studyFound = clues.includes('clue_study_draft');
  const radioDone =
    minigames.includes('manor_radio_tuner') ||
    clues.includes('clue_snipped_wire');
  if (radioDone && studyFound) return 4;
  if (studyFound) return 3;
  if (
    radioDone ||
    clues.includes('clue_hearth_flue') ||
    clues.includes('clue_warm_teacup')
  ) {
    return 2;
  }
  return 1;
}

function resolveManorObjectiveRoom(
  clues: string[],
  minigames: string[],
  cellarUnlocked: boolean
): ManorRoomId | null {
  if (clues.includes('clue_hollow_cask')) return null;
  const act = computeCurrentAct(clues, minigames);
  const hasHearth = clues.includes('clue_hearth_flue');
  const hasTeacup = clues.includes('clue_warm_teacup');
  if (act === 4 && (!hasHearth || !hasTeacup)) {
    return !hasHearth ? 'hall' : 'dining';
  }
  const target = MANOR_ACTS[act].targetRoom;
  if (target === 'cellar' && !cellarUnlocked) return null;
  return target;
}

/**
 * Shortest-path doorway direction across the 6 interconnected Snowstorm Manor rooms.
 * Uses `computeLinearDoorDirection(MANOR_ROOM_ORDER, ...)`; when heading to `'cellar'`
 * from any room other than `'hall'`, routes toward `'hall'` first (where the cellar hatch sits).
 */
function resolveManorDoorSide(
  currentRoomId: ManorRoomId,
  targetRoomId: ManorRoomId | null
): 'left' | 'right' | null {
  if (!targetRoomId || currentRoomId === targetRoomId) return null;
  if (targetRoomId === 'cellar') {
    if (currentRoomId === 'hall') return null;
    const dir = computeLinearDoorDirection(MANOR_ROOM_ORDER, currentRoomId, 'hall');
    return dir === 'left' || dir === 'right' ? dir : null;
  }
  const dir = computeLinearDoorDirection(MANOR_ROOM_ORDER, currentRoomId, targetRoomId);
  return dir === 'left' || dir === 'right' ? dir : null;
}

export function SnowstormManorGame({
  character,
  onExit,
  onCleared,
}: SnowstormManorGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<SnowstormManorSave>(() => loadSnowstormManorSave());
  const [roomId, setRoomId] = useState<ManorRoomId>('hall');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<ManorStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<ManorHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Interactive mini-game modal state
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(null);

  // Session progress tracking (synced with persistent save)
  const [sessionClues, setSessionClues] = useState<string[]>(
    () => loadSnowstormManorSave().discoveredClues
  );
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadSnowstormManorSave().collectedTestimonies
  );
  const [completedMinigames, setCompletedMinigames] = useState<string[]>(
    () => loadSnowstormManorSave().completedMinigames
  );
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [showWayfinder, setShowWayfinder] = useState(true);
  const [rhymeCipherSolved, setRhymeCipherSolved] = useState(
    () => loadSnowstormManorSave().completedMinigames.includes('manor_rhyme_cipher')
  );
  const [bookshelfPulled, setBookshelfPulled] = useState(false);
  const [caskPulled, setCaskPulled] = useState(
    () => loadSnowstormManorSave().discoveredClues.includes('clue_hollow_cask')
  );

  // Case File Notebook modal, Story Backlog, Mobile Fullscreen Menu, 16+ Taboo Death Traps & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backlog = useStoryBacklog(240);
  const { pushEntry: pushBacklogEntry, clearEntries: clearBacklogEntries } = backlog;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'testimonies'>('clues');
  const [clueFilter, setClueFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [showWineTrapPrompt, setShowWineTrapPrompt] = useState(false);
  const [savedManorDeaths, setSavedManorDeaths] = useState<HorrorDeathId[]>(() =>
    loadHorrorDeaths().filter((id) => MANOR_DEATH_IDS.includes(id))
  );

  const manorDeathCount = useMemo(() => {
    const collected = new Set<HorrorDeathId>(savedManorDeaths);
    if (activeDeathId && MANOR_DEATH_IDS.includes(activeDeathId)) {
      collected.add(activeDeathId);
    }
    return collected.size;
  }, [activeDeathId, savedManorDeaths]);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state
  const [muted, setMuted] = useState(() => worldBgmEngine.getStatus().muted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const characterRef = useRef(character);
  characterRef.current = character;
  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
    if (nextMuted) {
      horrorAudio.stopAll();
      stopActiveHorrorChaseVoices();
    }
    const status = worldBgmEngine.getStatus();
    const effectiveMuted = Boolean(nextMuted || status.muted || status.externalMuted);
    setInstanceAmbientMuted(nextMuted);
    bgmPlayerRef.current?.setMuted(effectiveMuted, 0.12);
    if (!nextMuted) {
      unlockInstanceAmbient();
      bgmPlayerRef.current?.unlock();
    }
  }, []);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);
  const backdropDownRef = useRef(false);

  // Canvas, header & animation refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const headerRef = useRef<HTMLElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveManorState>(createRoomLiveState(MANOR_ROOMS.hall));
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
  const caskRevealTimerRef = useRef<number | null>(null);
  const pendingCaskActionRef = useRef<'finale' | 'hotspot' | null>(null);
  const queuedPostCaskActionRef = useRef<'finale' | 'hotspot' | null>(null);
  const onSaveSlotChangedRef = useRef<() => void>(() => {});
  const windowBlurredRef = useRef(false);
  const documentHiddenRef = useRef(typeof document !== 'undefined' ? document.hidden : false);
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef(showWayfinder);
  showWayfinderRef.current = showWayfinder;
  const hintPulseUntilRef = useRef<number>(0);
  const rhymeCipherSolvedRef = useRef(rhymeCipherSolved);
  rhymeCipherSolvedRef.current = rhymeCipherSolved;
  const bookshelfPulledRef = useRef(bookshelfPulled);
  bookshelfPulledRef.current = bookshelfPulled;
  const caskPulledRef = useRef(caskPulled);
  caskPulledRef.current = caskPulled;
  const pendingCellarHatchRevealRef = useRef(false);
  const cellarHatchOpenRef = useRef(0);
  const cellarHatchRevealedRef = useRef(false);

  // Live synced refs for 60fps loop
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const activeBeatsRef = useRef<ManorStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const completedMinigamesRef = useRef<string[]>(completedMinigames);
  completedMinigamesRef.current = completedMinigames;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    showWineTrapPrompt;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentRoom = MANOR_ROOMS[roomId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞侦探' : '东东侦探');

  const studyDone = sessionClues.includes('clue_study_draft');
  const radioDone =
    completedMinigames.includes('manor_radio_tuner') ||
    sessionClues.includes('clue_snipped_wire');
  const clockDone =
    completedMinigames.includes('manor_clock_deduction') ||
    sessionClues.includes('clue_frozen_clock');
  const cellarUnlocked = clockDone;
  const caskOpened = sessionClues.includes('clue_hollow_cask');

  const currentActNum = useMemo(
    () => computeCurrentAct(sessionClues, completedMinigames),
    [sessionClues, completedMinigames]
  );
  const currentActMeta = MANOR_ACTS[currentActNum];

  const cellarUnlockedRef = useRef(cellarUnlocked);
  cellarUnlockedRef.current = cellarUnlocked;
  const studyDoneRef = useRef(studyDone);
  studyDoneRef.current = studyDone;
  const radioDoneRef = useRef(radioDone);
  radioDoneRef.current = radioDone;
  const clockDoneRef = useRef(clockDone);
  clockDoneRef.current = clockDone;

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentRoom.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentRoom, nearbyHotspotId]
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
    if (caskRevealTimerRef.current !== null) {
      window.clearTimeout(caskRevealTimerRef.current);
      caskRevealTimerRef.current = null;
    }
    pendingCaskActionRef.current = null;
    queuedPostCaskActionRef.current = null;
  }, []);

  const hasCachedExternalDialog = useCallback(() => {
    const root = rootRef.current;
    return getCachedVisibleDialogs(true).some((dlg) => {
      if (root && (root.contains(dlg) || dlg.contains(root))) return false;
      if (
        dlg.getAttribute('aria-modal') === 'false' ||
        dlg.hasAttribute('data-no-scrim') ||
        dlg.hasAttribute('data-cameo-dialog') ||
        Boolean(dlg.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
      ) {
        return false;
      }
      return true;
    });
  }, []);

  const hasFreshExternalDialog = useCallback(() => {
    const root = rootRef.current;
    return getFreshVisibleDialogs(true).some((dlg) => {
      if (root && (root.contains(dlg) || dlg.contains(root))) return false;
      if (
        dlg.getAttribute('aria-modal') === 'false' ||
        dlg.hasAttribute('data-no-scrim') ||
        dlg.hasAttribute('data-cameo-dialog') ||
        Boolean(dlg.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
      ) {
        return false;
      }
      return true;
    });
  }, []);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [showNotebook, mobileMenuOpen, exitConfirmOpen, showWineTrapPrompt]);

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
    (cue?: ManorSfxCue) => {
      if (mutedRef.current || !cue) return;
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
    []
  );

  const openNotebook = useCallback(() => {
    if (!mutedRef.current) horrorAudio.playPaperRustle();
    setShowNotebook(true);
  }, []);

  const openPoisonWinePrompt = useCallback(() => {
    const s = liveRef.current;
    cancelCinematicShot(s.cinematicCam);
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
    s.pendingMechanism = null;
    s.playerWalking = false;
    s.playerFacing = 'right';
    if (!mutedRef.current) {
      horrorAudio.playGlassChime();
      horrorAudio.playTabooWarning();
    }
    setShowWineTrapPrompt(true);
  }, []);

  const handleDrinkPoisonWine = useCallback(() => {
    if (caskRevealTimerRef.current !== null) {
      window.clearTimeout(caskRevealTimerRef.current);
      caskRevealTimerRef.current = null;
    }
    pendingCaskActionRef.current = null;
    queuedPostCaskActionRef.current = null;
    cancelCinematicShot(liveRef.current.cinematicCam);
    resetHorrorChase(liveRef.current.chase, false);
    setShowWineTrapPrompt(false);
    pushBacklogEntry({
      speaker: playerDisplayName,
      text: '抉择：未验毒便直接举杯尝了一口黑莓酒（触发禁忌死局）。',
      chapter: MANOR_ROOMS[liveRef.current.roomId].name,
      tag: 'choice',
    });
    if (!mutedRef.current) horrorAudio.playGlassChime();
    setActiveDeathId('manor_poison_wine');
  }, [playerDisplayName, pushBacklogEntry]);

  const handleDeclinePoisonWine = useCallback(() => {
    setShowWineTrapPrompt(false);
    pushBacklogEntry({
      speaker: playerDisplayName,
      text: '抉择：冷静收手，拒绝饮用未验毒的黑莓酒杯。',
      chapter: MANOR_ROOMS[liveRef.current.roomId].name,
      tag: 'choice',
    });
    pushToast('冷静收手！切勿饮用未验毒的黑莓酒，先查验桌中打翻酒杯的残渣。', 'info', 3400);
  }, [playerDisplayName, pushBacklogEntry, pushToast]);

  const triggerChimneyBladeTrap = useCallback(() => {
    const s = liveRef.current;
    if (caskRevealTimerRef.current !== null) {
      window.clearTimeout(caskRevealTimerRef.current);
      caskRevealTimerRef.current = null;
    }
    pendingCaskActionRef.current = null;
    queuedPostCaskActionRef.current = null;
    cancelCinematicShot(s.cinematicCam);
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
    s.pendingMechanism = null;
    s.playerWalking = false;
    if (!mutedRef.current) {
      horrorAudio.playTabooWarning();
    }
    pushBacklogEntry({
      speaker: '禁忌记录',
      text: '触犯禁忌死局：未先扳动书房铜狮烛台机关，便探手查验冷风烟道暗刃。',
      chapter: '雪松书房',
      tag: 'system',
    });
    setActiveDeathId('manor_chimney_blade');
  }, [pushBacklogEntry]);

  // ---- Audio Player Lifecycle (Local BGM with offline fallback) ----
  useEffect(() => {
    const initialBgm = worldBgmEngine.getStatus();
    const initialEffectiveMuted = Boolean(initialBgm.muted || initialBgm.externalMuted);
    const player = new StudioAudioPlayer({
      volume: initialBgm.volume,
      volumeCeiling: 0.26,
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
          stopActiveHorrorChaseVoices();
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
      resetHorrorChase(liveRef.current.chase, false);
      disposeHorrorChaseAudio();
      bgmPlayerRef.current?.dispose(0.15);
      bgmPlayerRef.current = null;
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
    };
  }, [clearTimers]);

  useEffect(
    () => () => {
      disposeSnowstormManorRendererCaches();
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
      startInstanceAmbient('snowstorm', scaledAmbientVol);
      const manorTrack = STUDIO_WORLD_TRACKS.dorm;
      player.play(
        {
          id: 'snowstorm-manor-horror',
          primaryUrl: manorTrack.localPath,
          fallbackUrl: STUDIO_WORLD_TRACKS.train.localPath,
        },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const handleExitManor = useCallback(() => {
    clearTimers();
    horrorAudio.stopAll();
    resetHorrorChase(liveRef.current.chase, false);
    disposeHorrorChaseAudio();
    bgmPlayerRef.current?.stop(0.18);
    stopInstanceAmbient(0.25);
    if (!mutedRef.current) soundEngine.playDoorOpen();
    onExit();
  }, [clearTimers, onExit]);

  // ---- Apply Beat Choreography & Compute Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: ManorStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.roomId === 'hall' ? 'hearth_warm' : 'none');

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
            target.targetX = Math.max(66, Math.min(574, act.moveToX));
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

      const curFloorY = getManorFloorY(s.roomId);
      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: curFloorY - 90 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - MANOR_FLOOR_Y) - 86 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  const launchCutscene = useCallback(
    (
      beats: ManorStoryBeat[],
      origin: CutsceneOrigin,
      hotspot: ManorHotspotDef | null = null
    ) => {
      if (caskRevealTimerRef.current !== null) {
        window.clearTimeout(caskRevealTimerRef.current);
        caskRevealTimerRef.current = null;
        if (pendingCaskActionRef.current !== null) {
          const pending = pendingCaskActionRef.current;
          pendingCaskActionRef.current = null;
          if (
            !(pending === 'finale' && origin === 'finale') &&
            !(pending === 'hotspot' && hotspot?.id === 'hs_hollow_cask')
          ) {
            queuedPostCaskActionRef.current = pending;
          }
        }
      }
      setActiveHotspot(hotspot);
      setCutsceneOrigin(origin);
      setActiveBeats(beats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(beats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(beats[0] ?? null);
    },
    [applyBeatChoreography]
  );

  // ---- Cinematic Physical Mechanism Triggers ----
  const triggerBookshelfMechanism = useCallback(() => {
    const s = liveRef.current;
    if (s.roomId !== 'study') return;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
    s.pendingMechanism = null;
    s.playerWalking = false;
    s.playerFacing = 'right';
    if (s.bookshelfPulled || bookshelfPulledRef.current || s.bookshelfSlide >= 0.92) {
      s.bookshelfPulled = true;
      bookshelfPulledRef.current = true;
      if (s.bookshelfSlide >= 0.92) s.bookshelfSlide = 1;
      pushToast('铜狮烛台机关已扳动，红木书架后的永冬烟道暗格保持敞开。','info', 2600);
      return;
    }
    s.playerHopTimer = 0.24;
    s.playerHopDuration = 0.24;
    s.bookshelfPulled = true;
    bookshelfPulledRef.current = true;
    setBookshelfPulled(true);

    if (!mutedRef.current) {
      horrorAudio.playLeverPull();
      horrorAudio.playHeavyStoneSlide(2.0);
    }
    koiRef.current?.burst(492 / MANOR_W, 196 / MANOR_H, '#38bdf8', { count: 24, speed: 120 });
    triggerCinematicShot(s.cinematicCam, {
      focusX: 492,
      focusY: 196,
      zoom: 1.68,
      durationSec: 2.8,
      shakeAmp: 3.4,
      caption: '「咔哒——轰隆隆！整面红木书架缓缓滑开，露出烟道暗格与刺骨冷风密道！」',
      accentHex: '#38bdf8',
      shotKey: 'manor_bookshelf',
    });
    pushToast('铜狮烛台机关已扳动！红木书架后露出烟道滑轮与 1896 密格！','unlock', 3800);
    pushBacklogEntry({
      speaker: '机关记录',
      text: '铜狮烛台机关已扳动，红木书架滑开，露出烟道滑轮与 1896 密格。',
      chapter: '雪松书房',
      tag: 'system',
    });
  }, [pushBacklogEntry, pushToast]);

  const triggerCellarHatchReveal = useCallback(() => {
    const s = liveRef.current;
    pendingCellarHatchRevealRef.current = false;
    if (
      cellarHatchRevealedRef.current ||
      s.cellarHatchOpen >= 0.92 ||
      cellarHatchOpenRef.current >= 0.92
    ) {
      cellarHatchRevealedRef.current = true;
      if (s.cellarHatchOpen >= 0.92 || cellarHatchOpenRef.current >= 0.92) {
        s.cellarHatchOpen = 1;
        cellarHatchOpenRef.current = 1;
      }
      return;
    }
    cellarHatchRevealedRef.current = true;
    s.cellarHatchOpen = 0;
    cellarHatchOpenRef.current = 0;
    if (!mutedRef.current) {
      horrorAudio.playLockUnlock();
      horrorAudio.playHeavyStoneSlide(2.2);
    }
    koiRef.current?.burst(525 / MANOR_W, 256 / MANOR_H, '#34d399', { count: 28, speed: 130 });
    triggerCinematicShot(s.cinematicCam, {
      focusX: 525,
      focusY: 256,
      zoom: 1.72,
      durationSec: 2.9,
      shakeAmp: 3.8,
      caption: '「轰隆隆……壁炉厅地窖铁锁自行弹开，沉重暗门缓缓滑开！」',
      accentHex: '#34d399',
      shotKey: 'manor_cellar_hatch',
    });
  }, []);

  // ---- Room Transition ----
  const enterRoom = useCallback(
    (
      nextRoomId: ManorRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      if (nextRoomId === liveRef.current.roomId) return;
      const target = MANOR_ROOMS[nextRoomId];
      if (target.lockedUntilUpperClues && !cellarUnlockedRef.current) {
        pushToast(
          '先完成第 3 幕「104.2MHz短波电台」与第 4 幕「23:17落地钟拼证」，即可开启酒窖石闸！',
          'info',
          3400
        );
        return;
      }

      cancelCinematicShot(liveRef.current.cinematicCam);
      const escapedChase = resetHorrorChase(
        liveRef.current.chase,
        !opts.silent && !mutedRef.current
      );

      if (caskRevealTimerRef.current !== null) {
        window.clearTimeout(caskRevealTimerRef.current);
        caskRevealTimerRef.current = null;
      }
      pendingCaskActionRef.current = null;
      queuedPostCaskActionRef.current = null;

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 548;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 92;
        facing = 'right';
      }

      const caskOpen =
        caskPulledRef.current || sessionCluesRef.current.includes('clue_hollow_cask');
      const initialHatch =
        nextRoomId === 'hall' && pendingCellarHatchRevealRef.current
          ? 0
          : cellarUnlockedRef.current
            ? Math.max(cellarHatchOpenRef.current, pendingCellarHatchRevealRef.current ? 0 : 1)
            : 0;
      const preservedHorror = liveRef.current.horrorIntensity;

      liveRef.current = createRoomLiveState(target, spawnX, facing, caskOpen, {
        bookshelfPulled: bookshelfPulledRef.current,
        cellarHatchOpen: initialHatch,
        caskPulled: caskOpen,
        horrorIntensity: preservedHorror,
      });
      setRoomId(nextRoomId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setMobileMenuOpen(false);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (nextRoomId === 'hall' && pendingCellarHatchRevealRef.current) {
        triggerCellarHatchReveal();
      } else if (escapedChase) {
        pushToast(
          '砰！你猛地甩上橡木房门，门外血眼诡异的嘶吼戛然而止——追逐已摆脱，壁炉诡异已重置！',
          'unlock',
          3800
        );
      } else if (!opts.silent) {
        if (!mutedRef.current) horrorAudio.playWoodDoorCreak();
        pushToast(`进入 ${target.fullTitle}`,'info', 2200);
      }
    },
    [applyBeatChoreography, pushToast, triggerCellarHatchReveal]
  );

  // ---- Start Story Exploration Run ----
  const startInvestigation = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      clearAllWalkInputs();
      const loaded = loadSnowstormManorSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      const initialMinigames = resetSession ? [] : [...loaded.completedMinigames];

      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;
      setCompletedMinigames(initialMinigames);
      completedMinigamesRef.current = initialMinigames;
      setActiveMinigame(null);

      const isCellarOpen =
        initialMinigames.includes('manor_clock_deduction') ||
        initialClues.includes('clue_frozen_clock');
      const isBookshelfOpen =
        !resetSession &&
        (initialClues.includes('clue_study_draft') ||
          initialMinigames.includes('manor_radio_tuner') ||
          initialMinigames.includes('manor_clock_deduction'));
      const isCaskOpen = initialClues.includes('clue_hollow_cask');
      const isRhymeSolved = initialMinigames.includes('manor_rhyme_cipher');
      rhymeCipherSolvedRef.current = isRhymeSolved;
      setRhymeCipherSolved(isRhymeSolved);
      hintPulseUntilRef.current = 0;
      cellarUnlockedRef.current = isCellarOpen;
      pendingCellarHatchRevealRef.current = false;
      cellarHatchOpenRef.current = isCellarOpen ? 1 : 0;
      cellarHatchRevealedRef.current = isCellarOpen;
      bookshelfPulledRef.current = isBookshelfOpen;
      setBookshelfPulled(isBookshelfOpen);
      caskPulledRef.current = isCaskOpen;
      setCaskPulled(isCaskOpen);
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
      const initialHorror = computeHorrorIntensity(initialClues, initialMinigames);

      liveRef.current = createRoomLiveState(
        MANOR_ROOMS.hall,
        MANOR_ROOMS.hall.defaultSpawnX,
        'right',
        isCaskOpen,
        {
          bookshelfPulled: isBookshelfOpen,
          cellarHatchOpen: isCellarOpen ? 1 : 0,
          caskPulled: isCaskOpen,
          horrorIntensity: initialHorror,
        }
      );
      setRoomId('hall');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setShowBacklog(false);
      setExitConfirmOpen(false);
      if (resetSession) {
        clearBacklogEntries();
        setClueFilter('all');
      }
      setMobileMenuOpen(false);
      setShowWineTrapPrompt(false);
      setActiveDeathId(null);
      modalOpenRef.current = false;
      setPhase('playing');

      if (resetSession || (initialClues.length === 0 && initialMinigames.length === 0)) {
        launchCutscene(MANOR_INTRO_BEATS, 'intro', null);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumeAct = computeCurrentAct(initialClues, initialMinigames);
        pushToast(`继续调查：${MANOR_ACTS[resumeAct].badge}`,'info', 3000);
      }
    },
    [applyBeatChoreography, clearAllWalkInputs, clearBacklogEntries, clearTimers, launchCutscene, pushToast]
  );

  // ---- Launch Act 5 Ultimate Counter-Trap Finale ----
  const startDawnFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    stopActiveHorrorChaseVoices();
    resetHorrorChase(liveRef.current.chase, false);
    setExitConfirmOpen(false);
    const s = liveRef.current;
    cancelCinematicShot(s.cinematicCam);
    caskPulledRef.current = true;
    setCaskPulled(true);
    if (s.roomId !== 'cellar') {
      const preservedHorror = s.horrorIntensity;
      liveRef.current = createRoomLiveState(MANOR_ROOMS.cellar, 296, 'right', true, {
        bookshelfPulled: bookshelfPulledRef.current,
        cellarHatchOpen: 1,
        caskPulled: true,
        horrorIntensity: preservedHorror,
      });
      setRoomId('cellar');
    } else {
      s.hollowCaskOpened = true;
      s.caskPulled = true;
      s.caskSlide = 1;
    }
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitRoom = null;
    liveRef.current.pendingMechanism = null;

    launchCutscene(DAWN_DEDUCTION_BEATS, 'finale', null);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 28, speed: 135 });
  }, [launchCutscene]);

  const finalizeVictoryEnding = useCallback(() => {
    if (finaleTimerRef.current !== null) return;
    const prevSave = loadSnowstormManorSave();
    const { save: updated, isFirstClear, persisted } = recordSnowstormManorClear();
    if (persisted) {
      setSessionClues(updated.discoveredClues);
      sessionCluesRef.current = updated.discoveredClues;
      setCompletedMinigames(updated.completedMinigames);
      completedMinigamesRef.current = updated.completedMinigames;
    }

    if (!persisted) {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次结案进度与奖励暂未入账，请清理空间后重试。',
        'info',
        4800
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(MANOR_LOBBY_META.firstClearReward, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(updated);
        setEarnedFirstClearCoins(credit.appliedDelta);
      } else {
        const rolledBack = saveSnowstormManorSave({
          ...updated,
          rewardClaimed: prevSave.rewardClaimed,
        });
        setSave(rolledBack);
        setEarnedFirstClearCoins(0);
        pushToast(
          '钱包存档写入失败，首次结案奖励暂未入账（可清理存储空间后再次结案领取）！',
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
    koiRef.current?.victoryShower(0.5, 0.45, 44);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
      modalOpenRef.current = false;
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setShowWineTrapPrompt(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      liveRef.current.dawnAnimating = false;
      setPhase('ending');
    }, 950);
  }, [onCleared, pushToast]);

  const handleOpenRhymeCipher = useCallback(() => {
    if (
      phaseRef.current !== 'playing' ||
      stageModeRef.current !== 'explore' ||
      modalOpenRef.current ||
      finaleTimerRef.current !== null ||
      liveRef.current.dawnAnimating
    ) {
      return;
    }
    const s = liveRef.current;
    if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
      pushToast('血眼诡异正在追击！先逃向左右房门离开当前场景！', 'info', 2200);
      return;
    }
    cancelCinematicShot(s.cinematicCam);
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
    s.pendingMechanism = null;
    s.playerWalking = false;
    if (!mutedRef.current) horrorAudio.playButtonPress();
    setActiveMinigame('manor_rhyme_cipher');
  }, [pushToast]);

  // ---- Handle Tactile Mini-Game Completion ----
  const handleMinigameComplete = useCallback(
    (gameId: MysteryMinigameId) => {
      setActiveMinigame(null);

      const persistedBefore = loadSnowstormManorSave();
      const wasAlreadyPersisted = persistedBefore.completedMinigames.includes(gameId);
      const prevCompletedGames = completedMinigamesRef.current;

      if (gameId === 'manor_rhyme_cipher') {
        const firstSolve = !wasAlreadyPersisted && !rhymeCipherSolvedRef.current;
        const { save: persistedSave, persisted } = tryRecordSnowstormManorMinigame(gameId);
        if (!persisted) {
          if (!mutedRef.current) soundEngine.playHurt();
          pushToast(
            '浏览器存储空间不足，童谣密匣进度写入失败，奖励暂未入账，请清理存储空间后重试！',
            'info',
            4600
          );
          return;
        }
        let awardedCoins = 0;
        if (firstSolve) {
          const credit = tryAddTownHoneyCoins(30, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            const rolledBack = saveSnowstormManorSave(persistedBefore);
            setSave(rolledBack);
            setCompletedMinigames(prevCompletedGames);
            completedMinigamesRef.current = prevCompletedGames;
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '钱包存档写入失败，童谣密匣奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            return;
          }
          awardedCoins = credit.appliedDelta;
        }
        const nextGames = prevCompletedGames.includes(gameId)
          ? prevCompletedGames
          : [...prevCompletedGames, gameId];
        setCompletedMinigames(nextGames);
        completedMinigamesRef.current = nextGames;
        setSave(persistedSave);
        rhymeCipherSolvedRef.current = true;
        setRhymeCipherSolved(true);
        if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
        }
        koiRef.current?.burst(0.5, 0.45, '#fbbf24', { count: 28, speed: 130 });
        pushToast(
          firstSolve
            ?`童谣密匣解锁！+${awardedCoins} 蜜罐币 泛黄手记：「暴雪封桥夜未央，六兽听钟各怀霜；杯残余温莫轻信，风自孤炉暗处藏。」`
            :'童谣密匣已重温！泛黄手记：「雪夜童谣似在警示庄园各处的反常迹象——留心宴席余温、停摆钟声与冷风来处。」',
          'unlock',
          5600
        );
        pushBacklogEntry({
          speaker: '支线密匣',
          text: '童谣铜牌暗锁解开，获泛黄手记：「暴雪封桥夜未央，六兽听钟各怀霜；杯残余温莫轻信，风自孤炉暗处藏。」',
          chapter: MANOR_ROOMS[liveRef.current.roomId].name,
          tag: 'clue',
        });
        return;
      }

      // Persist minigame completion
      const nextGames = prevCompletedGames.includes(gameId)
        ? prevCompletedGames
        : [...prevCompletedGames, gameId];
      setCompletedMinigames(nextGames);
      completedMinigamesRef.current = nextGames;
      setSave(recordSnowstormManorMinigame(gameId));

      if (gameId === 'manor_radio_tuner') {
        if (!sessionCluesRef.current.includes('clue_snipped_wire')) {
          const nextClues = [...sessionCluesRef.current, 'clue_snipped_wire'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordSnowstormManorClue('clue_snipped_wire'));
          const wireMeta = MANOR_CLUES.find((c) => c.id === 'clue_snipped_wire');
          if (wireMeta) {
            pushBacklogEntry({
              speaker: '案卷物证',
              text: `104.2 MHz 短波密电破译成功，收录物证 #${wireMeta.index}「${wireMeta.title}」：${wireMeta.summary}`,
              chapter: wireMeta.roomLabel,
              tag: 'clue',
            });
          }
        }
        koiRef.current?.burst(0.45, 0.42, '#38bdf8', { count: 26, speed: 125 });
        pushToast('104.2 MHz 短波密电破译成功！高能反转触发！','unlock', 3800);
        launchCutscene(RADIO_TWIST_BEATS, 'radio_twist', null);
        return;
      }

      if (gameId === 'manor_clock_deduction') {
        if (!sessionCluesRef.current.includes('clue_frozen_clock')) {
          const nextClues = [...sessionCluesRef.current, 'clue_frozen_clock'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordSnowstormManorClue('clue_frozen_clock'));
          const clockMeta = MANOR_CLUES.find((c) => c.id === 'clue_frozen_clock');
          if (clockMeta) {
            pushBacklogEntry({
              speaker: '案卷物证',
              text: `23:17 时间诡计已撕穿，收录物证 #${clockMeta.index}「${clockMeta.title}」：${clockMeta.summary}`,
              chapter: clockMeta.roomLabel,
              tag: 'clue',
            });
          }
        }
        const alreadyOpenedHatch =
          cellarHatchRevealedRef.current || cellarHatchOpenRef.current >= 0.92;
        cellarUnlockedRef.current = true;
        if (!alreadyOpenedHatch) {
          pendingCellarHatchRevealRef.current = true;
          cellarHatchOpenRef.current = 0;
        }
        koiRef.current?.burst(0.42, 0.42, '#fbbf24', { count: 30, speed: 135 });
        pushToast('23:17 时间诡计已撕穿！《雪山六兽童谣》应验，地下酒窖石闸轰然开启！','unlock', 4200);
        launchCutscene(CLOCK_CONFRONTATION_BEATS, 'clock_confrontation', null);
      }
    },
    [launchCutscene, pushBacklogEntry, pushToast]
  );

  // ---- Progressive Puzzle Hint Button Handler (5s Strong Wayfinder Pulse + Contextual Toast) ----
  const handleRequestPuzzleHint = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (!mutedRef.current) horrorAudio.playButtonPress();
    hintPulseUntilRef.current = performance.now() + 5000;

    if (stageModeRef.current === 'cutscene') {
      pushToast('提示：当前正处于剧场演出中，点击画面或按 Space 继续剧情！','info', 3400);
      return;
    }

    if (sessionCluesRef.current.includes('clue_hollow_cask')) {
      pushToast('提示：1896 橡木桶已开启！点击右下角「终局反杀揭秘」按钮揭晓真相！','clue', 5000);
      return;
    }

    const actNum = computeCurrentAct(sessionCluesRef.current, completedMinigamesRef.current);
    const curRoomId = liveRef.current.roomId;
    const targetRoom = resolveManorObjectiveRoom(
      sessionCluesRef.current,
      completedMinigamesRef.current,
      cellarUnlockedRef.current
    );
    const missingHearth = !sessionCluesRef.current.includes('clue_hearth_flue');
    const missingTeacup = !sessionCluesRef.current.includes('clue_warm_teacup');
    if (actNum === 4 && (missingHearth || missingTeacup) && targetRoom) {
      const propHint =
        targetRoom === 'hall'
          ? '一楼「壁炉暖厅」的【壁炉烟道刮痕】'
          : '一楼「烛光宴会厅」的【黑莓酒渍与铜屑】';
      if (curRoomId !== targetRoom) {
        const side = resolveManorDoorSide(curRoomId, targetRoom);
        const dirHint =
          side === 'left' ? '走左侧房门 ←' : side === 'right' ? '走右侧房门 →' : '沿走廊前往';
        pushToast(
          `提示（第 4/5 幕前置）：请先返回查验${propHint}（${dirHint}或点右下角快捷前往），再解锁 23:17 落地钟拼证！`,
          'clue',
          5200
        );
      } else {
        pushToast(
          `提示（第 4/5 幕前置）：已在当前房间！请点击查验${propHint}，补齐一楼关键证物！`,
          'clue',
          5200
        );
      }
      return;
    }

    if (targetRoom && targetRoom !== curRoomId) {
      if (targetRoom === 'cellar' && curRoomId === 'hall' && cellarUnlockedRef.current) {
        pushToast(
          '提示（第 5/5 幕）：地窖暗门已在「壁炉暖厅」右侧开启！点击闪烁的「地下酒窖暗门」或右下角快捷按钮进入酒窖！',
          'clue',
          5200
        );
        return;
      }
      const side = resolveManorDoorSide(curRoomId, targetRoom);
      const dirHint =
        side === 'left' ? '走左侧房门 ←' : side === 'right' ? '走右侧房门 →' : '沿走廊前往';
      pushToast(
        `提示（第 ${actNum}/5 幕）：下一关键线索在「${MANOR_ROOMS[targetRoom].fullTitle}」——请${dirHint}，或点击右下角「前往」快捷直达！`,
        'clue',
        5200
      );
      return;
    }

    switch (actNum) {
      case 1:
        pushToast(
          '提示（第 1/5 幕）：已在「壁炉暖厅」！点击中央「壁炉烟道刮痕」（或左往宴会厅查验黑莓酒渍）推进剧情！',
          'clue',
          5200
        );
        break;
      case 2:
        pushToast(
          bookshelfPulledRef.current
            ?'提示（第 2/5 幕）：烟道暗刃已解除！点击中央「内碎怀表与冷风壁炉」收录关键物证！'
            :'提示（第 2/5 幕）：点击桌前「内碎怀表与冷风壁炉」推进主线；右侧「铜狮烛台」可先解除烟道陷阱！',
          'clue',
          5200
        );
        break;
      case 3:
        pushToast(
          '提示（第 3/5 幕）：已在「电报观星阁楼」！点击中央「修复短波电台」接通铜线并调频至 104.2 MHz！',
          'clue',
          5200
        );
        break;
      case 4:
        pushToast(
          '提示（第 4/5 幕）：已在「二楼钟塔回廊」！点击右侧「23:17 落地钟机关」拔出金簪并拼证指认真凶！',
          'clue',
          5200
        );
        break;
      case 5:
      default:
        pushToast(
          '提示（第 5/5 幕）：已在「地下橡木酒窖」！点击中央「推开 1896 橡木桶」（或先拉桶侧铜栓）触发终局反杀！',
          'clue',
          5200
        );
        break;
    }
  }, [pushToast]);

  // ---- Trigger Hotspot (Clue Inspection, Suspect Interrogation, or Mini-game!) ----
  const startHotspotCutscene = useCallback(
    (hs: ManorHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
        pushToast('血眼诡异正在追击！先逃向左右房门离开当前场景！', 'info', 2200);
        return;
      }
      const fitted = getManorHotspotRect(
        hs.id,
        hs.kind,
        { x: hs.x - hs.w / 2, y: hs.y - hs.h / 2, w: hs.w, h: hs.h },
        s.actors.filter((a) => a.visible),
        s.caskSlide,
        s.roomId
      );
      const hsCenterX = fitted.x + fitted.w / 2;
      const hsCenterY = fitted.y + fitted.h / 2;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.pendingMechanism = null;
      clearAllWalkInputs();
      s.playerWalking = false;
      s.playerFacing = hsCenterX >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      koiRef.current?.burst(
        hsCenterX / MANOR_W,
        Math.max(0.2, hsCenterY / MANOR_H),
        hs.kind === 'suspect' ? '#38bdf8' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      // Material-accurate 16+ foley SFX per physical object inspected
      if (!mutedRef.current) {
        if (hs.id === 'hs_warm_teacup') {
          horrorAudio.playGlassChime();
        } else if (hs.id === 'hs_study_draft') {
          horrorAudio.playGlassChime();
          horrorAudio.playPaperRustle();
        } else if (hs.id === 'hs_frozen_clock') {
          horrorAudio.playClockToll();
        } else if (hs.id === 'hs_snipped_wire') {
          horrorAudio.playStaticBurst();
        } else if (hs.id === 'hs_hearth_flue' || hs.id === 'hs_hollow_cask') {
          horrorAudio.playPaperRustle();
        }
      }

      // Act 3 Attic Radio Hotspot -> Mini-game #1 (`manor_radio_tuner`)
      if (hs.minigameId === 'manor_radio_tuner') {
        if (!radioDoneRef.current) {
          launchCutscene(RADIO_LEADIN_BEATS, 'radio_leadin', hs);
        } else {
          launchCutscene(RADIO_TWIST_BEATS, 'radio_twist', hs);
        }
        return;
      }

      // Act 4 Corridor 23:17 Grandfather Clock -> Mini-game #2 (`manor_clock_deduction`)
      if (hs.minigameId === 'manor_clock_deduction') {
        if (clockDoneRef.current) {
          launchCutscene(CLOCK_CONFRONTATION_BEATS, 'clock_confrontation', hs);
          return;
        }
        const hasHearthFlue = sessionCluesRef.current.includes('clue_hearth_flue');
        const hasWarmTeacup = sessionCluesRef.current.includes('clue_warm_teacup');
        if (!hasHearthFlue || !hasWarmTeacup || !studyDoneRef.current || !radioDoneRef.current) {
          if (!hasHearthFlue || !hasWarmTeacup) {
            const missingAct1: string[] = [];
            if (!hasHearthFlue) missingAct1.push('一楼壁炉暖厅的【壁炉烟道刮痕】');
            if (!hasWarmTeacup) missingAct1.push('一楼烛光宴会厅的【黑莓酒渍与铜屑】');
            pushToast(
              `一楼线索尚未勘查完整！请先返回查验${missingAct1.join('与')}，再解锁 23:17 落地钟真相拼证！`,
              'info',
              4600
            );
          }
          launchCutscene(CLOCK_PRELIM_BEATS, 'clock_prelim', hs);
          return;
        }
        launchCutscene(CLOCK_LEADIN_BEATS, 'clock_leadin', hs);
        return;
      }

      launchCutscene(hs.beats, 'hotspot', hs);
    },
    [clearAllWalkInputs, launchCutscene, pushToast]
  );

  const triggerCaskMechanism = useCallback(
    (afterAction: 'finale' | 'hotspot' | 'none' = 'none') => {
      const s = liveRef.current;
      if (s.roomId !== 'cellar') return;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.pendingMechanism = null;
      clearAllWalkInputs();
      s.playerWalking = false;
      s.playerFacing = 'right';
      if (s.caskPulled || caskPulledRef.current || s.caskSlide >= 0.92) {
        s.caskPulled = true;
        s.hollowCaskOpened = true;
        caskPulledRef.current = true;
        if (s.caskSlide >= 0.92) s.caskSlide = 1;
        if (afterAction === 'finale') {
          startDawnFinale();
        } else {
          pushToast('1896 橡木桶密室已滑开，伯爵真影正守候在桶室前！','info', 2600);
        }
        return;
      }
      s.playerHopTimer = 0.24;
      s.playerHopDuration = 0.24;
      s.caskPulled = true;
      s.hollowCaskOpened = true;
      caskPulledRef.current = true;
      setCaskPulled(true);

      if (!mutedRef.current) {
        horrorAudio.playLeverPull();
        horrorAudio.playHeavyStoneSlide(2.0);
      }
      koiRef.current?.burst(386 / MANOR_W, 214 / MANOR_H, '#fbbf24', { count: 26, speed: 125 });
      triggerCinematicShot(s.cinematicCam, {
        focusX: 486,
        focusY: 214,
        zoom: 1.68,
        durationSec: 2.7,
        shakeAmp: 3.2,
        caption: '「嘎吱——轰隆！1896 橡木酒桶横移滑开，雪松老爷的幽影赫然现身！」',
        accentHex: '#fbbf24',
        shotKey: 'manor_cask',
      });

      if (caskRevealTimerRef.current !== null) {
        window.clearTimeout(caskRevealTimerRef.current);
        caskRevealTimerRef.current = null;
      }
      pendingCaskActionRef.current = afterAction === 'none' ? null : afterAction;

      if (afterAction === 'finale') {
        caskRevealTimerRef.current = window.setTimeout(() => {
          caskRevealTimerRef.current = null;
          pendingCaskActionRef.current = null;
          if (phaseRef.current !== 'playing') {
            return;
          }
          if (stageModeRef.current === 'cutscene' || modalOpenRef.current || hasFreshExternalDialog()) {
            queuedPostCaskActionRef.current = 'finale';
            return;
          }
          startDawnFinale();
        }, 2580);
      } else if (afterAction === 'hotspot') {
        caskRevealTimerRef.current = window.setTimeout(() => {
          caskRevealTimerRef.current = null;
          pendingCaskActionRef.current = null;
          if (phaseRef.current !== 'playing') {
            return;
          }
          if (stageModeRef.current === 'cutscene' || modalOpenRef.current || hasFreshExternalDialog()) {
            queuedPostCaskActionRef.current = 'hotspot';
            return;
          }
          if (
            liveRef.current.roomId === 'cellar' &&
            stageModeRef.current === 'explore' &&
            !sessionCluesRef.current.includes('clue_hollow_cask')
          ) {
            const caskHs = MANOR_ROOMS.cellar.hotspots.find((h) => h.id === 'hs_hollow_cask');
            if (caskHs) {
              startHotspotCutscene(caskHs);
            }
          }
        }, 2720);
      }
    },
    [clearAllWalkInputs, hasFreshExternalDialog, pushToast, startDawnFinale, startHotspotCutscene]
  );

  // Flush any post-cask reveal action that fired while a modal or external dialog was temporarily open
  const flushQueuedPostCaskAction = useCallback((freshCheck = false) => {
    if (
      phaseRef.current !== 'playing' ||
      stageModeRef.current !== 'explore' ||
      modalOpenRef.current ||
      (freshCheck ? hasFreshExternalDialog() : hasCachedExternalDialog()) ||
      !queuedPostCaskActionRef.current
    ) {
      return;
    }
    const queued = queuedPostCaskActionRef.current;
    queuedPostCaskActionRef.current = null;
    if (queued === 'finale') {
      startDawnFinale();
    } else if (
      queued === 'hotspot' &&
      liveRef.current.roomId === 'cellar' &&
      !sessionCluesRef.current.includes('clue_hollow_cask')
    ) {
      const caskHs = MANOR_ROOMS.cellar.hotspots.find((h) => h.id === 'hs_hollow_cask');
      if (caskHs) {
        startHotspotCutscene(caskHs);
      }
    }
  }, [hasCachedExternalDialog, hasFreshExternalDialog, startDawnFinale, startHotspotCutscene]);

  useEffect(() => {
    flushQueuedPostCaskAction(true);
  }, [
    phase,
    stageMode,
    showNotebook,
    showBacklog,
    exitConfirmOpen,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    showWineTrapPrompt,
    flushQueuedPostCaskAction,
  ]);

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

    if (!mutedRef.current) soundEngine.playClick();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(getInitialTypedChars(activeBeats[nextIdx]?.text.length ?? 0));
      applyBeatChoreography(activeBeats[nextIdx]);
      return;
    }

    // Current cutscene completed!
    applyBeatChoreography(null);

    if (cutsceneOrigin === 'finale') {
      stageModeRef.current = 'explore';
      setStageMode('explore');
      finalizeVictoryEnding();
      return;
    }

    if (cutsceneOrigin === 'radio_leadin') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
      setStageMode('explore');
      setActiveHotspot(null);
      setActiveMinigame('manor_radio_tuner');
      return;
    }

    if (cutsceneOrigin === 'clock_leadin') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
      setStageMode('explore');
      setActiveHotspot(null);
      setActiveMinigame('manor_clock_deduction');
      return;
    }

    if (cutsceneOrigin === 'radio_twist') {
      setStageMode('explore');
      setActiveHotspot(null);
      pushToast('进入第 4/5 幕！速返「二楼 · 钟塔回廊」拆解 23:17 落地钟！','clue', 3800);
      return;
    }

    if (cutsceneOrigin === 'clock_confrontation') {
      setActiveHotspot(null);
      if (pendingCellarHatchRevealRef.current) {
        enterRoom('hall', { silent: true });
        pushToast('壁炉厅地窖暗门已轰然滑开！步入「地下 · 橡木酒窖密道」展开终局反杀！','unlock', 4500);
      } else {
        setStageMode('explore');
        pushToast('进入第 5/5 幕！直冲「地下 · 橡木酒窖密道」展开终局反杀！','unlock', 4200);
      }
      return;
    }

    if (cutsceneOrigin === 'clock_prelim') {
      setStageMode('explore');
      setActiveHotspot(null);
      return;
    }

    if (cutsceneOrigin === 'hotspot' && activeHotspot) {
      const finishedHs = activeHotspot;
      setActiveHotspot(null);

      let nextClues = sessionCluesRef.current;
      if (finishedHs.clueId && !nextClues.includes(finishedHs.clueId)) {
        nextClues = [...nextClues, finishedHs.clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordSnowstormManorClue(finishedHs.clueId));
        const clueMeta = MANOR_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(`案卷收录：◆ ${clueMeta.title}`, 'clue', 3200);
          pushBacklogEntry({
            speaker: '案卷物证',
            text: `案卷收录物证 #${clueMeta.index}「${clueMeta.title}」：${clueMeta.summary}`,
            chapter: clueMeta.roomLabel,
            tag: 'clue',
          });
        }
      }

      if (
        finishedHs.testimonyId &&
        !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)
      ) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordSnowstormManorTestimony(finishedHs.testimonyId));
        const tMeta = MANOR_TESTIMONIES.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`已录供词：${tMeta.name}（${tMeta.role}）`,'info', 2800);
          pushBacklogEntry({
            speaker: tMeta.name,
            text: `供词收录（${tMeta.role}）：${tMeta.testimony}`,
            chapter: tMeta.roomLabel,
            tag: 'clue',
          });
        }
      }

      // Opening the 1896 hollow oak cask in Cellar rolls the cask open in close-up, then launches the Act 5 Finale!
      if (finishedHs.clueId === 'clue_hollow_cask') {
        if (!liveRef.current.caskPulled || liveRef.current.caskSlide < 0.85) {
          setStageMode('explore');
          triggerCaskMechanism('finale');
        } else {
          startDawnFinale();
        }
        return;
      }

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
    enterRoom,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushBacklogEntry,
    pushToast,
    startDawnFinale,
    triggerCaskMechanism,
  ]);

  // ---- Auto-record every active dialogue beat into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    const speaker = isPlayer
      ? playerDisplayName
      : currentBeat.speakerName || '旁白';
    const speakerId = isPlayer
      ? resolvePlayerPortraitSpeakerId(character.species)
      : isNarrator
        ? undefined
        : currentBeat.speakerId;
    pushBacklogEntry({
      speaker,
      speakerId,
      text: currentBeat.text,
      chapter: `${currentActMeta.badge} · ${currentRoom.name}`,
      tag: 'dialogue',
    });
  }, [
    character.species,
    currentActMeta.badge,
    currentBeat,
    currentRoom.name,
    phase,
    playerDisplayName,
    pushBacklogEntry,
    stageMode,
  ]);

  // Pause held walk keys when leaving explore mode or opening overlays
  useEffect(() => {
    const modalOpen =
      showNotebook ||
      showBacklog ||
      exitConfirmOpen ||
      mobileMenuOpen ||
      activeMinigame !== null ||
      activeDeathId !== null ||
      showWineTrapPrompt;
    if (stageMode === 'explore' && !modalOpen && !exitConfirmOpen) {
      return;
    }
    clearAllWalkInputs();
  }, [
    stageMode,
    showNotebook,
    showBacklog,
    exitConfirmOpen,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    showWineTrapPrompt,
    clearAllWalkInputs,
  ]);

  const handleRequestExitConfirm = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
    clearAllWalkInputs();
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (finaleTimerRef.current !== null || liveRef.current.dawnAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      stopActiveHorrorChaseVoices();
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
      liveRef.current.dawnAnimating = false;
      modalOpenRef.current = false;
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setShowWineTrapPrompt(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      setPhase('lobby');
    },
    [clearAllWalkInputs, clearTimers]
  );

  onSaveSlotChangedRef.current = () => {
    handleConfirmReturnToLobby(true);
    horrorAudio.stopAll();
    disposeHorrorChaseAudio();
    const freshSave = loadSnowstormManorSave();
    setSave(freshSave);
    setSessionClues(freshSave.discoveredClues);
    sessionCluesRef.current = freshSave.discoveredClues;
    setSessionTestimonies(freshSave.collectedTestimonies);
    sessionTestimoniesRef.current = freshSave.collectedTestimonies;
    setCompletedMinigames(freshSave.completedMinigames);
    completedMinigamesRef.current = freshSave.completedMinigames;
    const nextRhymeSolved = freshSave.completedMinigames.includes('manor_rhyme_cipher');
    setRhymeCipherSolved(nextRhymeSolved);
    rhymeCipherSolvedRef.current = nextRhymeSolved;
    const nextBookshelfPulled =
      freshSave.discoveredClues.includes('clue_study_draft') ||
      freshSave.completedMinigames.includes('manor_radio_tuner') ||
      freshSave.completedMinigames.includes('manor_clock_deduction');
    setBookshelfPulled(nextBookshelfPulled);
    bookshelfPulledRef.current = nextBookshelfPulled;
    const nextCaskPulled = freshSave.discoveredClues.includes('clue_hollow_cask');
    setCaskPulled(nextCaskPulled);
    caskPulledRef.current = nextCaskPulled;
    const nextCellarOpen =
      freshSave.completedMinigames.includes('manor_clock_deduction') ||
      freshSave.discoveredClues.includes('clue_frozen_clock');
    cellarUnlockedRef.current = nextCellarOpen;
    pendingCellarHatchRevealRef.current = false;
    cellarHatchOpenRef.current = nextCellarOpen ? 1 : 0;
    cellarHatchRevealedRef.current = nextCellarOpen;
    hintPulseUntilRef.current = 0;
    setActiveHotspot(null);
    setNearbyHotspotId(null);
    setActiveBeats([]);
    activeBeatsRef.current = [];
    setBeatIndex(0);
    beatIndexRef.current = 0;
    setTypedChars(0);
    setSavedManorDeaths(loadHorrorDeaths().filter((id) => MANOR_DEATH_IDS.includes(id)));
    setEarnedFirstClearCoins(0);
    clearBacklogEntries();
    setClueFilter('all');
    setToast(null);
  };

  // ---- Typewriter Effect (pause-aware on hidden tab / external dialog occlusion) ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const textLen = fullBeatText.length;
    const initialChars = getInitialTypedChars(textLen);
    const charMs = getTypewriterCharMs();
    if (charMs <= 0 || initialChars >= textLen) {
      setTypedChars(textLen);
      return;
    }
    setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, initialChars)));

    let elapsedMs = 0;
    let lastTickMs = performance.now();
    let isOccluded = hasCachedExternalDialog();
    let paused = document.hidden || isOccluded;
    let reachedEnd = false;
    let id: number | null = null;

    const stopTimer = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };

    const tickTypewriter = () => {
      if (paused || reachedEnd) return;
      const now = performance.now();
      elapsedMs += Math.min(100, Math.max(0, now - lastTickMs));
      lastTickMs = now;
      const target = Math.min(
        textLen,
        Math.max(initialChars, initialChars + Math.floor(elapsedMs / charMs))
      );
      setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, target)));
      if (target >= textLen) {
        reachedEnd = true;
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
        if (id === null && !reachedEnd) {
          id = window.setInterval(tickTypewriter, 24);
        }
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(syncPause);
    document.addEventListener('visibilitychange', syncPause);
    if (!paused) {
      id = window.setInterval(tickTypewriter, 24);
    }
    return () => {
      unsubDialogs();
      document.removeEventListener('visibilitychange', syncPause);
      stopTimer();
    };
  }, [phase, stageMode, currentBeat, beatIndex, fullBeatText, hasCachedExternalDialog]);

  const closeHeaderDetails = useCallback(() => {
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
  }, []);

  // Close any open header <details> dropdown whenever a modal/overlay opens
  useEffect(() => {
    if (
      showNotebook ||
      showBacklog ||
      exitConfirmOpen ||
      mobileMenuOpen ||
      activeMinigame !== null ||
      activeDeathId !== null ||
      showWineTrapPrompt
    ) {
      closeHeaderDetails();
    }
  }, [closeHeaderDetails, showNotebook, showBacklog, exitConfirmOpen, mobileMenuOpen, activeMinigame, activeDeathId, showWineTrapPrompt]);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      } else {
        flushQueuedPostCaskAction();
      }
    });
  }, [clearAllWalkInputs, flushQueuedPostCaskAction, hasCachedExternalDialog]);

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

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / 1-2 / H / Tab / L / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (hasFreshExternalDialog() && !isElementTopmostDialog(rootRef.current)) return;
      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (showBacklog) {
        // StoryBacklogModal owns fullscreen-first Escape & L while open (avoids double-toggle race)
        return;
      }

      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat || e.defaultPrevented) return;
        const fsModal = document.querySelector<HTMLElement>('.px-modal[data-px-fullscreen="true"]');
        if (fsModal) {
          e.preventDefault();
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            fsModal.removeAttribute('data-px-fullscreen');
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
        if (showWineTrapPrompt) {
          e.preventDefault();
          setShowWineTrapPrompt(false);
          return;
        }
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
          openHeaderDetails.forEach((d) => d.removeAttribute('open'));
          return;
        }
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          handleRequestExitConfirm();
          return;
        }
        if (phaseRef.current === 'lobby' || phaseRef.current === 'ending') {
          e.preventDefault();
          handleExitManor();
          return;
        }
        return;
      }

      if (activeMinigame !== null || activeDeathId !== null) return;
      if (finaleTimerRef.current !== null) return;
      if (
        liveRef.current.dawnAnimating &&
        (e.key === 'h' || e.key === 'H' || e.key === 'l' || e.key === 'L' || e.key === 'Tab')
      ) {
        return;
      }
      if (phaseRef.current !== 'playing') return;
      if (inInput) return;
      const inInteractiveControl = Boolean(
        target?.closest('button, a[href], summary, [role="button"]')
      );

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

      if (showWineTrapPrompt && !showBacklog) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === '1') {
          e.preventDefault();
          if (e.repeat) return;
          handleDrinkPoisonWine();
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          if (e.repeat) return;
          handleDeclinePoisonWine();
          return;
        }
        return;
      }

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'h' || e.key === 'H') &&
        !showNotebook &&
        !showBacklog &&
        !mobileMenuOpen &&
        !showWineTrapPrompt
      ) {
        e.preventDefault();
        closeHeaderDetails();
        handleRequestPuzzleHint();
        return;
      }

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'l' || e.key === 'L') &&
        !showNotebook &&
        !mobileMenuOpen &&
        !showWineTrapPrompt
      ) {
        e.preventDefault();
        closeHeaderDetails();
        setShowBacklog((v) => !v);
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Tab') {
        if (showNotebook || showBacklog || mobileMenuOpen || showWineTrapPrompt) return;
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
          if (e.repeat) return;
          advanceBeat();
        }
        return;
      }

      const s = liveRef.current;
      if (s.cinematicCam.active || caskRevealTimerRef.current !== null) {
        if (!inInteractiveControl && (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
        }
        return;
      }
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingMechanism = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingMechanism = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        const blurredHud = e.key === ' ' ? blurFocusedHudControl() : false;
        if ((e.key === ' ' || e.key === 'Enter') && inInteractiveControl && !blurredHud) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
          pushToast('血眼诡异正在追击！先逃向左右房门离开当前场景！', 'info', 2200);
          return;
        }
        const room = MANOR_ROOMS[s.roomId];
        if (s.nearbyHotspotId) {
          const hs = room.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
        const nextHs = room.hotspots.find((h) =>
          h.clueId
            ? !sessionCluesRef.current.includes(h.clueId)
            : h.testimonyId
              ? !sessionTestimoniesRef.current.includes(h.testimonyId)
              : false
        );
        if (nextHs) {
          const fitted = getManorHotspotRect(
            nextHs.id,
            nextHs.kind,
            { x: nextHs.x - nextHs.w / 2, y: nextHs.y - nextHs.h / 2, w: nextHs.w, h: nextHs.h },
            s.actors.filter((a) => a.visible),
            s.caskSlide,
            s.roomId
          );
          s.walkTargetX = Math.max(66, Math.min(574, Math.round(fitted.x + fitted.w / 2)));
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
      windowBlurredRef.current = true;
      clearAllWalkInputs();
    };

    const onFocus = () => {
      windowBlurredRef.current = false;
    };

    const onVisibilityChange = () => {
      documentHiddenRef.current = document.hidden;
      if (document.hidden) {
        clearAllWalkInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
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
    handleDeclinePoisonWine,
    handleDrinkPoisonWine,
    handleExitManor,
    handleRequestExitConfirm,
    handleRequestPuzzleHint,
    hasFreshExternalDialog,
    mobileMenuOpen,
    pushToast,
    showBacklog,
    showNotebook,
    showWineTrapPrompt,
    startHotspotCutscene,
    syncWalkInputs,
  ]);

  // ---- Main 60 FPS Animation & 2x HiDPI Render Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = elapsedSecRef.current;
    let chaseWasPaused = false;
    let disposed = false;
    let isOccluded = hasCachedExternalDialog();

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccluded) return;
      const s = liveRef.current;
      const chaseActive =
        s.chase.phase === 'emerging' || s.chase.phase === 'chasing';
      const chasePaused =
        document.hidden ||
        documentHiddenRef.current ||
        windowBlurredRef.current ||
        (chaseActive &&
          (modalOpenRef.current ||
            stageModeRef.current !== 'explore'));
      const worldPaused =
        document.hidden ||
        documentHiddenRef.current ||
        windowBlurredRef.current;
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      const dt = worldPaused ? 0 : rawDt;
      let chaseDt = 0;
      if (chasePaused) {
        if (!chaseWasPaused) {
          stopActiveHorrorChaseVoices();
        }
        chaseWasPaused = true;
      } else if (chaseWasPaused) {
        chaseWasPaused = false;
        chaseDt = 0;
      } else {
        chaseDt = dt;
      }
      lastTime = now;
      elapsedSec += dt;
      elapsedSecRef.current = elapsedSec;
      const tSec = elapsedSec;
      const room = MANOR_ROOMS[s.roomId];

      // 1. Player movement & hop arc (panic sprint boost when fleeing a chase!)
      const moveSpeed = chaseActive ? 215 : 176;
      const walkSpeed = chaseActive ? 225 : 192;
      let moveDir = 0;
      if (stageModeRef.current === 'explore' && !modalOpenRef.current) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      let movedThisFrame = false;
      if (moveDir !== 0) {
        s.playerX = Math.max(58, Math.min(582, s.playerX + moveDir * moveSpeed * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
        movedThisFrame = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current) {
        movedThisFrame = true;
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.playerWalking = false;

          if (stageModeRef.current === 'explore') {
            if (s.pendingMechanism === 'bookshelf') {
              s.pendingMechanism = null;
              triggerBookshelfMechanism();
            } else if (s.pendingMechanism === 'cask') {
              s.pendingMechanism = null;
              triggerCaskMechanism('hotspot');
            } else if (s.pendingMechanism === 'poison_wine') {
              s.pendingMechanism = null;
              openPoisonWinePrompt();
            } else if (s.pendingExitRoom) {
              const nextR = s.pendingExitRoom;
              const fromS = s.pendingExitFromSide;
              s.pendingExitRoom = null;
              s.pendingExitFromSide = null;
              enterRoom(nextR, { fromSide: fromS });
            } else if (s.pendingHotspotId) {
              const targetHs = room.hotspots.find((h) => h.id === s.pendingHotspotId);
              s.pendingHotspotId = null;
              if (targetHs) {
                startHotspotCutscene(targetHs);
              }
            }
          }
        } else {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), walkSpeed * dt);
          s.playerX = Math.max(58, Math.min(582, s.playerX + step));
          s.playerFacing = diff < 0 ? 'left' : 'right';
          s.playerWalking = true;
        }
      } else {
        s.playerWalking = false;
      }

      // Auto-escape through left/right doorway if player reaches the door via keyboard OR click-to-walk while chased!
      const stillChased =
        liveRef.current.chase.phase === 'emerging' ||
        liveRef.current.chase.phase === 'chasing';
      if (
        stillChased &&
        movedThisFrame &&
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current
      ) {
        for (const ex of room.exits) {
          const doorX = ex.side === 'left' ? 68 : 572;
          if (Math.abs(s.playerX - doorX) <= 14) {
            enterRoom(ex.targetRoom, { fromSide: ex.side });
            break;
          }
        }
      }

      if (s.playerHopTimer > 0) {
        s.playerHopTimer = Math.max(0, s.playerHopTimer - dt);
      }
      const playerHopY =
        s.playerHopTimer > 0
          ? Math.sin((1 - s.playerHopTimer / Math.max(0.01, s.playerHopDuration)) * Math.PI) * 14
          : 0;

      // 2. Smooth cast actor animations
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
        let bestDist = 78;
        const visibleActorsForNearby = s.actors.filter((a) => a.visible);
        for (const h of room.hotspots) {
          const fitted = getManorHotspotRect(
            h.id,
            h.kind,
            { x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h },
            visibleActorsForNearby,
            s.caskSlide,
            s.roomId
          );
          const d = Math.abs(s.playerX - (fitted.x + fitted.w / 2));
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

      // 4. Dawn finale sunlight progression + Smooth Progressive Horror Ramp + Cinematic Camera & Mechanisms
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.22);
      }
      const targetHorror = computeHorrorIntensity(
        sessionCluesRef.current,
        completedMinigamesRef.current
      );
      s.horrorIntensity += (targetHorror - s.horrorIntensity) * Math.min(1, dt * 1.6);
      if (Math.abs(targetHorror - s.horrorIntensity) < 0.002) {
        s.horrorIntensity = targetHorror;
      }
      stepCinematicCamera(s.cinematicCam, dt);
      if (
        chaseDt > 0 &&
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current
      ) {
        const chaseRes = stepHorrorChase(s.chase, chaseDt, s.playerX, 246, s.roomId, {
          muted: mutedRef.current,
        });
        if (chaseRes === 'caught') {
          if (caskRevealTimerRef.current !== null) {
            window.clearTimeout(caskRevealTimerRef.current);
            caskRevealTimerRef.current = null;
          }
          queuedPostCaskActionRef.current = null;
          cancelCinematicShot(s.cinematicCam);
          s.walkTargetX = null;
          clearAllWalkInputs();
          s.playerWalking = false;
          setActiveDeathId('manor_fireplace_stalker');
        }
      }
      s.bookshelfSlide = approachMechanismProgress(s.bookshelfSlide, s.bookshelfPulled, dt, 0.48);
      s.cellarHatchOpen = approachMechanismProgress(
        s.cellarHatchOpen,
        cellarUnlockedRef.current && !pendingCellarHatchRevealRef.current,
        dt,
        0.48
      );
      if (s.roomId === 'hall') {
        cellarHatchOpenRef.current = s.cellarHatchOpen;
      }
      s.caskSlide = approachMechanismProgress(
        s.caskSlide,
        s.caskPulled || s.hollowCaskOpened,
        dt,
        0.48
      );

      // 5. Render crisp 1280x720 (640x360 @ 2x) Koi-Density manor canvas
      const drawStage = () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        try {
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: StoryRenderActor[] = s.actors.filter((a) => a.visible);
          const curBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(curBeat && curBeat.speakerId === 'player');

          const doors: ManorDoorIndicator[] = room.exits.map((ex) => ({
            side: ex.side,
            label: ex.label,
            highlight: ex.targetRoom === 'cellar' && cellarUnlockedRef.current,
          }));

          const renderState: ManorRenderState = {
            roomId: s.roomId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character: characterRef.current,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            storyActors: visibleActors,
            storyClues:
              stageModeRef.current === 'explore'
                ? room.hotspots.map((h) => ({
                    id: h.id,
                    kind: h.kind,
                    x: h.x - h.w / 2,
                    y: h.y - h.h / 2,
                    w: h.w,
                    h: h.h,
                    emoji: '◆',
                    label: h.label,
                    completed: Boolean(
                      (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                        (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId))
                    ),
                  }))
                : [],
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
            doors: stageModeRef.current === 'explore' ? doors : [],
            cellarUnlocked: cellarUnlockedRef.current,
            hollowCaskOpened: s.hollowCaskOpened,
            stageCue: s.stageCue,
            dawnProgress: s.dawnProgress,
            showHints: showHintsRef.current,
            cinematicCam: s.cinematicCam,
            bookshelfSlide: s.bookshelfSlide,
            cellarHatchOpen: s.cellarHatchOpen,
            caskSlide: s.caskSlide,
            radioFixed: radioDoneRef.current,
            clockFixed: clockDoneRef.current,
            horrorIntensity: s.horrorIntensity,
          };

          renderSnowstormManorRoom(ctx, renderState);
          renderHorrorChaseOverlay(ctx, MANOR_W, MANOR_H, tSec, s.chase, s.playerX, 246);

          // 5B. Diegetic 16-bit Canvas Wayfinder (only during explore, outside chases & close-ups)
          if (stageModeRef.current === 'explore' && !chaseActive && !s.cinematicCam.active) {
            const actNumLive = computeCurrentAct(
              sessionCluesRef.current,
              completedMinigamesRef.current
            );
            const hasHearthLive = sessionCluesRef.current.includes('clue_hearth_flue');
            const hasTeacupLive = sessionCluesRef.current.includes('clue_warm_teacup');
            const caskOpenedLive = sessionCluesRef.current.includes('clue_hollow_cask');
            const targetRoomLive = resolveManorObjectiveRoom(
              sessionCluesRef.current,
              completedMinigamesRef.current,
              cellarUnlockedRef.current
            );

            let doorTarget: WayfinderDoorTarget | null = null;
            let propTarget: WayfinderPropTarget | null = null;

            if (targetRoomLive && targetRoomLive !== s.roomId) {
              if (targetRoomLive === 'cellar' && s.roomId === 'hall' && cellarUnlockedRef.current) {
                const mechs = getManorMechanismRects('hall', { cellarUnlocked: true });
                if (mechs.cellarHatch) {
                  propTarget = {
                    x: Math.round(mechs.cellarHatch.x + mechs.cellarHatch.w / 2),
                    y: mechs.cellarHatch.y,
                    label: '地下酒窖暗门',
                    accentHex: '#34d399',
                  };
                }
              } else {
                const side = resolveManorDoorSide(s.roomId, targetRoomLive);
                if (side) {
                  const immediateExit = room.exits.find((ex) => ex.side === side);
                  doorTarget = {
                    side,
                    targetRoomName: MANOR_ROOMS[targetRoomLive].name,
                    immediateRoomName: immediateExit?.label,
                  };
                }
              }
            } else if (!caskOpenedLive) {
              const act4PrereqHotspotId =
                actNumLive === 4 && (!hasHearthLive || !hasTeacupLive)
                  ? !hasHearthLive
                    ? 'hs_hearth_flue'
                    : 'hs_warm_teacup'
                  : null;
              const nextClueOrMini =
                (act4PrereqHotspotId
                  ? room.hotspots.find((h) => h.id === act4PrereqHotspotId)
                  : undefined) ??
                room.hotspots.find((h) => {
                  if (h.minigameId && !completedMinigamesRef.current.includes(h.minigameId)) {
                    return true;
                  }
                  if (h.clueId && !sessionCluesRef.current.includes(h.clueId)) return true;
                  return false;
                });
              if (nextClueOrMini) {
                const fitted = getManorHotspotRect(
                  nextClueOrMini.id,
                  nextClueOrMini.kind,
                  {
                    x: nextClueOrMini.x - nextClueOrMini.w / 2,
                    y: nextClueOrMini.y - nextClueOrMini.h / 2,
                    w: nextClueOrMini.w,
                    h: nextClueOrMini.h,
                  },
                  visibleActors,
                  s.caskSlide,
                  s.roomId
                );
                propTarget = {
                  x: Math.round(fitted.x + fitted.w / 2),
                  y: Math.max(78, fitted.y),
                  label: nextClueOrMini.label,
                  accentHex: nextClueOrMini.minigameId ? '#38bdf8' : '#fbbf24',
                };
              } else if (s.roomId === 'study' && !s.bookshelfPulled) {
                const mechs = getManorMechanismRects('study', {
                  cellarUnlocked: cellarUnlockedRef.current,
                });
                if (mechs.studyLever) {
                  propTarget = {
                    x: Math.round(mechs.studyLever.x + mechs.studyLever.w / 2),
                    y: mechs.studyLever.y,
                    label: '铜狮烛台机关',
                    accentHex: '#38bdf8',
                  };
                }
              } else {
                const nextSuspect = room.hotspots.find(
                  (h) => h.testimonyId && !sessionTestimoniesRef.current.includes(h.testimonyId)
                );
                if (nextSuspect) {
                  const fitted = getManorHotspotRect(
                    nextSuspect.id,
                    nextSuspect.kind,
                    {
                      x: nextSuspect.x - nextSuspect.w / 2,
                      y: nextSuspect.y - nextSuspect.h / 2,
                      w: nextSuspect.w,
                      h: nextSuspect.h,
                    },
                    visibleActors,
                    s.caskSlide,
                    s.roomId
                  );
                  propTarget = {
                    x: Math.round(fitted.x + fitted.w / 2),
                    y: Math.max(78, fitted.y - 24),
                    label: nextSuspect.label,
                    accentHex: '#38bdf8',
                  };
                }
              }
            }

            const strongPulse = now < hintPulseUntilRef.current;
            renderCanvasWayfinder(ctx, MANOR_W, MANOR_H, tSec, {
              enabled: showWayfinderRef.current || strongPulse,
              doorTarget,
              propTarget,
              strongPulse,
            });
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
        if (!chaseWasPaused) {
          stopActiveHorrorChaseVoices();
        }
        chaseWasPaused = true;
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
    clearAllWalkInputs,
    enterRoom,
    hasCachedExternalDialog,
    openPoisonWinePrompt,
    phase,
    playerDisplayName,
    startHotspotCutscene,
    triggerBookshelfMechanism,
    triggerCaskMechanism,
  ]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * MANOR_W,
      y: ((e.clientY - rect.top) / rect.height) * MANOR_H,
    };
  };

  // ---- Unified Priority + Euclidean Distance Canvas Target Resolver ----
  // Ensures unsolved mechanisms & active mini-game triggers ALWAYS take priority over
  // already-examined props, NPCs, or exits, breaking ties by closest Euclidean distance!
  type CanvasHitTarget =
    | { kind: 'mech_cellar_hatch'; rect: { x: number; y: number; w: number; h: number } }
    | {
        kind: 'mech_study_lever';
        pulled: boolean;
        rect: { x: number; y: number; w: number; h: number };
      }
    | {
        kind: 'mech_cask_spigot';
        pulled: boolean;
        rect: { x: number; y: number; w: number; h: number };
      }
    | { kind: 'trap_poison_wine'; rect: { x: number; y: number; w: number; h: number } }
    | { kind: 'trap_chimney_blade'; rect: { x: number; y: number; w: number; h: number } }
    | { kind: 'haunt_fireplace'; rect: { x: number; y: number; w: number; h: number } }
    | {
        kind: 'exit';
        exit: ManorRoomDef['exits'][number];
        rect: { x: number; y: number; w: number; h: number };
      }
    | {
        kind: 'hotspot';
        hotspot: ManorHotspotDef;
        rect: { x: number; y: number; w: number; h: number };
      };

  const resolveCanvasTarget = (pt: { x: number; y: number }): CanvasHitTarget | null => {
    const s = liveRef.current;
    const room = MANOR_ROOMS[s.roomId];
    const visibleActors = s.actors.filter((a) => a.visible);
    const mechs = getManorMechanismRects(s.roomId, {
      cellarUnlocked: cellarUnlockedRef.current,
      caskSlide: s.caskSlide,
    });

    const candidates: Array<{ priority: number; dist: number; target: CanvasHitTarget }> = [];
    const pushCandidate = (
      priority: number,
      rect: { x: number; y: number; w: number; h: number },
      pad: number,
      target: CanvasHitTarget
    ) => {
      if (!hitTestManorRect(pt, rect, pad)) return;
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      candidates.push({
        priority,
        dist: Math.hypot(pt.x - cx, pt.y - cy),
        target,
      });
    };

    // 1. One-shot mechanisms (unsolved = Tier 100; already pulled = Tier 30 calm status hint)
    if (mechs.cellarHatch) {
      pushCandidate(100, mechs.cellarHatch, 7, {
        kind: 'mech_cellar_hatch',
        rect: mechs.cellarHatch,
      });
    }
    if (mechs.studyLever) {
      const pulled = s.bookshelfPulled || bookshelfPulledRef.current || s.bookshelfSlide >= 0.92;
      pushCandidate(pulled ? 30 : 100, mechs.studyLever, 7, {
        kind: 'mech_study_lever',
        pulled,
        rect: mechs.studyLever,
      });
    }
    if (mechs.caskSpigot) {
      const pulled = s.caskPulled || caskPulledRef.current || s.caskSlide >= 0.92;
      pushCandidate(pulled ? 30 : 100, mechs.caskSpigot, 7, {
        kind: 'mech_cask_spigot',
        pulled,
        rect: mechs.caskSpigot,
      });
    }

    // 2. Active taboo traps (Tier 75)
    if (s.roomId === 'dining') {
      pushCandidate(75, DINING_POISON_WINE_RECT, 7, {
        kind: 'trap_poison_wine',
        rect: DINING_POISON_WINE_RECT,
      });
    }
    if (s.roomId === 'study' && !s.bookshelfPulled) {
      pushCandidate(75, STUDY_FIREBOX_RECT, 4, {
        kind: 'trap_chimney_blade',
        rect: STUDY_FIREBOX_RECT,
      });
    }
    // Classic pixel-horror room stalker: poking the glowing lower firebox mouth after Act 1 clue awakens the blood-eyed stalker!
    const hearthClueFound = sessionCluesRef.current.includes('clue_hearth_flue');
    if (s.roomId === 'hall' && hearthClueFound && s.chase.phase === 'idle') {
      pushCandidate(92, HALL_FIREPLACE_HAUNT_RECT, 3, {
        kind: 'haunt_fireplace',
        rect: HALL_FIREPLACE_HAUNT_RECT,
      });
    }

    // 3. Hotspots: Unsolved mini-game triggers (Tier 100) > unexamined clues (85) > unexamined suspects (80) > examined (40)
    for (const h of room.hotspots) {
      const fitted =
        s.roomId === 'hall' && h.id === 'hs_hearth_flue' && hearthClueFound
          ? HALL_HEARTH_FLUE_DISCOVERED_RECT
          : getManorHotspotRect(
              h.id,
              h.kind,
              { x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h },
              visibleActors,
              s.caskSlide,
              s.roomId
            );
      const isActiveMinigame =
        Boolean(h.minigameId) && !completedMinigamesRef.current.includes(h.minigameId!);
      const isUnexaminedClue = Boolean(h.clueId) && !sessionCluesRef.current.includes(h.clueId!);
      const isUnexaminedSuspect =
        Boolean(h.testimonyId) && !sessionTestimoniesRef.current.includes(h.testimonyId!);
      const prio = isActiveMinigame
        ? 100
        : isUnexaminedClue
          ? 85
          : isUnexaminedSuspect
            ? 80
            : 40;
      const hsPad =
        s.roomId === 'hall' && h.id === 'hs_hearth_flue' && hearthClueFound ? 3 : 7;

      pushCandidate(prio, fitted, hsPad, { kind: 'hotspot', hotspot: h, rect: fitted });
      if (s.roomId === 'study' && s.bookshelfPulled && h.id === 'hs_study_draft') {
        pushCandidate(prio, STUDY_FIREBOX_RECT, 7, {
          kind: 'hotspot',
          hotspot: h,
          rect: STUDY_FIREBOX_RECT,
        });
      }
    }

    // 4. Room doorway exits (Tier 200 during active chase so fleeing is 1-click instant; Tier 60 otherwise)
    const exitPrio =
      s.chase.phase === 'emerging' || s.chase.phase === 'chasing' ? 200 : 60;
    for (const ex of room.exits) {
      const doorRect = getManorDoorRect(ex.side);
      pushCandidate(exitPrio, doorRect, s.chase.phase === 'idle' ? 7 : 18, {
        kind: 'exit',
        exit: ex,
        rect: doorRect,
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.dist - b.dist));
    return candidates[0].target;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = liveRef.current;
    if (modalOpenRef.current || stageModeRef.current !== 'explore' || s.cinematicCam.active) {
      s.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const target = resolveCanvasTarget(pt);
    if (!target) {
      s.hoveredHotspotId = null;
      return;
    }
    switch (target.kind) {
      case 'mech_cellar_hatch':
        s.hoveredHotspotId = '__mech_cellar_hatch__';
        break;
      case 'mech_study_lever':
        s.hoveredHotspotId = target.pulled ? null : '__mech_study_lever__';
        break;
      case 'mech_cask_spigot':
        s.hoveredHotspotId = target.pulled ? null : '__mech_cask_spigot__';
        break;
      case 'trap_poison_wine':
        s.hoveredHotspotId = '__trap_poison_wine__';
        break;
      case 'trap_chimney_blade':
        s.hoveredHotspotId = '__trap_chimney_blade__';
        break;
      case 'haunt_fireplace':
        s.hoveredHotspotId = '__haunt_fireplace__';
        break;
      case 'hotspot':
        s.hoveredHotspotId = target.hotspot.id;
        break;
      default:
        s.hoveredHotspotId = null;
        break;
    }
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
    if (s.cinematicCam.active) return;

    const target = resolveCanvasTarget(pt);
    const chaseActive = s.chase.phase === 'emerging' || s.chase.phase === 'chasing';
    if (target) {
      if (chaseActive && target.kind !== 'exit' && target.kind !== 'mech_cellar_hatch') {
        pushToast('血眼诡异正在追击！先逃向左右房门离开当前场景！', 'info', 2200);
        return;
      }

      if (target.kind === 'mech_cellar_hatch') {
        const targetX = Math.round(target.rect.x + target.rect.w / 2);
        if (Math.abs(s.playerX - targetX) <= 78) {
          enterRoom('cellar');
        } else {
          s.walkTargetX = Math.max(58, Math.min(582, targetX));
          s.pendingExitRoom = 'cellar';
          s.pendingExitFromSide = null;
          s.pendingHotspotId = null;
          s.pendingMechanism = null;
        }
        return;
      }

      if (target.kind === 'mech_study_lever') {
        if (target.pulled) {
          pushToast('铜狮烛台机关已扳动，红木书架暗道正敞开着。','info', 2400);
          return;
        }
        const targetX = Math.round(target.rect.x + target.rect.w / 2);
        if (Math.abs(s.playerX - targetX) <= 84) {
          triggerBookshelfMechanism();
        } else {
          s.walkTargetX = Math.max(58, Math.min(582, targetX));
          s.pendingMechanism = 'bookshelf';
          s.pendingHotspotId = null;
          s.pendingExitRoom = null;
          s.pendingExitFromSide = null;
        }
        return;
      }

      if (target.kind === 'mech_cask_spigot') {
        if (target.pulled) {
          pushToast('1896 橡木桶铜栓已拉开，酒桶密室已敞开。','info', 2400);
          return;
        }
        const targetX = Math.round(target.rect.x + target.rect.w / 2);
        if (Math.abs(s.playerX - targetX) <= 84) {
          triggerCaskMechanism('hotspot');
        } else {
          s.walkTargetX = Math.max(58, Math.min(582, targetX));
          s.pendingMechanism = 'cask';
          s.pendingHotspotId = null;
          s.pendingExitRoom = null;
          s.pendingExitFromSide = null;
        }
        return;
      }

      if (target.kind === 'trap_poison_wine') {
        const targetX = Math.round(target.rect.x + target.rect.w / 2);
        if (Math.abs(s.playerX - targetX) <= 92) {
          openPoisonWinePrompt();
        } else {
          s.walkTargetX = Math.max(58, Math.min(582, targetX));
          s.pendingMechanism = 'poison_wine';
          s.pendingHotspotId = null;
          s.pendingExitRoom = null;
          s.pendingExitFromSide = null;
        }
        return;
      }

      if (target.kind === 'trap_chimney_blade') {
        triggerChimneyBladeTrap();
        return;
      }

      if (target.kind === 'haunt_fireplace') {
        // Ensure player isn't standing directly on top of the fireplace spawn point or inside doorway band
        if (Math.abs(s.playerX - 320) < 62) {
          s.playerX = s.playerX < 320 ? 236 : 404;
        }
        s.playerX = Math.max(96, Math.min(544, s.playerX));
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingMechanism = null;
        spawnHorrorChaser(s.chase, {
          kind: 'fireplace_wraith',
          roomId: 'hall',
          originX: 320,
          originY: 228,
          playerX: s.playerX,
          speed: 102,
          bannerText:'血眼诡异从壁炉爬出！快逃向左右房门离开当前场景！',
          muted: mutedRef.current,
        });
        pushToast('壁炉火焰骤灭！一个眼睛流血的诡异正嘶吼着向你扑来——快逃出房间！','info', 3400);
        pushBacklogEntry({
          speaker: '异象记录',
          text: '壁炉火焰骤灭，血眼诡异从壁炉爬出并在暖厅展开追逐。',
          chapter: '壁炉暖厅',
          tag: 'system',
        });
        return;
      }

      if (target.kind === 'exit') {
        const doorX = target.exit.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - doorX) <= 74) {
          enterRoom(target.exit.targetRoom, { fromSide: target.exit.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingExitRoom = target.exit.targetRoom;
          s.pendingExitFromSide = target.exit.side;
          s.pendingHotspotId = null;
          s.pendingMechanism = null;
        }
        return;
      }

      if (target.kind === 'hotspot') {
        const targetX = Math.max(
          66,
          Math.min(574, Math.round(target.rect.x + target.rect.w / 2))
        );
        if (Math.abs(s.playerX - targetX) <= 78) {
          startHotspotCutscene(target.hotspot);
        } else {
          s.walkTargetX = targetX;
          s.pendingHotspotId = target.hotspot.id;
          s.pendingExitRoom = null;
          s.pendingMechanism = null;
        }
        return;
      }
    }

    // Clicking empty floor/wall simply walks the player there — never triggers a clue or lever!
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingMechanism = null;
  };

  // ---- Shared 雪松古堡案卷与供词弹窗 ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : sessionClues;
    const displayTestimonies = phase === 'lobby' ? save.collectedTestimonies : sessionTestimonies;
    const totalClues = MANOR_CLUES.length;
    const verifiedClueCount = MANOR_CLUES.filter((c) => displayClues.includes(c.id)).length;
    const pendingClueCount = Math.max(0, totalClues - verifiedClueCount);
    const cluePct = totalClues > 0 ? Math.round((verifiedClueCount / totalClues) * 100) : 0;
    const allCluesCollected = totalClues > 0 && verifiedClueCount >= totalClues;
    const filteredClues = MANOR_CLUES.filter((clue) => {
      const found = displayClues.includes(clue.id);
      if (clueFilter === 'verified') return found;
      if (clueFilter === 'pending') return !found;
      return true;
    });

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="雪松古堡密室卷宗"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const shouldClose = backdropDownRef.current;
          backdropDownRef.current = false;
          if (shouldClose && e.target === e.currentTarget) setShowNotebook(false);
        }}
      >
        <div
          className="px-modal max-h-[96%] w-full max-w-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="book" size={16} />
              <span className="truncate text-sm font-black tracking-wide">
                雪松古堡密室卷宗 · {currentActMeta.badge.trim()}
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

          <div className="border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-3 py-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-black">
              <span
                className={`inline-flex items-center gap-1.5 tabular-nums ${
                  allCluesCollected ? 'text-emerald-300' : 'text-[var(--px-fg)]'
                }`}
              >
                <PixelUiIcon name={allCluesCollected ? 'check' : 'notes'} size={12} />
                <span>
                  已收录证物 {verifiedClueCount}/{totalClues} · {cluePct}%
                </span>
              </span>
              {allCluesCollected ? (
                <span className="inline-flex shrink-0 items-center rounded-sm border border-emerald-400/75 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap text-emerald-300">
                  ✓ 全案证物齐备
                </span>
              ) : (
                <span className="shrink-0 text-[10px] font-bold whitespace-nowrap text-[var(--px-muted)] tabular-nums">
                  尚缺 {pendingClueCount} 项待勘查
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-label="证物收录进度"
              aria-valuenow={verifiedClueCount}
              aria-valuemin={0}
              aria-valuemax={totalClues}
              className="relative mt-1 h-2 w-full overflow-hidden border border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_1px_0_rgba(0,0,0,0.5)]"
            >
              <div
                className={`h-full transition-all duration-300 ${
                  allCluesCollected
                    ? 'bg-emerald-400 shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]'
                    : 'bg-[var(--px-accent)] shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]'
                }`}
                style={{ width: `${cluePct}%` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0px,transparent_14px,rgba(0,0,0,0.22)_14px,rgba(0,0,0,0.22)_16px)]"
              />
            </div>
          </div>

          <div className="flex gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              data-active={notebookTab === 'clues'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'clues' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="notes" size={13} />
              <span>现场物证（{verifiedClueCount}/{totalClues}）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('testimonies')}
              data-active={notebookTab === 'testimonies'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'testimonies' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="paw" size={13} />
              <span>嫌疑人供词（{displayTestimonies.length}/{MANOR_TESTIMONIES.length}）</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues' ? (
              <>
                <div className="flex flex-nowrap items-center justify-between gap-1.5 overflow-x-auto border-b border-[var(--px-card-border)]/50 pb-2">
                  <div className="flex shrink-0 flex-nowrap items-center gap-1">
                    {(
                      [
                        { key: 'all', label: '全部', count: totalClues },
                        { key: 'verified', label: '已查明', count: verifiedClueCount },
                        { key: 'pending', label: '待勘查', count: pendingClueCount },
                      ] as const
                    ).map((opt) => {
                      const active = clueFilter === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setClueFilter(opt.key)}
                          data-active={active}
                          aria-pressed={active}
                          className={`px-btn !min-h-0 !px-2 !py-0.5 !text-[11px] whitespace-nowrap tabular-nums ${
                            active ? 'px-btn-accent' : ''
                          }`}
                        >
                          <span>
                            {opt.label} ({opt.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <span className="hidden shrink-0 text-[10px] font-bold text-[var(--px-muted)] tabular-nums sm:inline">
                    交叉比对 · {verifiedClueCount}/{totalClues}
                  </span>
                </div>
                {filteredClues.length === 0 ? (
                  <div className="px-card flex items-center justify-between gap-2 !border-2 !border-[var(--px-card-border)]/80 p-3">
                    <span
                      className={`font-bold ${
                        clueFilter === 'pending' && allCluesCollected
                          ? 'text-emerald-300'
                          : 'text-[var(--px-muted)]'
                      }`}
                    >
                      {clueFilter === 'pending' && allCluesCollected
                        ? '✓ 全案证物齐备，已无待勘查条目。'
                        : '尚未查明任何现场物证，前往各房间勘查发光线索即可收录入卷。'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setClueFilter('all')}
                      className="px-btn shrink-0 !min-h-0 !px-2 !py-0.5 !text-[11px]"
                    >
                      <span>查看全部</span>
                    </button>
                  </div>
                ) : (
                  filteredClues.map((clue) => {
                    const found = displayClues.includes(clue.id);
                    return (
                      <div
                        key={clue.id}
                        className={`px-card p-2.5 !border-2 ${
                          found
                            ? '!border-emerald-400/70 shadow-[inset_3px_0_0_0_rgba(52,211,153,0.85)]'
                            : '!border-[var(--px-card-border)]/90 opacity-90'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-black tracking-wider whitespace-nowrap tabular-nums ${
                                found
                                  ? 'border-[var(--px-accent)] bg-[var(--px-badge-bg)] text-[var(--px-accent)]'
                                  : 'border-[var(--px-card-border)] bg-[var(--px-bg-2)] text-[var(--px-muted)]'
                              }`}
                            >
                              线索 {String(clue.index).padStart(2, '0')}
                            </span>
                            <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                              <PixelUiIcon name={found ? 'notes' : 'lock'} size={12} />
                              <span>
                                {found
                                  ? `物证 #${clue.index} · ${clue.title}`
                                  : `物证 #${clue.index} · 待勘查`}
                              </span>
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${
                                found
                                  ? 'border-emerald-400/75 bg-emerald-950/80 text-emerald-300'
                                  : 'border-amber-400/75 bg-amber-950/75 text-amber-200'
                              }`}
                            >
                              {found ? '✓ 已核实' : '待勘查'}
                            </span>
                            <span className="px-plate !py-0.5 !text-[10px]">
                              {clue.roomLabel}
                            </span>
                          </div>
                        </div>
                        {found ? (
                          <>
                            <p className="mt-1.5 leading-relaxed text-[var(--px-fg)]">{clue.summary}</p>
                            <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/55 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                              <PixelUiIcon name="sparkle" size={12} className="mt-0.5 shrink-0" />
                              <span>推理笔录：{clue.deductionNote}</span>
                            </p>
                          </>
                        ) : (
                          <p className="mt-1.5 text-[var(--px-muted)]">
                            前往「{clue.roomLabel}」勘查发光物证或机关即可收录入卷。
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </>
            ) : (
              MANOR_TESTIMONIES.map((t) => {
                const heard = displayTestimonies.includes(t.id);
                return (
                  <div
                    key={t.id}
                    className={`px-card p-2.5 !border-2 ${
                      heard
                        ? '!border-emerald-400/60 shadow-[inset_3px_0_0_0_rgba(52,211,153,0.75)]'
                        : '!border-[var(--px-card-border)]/85 opacity-85'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="paw" size={12} />
                        <span>
                          {t.name} · {t.role}
                        </span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${
                            heard
                              ? 'border-emerald-400/75 bg-emerald-950/80 text-emerald-300'
                              : 'border-amber-400/75 bg-amber-950/75 text-amber-200'
                          }`}
                        >
                          {heard ? '✓ 已核实' : '待勘查'}
                        </span>
                        <span className="px-plate !py-0.5 !text-[10px]">
                          {t.roomLabel}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 text-[var(--px-fg)]">{t.bio}</p>
                    {heard ? (
                      <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/50 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="emote" size={12} className="mt-0.5 shrink-0" />
                        <span>供词：{t.testimony}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                        在「{t.roomLabel}」与该宾客对质即可记录供词。
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: LOBBY PHASE (Spoiler-Free Snowstorm Manor Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    const savedAct = computeCurrentAct(save.discoveredClues, save.completedMinigames);
    const hasInProgressRun =
      (savedClueCount > 0 || save.completedMinigames.length > 0) && !save.cleared;

    return (
      <div
        ref={rootRef}
        data-px-theme="manor"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#070b18] via-[#10182d] to-[#080d19] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          {/* Header with Prominent Top-Left 返回 Button */}
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitManor}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="winter" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                  《{MANOR_LOBBY_META.title}》
                </h1>
                {save.cleared && (
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-xs text-emerald-300">
                    <PixelUiIcon name="check" size={12} />
                    <span>已破案</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-3 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814]">
              <img
                src="./scenes/hd/mystery_snowstorm.webp"
                alt="《暴风雪山庄 · 雪松孤堡》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-36 w-full object-cover sm:h-44 [@media(min-height:461px)_and_(max-height:660px)]:h-32 [@media(max-height:460px)]:h-24"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2.5 left-3">
                <span className="text-xs font-bold tracking-wide text-sky-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {MANOR_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise Mystery Hook */}
            <div className="px-card p-3 text-[13px] leading-relaxed">
              <p>{MANOR_LOBBY_META.premise}</p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(!hasInProgressRun)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Snowflake className="h-4 w-4" />
                <span>
                  {hasInProgressRun
                    ? `继续第 ${savedAct}/5 幕调查`
                    : save.cleared
                      ? '重温密室剧场'
                      : '踏入古堡 · 开始调查'}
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
                <BookOpen className="h-4 w-4" />
                <span>密室卷宗（第 {savedAct}/5 幕）</span>
              </button>
            </div>

            {/* Progressive Disclosure: Suspects & 6 Rooms Drawer (Default Collapsed) */}
            <details className="px-card mt-3 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[var(--px-accent)]" />
                  <span>滞留宾客与 6 处密室房间情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MANOR_TESTIMONIES.map((member) => (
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
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {MANOR_ROOM_ORDER.map((rid) => {
                    const r = MANOR_ROOMS[rid];
                    return (
                      <div
                        key={rid}
                        className="rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center"
                      >
                        <div className="text-xs font-bold text-[var(--px-accent)]">{r.floorTag}</div>
                        <div className="truncate text-xs text-[var(--px-fg)]">{r.name}</div>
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
  // RENDER: ACT 5 FINALE ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="manor"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#171226] via-[#261c2c] to-[#0d101c] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitManor}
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
                  {MANOR_ENDING_META.title}
                </h2>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px]">
                  <PixelUiIcon name="crown" size={11} />
                  <span>{MANOR_ENDING_META.badge}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
            <div className="px-card space-y-1.5 p-3 text-xs leading-relaxed sm:text-sm">
              <p className="text-xs font-bold text-[var(--px-accent)]">{MANOR_ENDING_META.subtitle}</p>
              {MANOR_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">破案进度</div>
                <div className="text-sm font-black text-[var(--px-badge-fg)]">5 / 5 幕通关</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">实感机关</div>
                <div className="text-sm font-black text-[var(--px-accent)]">2 / 2 破解</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">
                  {earnedFirstClearCoins > 0 ? '首次结案奖励' : '已领取首通奖励'}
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
                onClick={() => startInvestigation(true)}
                className="px-btn !min-h-[36px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重温五幕密室剧情
              </button>
              <button
                type="button"
                onClick={handleExitManor}
                className="px-btn px-btn-accent !min-h-[36px] !py-2 !text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回小镇
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (5-Act Thriller Theater & Interactive Mini-Games)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const rawBubbleLeftPct = bubbleAnchor ? (bubbleAnchor.x / MANOR_W) * 100 : 50;
  const bubbleLeftPct = Math.max(24, Math.min(76, rawBubbleLeftPct));
  const rawBubbleBottomPct = bubbleAnchor
    ? ((MANOR_H - bubbleAnchor.y) / MANOR_H) * 100 + 6
    : 36;
  const bubbleBottomPct = Math.min(64, Math.max(22, rawBubbleBottomPct));

  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;

  // Quick-jump destination CTA & recommended doorway direction when exploring a different room than the active objective's target
  const objectiveRoomTarget = resolveManorObjectiveRoom(
    sessionClues,
    completedMinigames,
    cellarUnlocked
  );
  const nextActRoomTarget: ManorRoomId | null =
    objectiveRoomTarget && objectiveRoomTarget !== roomId ? objectiveRoomTarget : null;
  const recommendedDoorSide = caskOpened
    ? null
    : resolveManorDoorSide(roomId, nextActRoomTarget);

  const currentRoomClues = MANOR_CLUES.filter((c) => c.roomId === roomId);
  const currentRoomFoundCount = currentRoomClues.filter((c) => sessionClues.includes(c.id)).length;
  const currentRoomCleared =
    currentRoomClues.length > 0 && currentRoomFoundCount >= currentRoomClues.length;

  return (
    <div
      ref={rootRef}
      data-px-theme="manor"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#060913] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Exit + Dramatic 5-Act Chapter Progress Capsule + Floor Strip) */}
      <header
        ref={headerRef}
        className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden"
      >
        {/* Left: 返回 + 5-Act Chapter Progress Plate + Current-Room Clue Progress */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            title="退出确认（返回大厅或返回小镇）"
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              openNotebook();
            }}
            title="查看五幕剧情进度与密室卷宗 (Tab)"
            className="px-plate min-w-0 shrink cursor-pointer hover:brightness-110"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--px-accent)]" />
            <span className="truncate">{currentActMeta.badge.trim()}</span>
          </button>

          <span
            title={
              currentRoomCleared
                ? `${currentRoom.name}核心物证已全部查清（${currentRoomFoundCount}/${currentRoomClues.length}）`
                : `${currentRoom.name}当前已查明线索 ${currentRoomFoundCount}/${currentRoomClues.length}`
            }
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${
              currentRoomCleared
                ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                : ''
            }`}
          >
            {currentRoomCleared
              ? '✓ 本区已查清'
              : `线索 ${currentRoomFoundCount}/${currentRoomClues.length}`}
          </span>
        </div>

        {/* Center: Quick 6-Room Interconnected Floor Map Strip (Desktop/Tablet) */}
        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          {MANOR_ROOM_ORDER.map((rid) => {
            const r = MANOR_ROOMS[rid];
            const locked = Boolean(r.lockedUntilUpperClues && !cellarUnlocked);
            const active = rid === roomId;
            const roomClue = MANOR_CLUES.find((c) => c.roomId === rid);
            const clueFound = roomClue ? sessionClues.includes(roomClue.id) : false;
            const isActTarget = objectiveRoomTarget === rid && !active && !locked;
            return (
              <button
                key={rid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterRoom(rid)}
                data-active={active}
                className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                } disabled:opacity-60`}
                title={locked ? '完成第 4 幕 23:17 落地钟拼证后解锁' : `前往 ${r.fullTitle}`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : clueFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActTarget ? 'animate-pulse bg-amber-300' : 'bg-amber-400'
                    }`}
                  />
                )}
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Current Room + 提示 + 手账 + 回放 + 工具菜单 */}
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span className="px-plate hidden items-center gap-1 md:inline-flex xl:hidden 2xl:inline-flex">
            <PixelUiIcon name="winter" size={13} />
            <span>{currentRoom.name}</span>
          </span>

          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              handleRequestPuzzleHint();
            }}
            className="px-btn px-btn-accent shrink-0"
            title="获取下一步解谜提示并高亮目标位置 5 秒 (H)"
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
              openNotebook();
            }}
            className="px-btn shrink-0"
            title="查阅雪松古堡密室卷宗 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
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
                <span className={manorDeathCount > 0 ? 'text-rose-300' : ''}>
                  {manorDeathCount}/{MANOR_DEATH_IDS.length}
                </span>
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

      {/* CRISP GOLDEN NEXT-STEP NARRATIVE CUE STRIP */}
      <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-center text-[11px] font-bold [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="inline-flex items-center gap-1 text-[var(--px-badge-fg)]">
            <PixelUiIcon name="play" size={12} />
            <span>{currentActMeta.badge} · 剧场演出中（点击画面或按 Space 继续）</span>
          </span>
        ) : caskOpened ? (
          <span className="inline-flex items-center gap-1 text-amber-300">
            <PixelUiIcon name="sunset" size={12} />
            <span>1896 橡木桶暗室已开！点击下方按钮开启「终局反杀揭秘」</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[var(--px-fg)]">
            <PixelUiIcon name="sparkle" size={12} />
            <span>下一步线索：{currentActMeta.cue}</span>
          </span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT ROOM SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2 py-1 xl:hidden max-md:hidden [@media(max-height:540px)]:hidden">
        {MANOR_ROOM_ORDER.map((rid) => {
          const r = MANOR_ROOMS[rid];
          const locked = Boolean(r.lockedUntilUpperClues && !cellarUnlocked);
          const active = rid === roomId;
          const roomClue = MANOR_CLUES.find((c) => c.roomId === rid);
          const clueFound = roomClue ? sessionClues.includes(roomClue.id) : false;
          const isActTarget = currentActMeta.targetRoom === rid && !active && !locked;
          return (
            <button
              key={rid}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterRoom(rid)}
              data-active={active}
              className={`px-btn shrink-0 !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
              }`}
            >
              <PixelUiIcon
                name={locked ? 'lock' : clueFound ? 'check' : isActTarget ? 'star' : 'compass'}
                size={12}
              />
              <span>{r.name}</span>
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 KOI-DENSITY SNOWSTORM MANOR STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050811] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-sky-400/45 bg-[#070c17] shadow-[0_0_40px_rgba(0,0,0,0.8)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="horror_mystery"
            width={MANOR_W * 2}
            height={MANOR_H * 2}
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
                    : 'border-sky-400/60 bg-[#0a101d]/90 text-sky-100'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* SPEECH BUBBLE & SUBTITLE OVERLAY (containerType: size enables exact cqw + cqh sizing!) */}
          <div className="pointer-events-none absolute inset-0 z-20" style={{ containerType: 'size' }}>
            {/* CRISP FLOATING SPEECH BUBBLE ABOVE ACTIVE SPEAKER (100% full text visible, never clipped!) */}
            {stageMode === 'cutscene' && currentBeat && bubbleMode && (
              <div
                onClick={advanceBeat}
                className="pointer-events-auto absolute z-20 cursor-pointer transition-all duration-150 max-md:portrait:hidden"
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
                  className={`no-scrollbar max-h-[64cqh] overflow-y-auto border-2 px-2.5 py-1.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] ${
                    isNarratorBeat
                      ? 'border-sky-400/70 bg-[#10182d]/95 text-sky-100'
                      : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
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
                      tone={isNarratorBeat ? 'sky' : 'wood'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex items-center justify-between gap-1.5">
                        <span
                          className={`truncate rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                            isNarratorBeat
                              ? 'bg-sky-500/20 text-sky-200'
                              : 'bg-[#3d2210] text-[#fef08a]'
                          }`}
                        >
                          {resolvedSpeakerName}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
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
                    className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#593318] bg-[#fffbeb]"
                    style={{ left: `${bubbleLeftPct}%` }}
                  />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={advanceBeat}
                className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-amber-400/80 bg-[#0d1220]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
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
                    tone="amber"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-amber-300">
                      <span className="truncate">{resolvedSpeakerName}</span>
                      <div className="flex shrink-0 items-center gap-2">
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
                    <p className="mt-1 min-h-[2.6em] text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
                      {typedText}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* DOCKED PORTRAIT VISUAL-NOVEL DIALOGUE & EXPLORE DECK */}
        <div className="hidden max-md:portrait:flex min-h-0 flex-1 w-full flex-col">
          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-sky-400/75 bg-[#0d1220]/96 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/25 pb-2">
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
                    tone={isNarratorBeat ? 'sky' : 'amber'}
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block max-w-full truncate rounded px-2 py-0.5 text-xs font-black ${
                        isNarratorBeat
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-[#3d2210] text-[#fef08a]'
                      }`}
                    >
                      {resolvedSpeakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-sky-200/70 tabular-nums">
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
                <p className="text-[13px] leading-relaxed font-bold break-words whitespace-pre-wrap text-amber-50">
                  {typedText}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-sky-400/25 pt-2">
                <span className="text-[11px] font-bold text-sky-200/65">轻触推进剧情</span>
                <button
                  type="button"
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
              <div className="flex flex-col gap-2 border-2 border-sky-400/50 bg-[#0d1220]/94 p-3 [@media(max-height:500px)]:p-2 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-sky-200">
                    {currentActMeta.badge.trim()} · {currentRoom.name}
                  </span>
                  <span
                    className={`px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] ${
                      currentRoomCleared
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {currentRoomCleared ? (
                      <>
                        <PixelUiIcon name="check" size={11} />
                        <span>本区已查清</span>
                      </>
                    ) : (
                      <span>
                        线索 {currentRoomFoundCount}/{currentRoomClues.length}
                      </span>
                    )}
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-amber-100/90">
                  <PixelUiIcon
                    name={caskOpened ? 'sunset' : 'sparkle'}
                    size={13}
                    className="mt-0.5 shrink-0"
                  />
                  <span>
                    {caskOpened
                      ? '1896 橡木桶暗室已开！点击右下角开启「终局反杀揭秘」。'
                      : `下一步线索：${currentActMeta.cue}`}
                  </span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/20 pt-2 text-[10px] font-bold text-sky-200/70">
                  <span>
                    总线索 {sessionClues.length}/{MANOR_CLUES.length} · 死局 {manorDeathCount}/
                    {MANOR_DEATH_IDS.length}
                  </span>
                  <span>点击房间热点或使用下方按键移动</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Door Buttons + Contextual Inspect / Act Jump) */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">{resolvedSpeakerName || currentRoom.name}</span>
              <span className="shrink-0 text-[var(--px-muted)]">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <StoryBacklogTriggerButton
                count={backlog.count}
                onClick={() => setShowBacklog(true)}
                variant="mystery"
              />
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="px-btn"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="px-btn px-btn-accent"
              >
                <span>{isTypewriterDone ?'继续':'显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Left: Touch Walk D-Pad + Left/Right Door Transitions */}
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
                  onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                  className={`px-btn ${
                    recommendedDoorSide === 'left' ? 'px-btn-accent' : ''
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                  {recommendedDoorSide === 'left' && (
                    <span className="px-plate inline-flex items-center gap-0.5 !py-0 !text-[10px]">
                      <PixelUiIcon name="star" size={10} />
                      <span>推荐</span>
                    </span>
                  )}
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className={`px-btn ${
                    recommendedDoorSide === 'right' ? 'px-btn-accent' : ''
                  }`}
                >
                  {recommendedDoorSide === 'right' && (
                    <span className="px-plate inline-flex items-center gap-0.5 !py-0 !text-[10px]">
                      <PixelUiIcon name="star" size={10} />
                      <span>推荐</span>
                    </span>
                  )}
                  <span className="hidden sm:inline">{rightExit.label} →</span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right: Contextual Investigate / Bonus Cipher / Scene Mechanism / Next Act Room Jump / Finale */}
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              {(roomId === 'hall' || roomId === 'corridor') && (
                <button
                  type="button"
                  onClick={handleOpenRhymeCipher}
                  className={`px-btn ${rhymeCipherSolved ? '' : 'px-btn-accent'}`}
                  title="破解雪山童谣四枚雕花铜牌暗锁（支线密匣 +30 蜜罐币）"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={rhymeCipherSolved ? 'check' : 'book'} size={13} />
                    <span>{rhymeCipherSolved ? '童谣密匣已解' : '童谣铜牌暗锁'}</span>
                  </span>
                </button>
              )}

              {showHints && roomId === 'study' && !bookshelfPulled && (
                <button
                  type="button"
                  onClick={triggerBookshelfMechanism}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>扳动铜狮烛台机关</span>
                </button>
              )}

              {showHints && roomId === 'cellar' && !caskPulled && (
                <button
                  type="button"
                  onClick={() => triggerCaskMechanism('hotspot')}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="treasure" size={13} />
                  <span>扳动 1896 酒桶铜栓</span>
                </button>
              )}

              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {nextActRoomTarget && nextActRoomTarget !== roomId && !caskOpened && (
                <button
                  type="button"
                  onClick={() => enterRoom(nextActRoomTarget)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="compass" size={13} />
                  <span>前往「{MANOR_ROOMS[nextActRoomTarget].name}」→</span>
                </button>
              )}

              {caskOpened && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>终局反杀揭秘</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / COMPACT LANDSCAPE FULLSCREEN FLOATING HUD + ≡ 更多 DROPDOWN MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left minimal floating pill: ← 返回 + current act/room badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-88px)] items-center gap-1">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-float-pill inline-flex shrink-0 items-center gap-0.5 px-2 py-1 text-[11px] font-black"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>返回</span>
          </button>
          <div className="px-plate truncate !py-1 !text-[11px]">
            {currentActMeta.badge.trim()} · {currentRoom.name}
          </div>
        </div>

        {/* Top-Right single ≡ 更多 button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          className={`px-float-pill fixed top-[max(0.375rem,var(--safe-top))] right-[max(0.375rem,var(--safe-right))] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black ${
            mobileMenuOpen ? 'z-[55]' : 'z-30'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name={mobileMenuOpen ? 'quit' : 'menu'} size={13} />
            <span>{mobileMenuOpen ? '收起' : '更多'}</span>
          </span>
        </button>

        {/* Expandable Top-Right Secondary Controls & Room Fast-Travel Menu */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-[#06050c]/75"
              onMouseDown={(e) => {
                backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
              }}
              onClick={(e) => {
                const shouldClose = backdropDownRef.current;
                backdropDownRef.current = false;
                if (shouldClose && e.target === e.currentTarget) setMobileMenuOpen(false);
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="快捷菜单"
              onMouseDown={() => {
                backdropDownRef.current = false;
              }}
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-48px)] w-[min(320px,calc(100%-16px))] space-y-2.5 overflow-x-hidden overflow-y-auto p-2.5 text-xs"
            >
              {/* Narrative Cue + Death Count Badge */}
              <div className="px-card min-w-0 overflow-hidden p-2">
                <div className="flex w-full min-w-0 items-start gap-1 text-[11px] leading-snug font-bold text-[var(--px-badge-fg)]">
                  <PixelUiIcon
                    name={stageMode === 'cutscene' ? 'play' : caskOpened ? 'sunset' : 'sparkle'}
                    size={12}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {stageMode === 'cutscene'
                      ? `${currentActMeta.badge} · 剧场演出中（点击画面继续）`
                      : caskOpened
                        ? '1896 橡木桶暗室已开！点击右下角开启「终局反杀揭秘」'
                        : `下一步线索：${currentActMeta.cue}`}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] ${
                      currentRoomCleared
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {currentRoomCleared
                      ? '✓ 本区已查清'
                      : `线索 ${currentRoomFoundCount}/${currentRoomClues.length}`}
                  </span>
                  <span className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] !text-rose-300">
                    <PixelUiIcon name="skull" size={12} />
                    <span>死局 {manorDeathCount}/{MANOR_DEATH_IDS.length}</span>
                  </span>
                </div>
              </div>

              {/* 6-Room Fast-Travel Grid */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                  <PixelUiIcon name="map" size={12} />
                  <span>古堡房间快速传送</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {MANOR_ROOM_ORDER.map((rid) => {
                    const r = MANOR_ROOMS[rid];
                    const locked = Boolean(r.lockedUntilUpperClues && !cellarUnlocked);
                    const active = rid === roomId;
                    const roomClue = MANOR_CLUES.find((c) => c.roomId === rid);
                    const clueFound = roomClue ? sessionClues.includes(roomClue.id) : false;
                    const isActTarget = objectiveRoomTarget === rid && !active && !locked;
                    return (
                      <button
                        key={rid}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => {
                          enterRoom(rid);
                          setMobileMenuOpen(false);
                        }}
                        data-active={active}
                        className={`px-btn min-w-0 w-full overflow-hidden !justify-start ${
                          active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        } disabled:opacity-55`}
                      >
                        {locked ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : clueFound ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                        ) : isActTarget ? (
                          <PixelUiIcon name="star" size={12} className="shrink-0" />
                        ) : (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                        )}
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Secondary Controls Grid */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                  <PixelUiIcon name="settings" size={12} />
                  <span>探案工具与设置</span>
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
                      handleRequestPuzzleHint();
                      setMobileMenuOpen(false);
                    }}
                    className="px-btn px-btn-accent min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="sparkle" size={13} className="shrink-0" />
                      <span className="truncate">获取提示</span>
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
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openNotebook();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="book" size={13} className="shrink-0" />
                      <span className="truncate">手账（{sessionClues.length}/{MANOR_CLUES.length}）</span>
                    </span>
                  </button>
                  <StoryBacklogTriggerButton
                    count={backlog.count}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowBacklog(true);
                    }}
                    variant="mystery"
                    className="col-span-2 w-full justify-center py-1.5"
                  />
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
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name={muted ? 'mute' : 'volume'} size={13} className="shrink-0" />
                      <span className="truncate">{muted ? '声音关' : '声音开'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmReturnToLobby()}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="books" size={13} className="shrink-0" />
                      <span className="truncate">副本简介</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
                      setMobileMenuOpen(false);
                      handleExitManor();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start !text-rose-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="door" size={13} className="shrink-0" />
                      <span className="truncate">返回小镇</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Floating Minimal Controls (overlaying bottom edge without taking vertical space) */}
        {!activeMinigame &&
          !showNotebook &&
          !showBacklog &&
          !exitConfirmOpen &&
          !showWineTrapPrompt &&
          !activeDeathId &&
          (stageMode === 'cutscene' ? (
          bubbleMode ? (
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 inline-flex items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)]/95 px-2 py-1 shadow-[3px_3px_0_0_rgba(6,5,12,0.8)] max-md:portrait:hidden">
              <span className="font-mono text-[10px] font-black text-[var(--px-fg)]/80 tabular-nums">
                {beatIndex + 1}/{Math.max(1, activeBeats.length)}
              </span>
              <button
                type="button"
                onClick={advanceBeat}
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
            {/* Bottom-Left: Compact Floating Walk & Door Exit Pills */}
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
                      onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                      className={`px-btn !h-8 !px-2 [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:!text-[10px] ${
                        recommendedDoorSide === 'left' ? 'px-btn-accent' : ''
                      }`}
                    >
                      <DoorOpen className="h-3 w-3" />
                      <span>←</span>
                    </button>
                  )}

                  {rightExit && (
                    <button
                      type="button"
                      aria-label={`前往${rightExit.label}`}
                      onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                      className={`px-btn !h-8 !px-2 [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:!text-[10px] ${
                        recommendedDoorSide === 'right' ? 'px-btn-accent' : ''
                      }`}
                    >
                      <span>→</span>
                      <DoorOpen className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom-Right: Contextual Inspect / Cipher / Mechanism / Jump / Finale CTA */}
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(58%,calc(100%-212px))] max-sm:portrait:max-w-[calc(100%-116px)] flex-wrap items-center justify-end gap-1">
              {(roomId === 'hall' || roomId === 'corridor') && (
                <button
                  type="button"
                  onClick={handleOpenRhymeCipher}
                  className={`px-btn ${rhymeCipherSolved ? '' : 'px-btn-accent'}`}
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={rhymeCipherSolved ? 'check' : 'book'} size={13} />
                    <span>{rhymeCipherSolved ? '童谣密匣' : '童谣暗锁'}</span>
                  </span>
                </button>
              )}

              {showHints && roomId === 'study' && !bookshelfPulled && (
                <button
                  type="button"
                  onClick={triggerBookshelfMechanism}
                  className="px-btn px-btn-accent"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>烛台机关</span>
                  </span>
                </button>
              )}

              {showHints && roomId === 'cellar' && !caskPulled && (
                <button
                  type="button"
                  onClick={() => triggerCaskMechanism('hotspot')}
                  className="px-btn px-btn-accent"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="treasure" size={13} />
                    <span>酒桶铜栓</span>
                  </span>
                </button>
              )}

              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span className="max-w-[120px] truncate">{nearbyHotspot.label}</span>
                </button>
              )}

              {nextActRoomTarget && nextActRoomTarget !== roomId && !caskOpened && (
                <button
                  type="button"
                  onClick={() => enterRoom(nextActRoomTarget)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="compass" size={13} />
                  <span>{MANOR_ROOMS[nextActRoomTarget].name} →</span>
                </button>
              )}

              {caskOpened && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>终局揭秘</span>
                </button>
              )}
            </div>
          </>
        ))}
      </div>
      )}

      {renderNotebookModal()}

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        title="暴风雪山庄 · 雪松孤堡"
        entries={backlog.entries}
        theme="mystery"
      />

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
            const shouldClose = backdropDownRef.current;
            backdropDownRef.current = false;
            if (shouldClose && e.target === e.currentTarget) setExitConfirmOpen(false);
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
                返回大厅？当前房间的未结算线索进度将暂存/重置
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
                  onClick={() => {
                    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
                    setExitConfirmOpen(false);
                    handleExitManor();
                  }}
                  className="px-btn !min-h-[34px] !text-rose-200"
                >
                  <span>返回小镇</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmReturnToLobby()}
                  className="px-btn px-btn-accent !min-h-[34px]"
                >
                  <span>确认返回大厅</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Enter]</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1-Step High-Risk Taboo Prompt for Dining Hall Poisoned Blackberry Wine Chalice */}
      {showWineTrapPrompt && (
        <div
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06050c]/80"
          role="dialog"
          aria-modal="true"
          aria-label="禁忌试探：未验毒的黑莓酒杯"
          onMouseDown={(e) => {
            backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const shouldClose = backdropDownRef.current;
            backdropDownRef.current = false;
            if (shouldClose && e.target === e.currentTarget) setShowWineTrapPrompt(false);
          }}
        >
          <div
            data-no-fullscreen="true"
            className="px-modal max-h-[96%] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-black tracking-wide text-rose-300">
                <PixelUiIcon name="warning" size={15} />
                <span className="truncate">禁忌试探 · 未验毒的黑莓酒杯</span>
              </span>
              <span className="px-plate shrink-0 whitespace-nowrap !py-0.5 !text-[10px] !text-rose-300">
                16+ 高危死局
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              <p className="px-card p-3 text-xs leading-relaxed">
                餐桌右端这只银边高脚杯盛满深紫黑莓酒，杯面泛着诡异的猩红光泽，鼻尖隐约飘来一丝微苦的杏仁气味……
                你确定要在未查验杯底残渣前，直接举杯尝一口吗？
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleDrinkPoisonWine}
                  className="px-btn px-btn-accent inline-flex !min-h-[34px] items-center justify-center gap-1.5"
                >
                  <PixelUiIcon name="skull" size={13} />
                  <span>直接喝一口（触发禁忌）</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[1]</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeclinePoisonWine}
                  className="px-btn inline-flex !min-h-[34px] items-center justify-center gap-1.5"
                >
                  <PixelUiIcon name="shield" size={13} />
                  <span>谨慎收手</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[2]</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <HorrorDeathSequenceModal
        deathId={activeDeathId}
        character={character}
        muted={muted}
        onRetry={() => {
          const wasChaseDeath = activeDeathId === 'manor_fireplace_stalker';
          clearAllWalkInputs();
          liveRef.current.playerWalking = false;
          resetHorrorChase(liveRef.current.chase, false);
          if (wasChaseDeath) {
            liveRef.current.playerX = 148;
            liveRef.current.walkTargetX = null;
          }
          setActiveDeathId(null);
          setSavedManorDeaths(
            loadHorrorDeaths().filter((id) => MANOR_DEATH_IDS.includes(id))
          );
        }}
        onExit={handleExitManor}
      />

      <MysteryMinigameModal
        gameId={activeMinigame}
        onComplete={handleMinigameComplete}
        onClose={() => setActiveMinigame(null)}
        muted={muted}
      />
    </div>
  );
}
