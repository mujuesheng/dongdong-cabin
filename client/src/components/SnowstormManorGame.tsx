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
import { addTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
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
  MANOR_FLOOR_Y,
  MANOR_H,
  MANOR_W,
  STUDY_FIREBOX_RECT,
  getManorDoorRect,
  getManorHotspotRect,
  getManorMechanismRects,
  hitTestManorRect,
  renderSnowstormManorRoom,
  type ManorDoorIndicator,
  type ManorRenderState,
} from '../lib/snowstormManorRenderer';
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
  renderHorrorChaseOverlay,
  resetHorrorChase,
  spawnHorrorChaser,
  stepHorrorChase,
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

/** Glowing fireplace hearth mouth in hall — poking it after Act 1 clue awakens the blood-eyed stalker! */
const HALL_FIREPLACE_HAUNT_RECT = { x: 280, y: 192, w: 80, h: 62 };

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
  const radioDone =
    minigames.includes('manor_radio_tuner') ||
    clues.includes('clue_snipped_wire');
  if (radioDone) return 4;
  if (clues.includes('clue_study_draft')) return 3;
  if (clues.includes('clue_hearth_flue') || clues.includes('clue_warm_teacup')) {
    return 2;
  }
  return 1;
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
  const [rhymeCipherSolved, setRhymeCipherSolved] = useState(false);
  const [bookshelfPulled, setBookshelfPulled] = useState(false);
  const [caskPulled, setCaskPulled] = useState(
    () => loadSnowstormManorSave().discoveredClues.includes('clue_hollow_cask')
  );

  // Case File Notebook modal, Mobile Fullscreen Menu, 16+ Taboo Death Traps & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'testimonies'>('clues');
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
  const [muted, setMuted] = useState(false);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveManorState>(createRoomLiveState(MANOR_ROOMS.hall));
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const caskRevealTimerRef = useRef<number | null>(null);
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
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const completedMinigamesRef = useRef<string[]>(completedMinigames);
  completedMinigamesRef.current = completedMinigames;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    showWineTrapPrompt;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentRoom = MANOR_ROOMS[roomId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '东东侦探';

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
    (cue?: ManorSfxCue) => {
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

  const openNotebook = useCallback(() => {
    if (!muted) horrorAudio.playPaperRustle();
    setShowNotebook(true);
  }, [muted]);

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
    if (!muted) {
      horrorAudio.playGlassChime();
      horrorAudio.playTabooWarning();
    }
    setShowWineTrapPrompt(true);
  }, [muted]);

  const triggerChimneyBladeTrap = useCallback(() => {
    const s = liveRef.current;
    cancelCinematicShot(s.cinematicCam);
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
    s.pendingMechanism = null;
    s.playerWalking = false;
    if (!muted) {
      horrorAudio.playTabooWarning();
    }
    setActiveDeathId('manor_chimney_blade');
  }, [muted]);

  // ---- Audio Player Lifecycle (Local BGM with offline fallback) ----
  useEffect(() => {
    bgmPlayerRef.current = new StudioAudioPlayer({ volume: 0.26 });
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
    }
  }, [muted, phase]);

  const handleExitManor = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    if (!muted) horrorAudio.playWoodDoorCreak();
    onExit();
  }, [clearTimers, muted, onExit]);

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

      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: MANOR_FLOOR_Y - 68 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: sp.y - 56 });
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
      pushToast('🕯️ 铜狮烛台机关已扳动，红木书架后的永冬烟道暗格保持敞开。', 'info', 2600);
      return;
    }
    s.playerHopTimer = 0.24;
    s.playerHopDuration = 0.24;
    s.bookshelfPulled = true;
    bookshelfPulledRef.current = true;
    setBookshelfPulled(true);

    if (!muted) {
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
    pushToast('🕯️ 铜狮烛台机关已扳动！红木书架后露出烟道滑轮与 1896 密格！', 'unlock', 3800);
  }, [muted, pushToast]);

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
    if (!muted) {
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
  }, [muted]);

  // ---- Room Transition ----
  const enterRoom = useCallback(
    (
      nextRoomId: ManorRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = MANOR_ROOMS[nextRoomId];
      if (target.lockedUntilUpperClues && !cellarUnlockedRef.current) {
        pushToast(
          '🔒 先完成第 3 幕「104.2MHz短波电台」与第 4 幕「23:17落地钟拼证」，即可开启酒窖石闸！',
          'info',
          3400
        );
        return;
      }

      cancelCinematicShot(liveRef.current.cinematicCam);
      const escapedChase = resetHorrorChase(liveRef.current.chase, !opts.silent);

      if (caskRevealTimerRef.current !== null) {
        window.clearTimeout(caskRevealTimerRef.current);
        caskRevealTimerRef.current = null;
      }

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
          '💨 砰！你猛地甩上橡木房门，门外血眼诡异的嘶吼戛然而止——追逐已摆脱，壁炉诡异已重置！',
          'unlock',
          3800
        );
      } else if (!opts.silent) {
        if (!muted) horrorAudio.playWoodDoorCreak();
        pushToast(`❄️ 进入 ${target.fullTitle}`, 'info', 2200);
      }
    },
    [applyBeatChoreography, muted, pushToast, triggerCellarHatchReveal]
  );

  // ---- Start Story Exploration Run ----
  const startInvestigation = useCallback(
    (resetSession: boolean) => {
      clearTimers();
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
      const isCaskOpen = initialClues.includes('clue_hollow_cask');
      const isRhymeSolved = initialMinigames.includes('manor_rhyme_cipher');
      rhymeCipherSolvedRef.current = isRhymeSolved;
      setRhymeCipherSolved(isRhymeSolved);
      hintPulseUntilRef.current = 0;
      cellarUnlockedRef.current = isCellarOpen;
      pendingCellarHatchRevealRef.current = false;
      cellarHatchOpenRef.current = isCellarOpen ? 1 : 0;
      cellarHatchRevealedRef.current = isCellarOpen;
      bookshelfPulledRef.current = false;
      setBookshelfPulled(false);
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
          bookshelfPulled: false,
          cellarHatchOpen: isCellarOpen ? 1 : 0,
          caskPulled: isCaskOpen,
          horrorIntensity: initialHorror,
        }
      );
      setRoomId('hall');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setMobileMenuOpen(false);
      setShowWineTrapPrompt(false);
      setActiveDeathId(null);
      setPhase('playing');

      if (resetSession || (initialClues.length === 0 && initialMinigames.length === 0)) {
        launchCutscene(MANOR_INTRO_BEATS, 'intro', null);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumeAct = computeCurrentAct(initialClues, initialMinigames);
        pushToast(`📖 继续调查：${MANOR_ACTS[resumeAct].badge}`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, launchCutscene, pushToast]
  );

  // ---- Launch Act 5 Ultimate Counter-Trap Finale ----
  const startDawnFinale = useCallback(() => {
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
    const { save: updated, isFirstClear } = recordSnowstormManorClear();
    setSave(updated);
    setSessionClues(updated.discoveredClues);
    sessionCluesRef.current = updated.discoveredClues;
    setCompletedMinigames(updated.completedMinigames);
    completedMinigamesRef.current = updated.completedMinigames;

    if (isFirstClear) {
      addTownHoneyCoins(MANOR_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(MANOR_LOBBY_META.firstClearReward);
      onCleared?.();
    } else {
      setEarnedFirstClearCoins(0);
    }

    soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.45, 44);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      setPhase('ending');
    }, 950);
  }, [onCleared]);

  // ---- Handle Tactile Mini-Game Completion ----
  const handleMinigameComplete = useCallback(
    (gameId: MysteryMinigameId) => {
      setActiveMinigame(null);

      // Persist minigame completion
      const nextGames = completedMinigamesRef.current.includes(gameId)
        ? completedMinigamesRef.current
        : [...completedMinigamesRef.current, gameId];
      setCompletedMinigames(nextGames);
      completedMinigamesRef.current = nextGames;
      setSave(recordSnowstormManorMinigame(gameId));

      if (gameId === 'manor_radio_tuner') {
        if (!sessionCluesRef.current.includes('clue_snipped_wire')) {
          const nextClues = [...sessionCluesRef.current, 'clue_snipped_wire'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordSnowstormManorClue('clue_snipped_wire'));
        }
        koiRef.current?.burst(0.45, 0.42, '#38bdf8', { count: 26, speed: 125 });
        pushToast('📻 104.2 MHz 短波密电破译成功！高能反转触发！', 'unlock', 3800);
        launchCutscene(RADIO_TWIST_BEATS, 'radio_twist', null);
        return;
      }

      if (gameId === 'manor_rhyme_cipher') {
        const firstSolve = !rhymeCipherSolvedRef.current;
        rhymeCipherSolvedRef.current = true;
        setRhymeCipherSolved(true);
        if (firstSolve) {
          addTownHoneyCoins(30);
        }
        if (!muted) {
          horrorAudio.playLockUnlock();
        }
        koiRef.current?.burst(0.5, 0.45, '#fbbf24', { count: 28, speed: 130 });
        pushToast(
          firstSolve
            ? '📜 童谣密匣解锁！+30 🍯 暗格手记：「黑莓毒酿先落杯，23:17金簪伪停钟，烟道铜丝拉内闩，1896空桶藏伯爵！」'
            : '📜 童谣密匣已重温！暗格手记：「毒酒→停钟→烟道丝→1896空桶，四幕杀局尽在雪山童谣！」',
          'unlock',
          5600
        );
        return;
      }

      if (gameId === 'manor_clock_deduction') {
        if (!sessionCluesRef.current.includes('clue_frozen_clock')) {
          const nextClues = [...sessionCluesRef.current, 'clue_frozen_clock'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
          setSave(recordSnowstormManorClue('clue_frozen_clock'));
        }
        const alreadyOpenedHatch =
          cellarHatchRevealedRef.current || cellarHatchOpenRef.current >= 0.92;
        cellarUnlockedRef.current = true;
        if (!alreadyOpenedHatch) {
          pendingCellarHatchRevealRef.current = true;
          cellarHatchOpenRef.current = 0;
        }
        koiRef.current?.burst(0.42, 0.42, '#fbbf24', { count: 30, speed: 135 });
        pushToast('🕰️ 23:17 时间诡计已撕穿！《雪山六兽童谣》应验，地下酒窖石闸轰然开启！', 'unlock', 4200);
        launchCutscene(CLOCK_CONFRONTATION_BEATS, 'clock_confrontation', null);
      }
    },
    [launchCutscene, muted, pushToast]
  );

  // ---- Progressive Puzzle Hint Button Handler (5s Strong Wayfinder Pulse + Contextual Toast) ----
  const handleRequestPuzzleHint = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (!muted) horrorAudio.playButtonPress();
    hintPulseUntilRef.current = performance.now() + 5000;

    if (stageModeRef.current === 'cutscene') {
      pushToast('💡 提示：当前正处于剧场演出中，点击画面或按 Space 继续剧情！', 'info', 3400);
      return;
    }

    if (sessionCluesRef.current.includes('clue_hollow_cask')) {
      pushToast('💡 提示：1896 橡木桶已开启！点击右下角「🌅 终局反杀揭秘」按钮揭晓真相！', 'clue', 5000);
      return;
    }

    const actNum = computeCurrentAct(sessionCluesRef.current, completedMinigamesRef.current);
    const actMeta = MANOR_ACTS[actNum];
    const curRoomId = liveRef.current.roomId;
    const targetRoom: ManorRoomId | null =
      actMeta.targetRoom !== 'cellar' || cellarUnlockedRef.current ? actMeta.targetRoom : null;

    if (targetRoom && targetRoom !== curRoomId) {
      if (targetRoom === 'cellar' && curRoomId === 'hall' && cellarUnlockedRef.current) {
        pushToast(
          '💡 提示（第 5/5 幕）：地窖暗门已在「壁炉暖厅」右侧开启！点击闪烁的「地下酒窖暗门」或右下角快捷按钮进入酒窖！',
          'clue',
          5200
        );
        return;
      }
      const side = resolveManorDoorSide(curRoomId, targetRoom);
      const dirHint =
        side === 'left' ? '走左侧房门 ←' : side === 'right' ? '走右侧房门 →' : '沿走廊前往';
      pushToast(
        `💡 提示（第 ${actNum}/5 幕）：下一关键线索在「${MANOR_ROOMS[targetRoom].fullTitle}」——请${dirHint}，或点击右下角「前往」快捷直达！`,
        'clue',
        5200
      );
      return;
    }

    switch (actNum) {
      case 1:
        pushToast(
          '💡 提示（第 1/5 幕）：已在「壁炉暖厅」！点击中央「🔥 壁炉烟道刮痕」（或左往宴会厅查验黑莓酒渍）推进剧情！',
          'clue',
          5200
        );
        break;
      case 2:
        pushToast(
          bookshelfPulledRef.current
            ? '💡 提示（第 2/5 幕）：烟道暗刃已解除！点击中央「⌚ 内碎怀表与冷风壁炉」收录关键物证！'
            : '💡 提示（第 2/5 幕）：点击桌前「⌚ 内碎怀表与冷风壁炉」推进主线；右侧「🕯️ 铜狮烛台」可先解除烟道陷阱！',
          'clue',
          5200
        );
        break;
      case 3:
        pushToast(
          '💡 提示（第 3/5 幕）：已在「电报观星阁楼」！点击中央「📻 修复短波电台」接通铜线并调频至 104.2 MHz！',
          'clue',
          5200
        );
        break;
      case 4:
        pushToast(
          '💡 提示（第 4/5 幕）：已在「二楼钟塔回廊」！点击左侧「🕰️ 23:17 落地钟机关」拔出金簪并拼证指认真凶！',
          'clue',
          5200
        );
        break;
      case 5:
      default:
        pushToast(
          '💡 提示（第 5/5 幕）：已在「地下橡木酒窖」！点击中央「🛢️ 推开 1896 橡木桶」（或先拉桶侧铜栓）触发终局反杀！',
          'clue',
          5200
        );
        break;
    }
  }, [muted, pushToast]);

  // ---- Trigger Hotspot (Clue Inspection, Suspect Interrogation, or Mini-game!) ----
  const startHotspotCutscene = useCallback(
    (hs: ManorHotspotDef) => {
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.pendingMechanism = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      koiRef.current?.burst(
        hs.x / MANOR_W,
        Math.max(0.2, hs.y / MANOR_H),
        hs.kind === 'suspect' ? '#38bdf8' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      // Material-accurate 16+ foley SFX per physical object inspected
      if (!muted) {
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
        if (!studyDoneRef.current || !radioDoneRef.current) {
          launchCutscene(CLOCK_PRELIM_BEATS, 'clock_prelim', hs);
          return;
        }
        launchCutscene(CLOCK_LEADIN_BEATS, 'clock_leadin', hs);
        return;
      }

      launchCutscene(hs.beats, 'hotspot', hs);
    },
    [launchCutscene, muted]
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
          pushToast('🛢️ 1896 橡木桶密室已滑开，伯爵真影正守候在桶室前！', 'info', 2600);
        }
        return;
      }
      s.playerHopTimer = 0.24;
      s.playerHopDuration = 0.24;
      s.caskPulled = true;
      s.hollowCaskOpened = true;
      caskPulledRef.current = true;
      setCaskPulled(true);

      if (!muted) {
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

      if (afterAction === 'finale') {
        caskRevealTimerRef.current = window.setTimeout(() => {
          caskRevealTimerRef.current = null;
          startDawnFinale();
        }, 2580);
      } else if (afterAction === 'hotspot') {
        caskRevealTimerRef.current = window.setTimeout(() => {
          caskRevealTimerRef.current = null;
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
    [muted, pushToast, startDawnFinale, startHotspotCutscene]
  );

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
      pushToast('📖 进入第 4/5 幕！速返「二楼 · 钟塔回廊」拆解 23:17 落地钟！', 'clue', 3800);
      return;
    }

    if (cutsceneOrigin === 'clock_confrontation') {
      setActiveHotspot(null);
      if (pendingCellarHatchRevealRef.current) {
        enterRoom('hall', { silent: true });
        pushToast('🗝️ 壁炉厅地窖暗门已轰然滑开！步入「地下 · 橡木酒窖密道」展开终局反杀！', 'unlock', 4500);
      } else {
        setStageMode('explore');
        pushToast('🗝️ 进入第 5/5 幕！直冲「地下 · 橡木酒窖密道」展开终局反杀！', 'unlock', 4200);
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
          pushToast(`🔍 案卷收录：${clueMeta.emoji} ${clueMeta.title}`, 'clue', 3200);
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
          pushToast(`💬 已录供词：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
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
    pushToast,
    startDawnFinale,
    triggerCaskMechanism,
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
      if (activeMinigame !== null || activeDeathId !== null) return;

      if (e.key === 'Escape') {
        if (showWineTrapPrompt) {
          setShowWineTrapPrompt(false);
          return;
        }
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          return;
        }
        if (showNotebook) {
          setShowNotebook(false);
          return;
        }
        if (phaseRef.current === 'lobby') {
          e.preventDefault();
          handleExitManor();
          return;
        }
      }

      if (phaseRef.current !== 'playing') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        setShowNotebook((v) => {
          if (!v && !muted) horrorAudio.playPaperRustle();
          return !v;
        });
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
        s.pendingExitRoom = null;
        s.pendingMechanism = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingMechanism = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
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
    handleExitManor,
    mobileMenuOpen,
    muted,
    showNotebook,
    showWineTrapPrompt,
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
      const room = MANOR_ROOMS[s.roomId];

      // 1. Player movement & hop arc (panic sprint boost when fleeing a chase!)
      const chaseActive =
        s.chase.phase === 'emerging' || s.chase.phase === 'chasing';
      const moveSpeed = chaseActive ? 215 : 176;
      const walkSpeed = chaseActive ? 225 : 192;
      let moveDir = 0;
      if (stageModeRef.current === 'explore' && !modalOpenRef.current) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(58, Math.min(582, s.playerX + moveDir * moveSpeed * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
        // Auto-escape through left/right doorway if player sprints all the way into the door while chased!
        if (chaseActive) {
          for (const ex of room.exits) {
            const doorX = ex.side === 'left' ? 68 : 572;
            if (Math.abs(s.playerX - doorX) <= 14) {
              enterRoom(ex.targetRoom, { fromSide: ex.side });
              break;
            }
          }
        }
      } else if (s.walkTargetX !== null && !modalOpenRef.current) {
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
        for (const h of room.hotspots) {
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
      if (stageModeRef.current === 'explore' && !modalOpenRef.current) {
        const chaseRes = stepHorrorChase(s.chase, dt, s.playerX, 246, s.roomId);
        if (chaseRes === 'caught') {
          cancelCinematicShot(s.cinematicCam);
          s.walkTargetX = null;
          s.keyLeft = false;
          s.keyRight = false;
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
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: StoryRenderActor[] = s.actors.filter((a) => a.visible);
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(activeBeats[beatIndex] && activeBeats[beatIndex].speakerId === 'player');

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
            character,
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
                    emoji: h.emoji,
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
            const actMetaLive = MANOR_ACTS[actNumLive];
            const caskOpenedLive = sessionCluesRef.current.includes('clue_hollow_cask');
            const targetRoomLive: ManorRoomId | null = caskOpenedLive
              ? null
              : actMetaLive.targetRoom !== 'cellar' || cellarUnlockedRef.current
                ? actMetaLive.targetRoom
                : null;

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
              const nextClueOrMini = room.hotspots.find((h) => {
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
                  s.caskSlide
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
                    s.caskSlide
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

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeBeats,
    beatIndex,
    character,
    enterRoom,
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
    // Classic pixel-horror room stalker: poking the hall fireplace hearth after Act 1 clue awakens the blood-eyed stalker!
    if (
      s.roomId === 'hall' &&
      sessionCluesRef.current.includes('clue_hearth_flue') &&
      s.chase.phase === 'idle'
    ) {
      pushCandidate(92, HALL_FIREPLACE_HAUNT_RECT, 8, {
        kind: 'haunt_fireplace',
        rect: HALL_FIREPLACE_HAUNT_RECT,
      });
    }

    // 3. Hotspots: Unsolved mini-game triggers (Tier 100) > unexamined clues (85) > unexamined suspects (80) > examined (40)
    for (const h of room.hotspots) {
      const fitted = getManorHotspotRect(
        h.id,
        h.kind,
        { x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h },
        visibleActors,
        s.caskSlide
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

      pushCandidate(prio, fitted, 7, { kind: 'hotspot', hotspot: h, rect: fitted });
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
      case 'hotspot':
        s.hoveredHotspotId = target.hotspot.id;
        break;
      default:
        s.hoveredHotspotId = null;
        break;
    }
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
    if (s.cinematicCam.active) return;

    const target = resolveCanvasTarget(pt);
    if (target) {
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
          pushToast('🕯️ 铜狮烛台机关已扳动，红木书架暗道正敞开着。', 'info', 2400);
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
          pushToast('🛢️ 1896 橡木桶铜栓已拉开，酒桶密室已敞开。', 'info', 2400);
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
        // Ensure player isn't standing directly on top of the fireplace spawn point
        if (Math.abs(s.playerX - 320) < 62) {
          s.playerX = s.playerX < 320 ? 236 : 404;
        }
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
          bannerText: '🩸 血眼诡异从壁炉爬出！快逃向左右房门离开当前场景！',
        });
        pushToast('🩸 壁炉火焰骤灭！一个眼睛流血的诡异正嘶吼着向你扑来——快逃出房间！', 'info', 3400);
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

  // ---- Shared 📖 雪松古堡案卷与供词弹窗 ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-amber-500/60 bg-slate-950 text-amber-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-amber-500/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                📖 雪松古堡密室卷宗 · {currentActMeta.badge}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-950/75 px-2 py-1 text-xs font-black text-amber-100 hover:bg-amber-900"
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
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🔍 现场物证（{sessionClues.length}/{MANOR_CLUES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('testimonies')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'testimonies'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🐾 嫌疑人供词（{sessionTestimonies.length}/{MANOR_TESTIMONIES.length}）
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? MANOR_CLUES.map((clue) => {
                  const found = sessionClues.includes(clue.id);
                  return (
                    <div
                      key={clue.id}
                      className={`rounded-lg border p-2.5 ${
                        found
                          ? 'border-amber-400/50 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/40 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-amber-200">
                          {found
                            ? `${clue.emoji} 物证 #${clue.index} · ${clue.title}`
                            : `🔒 物证 #${clue.index} · 待勘查`}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {clue.roomLabel}
                        </span>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-slate-200">{clue.summary}</p>
                          <p className="mt-1 rounded bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200">
                            💡 推理笔录：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          前往「{clue.roomLabel}」勘查发光物证或机关即可收录入卷。
                        </p>
                      )}
                    </div>
                  );
                })
              : MANOR_TESTIMONIES.map((t) => {
                  const heard = sessionTestimonies.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className={`rounded-lg border p-2.5 ${
                        heard
                          ? 'border-sky-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-sky-200">
                          🐾 {t.name} · {t.role}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {t.roomLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{t.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 rounded bg-sky-950/55 px-2 py-1 text-[11px] text-sky-100">
                          💬 供词：{t.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{t.roomLabel}」与该宾客对质即可记录供词。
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
  // RENDER: LOBBY PHASE (Spoiler-Free Snowstorm Manor Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    const savedAct = computeCurrentAct(save.discoveredClues, save.completedMinigames);
    const hasInProgressRun =
      (savedClueCount > 0 || save.completedMinigames.length > 0) &&
      !save.cleared &&
      savedClueCount < MANOR_CLUES.length;

    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#070b18] via-[#10182d] to-[#080d19] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-sky-400/40 bg-slate-950/92 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 退出山庄 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitManor}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 shadow hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>退出山庄</span>
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950 text-xl">
                ❄️
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-100 sm:text-xl">
                    《{MANOR_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                      ✓ 已破案
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">{MANOR_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Mystery Hook */}
          <div className="mt-3 rounded-xl border border-sky-400/30 bg-gradient-to-r from-slate-900/95 via-[#131d36] to-amber-950/45 p-3 text-xs leading-relaxed text-slate-100">
            <p>{MANOR_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MANOR_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                >
                  ❄️ {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Spoiler-Free 5-Suspect Cast Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <Users className="h-3.5 w-3.5 text-sky-300" />
              <span>暴雪孤堡滞留宾客（5 位关键人物 · 零剧透档案）</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {MANOR_TESTIMONIES.map((member) => (
                <div
                  key={member.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-200">{member.name}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-200">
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
              onClick={() => startInvestigation(!hasInProgressRun)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400/85 bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Snowflake className="h-4 w-4" />
              <span>
                {hasInProgressRun
                  ? `继续第 ${savedAct}/5 幕调查`
                  : save.cleared
                    ? '重温五幕密室剧场'
                    : '踏入雪松古堡 · 开启第 1 幕'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookTab('clues');
                setShowNotebook(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-slate-800"
            >
              <BookOpen className="h-4 w-4" />
              <span>📖 查阅密室卷宗（第 {savedAct}/5 幕）</span>
            </button>
          </div>

          {/* 6 Interconnected Rooms Preview Strip */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {MANOR_ROOM_ORDER.map((rid) => {
              const r = MANOR_ROOMS[rid];
              return (
                <div
                  key={rid}
                  className="rounded-lg border border-slate-800 bg-slate-900/75 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-sky-300">{r.floorTag}</div>
                  <div className="truncate text-[10px] text-slate-200">{r.name}</div>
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
  // RENDER: ACT 5 FINALE ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#171226] via-[#261c2c] to-[#0d101c] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-slate-900 via-[#1f192b] to-slate-950 p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitManor}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>退出山庄</span>
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/60 bg-slate-900 text-2xl">
                {MANOR_ENDING_META.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-amber-200 sm:text-xl">
                    {MANOR_ENDING_META.title}
                  </h2>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    🏅 {MANOR_ENDING_META.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{MANOR_ENDING_META.subtitle}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
            {MANOR_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">破案进度</div>
              <div className="text-sm font-black text-amber-300">5 / 5 幕通关</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">实感机关</div>
              <div className="text-sm font-black text-sky-300">2 / 2 破解</div>
            </div>
            <div className="rounded-lg border border-amber-500/45 bg-amber-950/45 p-2 text-center">
              <div className="text-[10px] text-amber-200">
                {earnedFirstClearCoins > 0 ? '首次结案奖励' : '已领取首通奖励'}
              </div>
              <div className="text-sm font-black text-amber-300">
                {earnedFirstClearCoins > 0 ? `+${earnedFirstClearCoins} 🍯` : '✓ 200 🍯'}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startInvestigation(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/55 bg-slate-900 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重温五幕密室剧情
            </button>
            <button
              type="button"
              onClick={handleExitManor}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-400 to-yellow-300 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-105"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回小镇
            </button>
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
  const bubbleBottomPct = Math.min(48, Math.max(18, rawBubbleBottomPct));

  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;

  // Quick-jump destination CTA & recommended doorway direction when exploring a different room than the active act's target
  const nextActRoomTarget: ManorRoomId | null =
    currentActMeta.targetRoom !== roomId &&
    (currentActMeta.targetRoom !== 'cellar' || cellarUnlocked)
      ? currentActMeta.targetRoom
      : null;
  const recommendedDoorSide = caskOpened
    ? null
    : resolveManorDoorSide(roomId, nextActRoomTarget);

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#060913] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Exit + Dramatic 5-Act Chapter Progress Capsule + Floor Strip) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {/* Left: Prominent 退出山庄 + 5-Act Chapter Progress Capsule */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitManor}
            title="退出暴风雪山庄并返回"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/75 bg-amber-950/85 px-2.5 py-1 font-black text-amber-100 hover:bg-amber-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>退出山庄</span>
          </button>

          <button
            type="button"
            onClick={openNotebook}
            title="查看五幕剧情进度与密室卷宗 (Tab)"
            className="inline-flex min-w-0 shrink items-center gap-1.5 rounded-full border border-amber-400/70 bg-gradient-to-r from-amber-950/90 via-amber-900/70 to-slate-900/90 px-2.5 py-0.5 font-black text-amber-100 shadow-sm hover:brightness-110"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">{currentActMeta.badge.replace(/^📖\s*/, '')}</span>
          </button>

          <span
            title="16+ 禁忌死局收录进度（宴会厅黑莓毒酒杯 / 书房烟道暗刃 / 壁炉血眼诡异追逐）"
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${
              manorDeathCount > 0
                ? 'border-rose-500/75 bg-rose-950/90 text-rose-200'
                : 'border-rose-900/60 bg-slate-900/90 text-rose-300/80'
            }`}
          >
            <span>💀 死局 {manorDeathCount}/{MANOR_DEATH_IDS.length}</span>
          </span>
        </div>

        {/* Center: Quick 6-Room Interconnected Floor Map Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 xl:flex">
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
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : locked
                      ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                      : isActTarget
                        ? 'border-amber-400/80 bg-amber-950/70 text-amber-200 animate-pulse'
                        : clueFound
                          ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/50'
                } disabled:opacity-60`}
                title={locked ? '完成第 4 幕 23:17 落地钟拼证后解锁' : `前往 ${r.fullTitle}`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : clueFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                )}
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Current Room Tag + Compact Case File + Mute + Lobby */}
        <div className="flex shrink-0 items-center gap-1">
          <span className="hidden rounded-md border border-sky-400/40 bg-sky-950/80 px-2 py-0.5 font-bold text-sky-100 md:inline">
            ❄️ {currentRoom.name}
          </span>

          <button
            type="button"
            onClick={() => setShowWayfinder((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-bold transition ${
              showWayfinder
                ? 'border-amber-400/80 bg-amber-950/85 text-amber-200 shadow-sm'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
            title={showWayfinder ? '隐藏画面路标与目标指引' : '显示画面路标与目标指引'}
          >
            <span>🧭 指引</span>
          </button>

          <button
            type="button"
            onClick={handleRequestPuzzleHint}
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-gradient-to-r from-amber-950/90 to-yellow-950/80 px-2 py-1 font-bold text-amber-200 shadow-sm transition hover:brightness-115"
            title="获取下一步解谜提示并高亮目标位置 5 秒"
          >
            <span>💡 提示</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-bold transition ${
              showHints
                ? 'border-cyan-400/80 bg-gradient-to-r from-cyan-950/90 to-amber-950/85 text-amber-200 shadow-sm'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
            title={showHints ? '隐藏场景线索与机关提示框' : '显示场景线索与机关提示框'}
          >
            <span>🔍 提示框</span>
          </button>

          <button
            type="button"
            onClick={openNotebook}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-amber-200 hover:border-amber-400/60"
            title="查阅雪松古堡密室卷宗 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">卷宗</span>
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-200 hover:bg-slate-800"
            title={muted ? '开启音乐与音效' : '静音'}
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              clearTimers();
              cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
              setActiveMinigame(null);
              setPhase('lobby');
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-300 hover:bg-slate-800"
          >
            简介
          </button>
        </div>
      </header>

      {/* CRISP GOLDEN NEXT-STEP NARRATIVE CUE STRIP */}
      <div className="shrink-0 border-b border-amber-500/25 bg-gradient-to-r from-[#111424] via-[#1c1a2e] to-[#111424] px-3 py-1 text-center text-[11px] font-bold [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="text-sky-200">
            🎬 {currentActMeta.badge} · 剧场演出中（点击画面或按 Space 继续）
          </span>
        ) : caskOpened ? (
          <span className="text-amber-200">
            🌅 1896 橡木桶暗室已开！点击下方按钮开启「终局反杀揭秘」
          </span>
        ) : (
          <span className="text-amber-200">
            ✦ 下一步线索：{currentActMeta.cue}
          </span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT ROOM SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800/60 bg-slate-950/90 px-2 py-1 xl:hidden max-md:hidden [@media(max-height:540px)]:hidden">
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
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : locked
                    ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                    : isActTarget
                      ? 'border-amber-400/80 bg-amber-950/70 text-amber-200'
                      : clueFound
                        ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {locked ? '🔒' : clueFound ? '✓' : isActTarget ? '★' : '•'} {r.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 KOI-DENSITY SNOWSTORM MANOR STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050811] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)]:p-0">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-sky-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.8)] max-md:w-[min(100vw,calc(100dvh*16/9))] max-md:max-h-dvh max-md:rounded-none max-md:border-0 [@media(max-height:540px)]:w-[min(100vw,calc(100dvh*16/9))] [@media(max-height:540px)]:max-h-dvh [@media(max-height:540px)]:rounded-none [@media(max-height:540px)]:border-0"
          style={{ containerType: 'inline-size' }}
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
                    : 'border-sky-400/60 bg-slate-950/90 text-sky-100'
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
                className="pointer-events-auto absolute z-20 cursor-pointer transition-all duration-150"
                style={
                  isNarratorBeat || !bubbleAnchor
                    ? {
                        left: '50%',
                        top: '8%',
                        transform: 'translateX(-50%)',
                        width: 'min(420px, 84cqw)',
                      }
                    : {
                        left: `${bubbleLeftPct}%`,
                        bottom: `${bubbleBottomPct}%`,
                        transform: 'translateX(-50%)',
                        maxWidth: 'min(340px, 66cqw)',
                        minWidth: 'min(164px, 38cqw)',
                      }
                }
              >
                <div
                  className={`no-scrollbar max-h-[64cqh] overflow-y-auto rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.65)] ${
                    isNarratorBeat
                      ? 'border-sky-400/70 bg-[#10182d]/95 text-sky-100'
                      : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
                  }`}
                  style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                >
                  <div className="mb-0.5 flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                        isNarratorBeat
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-[#3d2210] text-[#fef08a]'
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
                  <div className="mx-auto -mt-0.5 h-2 w-2 rotate-45 border-r-2 border-b-2 border-[#593318] bg-[#fffbeb]" />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={advanceBeat}
                className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto rounded-xl border-2 border-amber-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
              >
                <div className="flex items-center justify-between text-xs font-black text-amber-300">
                  <span>{resolvedSpeakerName}</span>
                  <span className="text-[10px] text-slate-400">
                    {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
                  {typedText}
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Door Buttons + Contextual Inspect / Act Jump) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-amber-200/90">
              <span className="truncate">{resolvedSpeakerName || currentRoom.name}</span>
              <span className="shrink-0 text-slate-400">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400/60"
              >
                <MessageCircle className="h-3.5 w-3.5 text-amber-300" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/80 bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-amber-400 active:text-slate-950"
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-amber-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    recommendedDoorSide === 'left'
                      ? 'animate-pulse border-amber-400 bg-amber-950/85 text-amber-100 ring-2 ring-amber-400/75 hover:bg-amber-900/90'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60'
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                  {recommendedDoorSide === 'left' && (
                    <span className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950">
                      ★ 推荐路线
                    </span>
                  )}
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    recommendedDoorSide === 'right'
                      ? 'animate-pulse border-amber-400 bg-amber-950/85 text-amber-100 ring-2 ring-amber-400/75 hover:bg-amber-900/90'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60'
                  }`}
                >
                  {recommendedDoorSide === 'right' && (
                    <span className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950">
                      ★ 推荐路线
                    </span>
                  )}
                  <span className="hidden sm:inline">{rightExit.label} →</span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                </button>
              )}
            </div>

            {/* Right: Contextual Investigate / Bonus Cipher / Scene Mechanism / Next Act Room Jump / Finale */}
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              {(roomId === 'hall' || roomId === 'corridor') && (
                <button
                  type="button"
                  onClick={() => {
                    if (!muted) horrorAudio.playButtonPress();
                    setActiveMinigame('manor_rhyme_cipher');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                    rhymeCipherSolved
                      ? 'border-emerald-400/65 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80'
                      : 'border-rose-400/75 bg-gradient-to-r from-rose-950/90 via-amber-950/85 to-slate-900 text-amber-100 shadow-sm hover:brightness-110'
                  }`}
                  title="破解雪山童谣四枚雕花铜牌暗锁（支线密匣 +30 🍯）"
                >
                  <span>{rhymeCipherSolved ? '✓ 童谣密匣已解' : '📜 童谣铜牌暗锁'}</span>
                </button>
              )}

              {showHints && roomId === 'study' && !bookshelfPulled && (
                <button
                  type="button"
                  onClick={triggerBookshelfMechanism}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-sky-300 bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-md transition hover:brightness-105"
                >
                  <span>🕯️</span>
                  <span>扳动铜狮烛台机关</span>
                </button>
              )}

              {showHints && roomId === 'cellar' && !caskPulled && (
                <button
                  type="button"
                  onClick={() => triggerCaskMechanism('hotspot')}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-md transition hover:brightness-105"
                >
                  <span>🛢️</span>
                  <span>扳动 1896 酒桶铜栓</span>
                </button>
              )}

              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.minigameId
                      ? 'border-amber-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-300 hover:brightness-105'
                      : nearbyHotspot.kind === 'suspect'
                        ? 'border-sky-300 bg-sky-300 hover:bg-sky-200'
                        : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {nextActRoomTarget && nextActRoomTarget !== roomId && !caskOpened && (
                <button
                  type="button"
                  onClick={() => enterRoom(nextActRoomTarget)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105 ${
                    nextActRoomTarget === 'cellar'
                      ? 'border-emerald-300 bg-gradient-to-r from-emerald-400 to-teal-300'
                      : 'border-amber-300 bg-gradient-to-r from-amber-400 to-yellow-300'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>前往「{MANOR_ROOMS[nextActRoomTarget].name}」→</span>
                </button>
              )}

              {caskOpened && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 终局反杀揭秘</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / COMPACT LANDSCAPE FULLSCREEN FLOATING HUD + ≡ 更多 DROPDOWN MENU */}
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left minimal floating pill: ← 离开 + current act/room badge */}
        <div className="fixed top-1.5 left-1.5 z-30 flex max-w-[calc(100vw-88px)] items-center gap-1">
          <button
            type="button"
            onClick={handleExitManor}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-400/75 bg-slate-950/85 px-2 py-1 text-[11px] font-black text-amber-100 shadow-lg backdrop-blur-xs active:bg-amber-900"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>离开</span>
          </button>
          <div className="truncate rounded-full border border-amber-400/55 bg-slate-950/85 px-2.5 py-1 text-[11px] font-black text-amber-100 shadow-lg backdrop-blur-xs">
            {currentActMeta.badge.replace(/^📖\s*/, '')} · {currentRoom.name}
          </div>
        </div>

        {/* Top-Right single ≡ 更多 button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          className="fixed top-1.5 right-1.5 z-[35] inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-slate-950/88 px-2.5 py-1 text-[11px] font-black text-amber-100 shadow-lg backdrop-blur-xs active:bg-amber-900"
        >
          <span>{mobileMenuOpen ? '✕ 收起' : '≡ 更多'}</span>
        </button>

        {/* Expandable Top-Right Secondary Controls & Room Fast-Travel Menu */}
        {mobileMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed top-10 right-2 z-50 max-h-[calc(100dvh-48px)] w-[min(320px,calc(100vw-16px))] space-y-2.5 overflow-y-auto rounded-xl border border-amber-400/55 bg-slate-950/96 p-2.5 text-xs text-slate-100 shadow-2xl">
              {/* Narrative Cue + Death Count Badge */}
              <div className="rounded-lg border border-amber-500/35 bg-slate-900/90 p-2">
                <div className="text-[11px] leading-snug font-bold text-amber-200">
                  {stageMode === 'cutscene'
                    ? `🎬 ${currentActMeta.badge} · 剧场演出中（点击画面继续）`
                    : caskOpened
                      ? '🌅 1896 橡木桶暗室已开！点击右下角开启「终局反杀揭秘」'
                      : `✦ 下一步线索：${currentActMeta.cue}`}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/55 bg-rose-950/75 px-2 py-0.5 text-[10px] font-black text-rose-200">
                    💀 死局 {manorDeathCount}/{MANOR_DEATH_IDS.length}
                  </span>
                </div>
              </div>

              {/* 6-Room Fast-Travel Grid */}
              <div>
                <div className="mb-1 text-[10px] font-bold text-slate-400">
                  🗺️ 古堡房间快速传送
                </div>
                <div className="grid grid-cols-2 gap-1">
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
                        onClick={() => {
                          enterRoom(rid);
                          setMobileMenuOpen(false);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-left text-[11px] font-bold transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                            : locked
                              ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                              : isActTarget
                                ? 'border-amber-400/80 bg-amber-950/70 text-amber-200'
                                : clueFound
                                  ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-200'
                        } disabled:opacity-55`}
                      >
                        {locked ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : clueFound ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                        ) : isActTarget ? (
                          <span className="shrink-0 text-amber-300">★</span>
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
                <div className="mb-1 text-[10px] font-bold text-slate-400">
                  ⚙️ 探案工具与设置
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowWayfinder((v) => !v)}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold ${
                      showWayfinder
                        ? 'border-amber-400/80 bg-amber-950/85 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    🧭 寻路指引：{showWayfinder ? '开' : '关'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleRequestPuzzleHint();
                      setMobileMenuOpen(false);
                    }}
                    className="rounded-lg border border-amber-400/70 bg-amber-950/80 px-2 py-1.5 text-left text-[11px] font-bold text-amber-200"
                  >
                    💡 获取提示
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHints((v) => !v)}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold ${
                      showHints
                        ? 'border-cyan-400/80 bg-cyan-950/85 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    🔍 线索提示框：{showHints ? '开' : '关'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openNotebook();
                    }}
                    className="rounded-lg border border-amber-400/55 bg-slate-900 px-2 py-1.5 text-left text-[11px] font-bold text-amber-200"
                  >
                    📓 密室卷宗（{sessionClues.length}/{MANOR_CLUES.length}）
                  </button>
                  <button
                    type="button"
                    onClick={() => setBubbleMode((v) => !v)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-left text-[11px] font-bold text-slate-200"
                  >
                    💬 {bubbleMode ? '气泡模式' : '字幕模式'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-left text-[11px] font-bold text-slate-200"
                  >
                    {muted ? '🔇 声音已关' : '🔊 声音已开'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      clearTimers();
                      cancelCinematicShot(liveRef.current.cinematicCam);
                      resetHorrorChase(liveRef.current.chase, false);
                      setActiveMinigame(null);
                      setPhase('lobby');
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-left text-[11px] font-bold text-slate-200"
                  >
                    📖 副本简介
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleExitManor();
                    }}
                    className="rounded-lg border border-rose-500/60 bg-rose-950/75 px-2 py-1.5 text-left text-[11px] font-bold text-rose-100"
                  >
                    🚪 离开副本
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Floating Minimal Controls (overlaying bottom edge without taking vertical space) */}
        {stageMode === 'cutscene' ? (
          <button
            type="button"
            onClick={advanceBeat}
            className="fixed right-2 bottom-2 z-30 inline-flex items-center gap-1 rounded-full border border-amber-300/85 bg-amber-400/95 px-3 py-1.5 text-[11px] font-black text-slate-950 shadow-lg active:brightness-95"
          >
            <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
          </button>
        ) : (
          <>
            {/* Bottom-Left: Compact Floating Walk & Door Exit Pills */}
            <div className="fixed bottom-2 left-2 z-30 flex items-center gap-1">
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
                onPointerCancel={() => {
                  liveRef.current.keyLeft = false;
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/80 text-slate-100 shadow-lg backdrop-blur-xs active:bg-amber-400 active:text-slate-950"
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
                onPointerCancel={() => {
                  liveRef.current.keyRight = false;
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/80 text-slate-100 shadow-lg backdrop-blur-xs active:bg-amber-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                  className={`inline-flex h-8 items-center gap-0.5 rounded-full px-2 text-[11px] font-black shadow-lg backdrop-blur-xs ${
                    recommendedDoorSide === 'left'
                      ? 'animate-pulse border-2 border-amber-400 bg-amber-950/90 text-amber-100'
                      : 'border border-slate-600/80 bg-slate-950/80 text-slate-100'
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                  <span>←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className={`inline-flex h-8 items-center gap-0.5 rounded-full px-2 text-[11px] font-black shadow-lg backdrop-blur-xs ${
                    recommendedDoorSide === 'right'
                      ? 'animate-pulse border-2 border-amber-400 bg-amber-950/90 text-amber-100'
                      : 'border border-slate-600/80 bg-slate-950/80 text-slate-100'
                  }`}
                >
                  <span>→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                </button>
              )}
            </div>

            {/* Bottom-Right: Contextual Inspect / Cipher / Mechanism / Jump / Finale CTA */}
            <div className="fixed right-2 bottom-2 z-30 flex max-w-[58vw] flex-wrap items-center justify-end gap-1">
              {(roomId === 'hall' || roomId === 'corridor') && (
                <button
                  type="button"
                  onClick={() => {
                    if (!muted) horrorAudio.playButtonPress();
                    setActiveMinigame('manor_rhyme_cipher');
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black shadow-lg ${
                    rhymeCipherSolved
                      ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200'
                      : 'border-rose-400/80 bg-rose-950/90 text-amber-100'
                  }`}
                >
                  <span>{rhymeCipherSolved ? '✓ 童谣密匣' : '📜 童谣暗锁'}</span>
                </button>
              )}

              {showHints && roomId === 'study' && !bookshelfPulled && (
                <button
                  type="button"
                  onClick={triggerBookshelfMechanism}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-300/95 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-lg"
                >
                  <span>🕯️ 烛台机关</span>
                </button>
              )}

              {showHints && roomId === 'cellar' && !caskPulled && (
                <button
                  type="button"
                  onClick={() => triggerCaskMechanism('hotspot')}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-400/95 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-lg"
                >
                  <span>🛢️ 酒桶铜栓</span>
                </button>
              )}

              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-full border-2 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-lg ${
                    nearbyHotspot.minigameId
                      ? 'border-amber-200 bg-amber-300'
                      : nearbyHotspot.kind === 'suspect'
                        ? 'border-sky-200 bg-sky-300'
                        : 'border-amber-200 bg-amber-400'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span className="max-w-[120px] truncate">{nearbyHotspot.label}</span>
                </button>
              )}

              {nextActRoomTarget && nextActRoomTarget !== roomId && !caskOpened && (
                <button
                  type="button"
                  onClick={() => enterRoom(nextActRoomTarget)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-lg ${
                    nextActRoomTarget === 'cellar'
                      ? 'border-emerald-300 bg-emerald-400/95'
                      : 'border-amber-300 bg-amber-400/95'
                  }`}
                >
                  <Compass className="h-3 w-3" />
                  <span>{MANOR_ROOMS[nextActRoomTarget].name} →</span>
                </button>
              )}

              {caskOpened && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="inline-flex items-center gap-1 rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-lg"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 终局揭秘</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {renderNotebookModal()}

      {/* 1-Step High-Risk Taboo Prompt for Dining Hall Poisoned Blackberry Wine Chalice */}
      {showWineTrapPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs"
          onClick={() => setShowWineTrapPrompt(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border-2 border-rose-500/80 bg-gradient-to-b from-[#1a060e] via-[#12040a] to-slate-950 p-4 text-rose-50 shadow-[0_0_40px_rgba(225,29,72,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-rose-500/30 pb-2">
              <span className="text-sm font-black tracking-wide text-rose-300">
                🍷 禁忌试探 · 未验毒的黑莓酒杯
              </span>
              <span className="rounded bg-rose-950 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                16+ 高危死局
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-rose-100/90">
              餐桌右端这只银边高脚杯盛满深紫黑莓酒，杯面泛着诡异的猩红光泽，鼻尖隐约飘来一丝微苦的杏仁气味……
              你确定要在未查验杯底残渣前，直接举杯尝一口吗？
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  cancelCinematicShot(liveRef.current.cinematicCam);
      resetHorrorChase(liveRef.current.chase, false);
                  setShowWineTrapPrompt(false);
                  if (!muted) horrorAudio.playGlassChime();
                  setActiveDeathId('manor_poison_wine');
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-rose-400 bg-gradient-to-r from-rose-700 to-red-600 px-3 py-2 text-xs font-black text-white shadow-lg hover:brightness-110"
              >
                <span>🍷 直接喝一口（触发禁忌）</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowWineTrapPrompt(false);
                  pushToast('🧠 冷静收手！切勿饮用未验毒的黑莓酒，先查验桌中打翻酒杯的残渣。', 'info', 3400);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
              >
                <span>✋ 谨慎收手</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <HorrorDeathSequenceModal
        deathId={activeDeathId}
        character={character}
        onRetry={() => {
          const wasChaseDeath = activeDeathId === 'manor_fireplace_stalker';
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
      />
    </div>
  );
}
