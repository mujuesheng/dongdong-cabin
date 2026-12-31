import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  Map as MapIcon,
  MessageCircle,
  RotateCcw,
  ScrollText,
  Sparkles,
  TrainFront,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { loadOrCreatePet, type CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';
import type { WorldZone } from '../lib/world';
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
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  OFFICIAL_RULES,
  TRAIN_ANOMALIES,
  TRAIN_ENDINGS,
  TRUTH_NOTES,
  discoverTrainAnomaly,
  incrementTrainRunCount,
  loadAnomalyTrainSave,
  recordTrainEnding,
  resetTrainCheckpoint,
  saveAnomalyTrainSave,
  saveTrainCheckpoint,
  type AnomalyTrainSave,
  type TrainEndingId,
} from '../lib/anomalyTrainData';
import {
  TRAIN_CLUE_RECTS,
  TRAIN_FLOOR_Y,
  getTrainFloorY,
  TRAIN_H,
  TRAIN_SPECIAL_RECTS,
  TRAIN_W,
  disposeAnomalyTrainRendererCaches,
  renderAnomalyTrainCarriage,
  type TrainRect,
  type TrainRenderState,
} from '../lib/anomalyTrainRenderer';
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
  createOtherworldState,
  disposeOtherworldAudio,
  renderOtherworldOverlay,
  resetOtherworldState,
  stepOtherworldState,
  triggerOtherworldShift,
  type OtherworldState,
} from '../lib/otherworldShiftEngine';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { disposeMysteryCastSpriteCache } from '../lib/mysteryCastSprites';
import {
  HORROR_DEATH_DEFS,
  horrorAudio,
  loadHorrorDeaths,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import {
  K404_CARRIAGE_CHAPTERS,
  K404_LOBBY_META,
  getK404Chapter,
  type K404CarriageChapter,
  type K404CluePoint,
  type K404StoryBeat,
} from '../lib/k404StoryScript';
import {
  renderCanvasWayfinder,
  type WayfinderDoorTarget,
  type WayfinderPropTarget,
} from '../lib/mysteryWayfinder';
import type { StoryRenderActor } from '../lib/storyTheaterTypes';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';
import {
  StorySpeakerPortrait,
  resolvePlayerPortraitSpeakerId,
} from './PixelPortrait';
import { K404LuxuryLoungeModal } from './K404LuxuryLoungeModal';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';
import { PixelUiIcon } from './PixelUiIcons';
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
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

export interface MidnightTrainGameProps {
  character: CharacterConfig;
  returnZone?: WorldZone;
  onExitToWorld: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onRailwayUnlocked?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'clue' | 'clear';

interface LiveActorState extends StoryRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveTrainState {
  carriageIndex: number;
  time: number;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingClueId: string | null;
  pendingNextDoor: boolean;
  pendingSpecialId: 'bulkhead_lever' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredClueId: string | null;
  hoveredSpecialId: string | null;
  nearbyClueId: string | null;
  faucetRed: boolean;
  sealedBoxes: Record<string, 'yellow' | 'blue'>;
  actors: LiveActorState[];
  stageCue: K404StoryBeat['stageCue'];
  endingDawnProgress: number;
  dawnAnimating: boolean;
  dawnIsLoopEnding?: boolean;
  cinematicCam: CinematicCameraState;
  otherworld: OtherworldState;
  bulkheadDoorOpen: boolean;
  bulkheadDoorSlide: number;
  throttleOpen: boolean;
  throttlePush: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'anomaly';
}

const EXIT_DOOR_X = 594;
const EXIT_DOOR_Y = 204;
const HIT_PAD = 7;

const CARRIAGE_SHORT_NAMES = [
  '01硬座',
  '02餐车',
  '03软卧',
  '04盥洗',
  '05行李',
  '06车头',
] as const;

const K404_COMPLETED_MINIGAMES_KEY = 'dongdong_k404_completed_minigames_v1';
const VALID_K404_MINIGAMES: readonly MysteryMinigameId[] = [
  'k404_pocketwatch_rewind',
  'k404_locomotive_breaker',
];

function loadPersistedTrainMinigames(): MysteryMinigameId[] {
  try {
    const raw = window.localStorage.getItem(K404_COMPLETED_MINIGAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is MysteryMinigameId =>
        typeof id === 'string' && (VALID_K404_MINIGAMES as readonly string[]).includes(id)
    );
  } catch {
    return [];
  }
}

function persistTrainMinigames(ids: readonly MysteryMinigameId[]): void {
  try {
    window.localStorage.setItem(
      K404_COMPLETED_MINIGAMES_KEY,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // Ignore storage errors
  }
}

function stripTrainUiEmoji(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getCleanClueTitle(clue: K404CluePoint): string {
  return stripTrainUiEmoji(clue.label);
}

const TRAIN_DEATH_IDS: readonly HorrorDeathId[] = [
  'train_seat44_gaze',
  'train_black_mist',
];

function countTrainDeaths(deaths: readonly HorrorDeathId[]): number {
  return TRAIN_DEATH_IDS.filter((id) => deaths.includes(id)).length;
}

function hitTestRect(x: number, y: number, r: TrainRect, pad = HIT_PAD): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

function getClueHitRect(clue: K404CluePoint): TrainRect {
  const exact = TRAIN_CLUE_RECTS[clue.id];
  if (exact) return exact;
  return {
    x: Math.round(clue.x - clue.w / 2),
    y: Math.round(clue.y - clue.h / 2),
    w: Math.round(clue.w),
    h: Math.round(clue.h),
  };
}

function getClueMinigameId(
  carriageIndex: number,
  clueId: string,
  solved: readonly MysteryMinigameId[]
): MysteryMinigameId | null {
  if (
    !solved.includes('k404_pocketwatch_rewind') &&
    ((carriageIndex === 0 && clueId === 'window_frost') ||
      (carriageIndex === 1 && clueId === 'counter_log'))
  ) {
    return 'k404_pocketwatch_rewind';
  }
  if (
    !solved.includes('k404_locomotive_breaker') &&
    carriageIndex === 5 &&
    clueId === 'dawn_brake'
  ) {
    return 'k404_locomotive_breaker';
  }
  return null;
}

function getNextUndiscoveredClue(
  chapter: K404CarriageChapter,
  inspectedIds: readonly string[],
  solvedGames: readonly MysteryMinigameId[]
): K404CluePoint | null {
  const uncollected = chapter.clues.filter(
    (c) =>
      !inspectedIds.includes(c.id) ||
      getClueMinigameId(chapter.index, c.id, solvedGames) !== null
  );
  return uncollected.find((c) => c.required) ?? uncollected[0] ?? null;
}

function buildActorsForChapter(chapter: K404CarriageChapter): LiveActorState[] {
  return chapter.cast.map((c) => {
    // Keep Carriage 01 NPC 伯恩 cleanly clear of player spawn at x = 82 (122px gap, zero nameplate overlap)
    const spawnX = chapter.index === 0 && c.id === 'owl_passenger' ? 204 : c.x;
    return {
      id: c.id,
      name: c.name,
      title: '',
      species: c.species,
      x: spawnX,
      y: c.y,
      targetX: spawnX,
      facing: c.facing,
      pose: c.pose ?? 'idle',
      emote: c.emote ?? 'none',
      outfitColor: c.tintOutfit,
      visible: !c.hiddenInitially,
      walking: false,
      isSpeaking: false,
      hopOffset: 0,
      hopTimer: 0,
      hopDuration: 0.32,
      vx: 0,
      vy: 0,
      squashY: 1,
    };
  });
}

function createCarriageLiveState(
  chapter: K404CarriageChapter,
  existingOtherworld?: OtherworldState
): LiveTrainState {
  return {
    carriageIndex: chapter.index,
    time: 0,
    playerX: chapter.index === 0 ? 120 : 84,
    playerFacing: 'right',
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingClueId: null,
    pendingNextDoor: false,
    pendingSpecialId: null,
    keyLeft: false,
    keyRight: false,
    hoveredClueId: null,
    hoveredSpecialId: null,
    nearbyClueId: null,
    faucetRed: Boolean(chapter.faucetRedInitial),
    sealedBoxes: {},
    actors: buildActorsForChapter(chapter),
    stageCue: 'none',
    endingDawnProgress: 0,
    dawnAnimating: false,
    dawnIsLoopEnding: false,
    cinematicCam: createCinematicCameraState(),
    otherworld: existingOtherworld ?? createOtherworldState('train'),
    bulkheadDoorOpen: false,
    bulkheadDoorSlide: 0,
    throttleOpen: false,
    throttlePush: 0,
  };
}

export function MidnightTrainGame({
  character,
  returnZone = 'station',
  onExitToWorld,
  onOpenMap,
  onRailwayUnlocked,
}: MidnightTrainGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [loungeOpen, setLoungeOpen] = useState(false);
  const [save, setSave] = useState<AnomalyTrainSave>(() => loadAnomalyTrainSave());
  const [carriageIndex, setCarriageIndex] = useState(0);
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<K404StoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeClueId, setActiveClueId] = useState<string | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Exploration progress state (per carriage & across run)
  const [inspectedClues, setInspectedClues] = useState<string[]>([]);
  const [doorUnlocked, setDoorUnlocked] = useState(false);
  const [clearCutscenePlayed, setClearCutscenePlayed] = useState(false);
  const [nearbyClueId, setNearbyClueId] = useState<string | null>(null);
  const [collectedNotes, setCollectedNotes] = useState<string[]>([]);
  const [clearedCarriages, setClearedCarriages] = useState<number[]>([]);
  const [highestUnlockedCarriage, setHighestUnlockedCarriage] = useState<number>(0);

  // Sub-modals, tactile minigames, 16+ death traps, wayfinder & hint toggle
  const [showManual, setShowManual] = useState(false);
  const [manualTab, setManualTab] = useState<'rules' | 'notes'>('rules');
  const [noteFilter, setNoteFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [highlightNoteId, setHighlightNoteId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backlog = useStoryBacklog(240);
  const [showHints, setShowHints] = useState(false);
  const [showWayfinder, setShowWayfinder] = useState(true);
  const [otherworldUnlocked, setOtherworldUnlocked] = useState(false);
  const [inOtherworld, setInOtherworld] = useState(false);
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(null);
  const [solvedMinigames, setSolvedMinigames] = useState<MysteryMinigameId[]>([]);
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [trainDeathCount, setTrainDeathCount] = useState<number>(() =>
    countTrainDeaths(loadHorrorDeaths())
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration & 3-ending finale choice state
  const [activeEndingId, setActiveEndingId] = useState<TrainEndingId>('dawn');
  const [finaleChoiceOpen, setFinaleChoiceOpen] = useState(false);
  const [endingCoinsEarned, setEndingCoinsEarned] = useState(0);
  const [endingNewlyUnlocked, setEndingNewlyUnlocked] = useState(false);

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
    if (nextMuted) {
      horrorAudio.stopAll();
    }
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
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

  // Live animation & DOM refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const toolsMenuRef = useRef<HTMLDetailsElement | null>(null);
  const liveRef = useRef<LiveTrainState>(createCarriageLiveState(getK404Chapter(0)));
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
  const screenShakeEnabledRef = useRef<boolean>(loadGameSettings().screenShakeEnabled);
  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      const enabled = (detail ?? loadGameSettings()).screenShakeEnabled;
      screenShakeEnabledRef.current = enabled;
      if (!enabled) {
        liveRef.current.cinematicCam.shakeAmp = 0;
        liveRef.current.cinematicCam.shakeX = 0;
        liveRef.current.cinematicCam.shakeY = 0;
      }
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => {
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    };
  }, []);
  const pendingMinigameClueRef = useRef<K404CluePoint | null>(null);
  const seenMinigameIntroCluesRef = useRef<Set<string>>(new Set());
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const dawnTimerRef = useRef<number | null>(null);
  const throttleBeatTimerRef = useRef<number | null>(null);
  const queuedPostMinigameClueRef = useRef<K404CluePoint | null>(null);
  const runCoinRewardClaimedRef = useRef(false);
  const runClearCountedRef = useRef(false);
  const onSaveSlotChangedRef = useRef<() => void>(() => {});

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const doorUnlockedRef = useRef(doorUnlocked);
  doorUnlockedRef.current = doorUnlocked;
  const clearCutscenePlayedRef = useRef(clearCutscenePlayed);
  clearCutscenePlayedRef.current = clearCutscenePlayed;
  const inspectedCluesRef = useRef<string[]>(inspectedClues);
  inspectedCluesRef.current = inspectedClues;
  const showHintsRef = useRef<boolean>(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef<boolean>(showWayfinder);
  showWayfinderRef.current = showWayfinder;
  const hintPulseUntilRef = useRef<number>(0);
  const hintClickRef = useRef<{ key: string; tier: number }>({ key: '', tier: 0 });
  const clearedCarriagesRef = useRef<number[]>(clearedCarriages);
  clearedCarriagesRef.current = clearedCarriages;
  const highestUnlockedCarriageRef = useRef<number>(highestUnlockedCarriage);
  highestUnlockedCarriageRef.current = highestUnlockedCarriage;
  const visitedCarriagesRef = useRef<Set<number>>(new Set());
  const inspectedByCarriageRef = useRef<Record<number, string[]>>({});
  const activeBeatsRef = useRef<K404StoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const solvedMinigamesRef = useRef<MysteryMinigameId[]>(solvedMinigames);
  solvedMinigamesRef.current = solvedMinigames;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showManual ||
    showArchive ||
    showBacklog ||
    exitConfirmOpen ||
    finaleChoiceOpen ||
    loungeOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    mobileMenuOpen;

  // Live speaker anchor snapshot for crisp floating speech bubble positioning
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentChapter = useMemo(() => getK404Chapter(carriageIndex), [carriageIndex]);
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞旅人' : '东东旅人');

  const requiredClues = useMemo(
    () => currentChapter.clues.filter((c) => c.required),
    [currentChapter]
  );
  const inspectedRequiredCount = useMemo(
    () => requiredClues.filter((c) => inspectedClues.includes(c.id)).length,
    [requiredClues, inspectedClues]
  );

  const nearbyClue = useMemo(
    () => (nearbyClueId ? (currentChapter.clues.find((c) => c.id === nearbyClueId) ?? null) : null),
    [currentChapter, nearbyClueId]
  );

  const nextTargetClue = useMemo(
    () => getNextUndiscoveredClue(currentChapter, inspectedClues, solvedMinigames),
    [currentChapter, inspectedClues, solvedMinigames]
  );

  const contradictedRuleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const id of collectedNotes) {
      const note = TRUTH_NOTES.find((n) => n.id === id);
      if (note?.contradictsRuleNo) {
        map.set(note.contradictsRuleNo, note.id);
      }
    }
    return map;
  }, [collectedNotes]);

  const getFocusedHudControl = useCallback((): HTMLElement | null => {
    const root = rootRef.current;
    const active = document.activeElement as HTMLElement | null;
    if (!root || !active || active === document.body || !root.contains(active)) {
      return null;
    }
    if (
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT' ||
      active.isContentEditable ||
      Boolean(active.closest('[role="dialog"]'))
    ) {
      return null;
    }
    return active.closest<HTMLElement>('button, a[href], summary, [role="button"]');
  }, []);

  const blurFocusedHudControl = useCallback(() => {
    getFocusedHudControl()?.blur();
  }, [getFocusedHudControl]);

  const clearTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (dawnTimerRef.current !== null) {
      window.clearTimeout(dawnTimerRef.current);
      dawnTimerRef.current = null;
    }
    if (throttleBeatTimerRef.current !== null) {
      window.clearTimeout(throttleBeatTimerRef.current);
      throttleBeatTimerRef.current = null;
    }
    queuedPostMinigameClueRef.current = null;
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3000) => {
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
    (cue?: K404StoryBeat['sfxCue']) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'paper':
          horrorAudio.playPaperRustle();
          break;
        case 'flicker':
          horrorAudio.playStaticBurst(0.24);
          soundEngine.playLampSwitch(false);
          break;
        case 'knock':
          horrorAudio.playMetalClank();
          break;
        case 'unlock':
          horrorAudio.playLockUnlock();
          horrorAudio.playWoodDoorCreak();
          break;
        case 'dawn':
          horrorAudio.playClockToll();
          soundEngine.playSecretUnlock();
          break;
        default:
          horrorAudio.playButtonPress();
          break;
      }
    },
    []
  );

  // ---- Audio Player Lifecycle ----
  useEffect(() => {
    const initialBgm = worldBgmEngine.getStatus();
    const initialEffectiveMuted = Boolean(initialBgm.muted || initialBgm.externalMuted);
    const player = new StudioAudioPlayer({
      volume: initialBgm.volume,
      volumeCeiling: 0.28,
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
      disposeOtherworldAudio();
      bgmPlayerRef.current?.dispose(0.15);
      bgmPlayerRef.current = null;
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
    };
  }, [clearTimers]);

  useEffect(
    () => () => {
      disposeAnomalyTrainRendererCaches();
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
      startInstanceAmbient('midnight_train', scaledAmbientVol);
      const track = STUDIO_WORLD_TRACKS.train;
      player.play(
        {
          id: 'k404-midnight-train',
          primaryUrl: track.localPath,
          fallbackUrl: EDITION.allowExternalAudio ? track.remoteUrl : undefined,
        },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const enterTrainOtherworld = useCallback(
    (epicenterX = 320, epicenterY = 180, customSub?: string) => {
      const s = liveRef.current;
      const shifted = triggerOtherworldShift(s.otherworld, {
        toOtherworld: true,
        variant: 'train',
        epicenterX,
        epicenterY,
        bannerTitle: '【里世界降临 · 冥轨404号】',
        bannerSub:
          customSub ?? '车窗化作血月深渊，车壁锈蚀渗血，44号座的影子站了起来……',
        silent: mutedRef.current,
      });
      setOtherworldUnlocked(true);
      if (shifted || s.otherworld.active) {
        setInOtherworld(true);
      }
    },
    []
  );

  const exitTrainOtherworld = useCallback(
    (epicenterX = 320, epicenterY = 180, customTitle?: string, customSub?: string) => {
      const s = liveRef.current;
      triggerOtherworldShift(s.otherworld, {
        toOtherworld: false,
        variant: 'train',
        epicenterX,
        epicenterY,
        bannerTitle: customTitle ?? '【表世界回归 · 晨曦破轨】',
        bannerSub:
          customSub ?? '玫瑰金晨曦撕裂血月深渊，车壁锈蚀与血痕如潮退散，列车驶出 00:04 循环！',
        silent: mutedRef.current,
      });
      setInOtherworld(false);
    },
    []
  );

  const handleToggleOtherworld = useCallback(() => {
    const s = liveRef.current;
    if (s.otherworld.active) {
      exitTrainOtherworld(
        320,
        180,
        '【表世界切换 · 现实锚定】',
        '怀表齿轮暂稳表层时空，车厢血蚀与诡影退入暗面。'
      );
    } else {
      enterTrainOtherworld(320, 180);
    }
  }, [enterTrainOtherworld, exitTrainOtherworld]);

  const handleExitTrain = useCallback(
    (targetZone: WorldZone) => {
      clearTimers();
      cancelCinematicShot(liveRef.current.cinematicCam);
      horrorAudio.stopAll();
      bgmPlayerRef.current?.stop(0.18);
      stopInstanceAmbient(0.25);
      if (!mutedRef.current) soundEngine.playDoorOpen();
      onExitToWorld(targetZone);
    },
    [clearTimers, onExitToWorld]
  );

  // Sync death codex pill count whenever a 16+ death sequence opens or closes
  useEffect(() => {
    setTrainDeathCount(countTrainDeaths(loadHorrorDeaths()));
  }, [activeDeathId, phase]);

  // ---- Apply Beat Choreography to Live Actors & Player ----
  const applyBeatChoreography = useCallback(
    (beat: K404StoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? 'none';

      for (const a of s.actors) {
        a.isSpeaking = Boolean(beat && beat.speakerId === a.id);
      }

      if (!beat) return;
      playCueSfx(beat.sfxCue);

      if (beat.stageCue === 'dawn_burst' && s.otherworld.active) {
        exitTrainOtherworld(486, 204);
      } else if (
        beat.speakerId === 'owl_passenger' &&
        s.carriageIndex === 5 &&
        beat.stageCue !== 'dawn_burst' &&
        !s.otherworld.active
      ) {
        enterTrainOtherworld(248, 220);
      }

      if (beat.actions) {
        for (const act of beat.actions) {
          if (act.actorId === 'player') {
            if (typeof act.moveToX === 'number') {
              s.walkTargetX = Math.max(58, Math.min(578, act.moveToX));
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
            target.targetX = Math.max(58, Math.min(578, act.moveToX));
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

      // Compute immediate anchor snapshot for the floating speech bubble (aligned to per-carriage HD floorY)
      const curFloorY = getTrainFloorY(s.carriageIndex);
      if (beat.speakerId === 'player') {
        setBubbleAnchor({ x: s.playerX, y: curFloorY - 88 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - TRAIN_FLOOR_Y) - 84 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [enterTrainOtherworld, exitTrainOtherworld, playCueSfx]
  );

  const markCarriageCleared = useCallback((idx: number) => {
    if (!clearedCarriagesRef.current.includes(idx)) {
      const nextCleared = [...clearedCarriagesRef.current, idx];
      clearedCarriagesRef.current = nextCleared;
      setClearedCarriages(nextCleared);
    }
    const nextUnlocked = Math.min(K404_CARRIAGE_CHAPTERS.length - 1, idx + 1);
    if (nextUnlocked > highestUnlockedCarriageRef.current) {
      highestUnlockedCarriageRef.current = nextUnlocked;
      setHighestUnlockedCarriage(nextUnlocked);
    }
    if (nextUnlocked > 0) {
      setSave(saveTrainCheckpoint(nextUnlocked));
    }
  }, []);

  const handleRequestExitConfirm = useCallback(() => {
    if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    toolsMenuRef.current?.removeAttribute('open');
    clearAllWalkInputs();
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (dawnTimerRef.current !== null || liveRef.current.dawnAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.dawnAnimating = false;
      liveRef.current.endingDawnProgress = 0;
      liveRef.current.dawnIsLoopEnding = false;
      toolsMenuRef.current?.removeAttribute('open');
      pendingMinigameClueRef.current = null;
      setExitConfirmOpen(false);
      setFinaleChoiceOpen(false);
      setShowManual(false);
      setShowArchive(false);
      setLoungeOpen(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      setPhase('lobby');
    },
    [clearAllWalkInputs, clearTimers]
  );

  onSaveSlotChangedRef.current = () => {
    horrorAudio.stopAll();
    handleConfirmReturnToLobby(true);
    const freshSave = loadAnomalyTrainSave();
    setSave(freshSave);
    setTrainDeathCount(countTrainDeaths(loadHorrorDeaths()));
    const freshMinigames = loadPersistedTrainMinigames();
    setSolvedMinigames(freshMinigames);
    solvedMinigamesRef.current = freshMinigames;
    setCollectedNotes([]);
    setClearedCarriages([]);
    clearedCarriagesRef.current = [];
    setHighestUnlockedCarriage(0);
    highestUnlockedCarriageRef.current = 0;
    setInspectedClues([]);
    inspectedCluesRef.current = [];
    inspectedByCarriageRef.current = {};
    visitedCarriagesRef.current = new Set();
    runCoinRewardClaimedRef.current = false;
    runClearCountedRef.current = false;
    queuedPostMinigameClueRef.current = null;
    setOtherworldUnlocked(false);
    setInOtherworld(false);
    resetOtherworldState(liveRef.current.otherworld);
    seenMinigameIntroCluesRef.current.clear();
    hintPulseUntilRef.current = 0;
    hintClickRef.current = { key: '', tier: 0 };
    setDoorUnlocked(false);
    doorUnlockedRef.current = false;
    setClearCutscenePlayed(false);
    clearCutscenePlayedRef.current = false;
    setActiveClueId(null);
    liveRef.current.nearbyClueId = null;
    setNearbyClueId(null);
    setHighlightNoteId(null);
    setNoteFilter('all');
    setArchiveFilter('all');
    setActiveBeats([]);
    setBeatIndex(0);
    setTypedChars(0);
    setEndingCoinsEarned(0);
    setEndingNewlyUnlocked(false);
    backlog.clearEntries();
    setToast(null);
  };

  // ---- Start a Carriage Chapter ----
  const enterCarriage = useCallback(
    (
      nextIndex: number,
      saveCheckpointFlag = true,
      opts?: { skipIntroIfVisited?: boolean }
    ) => {
      if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      clearTimers();
      cancelCinematicShot(liveRef.current.cinematicCam);

      // Preserve inspected clues for the carriage we are leaving
      const leavingIdx = liveRef.current.carriageIndex;
      if (inspectedCluesRef.current.length > 0) {
        inspectedByCarriageRef.current[leavingIdx] = [...inspectedCluesRef.current];
      }

      const clamped = Math.max(0, Math.min(K404_CARRIAGE_CHAPTERS.length - 1, nextIndex));
      const chapter = getK404Chapter(clamped);
      const fresh = createCarriageLiveState(chapter, liveRef.current.otherworld);
      const restoredInspected = inspectedByCarriageRef.current[clamped] ?? [];
      const alreadyCleared = clearedCarriagesRef.current.includes(clamped);
      fresh.bulkheadDoorOpen = alreadyCleared;
      fresh.bulkheadDoorSlide = alreadyCleared ? 1 : 0;
      fresh.faucetRed =
        Boolean(chapter.faucetRedInitial) && !restoredInspected.includes('red_faucet');
      fresh.sealedBoxes = restoredInspected.includes('crate_inspect')
        ? { crate_a: 'yellow', crate_b: 'blue', crate_c: 'blue' }
        : {};
      fresh.throttleOpen = solvedMinigamesRef.current.includes('k404_locomotive_breaker');
      fresh.throttlePush = fresh.throttleOpen ? 1 : 0;
      liveRef.current = fresh;

      setCarriageIndex(clamped);
      setInspectedClues(restoredInspected);
      inspectedCluesRef.current = restoredInspected;
      setDoorUnlocked(alreadyCleared);
      doorUnlockedRef.current = alreadyCleared;
      setClearCutscenePlayed(alreadyCleared);
      clearCutscenePlayedRef.current = alreadyCleared;
      setNearbyClueId(null);
      setActiveClueId(null);
      hintClickRef.current = { key: '', tier: 0 };

      if (clamped > highestUnlockedCarriageRef.current) {
        highestUnlockedCarriageRef.current = clamped;
        setHighestUnlockedCarriage(clamped);
      }

      if (saveCheckpointFlag && clamped > 0) {
        setSave(saveTrainCheckpoint(clamped));
      }

      const alreadyVisited = visitedCarriagesRef.current.has(clamped);
      visitedCarriagesRef.current.add(clamped);

      // Start opening story mini-performance for first visit; jump straight to explore on revisit
      const willPlayIntro =
        chapter.introBeats.length > 0 && !(opts?.skipIntroIfVisited && alreadyVisited);
      if (willPlayIntro) {
        setCutsceneOrigin('intro');
        setActiveBeats(chapter.introBeats);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(chapter.introBeats[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(chapter.introBeats[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        pushToast(`${chapter.code} · ${chapter.name} — ${chapter.subtitle}`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  const startStoryRun = useCallback(
    (fromCheckpoint: boolean) => {
      clearTimers();
      clearAllWalkInputs();
      cancelCinematicShot(liveRef.current.cinematicCam);
      resetOtherworldState(liveRef.current.otherworld);
      runCoinRewardClaimedRef.current = false;
      runClearCountedRef.current = false;
      setOtherworldUnlocked(false);
      setInOtherworld(false);
      const current = loadAnomalyTrainSave();
      const startIdx = fromCheckpoint ? current.checkpointCarriage : 0;
      if (!fromCheckpoint) {
        resetTrainCheckpoint();
      }
      const updated = incrementTrainRunCount();
      setSave(updated);

      // Seed cleared/visited carriage progress & notes when resuming from a checkpoint
      const preCleared = Array.from({ length: startIdx }, (_, i) => i);
      clearedCarriagesRef.current = preCleared;
      setClearedCarriages(preCleared);
      highestUnlockedCarriageRef.current = startIdx;
      setHighestUnlockedCarriage(startIdx);
      visitedCarriagesRef.current = new Set(preCleared);
      const preInspected: Record<number, string[]> = {};
      for (const idx of preCleared) {
        preInspected[idx] = getK404Chapter(idx)
          .clues.filter((c) => c.required)
          .map((c) => c.id);
      }
      inspectedByCarriageRef.current = preInspected;
      inspectedCluesRef.current = [];
      setInspectedClues([]);
      hintPulseUntilRef.current = 0;
      hintClickRef.current = { key: '', tier: 0 };

      // Carry forward notes & persisted minigames when resuming from a checkpoint
      const preNotes = fromCheckpoint
        ? TRUTH_NOTES.filter((n) => n.carriageIndex < startIdx).map((n) => n.id)
        : [];
      setCollectedNotes(preNotes);
      const restoredMinigames: MysteryMinigameId[] = fromCheckpoint
        ? Array.from(
            new Set<MysteryMinigameId>([
              ...loadPersistedTrainMinigames(),
              ...(startIdx >= 1 ? (['k404_pocketwatch_rewind'] as const) : []),
            ])
          )
        : [];
      if (!fromCheckpoint) {
        persistTrainMinigames([]);
      }
      seenMinigameIntroCluesRef.current = new Set();
      pendingMinigameClueRef.current = null;
      toolsMenuRef.current?.removeAttribute('open');
      setSolvedMinigames(restoredMinigames);
      solvedMinigamesRef.current = restoredMinigames;
      setActiveMinigame(null);
      setActiveDeathId(null);
      setShowManual(false);
      setShowArchive(false);
      setLoungeOpen(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setFinaleChoiceOpen(false);
      backlog.clearEntries();
      setPhase('playing');
      enterCarriage(startIdx, false);
    },
    [backlog.clearEntries, clearAllWalkInputs, clearTimers, enterCarriage]
  );

  // ---- Physical Animated Mechanisms & Cinematic Close-Up Camera ----
  const triggerBulkheadMechanism = useCallback(
    (autoFromClear = false) => {
      const s = liveRef.current;
      if (s.carriageIndex !== 2 && s.carriageIndex !== 3) return;
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingNextDoor = false;
      s.pendingSpecialId = null;
      clearAllWalkInputs();
      s.playerWalking = false;

      // Guard already-activated bulkhead lever/door: never reset progress back to 0 or repeat close-up zoom!
      if (s.bulkheadDoorOpen || s.bulkheadDoorSlide >= 0.92) {
        s.bulkheadDoorOpen = true;
        if (!autoFromClear) {
          pushToast(
            doorUnlockedRef.current
              ?'重型钢门已经滑开，点击右侧通道即可前往下一节车厢。'
              :'铁闸拉杆已锁定开启，钢门保持敞开！（查清本节全部线索后即可通行）',
            'info',
            2400
          );
        }
        return;
      }

      s.bulkheadDoorOpen = true;
      if (!mutedRef.current) {
        horrorAudio.playLeverPull();
        horrorAudio.playHeavyStoneSlide(1.9);
      }
      triggerCinematicShot(s.cinematicCam, {
        focusX: 590,
        focusY: 196,
        zoom: 1.68,
        durationSec: 2.6,
        shakeAmp: screenShakeEnabledRef.current ? 3.3 : 0,
        caption: '「咔哒——轰隆隆！铁制车厢拉闸扳下，铆钉重型钢门轰然横移滑开！」',
        accentHex: '#34d399',
        shotKey: `k404_bulkhead_${s.carriageIndex}`,
      });
      koiRef.current?.burst(590 / TRAIN_W, 196 / TRAIN_H, '#34d399', {
        count: 24,
        speed: 125,
      });
      if (!autoFromClear) {
        pushToast(
          doorUnlockedRef.current
            ?'铁闸拉杆扳下，重型钢门轰然滑开！点击右侧通道即可进入下一节'
            :'铁闸拉杆已扳下，重型钢门轰然滑开！（查清本节全部线索后即可通行）',
          'good',
          3600
        );
      }
    },
    [clearAllWalkInputs, pushToast]
  );

  const triggerLocomotiveThrottleMechanism = useCallback(() => {
    const s = liveRef.current;
    // Guard already-pushed locomotive throttle: never reset progress back to 0 or repeat close-up zoom!
    if (s.throttleOpen || s.throttlePush >= 0.92) {
      s.throttleOpen = true;
      return;
    }
    s.throttleOpen = true;
    s.stageCue = 'dawn_burst';
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingNextDoor = false;
    s.playerWalking = false;

    if (!mutedRef.current) {
      horrorAudio.playLeverPull();
      horrorAudio.playHeavyStoneSlide(2.0);
    }
    triggerCinematicShot(s.cinematicCam, {
      focusX: 486,
      focusY: 204,
      zoom: 1.68,
      durationSec: 2.9,
      shakeAmp: screenShakeEnabledRef.current ? 3.6 : 0,
      caption: '「哐——黄金推进闸全速推满！翡翠压力表齐亮，破晓金芒划破 404 午夜铁轨！」',
      accentHex: '#fbbf24',
      shotKey: 'k404_locomotive_throttle',
    });
    koiRef.current?.victoryShower(0.76, 0.52, 32);
    pushToast('高压闸合拢完成！机车黄金推进闸全速推满，翡翠仪表齐亮！','good', 3800);
  }, [pushToast]);

  // ---- 16+ Taboo Jumpscare Death Trap Trigger & Retry ----
  const triggerTabooTrap = useCallback(
    (deathId: HorrorDeathId) => {
      if (throttleBeatTimerRef.current !== null) {
        window.clearTimeout(throttleBeatTimerRef.current);
        throttleBeatTimerRef.current = null;
      }
      const s = liveRef.current;
      cancelCinematicShot(s.cinematicCam);
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingNextDoor = false;
      s.pendingSpecialId = null;
      clearAllWalkInputs();
      s.playerWalking = false;
      if (!mutedRef.current) horrorAudio.playTabooWarning();
      const ch = getK404Chapter(s.carriageIndex);
      backlog.pushEntry({
        speaker: '禁忌记录',
        text: `触发 16+ 禁忌死局（${HORROR_DEATH_DEFS[deathId]?.title ?? deathId}），时光倒流回溯。`,
        chapter: `${ch.code} · ${ch.name}`,
        tag: 'system',
      });
      setActiveDeathId(deathId);
    },
    [backlog.pushEntry, clearAllWalkInputs]
  );

  const handleDeathRetry = useCallback(() => {
    const updatedDeaths = loadHorrorDeaths();
    setTrainDeathCount(countTrainDeaths(updatedDeaths));
    setActiveDeathId(null);
    clearAllWalkInputs();
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingNextDoor = false;
    s.pendingSpecialId = null;
    s.playerWalking = false;
    s.playerX = Math.max(82, Math.min(520, s.playerX > 360 ? s.playerX - 72 : s.playerX + 64));
    pushToast('已回溯至触发禁忌之前！请留意守则破绽，切勿直视 44 号座或误拉红闸。','anomaly', 3600);
  }, [clearAllWalkInputs, pushToast]);

  // ---- Open Carriage 06 Finale 3-Ending Choice Modal ----
  const openFinaleChoiceModal = useCallback(() => {
    if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    doorUnlockedRef.current = true;
    setDoorUnlocked(true);
    liveRef.current.walkTargetX = null;
    clearAllWalkInputs();
    liveRef.current.playerWalking = false;
    setStageMode('explore');
    setFinaleChoiceOpen(true);
  }, [clearAllWalkInputs]);

  // ---- Complete the Carriage 06 Finale (Supports All 3 Endings: dawn / conductor / passenger404) ----
  const triggerDawnFinale = useCallback(
    (endingId: TrainEndingId = 'dawn') => {
      if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      const s = liveRef.current;
      setFinaleChoiceOpen(false);
      setActiveEndingId(endingId);
      s.endingDawnProgress = 0;
      s.dawnIsLoopEnding = endingId === 'passenger404';
      s.dawnAnimating = true;
      s.throttleOpen = true;
      s.stageCue = endingId === 'passenger404' ? 'red_glow' : 'dawn_burst';
      if (endingId !== 'passenger404' && (s.otherworld.active || s.otherworld.level > 0.01)) {
        exitTrainOtherworld(486, 204);
      }
      if (!mutedRef.current) {
        horrorAudio.playClockToll();
        if (endingId === 'passenger404') {
          horrorAudio.playTabooWarning();
        } else {
          soundEngine.playSecretUnlock();
        }
      }
      if (endingId === 'passenger404') {
        koiRef.current?.burst(0.5, 0.45, '#f43f5e', { count: 28, speed: 130 });
      } else {
        koiRef.current?.victoryShower(0.5, 0.45, 36);
      }

      const before = loadAnomalyTrainSave();
      const prevRewardClaimed = runCoinRewardClaimedRef.current;
      const endingCfg = TRAIN_ENDINGS[endingId];
      const skipRunsClearedIncrement = runClearCountedRef.current;
      const { save: updated, isNewEnding, persisted } = recordTrainEnding(endingId, 100, {
        skipRunsClearedIncrement,
      });
      const ch = getK404Chapter(s.carriageIndex);
      backlog.pushEntry({
        speaker: '终章解锁',
        text: `达成结局「${endingCfg.title}」：${endingCfg.subtitle}`,
        chapter: `${ch.code} · ${ch.name}`,
        tag: 'system',
      });
      if (!persisted) {
        runCoinRewardClaimedRef.current = prevRewardClaimed;
        runClearCountedRef.current = skipRunsClearedIncrement;
        setSave(updated);
        setEndingCoinsEarned(0);
        setEndingNewlyUnlocked(false);
        pushToast(
          '存档写入失败（浏览器存储空间不足），本次结局进度与奖励暂未入账，请清理空间后重试。',
          'anomaly',
          4800
        );
      } else {
        if (endingCfg.unlocksRailway) {
          runClearCountedRef.current = true;
        }
        const newlyUnlocked = isNewEnding;
        const reward = newlyUnlocked
          ? endingCfg.firstClearCoins
          : !prevRewardClaimed
            ? endingCfg.repeatClearCoins
            : 0;
        let creditOk = true;
        if (reward > 0) {
          const credit = tryAddTownHoneyCoins(reward, { skipArcadeMultiplier: true });
          creditOk = credit.ok;
          if (credit.ok) {
            runCoinRewardClaimedRef.current = true;
            setSave(updated);
            setEndingCoinsEarned(credit.appliedDelta);
            setEndingNewlyUnlocked(newlyUnlocked);
          } else {
            runCoinRewardClaimedRef.current = prevRewardClaimed;
            runClearCountedRef.current = skipRunsClearedIncrement;
            const rolledBack: AnomalyTrainSave = newlyUnlocked
              ? {
                  ...updated,
                  clearedTrueEnding: before.clearedTrueEnding,
                  equippedTrainSkin: before.equippedTrainSkin,
                  runsCleared: before.runsCleared,
                  bestSan: before.bestSan,
                  unlockedEndings: before.unlockedEndings,
                }
              : {
                  ...updated,
                  runsCleared: before.runsCleared,
                };
            saveAnomalyTrainSave(rolledBack);
            setSave(rolledBack);
            setEndingCoinsEarned(0);
            setEndingNewlyUnlocked(false);
            pushToast(
              '钱包存档写入失败，本次结局奖励暂未入账（可清理存储空间后再次达成领取）！',
              'info',
              4600
            );
          }
        } else {
          runCoinRewardClaimedRef.current = true;
          setSave(updated);
          setEndingCoinsEarned(0);
          setEndingNewlyUnlocked(newlyUnlocked);
        }
        if (endingCfg.unlocksRailway && (creditOk || !newlyUnlocked) && onRailwayUnlocked) {
          onRailwayUnlocked();
        }
      }

      dawnTimerRef.current = window.setTimeout(() => {
        dawnTimerRef.current = null;
        cancelCinematicShot(liveRef.current.cinematicCam);
        toolsMenuRef.current?.removeAttribute('open');
        pendingMinigameClueRef.current = null;
        setExitConfirmOpen(false);
        setFinaleChoiceOpen(false);
        setShowManual(false);
        setShowArchive(false);
        setLoungeOpen(false);
        setShowBacklog(false);
        setMobileMenuOpen(false);
        setActiveMinigame(null);
        setActiveDeathId(null);
        liveRef.current.dawnAnimating = false;
        setPhase('ending');
      }, 1500);
    },
    [backlog.pushEntry, exitTrainOtherworld, onRailwayUnlocked, pushToast]
  );

  // ---- Helper: Finalize an inspected clue and check carriage clear ----
  const finalizeInspectedClue = useCallback(
    (clueId: string) => {
      const nextInspected = inspectedCluesRef.current.includes(clueId)
        ? inspectedCluesRef.current
        : [...inspectedCluesRef.current, clueId];
      setInspectedClues(nextInspected);
      inspectedCluesRef.current = nextInspected;
      setActiveClueId(null);

      const chapter = getK404Chapter(liveRef.current.carriageIndex);
      inspectedByCarriageRef.current[chapter.index] = nextInspected;
      const allReqDone = chapter.clues
        .filter((c) => c.required)
        .every((c) => nextInspected.includes(c.id));

      if (allReqDone && !clearCutscenePlayedRef.current) {
        clearCutscenePlayedRef.current = true;
        setClearCutscenePlayed(true);
        if (chapter.clearBeats.length > 0) {
          if (throttleBeatTimerRef.current !== null) {
            window.clearTimeout(throttleBeatTimerRef.current);
            throttleBeatTimerRef.current = null;
          }
          setCutsceneOrigin('clear');
          setActiveBeats(chapter.clearBeats);
          setBeatIndex(0);
          setTypedChars(getInitialTypedChars(chapter.clearBeats[0]?.text.length ?? 0));
          setStageMode('cutscene');
          applyBeatChoreography(chapter.clearBeats[0]);
          return;
        }
        markCarriageCleared(chapter.index);
        if (chapter.index === K404_CARRIAGE_CHAPTERS.length - 1) {
          openFinaleChoiceModal();
          return;
        }
        doorUnlockedRef.current = true;
        setDoorUnlocked(true);
        if (chapter.index === 2 || chapter.index === 3) {
          triggerBulkheadMechanism(true);
        } else if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
          horrorAudio.playWoodDoorCreak();
        }
        koiRef.current?.burst(0.92, 0.5, '#fbbf24', { count: 22, speed: 130 });
        pushToast(`本节线索已查清！${chapter.nextDoorLabel}`,'good', 3400);
      }
      setStageMode('explore');
    },
    [
      applyBeatChoreography,
      markCarriageCleared,
      openFinaleChoiceModal,
      pushToast,
      triggerBulkheadMechanism,
    ]
  );

  // ---- Trigger a Clue Inspection Story Sequence (or Bespoke Minigame!) ----
  const startClueCutscene = useCallback(
    (clue: K404CluePoint, skipPreMinigame = false) => {
      if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      if (stageModeRef.current !== 'explore') return;
      if (!skipPreMinigame && throttleBeatTimerRef.current !== null) return;
      const s = liveRef.current;
      const cr = getClueHitRect(clue);
      const clueCenterX = cr.x + cr.w / 2;
      const clueCenterY = cr.y + cr.h / 2;
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingNextDoor = false;
      s.pendingSpecialId = null;
      clearAllWalkInputs();
      s.playerWalking = false;
      s.playerFacing = clueCenterX >= s.playerX ? 'right' : 'left';

      // Carriage 06 progression gate: confront impostor before conductor_log/dawn_brake, and inspect conductor_log before dawn_brake
      if (!skipPreMinigame && s.carriageIndex === 5) {
        if (
          (clue.id === 'conductor_log' || clue.id === 'dawn_brake') &&
          !inspectedCluesRef.current.includes('truth_confrontation')
        ) {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast('伪装列车长孔雀先生正挡在控制台前，请先出示规则与批注将其戳穿！', 'anomaly', 3600);
          return;
        }
        if (
          clue.id === 'dawn_brake' &&
          !inspectedCluesRef.current.includes('conductor_log')
        ) {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast('请先检查压力表暗格，唤醒老列车长周爷爷并取出破晓黄铜哨！', 'info', 3600);
          return;
        }
      }

      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      // Immediate tactile mini-game launch on Carriage 06 final Locomotive Console!
      if (
        !skipPreMinigame &&
        s.carriageIndex === 5 &&
        clue.id === 'dawn_brake' &&
        !solvedMinigamesRef.current.includes('k404_locomotive_breaker')
      ) {
        cancelCinematicShot(s.cinematicCam);
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pendingMinigameClueRef.current = clue;
        setActiveMinigame('k404_locomotive_breaker');
        return;
      }

      // Direct minigame re-entry if the player already watched this clue cutscene once and clicked "暂离"
      const directMgId = !skipPreMinigame
        ? getClueMinigameId(s.carriageIndex, clue.id, solvedMinigamesRef.current)
        : null;
      const seenKey = `${s.carriageIndex}:${clue.id}`;
      if (
        directMgId === 'k404_pocketwatch_rewind' &&
        seenMinigameIntroCluesRef.current.has(seenKey)
      ) {
        cancelCinematicShot(s.cinematicCam);
        if (!mutedRef.current) horrorAudio.playClockToll();
        pendingMinigameClueRef.current = clue;
        setActiveMinigame(directMgId);
        return;
      }

      // Climax anomalies erupt into the Otherworld (deduplicated inside triggerOtherworldShift!)
      if (
        clue.id === 'seat44_note' ||
        clue.id === 'fog_mirror' ||
        clue.id === 'mist_vent' ||
        clue.id === 'truth_confrontation'
      ) {
        enterTrainOtherworld(clueCenterX, clueCenterY);
      }

      // Material foley cues for specific props
      if (!mutedRef.current) {
        if (clue.id === 'window_frost') {
          horrorAudio.playClockToll();
        } else if (clue.id === 'seat12_manual' || clue.id === 'seat44_note' || clue.id === 'berth_diary' || clue.id === 'mail_manifest') {
          horrorAudio.playPaperRustle();
        } else if (clue.id === 'service_bell' || clue.id === 'conductor_log') {
          horrorAudio.playMetalClank();
        } else {
          horrorAudio.playButtonPress();
        }
      }

      // Subtle visual state updates tied to specific carriage clues
      if (clue.id === 'red_faucet') {
        s.faucetRed = false;
      } else if (clue.id === 'crate_inspect') {
        s.sealedBoxes = { crate_a: 'yellow', crate_b: 'blue', crate_c: 'blue' };
      }

      // Unlock linked truth note & anomaly entry organically
      const clueChapter = getK404Chapter(s.carriageIndex);
      const clueChapterLabel = `${clueChapter.code} · ${clueChapter.name}`;
      if (clue.noteId) {
        setCollectedNotes((prev) => (prev.includes(clue.noteId!) ? prev : [...prev, clue.noteId!]));
        const note = TRUTH_NOTES.find((n) => n.id === clue.noteId);
        if (note) {
          pushToast(`已收录批注：${note.title}`,'good', 3200);
          backlog.pushEntry({
            speaker: '真相批注',
            text: `收录批注【${note.title}】：${note.text}`,
            chapter: clueChapterLabel,
            tag: 'clue',
          });
        }
      }
      const anomalyIds = [
        ...(clue.anomalyId ? [clue.anomalyId] : []),
        ...(clue.extraAnomalyIds ?? []),
      ];
      if (anomalyIds.length > 0) {
        let currentSave = loadAnomalyTrainSave();
        let discoveredAny = false;
        for (const anomId of anomalyIds) {
          if (!currentSave.discoveredAnomalies.includes(anomId)) {
            currentSave = discoverTrainAnomaly(anomId);
            discoveredAny = true;
            const entry = TRAIN_ANOMALIES.find((a) => a.id === anomId);
            if (entry) {
              pushToast(`录入档案 ${entry.code}：${entry.title}`, 'anomaly', 3200);
              backlog.pushEntry({
                speaker: '怪谈异常档案',
                text: `录入异常档案 ${entry.code} · ${entry.title}`,
                chapter: clueChapterLabel,
                tag: 'clue',
              });
            }
          }
        }
        if (discoveredAny) {
          setSave(currentSave);
        }
      }

      koiRef.current?.burst(clueCenterX / TRAIN_W, Math.max(0.2, clueCenterY / TRAIN_H), '#fbbf24', {
        count: 16,
        speed: 110,
      });

      if (throttleBeatTimerRef.current !== null) {
        window.clearTimeout(throttleBeatTimerRef.current);
        throttleBeatTimerRef.current = null;
      }
      setActiveClueId(clue.id);
      setCutsceneOrigin('clue');
      setActiveBeats(clue.beats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(clue.beats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(clue.beats[0] ?? null);
    },
    [applyBeatChoreography, backlog.pushEntry, clearAllWalkInputs, enterTrainOtherworld, pushToast]
  );

  const hasCachedExternalDialog = useCallback(() => {
    const root = rootRef.current;
    const dialogs = getCachedVisibleDialogs(true);
    for (let i = 0; i < dialogs.length; i += 1) {
      const dlg = dialogs[i];
      if (root && (root.contains(dlg) || dlg.contains(root))) continue;
      if (
        dlg.getAttribute('aria-modal') === 'false' ||
        dlg.hasAttribute('data-no-scrim') ||
        dlg.hasAttribute('data-cameo-dialog') ||
        Boolean(dlg.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
      ) {
        continue;
      }
      return true;
    }
    return false;
  }, []);

  const hasFreshExternalDialog = useCallback(() => {
    const root = rootRef.current;
    const dialogs = getFreshVisibleDialogs(true);
    for (let i = 0; i < dialogs.length; i += 1) {
      const dlg = dialogs[i];
      if (root && (root.contains(dlg) || dlg.contains(root))) continue;
      if (
        dlg.getAttribute('aria-modal') === 'false' ||
        dlg.hasAttribute('data-no-scrim') ||
        dlg.hasAttribute('data-cameo-dialog') ||
        Boolean(dlg.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
      ) {
        continue;
      }
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [showManual, showArchive, mobileMenuOpen, finaleChoiceOpen, exitConfirmOpen]);

  // ---- Bespoke Tactile Minigame Completion Handlers ----
  const handleMinigameComplete = useCallback(
    (gameId: MysteryMinigameId) => {
      setActiveMinigame(null);
      if (!solvedMinigamesRef.current.includes(gameId)) {
        const nextSolved = [...solvedMinigamesRef.current, gameId];
        solvedMinigamesRef.current = nextSolved;
        setSolvedMinigames(nextSolved);
        persistTrainMinigames(nextSolved);
      } else {
        persistTrainMinigames(solvedMinigamesRef.current);
      }

      const pendingClue = pendingMinigameClueRef.current;
      pendingMinigameClueRef.current = null;

      if (gameId === 'k404_pocketwatch_rewind') {
        const pr = pendingClue ? getClueHitRect(pendingClue) : null;
        enterTrainOtherworld(
          pr ? pr.x + pr.w / 2 : 320,
          pr ? pr.y + pr.h / 2 : 186
        );
        if (!mutedRef.current) {
          horrorAudio.playClockToll();
          horrorAudio.playLockUnlock();
        }
        koiRef.current?.burst(0.54, 0.54, '#fbbf24', { count: 28, speed: 135 });
        pushToast('怀表倒拨至 23:55！表里裂隙洞开，冥轨 404 里世界降临！','anomaly', 3800);
        if (pendingClue) {
          finalizeInspectedClue(pendingClue.id);
        } else {
          setStageMode('explore');
        }
        return;
      }

      if (gameId === 'k404_locomotive_breaker') {
        enterTrainOtherworld(486, 204);
        triggerLocomotiveThrottleMechanism();
        if (pendingClue) {
          if (throttleBeatTimerRef.current !== null) {
            window.clearTimeout(throttleBeatTimerRef.current);
          }
          throttleBeatTimerRef.current = window.setTimeout(() => {
            throttleBeatTimerRef.current = null;
            if (phaseRef.current !== 'playing') {
              return;
            }
            if (
              modalOpenRef.current ||
              stageModeRef.current === 'cutscene' ||
              hasFreshExternalDialog()
            ) {
              queuedPostMinigameClueRef.current = pendingClue;
              return;
            }
            startClueCutscene(pendingClue, true);
          }, 2150);
        }
      }
    },
    [
      enterTrainOtherworld,
      finalizeInspectedClue,
      hasFreshExternalDialog,
      pushToast,
      startClueCutscene,
      triggerLocomotiveThrottleMechanism,
    ]
  );

  // Flush queued post-minigame cutscene automatically once any temporary modal closes
  useEffect(() => {
    if (
      phase !== 'playing' ||
      stageMode !== 'explore' ||
      modalOpenRef.current ||
      hasFreshExternalDialog() ||
      !queuedPostMinigameClueRef.current
    ) {
      return;
    }
    const queued = queuedPostMinigameClueRef.current;
    queuedPostMinigameClueRef.current = null;
    startClueCutscene(queued, true);
  }, [
    phase,
    stageMode,
    showManual,
    showArchive,
    showBacklog,
    exitConfirmOpen,
    finaleChoiceOpen,
    loungeOpen,
    activeMinigame,
    activeDeathId,
    mobileMenuOpen,
    hasFreshExternalDialog,
    startClueCutscene,
  ]);

  const handleMinigameClose = useCallback(() => {
    const pendingClue = pendingMinigameClueRef.current;
    if (pendingClue) {
      seenMinigameIntroCluesRef.current.add(`${liveRef.current.carriageIndex}:${pendingClue.id}`);
    }
    pendingMinigameClueRef.current = null;
    setActiveMinigame(null);
    setStageMode('explore');
    pushToast('已暂离机关校准，随时可再次点击对应物件继续！','info', 2600);
  }, [pushToast]);

  // ---- Advance Current Beat / Finish Cutscene ----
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

    if (!mutedRef.current) horrorAudio.playButtonPress();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(getInitialTypedChars(activeBeats[nextIdx]?.text.length ?? 0));
      applyBeatChoreography(activeBeats[nextIdx]);
      return;
    }

    // Current cutscene sequence completed!
    applyBeatChoreography(null);

    if (cutsceneOrigin === 'clue' && activeClueId) {
      const chapter = getK404Chapter(liveRef.current.carriageIndex);
      const clueObj = chapter.clues.find((c) => c.id === activeClueId) ?? null;
      const mgId = getClueMinigameId(
        chapter.index,
        activeClueId,
        solvedMinigamesRef.current
      );
      if (mgId === 'k404_pocketwatch_rewind' && clueObj) {
        cancelCinematicShot(liveRef.current.cinematicCam);
        seenMinigameIntroCluesRef.current.add(`${chapter.index}:${clueObj.id}`);
        pendingMinigameClueRef.current = clueObj;
        setActiveClueId(null);
        setStageMode('explore');
        setActiveMinigame(mgId);
        return;
      }

      finalizeInspectedClue(activeClueId);
      return;
    }

    if (cutsceneOrigin === 'clear') {
      const chapter = getK404Chapter(liveRef.current.carriageIndex);
      markCarriageCleared(chapter.index);
      if (chapter.index === K404_CARRIAGE_CHAPTERS.length - 1) {
        openFinaleChoiceModal();
        return;
      }
      if (!doorUnlockedRef.current) {
        doorUnlockedRef.current = true;
        setDoorUnlocked(true);
        if (chapter.index === 2 || chapter.index === 3) {
          triggerBulkheadMechanism(true);
        } else if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
          horrorAudio.playWoodDoorCreak();
        }
        koiRef.current?.burst(0.92, 0.5, '#fbbf24', { count: 22, speed: 130 });
        pushToast(`${chapter.nextDoorLabel}已开启！点击右侧车门或下方按钮进入下一节`,'good', 3800);
      }
      setStageMode('explore');
      return;
    }

    // Intro cutscene finished -> enter cozy exploration
    setStageMode('explore');
  }, [
    activeBeats,
    activeClueId,
    applyBeatChoreography,
    beatIndex,
    currentBeat,
    cutsceneOrigin,
    finalizeInspectedClue,
    fullBeatText.length,
    isTypewriterDone,
    markCarriageCleared,
    openFinaleChoiceModal,
    pushToast,
    triggerBulkheadMechanism,
  ]);

  const handleGoNextCarriage = useCallback(() => {
    const idx = liveRef.current.carriageIndex;
    const canAdvance = doorUnlockedRef.current || idx < highestUnlockedCarriageRef.current;
    if (!canAdvance || dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    if (idx + 1 < K404_CARRIAGE_CHAPTERS.length) {
      if (!mutedRef.current) {
        if (idx === 2 || idx === 3) {
          horrorAudio.playHeavyStoneSlide(1.1);
        } else {
          horrorAudio.playWoodDoorCreak();
        }
      }
      enterCarriage(idx + 1, true, { skipIntroIfVisited: true });
    } else if (doorUnlockedRef.current) {
      openFinaleChoiceModal();
    }
  }, [enterCarriage, openFinaleChoiceModal]);

  const handleGoPrevCarriage = useCallback(() => {
    const idx = liveRef.current.carriageIndex;
    if (idx <= 0 || dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    if (!mutedRef.current) {
      horrorAudio.playWoodDoorCreak();
    }
    enterCarriage(idx - 1, false, { skipIntroIfVisited: true });
  }, [enterCarriage]);

  const handleJumpToCarriage = useCallback(
    (targetIdx: number, fromMobileMenu = false) => {
      const otherModalOpen = fromMobileMenu
        ? showManual ||
          showArchive ||
          showBacklog ||
          exitConfirmOpen ||
          finaleChoiceOpen ||
          loungeOpen ||
          activeMinigame !== null ||
          activeDeathId !== null
        : modalOpenRef.current;
      if (
        otherModalOpen ||
        stageModeRef.current === 'cutscene' ||
        liveRef.current.dawnAnimating ||
        dawnTimerRef.current !== null ||
        throttleBeatTimerRef.current !== null
      ) {
        return;
      }
      const curIdx = liveRef.current.carriageIndex;
      if (targetIdx === curIdx) return;
      const isUnlocked =
        targetIdx <= highestUnlockedCarriageRef.current ||
        clearedCarriagesRef.current.includes(targetIdx) ||
        (targetIdx === curIdx + 1 && doorUnlockedRef.current);
      if (!isUnlocked) {
        pushToast(
          `请先查清当前车厢线索，解锁通道后再前往「${CARRIAGE_SHORT_NAMES[targetIdx]}」`,
          'info',
          2800
        );
        return;
      }
      if (!mutedRef.current) {
        horrorAudio.playWoodDoorCreak();
      }
      enterCarriage(targetIdx, targetIdx > save.checkpointCarriage, {
        skipIntroIfVisited: true,
      });
    },
    [
      activeDeathId,
      activeMinigame,
      enterCarriage,
      exitConfirmOpen,
      finaleChoiceOpen,
      loungeOpen,
      pushToast,
      save.checkpointCarriage,
      showArchive,
      showBacklog,
      showManual,
    ]
  );

  const handleTriggerHint = useCallback(() => {
    const nowSec = performance.now() / 1000;
    hintPulseUntilRef.current = nowSec + 8.5;
    setShowWayfinder(true);
    showWayfinderRef.current = true;
    if (!mutedRef.current) {
      horrorAudio.playButtonPress();
    }

    if (stageModeRef.current === 'cutscene') {
      pushToast('剧情演出中：点击画面或按 Space 继续，演出结束即可自由探索','info', 3400);
      return;
    }

    const s = liveRef.current;
    const chapter = getK404Chapter(s.carriageIndex);
    if (doorUnlockedRef.current) {
      if (s.carriageIndex < K404_CARRIAGE_CHAPTERS.length - 1) {
        const nextShort = CARRIAGE_SHORT_NAMES[s.carriageIndex + 1];
        pushToast(
          `本节线索已查清！往右走过钢门前往【${nextShort}】，或直接点击下方「下一节车厢 →」`,
          'good',
          4200
        );
      } else {
        pushToast('真相已全部揭开！点击下方「步入破晓」迎接结局！','good', 4000);
      }
      return;
    }

    const targetClue = getNextUndiscoveredClue(
      chapter,
      inspectedCluesRef.current,
      solvedMinigamesRef.current
    );
    if (!targetClue) return;

    const hintKey = `${s.carriageIndex}:${targetClue.id}`;
    const nextTier =
      hintClickRef.current.key === hintKey ? Math.min(2, hintClickRef.current.tier + 1) : 1;
    hintClickRef.current = { key: hintKey, tier: nextTier };

    const cleanTitle = getCleanClueTitle(targetClue);
    const cr = getClueHitRect(targetClue);
    const targetX = cr.x + cr.w / 2;
    const dirText = Math.abs(targetX - s.playerX) < 42 ? '就在附近' : targetX > s.playerX ? '往右' : '往左';

    if (nextTier === 1) {
      pushToast(`线索提示：${targetClue.shortHint}（已开启金色脉冲指引）`,'info', 4400);
    } else {
      pushToast(
        `精准指引：${dirText}调查「${cleanTitle}」，点击高亮目标或按 [E] 即可触发！`,
        'good',
        4400
      );
    }
  }, [pushToast]);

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

  // ---- Auto-Record Active Dialogue Beats into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    backlog.pushEntry({
      speaker: isPlayer ? playerDisplayName : (currentBeat.speakerName || '旁白'),
      speakerId: isPlayer ? resolvePlayerPortraitSpeakerId(character.species) : isNarrator ? undefined : currentBeat.speakerId,
      text: currentBeat.text,
      chapter: `${currentChapter.code} · ${currentChapter.name}`,
      tag: 'dialogue',
    });
  }, [phase, stageMode, currentBeat, currentChapter, playerDisplayName, character.species, backlog.pushEntry]);

  // Pause held walk keys when leaving explore mode or opening overlays
  useEffect(() => {
    const modalOpen =
      showManual ||
      showBacklog ||
      showArchive ||
      loungeOpen ||
      exitConfirmOpen ||
      finaleChoiceOpen ||
      mobileMenuOpen ||
      activeMinigame !== null ||
      activeDeathId !== null;
    if (stageMode === 'explore' && !modalOpen && !exitConfirmOpen) {
      return;
    }
    clearAllWalkInputs();
  }, [
    stageMode,
    showManual,
    showBacklog,
    showArchive,
    loungeOpen,
    exitConfirmOpen,
    finaleChoiceOpen,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    clearAllWalkInputs,
  ]);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
        return;
      }
      if (
        phaseRef.current === 'playing' &&
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current &&
        queuedPostMinigameClueRef.current
      ) {
        const queued = queuedPostMinigameClueRef.current;
        queuedPostMinigameClueRef.current = null;
        startClueCutscene(queued, true);
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog, startClueCutscene]);

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / Tab / H / L / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (hasFreshExternalDialog() && !isElementTopmostDialog(rootRef.current)) return;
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
            window.dispatchEvent(new Event('resize'));
          }
          return;
        }
        if (
          activeDeathId !== null ||
          (phaseRef.current === 'playing' &&
            (dawnTimerRef.current !== null || liveRef.current.dawnAnimating))
        ) {
          return;
        }
        if (activeMinigame !== null) return;
        if (exitConfirmOpen) {
          e.preventDefault();
          setExitConfirmOpen(false);
          return;
        }
        if (loungeOpen) {
          e.preventDefault();
          setLoungeOpen(false);
          return;
        }
        if (finaleChoiceOpen) {
          e.preventDefault();
          setFinaleChoiceOpen(false);
          return;
        }
        if (showArchive) {
          e.preventDefault();
          setShowArchive(false);
          return;
        }
        if (showManual) {
          e.preventDefault();
          setShowManual(false);
          return;
        }
        if (mobileMenuOpen) {
          e.preventDefault();
          setMobileMenuOpen(false);
          return;
        }
        if (toolsMenuRef.current?.open) {
          e.preventDefault();
          toolsMenuRef.current.removeAttribute('open');
          return;
        }
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          handleRequestExitConfirm();
          return;
        }
        if (phaseRef.current === 'lobby' || phaseRef.current === 'ending') {
          e.preventDefault();
          handleExitTrain(returnZone);
          return;
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;
      if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;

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

      if (finaleChoiceOpen) {
        if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.key === '1') {
            e.preventDefault();
            triggerDawnFinale('dawn');
            return;
          }
          if (e.key === '2') {
            const conductorUnlocked =
              collectedNotes.length >= 4 || save.discoveredAnomalies.length >= 12;
            if (conductorUnlocked) {
              e.preventDefault();
              triggerDawnFinale('conductor');
            }
            return;
          }
          if (e.key === '3') {
            e.preventDefault();
            triggerDawnFinale('passenger404');
            return;
          }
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
        toolsMenuRef.current?.removeAttribute('open');
        handleTriggerHint();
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
          finaleChoiceOpen ||
          loungeOpen ||
          showManual ||
          showArchive ||
          mobileMenuOpen
        ) {
          return;
        }
        e.preventDefault();
        toolsMenuRef.current?.removeAttribute('open');
        setShowBacklog((v) => !v);
        return;
      }

      if (e.key === 'Tab') {
        if (
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          showManual ||
          activeMinigame !== null ||
          activeDeathId !== null ||
          finaleChoiceOpen ||
          showBacklog ||
          loungeOpen ||
          showArchive ||
          mobileMenuOpen
        ) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        toolsMenuRef.current?.removeAttribute('open');
        if (!mutedRef.current) horrorAudio.playPaperRustle();
        setShowManual(true);
        return;
      }

      if (modalOpenRef.current) return;

      const hudControlFocused = Boolean(getFocusedHudControl());
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === ' ' ||
          e.key === 'a' ||
          e.key === 'A' ||
          e.key === 'ArrowLeft' ||
          e.key === 'd' ||
          e.key === 'D' ||
          e.key === 'ArrowRight')
      ) {
        blurFocusedHudControl();
      }

      if (stageModeRef.current === 'cutscene') {
        if (e.key === 'Enter' && inInteractiveControl) {
          return;
        }
        if (e.key === ' ' && inInteractiveControl && !hudControlFocused) {
          return;
        }
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          if (e.repeat) return;
          advanceBeat();
        }
        return;
      }

      // Explore mode controls
      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingNextDoor = false;
        s.pendingSpecialId = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingNextDoor = false;
        s.pendingSpecialId = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if (e.key === 'Enter' && inInteractiveControl) {
          return;
        }
        if (e.key === ' ' && inInteractiveControl && !hudControlFocused) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        const chapter = getK404Chapter(s.carriageIndex);
        if (doorUnlockedRef.current && s.playerX >= EXIT_DOOR_X - 74) {
          handleGoNextCarriage();
          return;
        }
        if (s.nearbyClueId) {
          const clue = chapter.clues.find((c) => c.id === s.nearbyClueId);
          if (clue) {
            startClueCutscene(clue);
            return;
          }
        }
        // Convenience: if player presses E while slightly further, auto-walk to nearest uncollected clue!
        const uninspected = chapter.clues.filter(
          (c) =>
            !inspectedCluesRef.current.includes(c.id) ||
            getClueMinigameId(s.carriageIndex, c.id, solvedMinigamesRef.current) !== null
        );
        if (uninspected.length > 0) {
          const nearest = uninspected.reduce((best, cur) => {
            const bestR = getClueHitRect(best);
            const curR = getClueHitRect(cur);
            return Math.abs(curR.x + curR.w / 2 - s.playerX) < Math.abs(bestR.x + bestR.w / 2 - s.playerX)
              ? cur
              : best;
          });
          const nr = getClueHitRect(nearest);
          s.walkTargetX = Math.max(58, Math.min(578, nr.x + nr.w / 2));
          s.pendingClueId = nearest.id;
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
    clearTimers,
    collectedNotes.length,
    exitConfirmOpen,
    finaleChoiceOpen,
    getFocusedHudControl,
    handleConfirmReturnToLobby,
    handleExitTrain,
    handleGoNextCarriage,
    handleRequestExitConfirm,
    handleTriggerHint,
    hasFreshExternalDialog,
    loungeOpen,
    mobileMenuOpen,
    returnZone,
    save.discoveredAnomalies.length,
    showArchive,
    showBacklog,
    showManual,
    startClueCutscene,
    syncWalkInputs,
    triggerDawnFinale,
  ]);

  // ---- Main 60 FPS Animation & Rendering Loop ----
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
      s.time = tSec;
      const chapter = getK404Chapter(s.carriageIndex);

      // 1. Update player movement & hop
      let moveDir = 0;
      if (
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current &&
        !s.dawnAnimating
      ) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(56, Math.min(584, s.playerX + moveDir * 168 * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current) {
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.playerWalking = false;

          if (stageModeRef.current === 'explore') {
            if (s.pendingSpecialId === 'bulkhead_lever') {
              s.pendingSpecialId = null;
              triggerBulkheadMechanism(false);
            } else if (s.pendingNextDoor && doorUnlockedRef.current) {
              s.pendingNextDoor = false;
              handleGoNextCarriage();
            } else if (s.pendingClueId) {
              const targetClue = chapter.clues.find((c) => c.id === s.pendingClueId);
              s.pendingClueId = null;
              if (targetClue) {
                startClueCutscene(targetClue);
              }
            }
          }
        } else {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), 185 * dt);
          s.playerX = Math.max(56, Math.min(584, s.playerX + step));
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

      // 2. Smoothly animate cast actors (walk to targetX, hop arcs, walk cycle)
      for (const a of s.actors) {
        const dx = a.targetX - a.x;
        if (Math.abs(dx) > 1.5) {
          const speed = 132 * dt;
          const step = Math.sign(dx) * Math.min(Math.abs(dx), speed);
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

      // 3. Nearby clue detection in explore mode (using exact sprite-fitted rect centers)
      let closestId: string | null = null;
      if (stageModeRef.current === 'explore') {
        let bestDist = 72;
        for (const c of chapter.clues) {
          const cr = getClueHitRect(c);
          const d = Math.abs(s.playerX - (cr.x + cr.w / 2));
          if (d < bestDist) {
            bestDist = d;
            closestId = c.id;
          }
        }
      }
      if (closestId !== s.nearbyClueId) {
        s.nearbyClueId = closestId;
        setNearbyClueId(closestId);
      }

      // 4. Physical mechanisms, cinematic close-up camera, Otherworld reality shift & dawn finale progression
      stepCinematicCamera(s.cinematicCam, dt);
      if (!screenShakeEnabledRef.current) {
        s.cinematicCam.shakeX = 0;
        s.cinematicCam.shakeY = 0;
      }
      stepOtherworldState(s.otherworld, dt);
      s.bulkheadDoorSlide = approachMechanismProgress(
        s.bulkheadDoorSlide,
        s.bulkheadDoorOpen,
        dt,
        0.56
      );
      s.throttlePush = approachMechanismProgress(s.throttlePush, s.throttleOpen, dt, 0.54);
      if (s.dawnAnimating && !s.dawnIsLoopEnding) {
        s.endingDawnProgress = Math.min(1, s.endingDawnProgress + dt * 0.72);
      }

      // 5. Render crisp 2× DPR 640×360 pixel carriage canvas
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

          const renderState: TrainRenderState = {
            carriageIndex: s.carriageIndex,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            hiding: false,
            eyesClosed: s.stageCue === 'blackout_brief',
            flashlightOn: true,
            san: 100,
            blackoutActive: s.stageCue === 'blackout_brief',
            flickerIntensity: s.stageCue === 'flicker' ? 0.65 : 0,
            mistX: s.stageCue === 'mist_drift' ? 320 + Math.sin(tSec * 0.7) * 90 : null,
            stewardX: null,
            stewardIsFake: false,
            faucetRed: s.faucetRed,
            sealedBoxes: s.sealedBoxes,
            doorUnlocked: doorUnlockedRef.current,
            hoveredHotspotId: s.hoveredClueId,
            nearbyHotspotId: s.nearbyClueId,
            character: characterRef.current,
            endingDawnProgress: s.endingDawnProgress,
            // Pure story-theater extensions (hide clue tags during cutscenes for cinema-clean bubbles!)
            storyActors: visibleActors,
            storyClues:
              stageModeRef.current === 'explore'
                ? chapter.clues.map((c) => {
                    const cleanLabel = getCleanClueTitle(c);
                    const hasMinigame =
                      getClueMinigameId(s.carriageIndex, c.id, solvedMinigamesRef.current) !== null;
                    const cr = getClueHitRect(c);
                    return {
                      id: c.id,
                      x: cr.x,
                      y: cr.y,
                      w: cr.w,
                      h: cr.h,
                      emoji: hasMinigame ? '◆' : c.required ? '★' : '✦',
                      label: cleanLabel,
                      inspected: inspectedCluesRef.current.includes(c.id),
                      required: c.required,
                    };
                  })
                : [],
            nextDoorBeacon:
              doorUnlockedRef.current && chapter.index < K404_CARRIAGE_CHAPTERS.length - 1
                ? { x: EXIT_DOOR_X, y: EXIT_DOOR_Y, label: stripTrainUiEmoji(chapter.nextDoorLabel) }
                : null,
            walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            stageCue: s.stageCue ?? 'none',
            cinematicCam: s.cinematicCam,
            bulkheadDoorSlide: s.bulkheadDoorSlide,
            throttlePush: s.throttlePush,
            showHints: showHintsRef.current,
            hoveredSpecialId: s.hoveredSpecialId,
            horrorEscalation:
              s.carriageIndex === 0
                ? s.otherworld.level > 0.01 ||
                  inspectedCluesRef.current.includes('seat44_note') ||
                  solvedMinigamesRef.current.includes('k404_pocketwatch_rewind')
                  ? Math.max(s.otherworld.level, 0.72)
                  : 0
                : s.carriageIndex === 1
                  ? Math.max(s.otherworld.level, inspectedCluesRef.current.length > 0 ? 0.35 : 0.16)
                  : s.carriageIndex === 2
                    ? Math.max(s.otherworld.level, 0.52)
                    : s.carriageIndex === 3
                      ? Math.max(s.otherworld.level, 0.75)
                      : s.carriageIndex === 4
                        ? Math.max(s.otherworld.level, 0.9)
                        : Math.max(s.otherworld.level, 0.85),
          };

          renderAnomalyTrainCarriage(ctx, renderState);
          const otherworldOverlayState =
            stageModeRef.current === 'cutscene'
              ? { ...s.otherworld, bannerTimer: 0 }
              : s.otherworld;
          renderOtherworldOverlay(ctx, 640, 360, s.time, otherworldOverlayState);

          // Shared Canvas Wayfinder & Progressive Hint Beacon (Explore Mode only)
          if (stageModeRef.current === 'explore' && !s.dawnAnimating) {
            const strongPulse = now / 1000 < hintPulseUntilRef.current;
            let doorTarget: WayfinderDoorTarget | null = null;
            let propTarget: WayfinderPropTarget | null = null;

            if (doorUnlockedRef.current) {
              if (s.carriageIndex < K404_CARRIAGE_CHAPTERS.length - 1) {
                const nextShort = CARRIAGE_SHORT_NAMES[s.carriageIndex + 1];
                doorTarget = {
                  side: 'right',
                  targetRoomName: `下一节·${nextShort}`,
                };
              }
            } else {
              const targetClue = getNextUndiscoveredClue(
                chapter,
                inspectedCluesRef.current,
                solvedMinigamesRef.current
              );
              if (targetClue) {
                const cr = getClueHitRect(targetClue);
                const cleanLabel = getCleanClueTitle(targetClue);
                const hasMinigame =
                  getClueMinigameId(s.carriageIndex, targetClue.id, solvedMinigamesRef.current) !==
                  null;
                propTarget = {
                  x: cr.x + cr.w / 2,
                  y: Math.max(88, cr.y),
                  label: hasMinigame ? `${cleanLabel}·机关` : cleanLabel,
                  accentHex: hasMinigame ? '#38bdf8' : '#fbbf24',
                };
              }
            }

            renderCanvasWayfinder(ctx, TRAIN_W, TRAIN_H, tSec, {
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
    handleGoNextCarriage,
    hasCachedExternalDialog,
    phase,
    playerDisplayName,
    startClueCutscene,
    triggerBulkheadMechanism,
  ]);

  // ---- Canvas Pointer Interaction (Exact 2D Sprite-Fitted Hitboxes +7px padding) ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * TRAIN_W;
    const sy = ((e.clientY - rect.top) / rect.height) * TRAIN_H;
    return screenToCinematicWorld(liveRef.current.cinematicCam, sx, sy, TRAIN_W, TRAIN_H);
  };

  // ---- Unified Priority-Ranked, Euclidean-Distance Hit Resolver ----
  // Ensures unsolved mini-game triggers & mechanisms ALWAYS beat already-examined props/exits/traps!
  const resolveCanvasHit = (
    pt: { x: number; y: number },
    s: LiveTrainState,
    chapter: K404CarriageChapter
  ):
    | { kind: 'special'; id: 'taboo_seat44' | 'taboo_fake_brake' | 'bulkhead_lever' | 'exit_door' }
    | { kind: 'clue'; clue: K404CluePoint }
    | null => {
    type HitCandidate = {
      priority: number;
      distSq: number;
      result:
        | { kind: 'special'; id: 'taboo_seat44' | 'taboo_fake_brake' | 'bulkhead_lever' | 'exit_door' }
        | { kind: 'clue'; clue: K404CluePoint };
    };
    const candidates: HitCandidate[] = [];
    const pushIfHit = (
      rect: TrainRect,
      priority: number,
      result: HitCandidate['result'],
      pad = HIT_PAD
    ) => {
      if (!hitTestRect(pt.x, pt.y, rect, pad)) return;
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      candidates.push({ priority, distSq: dx * dx + dy * dy, result });
    };

    // 1. Clue props (Tier 4 if active unsolved mini-game trigger, Tier 3 if uninspected, Tier 1 if already inspected)
    for (const clue of chapter.clues) {
      const hasUnsolvedMinigame =
        getClueMinigameId(s.carriageIndex, clue.id, solvedMinigamesRef.current) !== null;
      const isInspected = inspectedCluesRef.current.includes(clue.id);
      const priority = hasUnsolvedMinigame ? 4 : isInspected ? 1 : 3;
      const cluePad = clue.id === 'seat44_note' ? 4 : HIT_PAD;
      pushIfHit(getClueHitRect(clue), priority, { kind: 'clue', clue }, cluePad);
    }

    // 2. Physical one-shot bulkhead lever (Tier 4 when unsolved, Tier 1 once locked open)
    if (s.carriageIndex === 2 || s.carriageIndex === 3) {
      const alreadyOpen = s.bulkheadDoorOpen || s.bulkheadDoorSlide >= 0.92;
      pushIfHit(TRAIN_SPECIAL_RECTS.bulkhead_lever, alreadyOpen ? 1 : 4, {
        kind: 'special',
        id: 'bulkhead_lever',
      });
    }

    // 3. Unlocked right-side exit door (Tier 2 — beats already-opened lever & inspected props!)
    if (doorUnlockedRef.current && s.carriageIndex < K404_CARRIAGE_CHAPTERS.length - 1) {
      pushIfHit(TRAIN_SPECIAL_RECTS.exit_door, 2, {
        kind: 'special',
        id: 'exit_door',
      });
    }

    // 4. 16+ Taboo death traps (tight padding so adjacent clues like seat44_note NEVER overlap instant-kill!)
    if (s.carriageIndex === 0) {
      pushIfHit(
        TRAIN_SPECIAL_RECTS.taboo_seat44,
        2,
        {
          kind: 'special',
          id: 'taboo_seat44',
        },
        2
      );
    }
    if (s.carriageIndex === 3 || s.carriageIndex === 4) {
      pushIfHit(TRAIN_SPECIAL_RECTS.taboo_fake_brake, 2, {
        kind: 'special',
        id: 'taboo_fake_brake',
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) =>
      b.priority !== a.priority ? b.priority - a.priority : a.distSq - b.distSq
    );
    return candidates[0].result;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredClueId = null;
      liveRef.current.hoveredSpecialId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const chapter = getK404Chapter(s.carriageIndex);
    const resolved = resolveCanvasHit(pt, s, chapter);

    if (!resolved) {
      s.hoveredSpecialId = null;
      s.hoveredClueId = null;
      return;
    }
    if (resolved.kind === 'special') {
      s.hoveredSpecialId = resolved.id;
      s.hoveredClueId = null;
    } else {
      s.hoveredSpecialId = null;
      s.hoveredClueId = resolved.clue.id;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    toolsMenuRef.current?.removeAttribute('open');
    if (
      modalOpenRef.current ||
      liveRef.current.dawnAnimating ||
      dawnTimerRef.current !== null ||
      throttleBeatTimerRef.current !== null
    ) {
      return;
    }
    blurFocusedHudControl();

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const chapter = getK404Chapter(s.carriageIndex);
    const resolved = resolveCanvasHit(pt, s, chapter);

    if (resolved?.kind === 'special') {
      if (resolved.id === 'taboo_seat44') {
        triggerTabooTrap('train_seat44_gaze');
        return;
      }
      if (resolved.id === 'taboo_fake_brake') {
        triggerTabooTrap('train_black_mist');
        return;
      }
      if (resolved.id === 'bulkhead_lever') {
        if (s.bulkheadDoorOpen || s.bulkheadDoorSlide >= 0.92) {
          triggerBulkheadMechanism(false);
          return;
        }
        const leverX = TRAIN_SPECIAL_RECTS.bulkhead_lever.x;
        if (Math.abs(s.playerX - (leverX - 18)) <= 92) {
          triggerBulkheadMechanism(false);
        } else {
          s.walkTargetX = Math.min(566, leverX - 16);
          s.pendingSpecialId = 'bulkhead_lever';
          s.pendingClueId = null;
          s.pendingNextDoor = false;
        }
        return;
      }
      if (resolved.id === 'exit_door') {
        if (Math.abs(s.playerX - (EXIT_DOOR_X - 24)) <= 76) {
          handleGoNextCarriage();
        } else {
          s.walkTargetX = Math.min(578, EXIT_DOOR_X - 22);
          s.pendingNextDoor = true;
          s.pendingClueId = null;
          s.pendingSpecialId = null;
        }
        return;
      }
    }

    if (resolved?.kind === 'clue') {
      const hit = resolved.clue;
      const hr = getClueHitRect(hit);
      const targetX = Math.max(58, Math.min(578, hr.x + hr.w / 2));
      if (Math.abs(s.playerX - targetX) <= 84) {
        startClueCutscene(hit);
      } else {
        s.walkTargetX = targetX;
        s.pendingClueId = hit.id;
        s.pendingNextDoor = false;
        s.pendingSpecialId = null;
      }
      return;
    }

    // Otherwise smoothly walk to clicked floor x-position
    s.walkTargetX = Math.max(56, Math.min(584, pt.x));
    s.pendingClueId = null;
    s.pendingNextDoor = false;
    s.pendingSpecialId = null;
  };

  // ---- Shared Rule & Clue Manual Modal ----
  const renderManualModal = () => {
    if (!showManual) return null;
    const totalNotes = TRUTH_NOTES.length;
    const verifiedCount = TRUTH_NOTES.filter((n) => collectedNotes.includes(n.id)).length;
    const pendingCount = Math.max(0, totalNotes - verifiedCount);
    const notesPct = totalNotes > 0 ? Math.round((verifiedCount / totalNotes) * 100) : 0;
    const allNotesComplete = totalNotes > 0 && verifiedCount >= totalNotes;
    const filteredNotes = TRUTH_NOTES.map((note, idx) => ({
      note,
      idx,
      found: collectedNotes.includes(note.id),
    })).filter((item) => {
      if (noteFilter === 'verified') return item.found;
      if (noteFilter === 'pending') return !item.found;
      return true;
    });

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="K404 列车守则与线索手账"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const shouldClose = backdropDownRef.current;
          backdropDownRef.current = false;
          if (shouldClose && e.target === e.currentTarget) setShowManual(false);
        }}
      >
        <div
          className="px-modal max-h-[96%] w-full max-w-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="book" size={15} className="shrink-0" />
              <span className="truncate text-sm font-black tracking-wide">
                《K404 列车守则与线索手账》
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="px-close shrink-0"
              aria-label="关闭手账"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Pinned Deduction Evidence Progress Bar */}
          <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 [@media(max-height:660px)]:py-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--px-fg)]">
                <PixelUiIcon name={allNotesComplete ? 'check' : 'notes'} size={12} />
                <span>
                  已收录证物 {verifiedCount}/{totalNotes} · {notesPct}%
                </span>
              </span>
              {allNotesComplete ? (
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
                  allNotesComplete
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-300'
                }`}
                style={{ width: `${notesPct}%` }}
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs [@media(max-height:660px)]:py-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setManualTab('rules')}
                data-active={manualTab === 'rules'}
                className={`px-btn !min-h-[28px] !px-2.5 !py-0.5 !text-xs ${manualTab === 'rules' ? 'px-btn-accent' : ''}`}
              >
                官方乘客守则（{OFFICIAL_RULES.length}条）
              </button>
              <button
                type="button"
                onClick={() => setManualTab('notes')}
                data-active={manualTab === 'notes'}
                className={`px-btn tabular-nums !min-h-[28px] !px-2.5 !py-0.5 !text-xs ${manualTab === 'notes' ? 'px-btn-accent' : ''}`}
              >
                铅笔批注线索（{verifiedCount}/{totalNotes}）
              </button>
            </div>
            {manualTab === 'notes' && (
              <div className="flex items-center gap-1 text-[11px]" role="group" aria-label="证物筛选">
                {(
                  [
                    { id: 'all', label: `全部 ${totalNotes}` },
                    { id: 'verified', label: `已查明 ${verifiedCount}` },
                    { id: 'pending', label: `待勘查 ${pendingCount}` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNoteFilter(f.id)}
                    data-active={noteFilter === f.id}
                    className={`px-btn tabular-nums !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                      noteFilter === f.id ? 'px-btn-accent' : ''
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs [@media(max-height:660px)]:p-2.5">
            {manualTab === 'rules' ? (
              OFFICIAL_RULES.map((rule) => {
                const noteId = contradictedRuleMap.get(rule.no);
                const isDebunked = Boolean(noteId);
                const ruleCode = `规则 ${String(rule.no).padStart(2, '0')}`;
                return (
                  <div
                    key={rule.no}
                    className={`px-card !border-2 p-2.5 ${
                      isDebunked
                        ? '!border-amber-400/80 bg-amber-950/20'
                        : '!border-[var(--px-accent)]/55'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider tabular-nums ${
                            isDebunked
                              ? 'border-amber-300/80 bg-amber-900/75 text-amber-100'
                              : 'border-[var(--px-accent)]/75 bg-[var(--px-badge-bg)] text-[var(--px-badge-fg)]'
                          }`}
                        >
                          {ruleCode}
                        </span>
                        <span className="font-black text-[var(--px-badge-fg)]">
                          {rule.title}
                        </span>
                      </div>
                      {isDebunked && noteId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightNoteId(noteId);
                            setNoteFilter('all');
                            setManualTab('notes');
                          }}
                          className="px-btn px-btn-accent !min-h-[22px] !px-2 !py-0.5 !text-[10px]"
                        >
                          <PixelUiIcon name="notes" size={11} />
                          <span>已识破伪造 · 查看批注</span>
                        </button>
                      ) : (
                        <span className="inline-flex shrink-0 items-center border border-[var(--px-card-border)] bg-[var(--px-bg-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--px-muted)]">
                          现行守则
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1.5 leading-relaxed ${
                        isDebunked
                          ? 'text-[var(--px-muted)] line-through decoration-amber-400/80 decoration-2'
                          : 'text-[var(--px-fg)]'
                      }`}
                    >
                      {rule.text}
                    </p>
                  </div>
                );
              })
            ) : (
              <div className="space-y-2">
                {filteredNotes.length === 0 ? (
                  <div className="px-card p-4 text-center text-xs text-[var(--px-muted)]">
                    {noteFilter === 'pending'
                      ? '✓ 全案证物齐备，已无待勘查的铅笔批注！'
                      : '尚未收录任何铅笔批注，请在各节车厢点击发光线索核查。'}
                  </div>
                ) : (
                  filteredNotes.map(({ note, idx, found }) => {
                    const isHighlighted = highlightNoteId === note.id;
                    return (
                      <div
                        key={note.id}
                        className={`px-card p-2.5 transition ${
                          isHighlighted
                            ? 'ring-2 ring-[var(--px-accent)]'
                            : found
                              ? ''
                              : 'opacity-75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 font-black text-[var(--px-badge-fg)]">
                            <span className="border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[10px] tabular-nums">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>
                              {found ? note.title : `0${note.carriageIndex + 1}号车厢 · 待调查批注`}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            {found ? (
                              <span className="inline-flex shrink-0 items-center border border-emerald-400/65 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                ✓ 已核实
                              </span>
                            ) : (
                              <span className="inline-flex shrink-0 items-center border border-amber-400/55 bg-amber-950/65 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                                待勘查
                              </span>
                            )}
                            <span className="px-plate !py-0.5 !text-[10px]">
                              {found ? note.authorHint : `位于 0${note.carriageIndex + 1}号车厢`}
                            </span>
                          </div>
                        </div>
                        {found ? (
                          <>
                            <p className="mt-1.5 leading-relaxed text-[var(--px-fg)]">{note.text}</p>
                            {note.contradictsRuleNo && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold tabular-nums text-[var(--px-accent)]">
                                <PixelUiIcon name="sparkle" size={11} />
                                <span>
                                  戳穿官方守则 规则 {String(note.contradictsRuleNo).padStart(2, '0')} 伪造条款
                                </span>
                              </div>
                            )}
                          </>
                        ) : (
                          <p className="mt-1 text-[var(--px-muted)]">
                            在对应车厢漫步并点击发光线索，即可自动收录此条批注。
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ---- Shared Anomaly Archive Modal ----
  const renderArchiveModal = () => {
    if (!showArchive) return null;
    const dangerStyle: Record<string, string> = {
      低危: 'bg-sky-900/70 text-sky-200 border-sky-500/40',
      中危: 'bg-amber-900/70 text-amber-200 border-amber-500/40',
      高危: 'bg-orange-900/70 text-orange-200 border-orange-500/40',
      禁忌: 'bg-rose-900/80 text-rose-200 border-rose-500/50',
    };
    const totalAnomalies = TRAIN_ANOMALIES.length;
    const foundAnomalies = TRAIN_ANOMALIES.filter((entry) =>
      save.discoveredAnomalies.includes(entry.id)
    ).length;
    const pendingAnomalies = Math.max(0, totalAnomalies - foundAnomalies);
    const archivePct =
      totalAnomalies > 0 ? Math.round((foundAnomalies / totalAnomalies) * 100) : 0;
    const allAnomaliesComplete = totalAnomalies > 0 && foundAnomalies >= totalAnomalies;
    const filteredAnomalies = TRAIN_ANOMALIES.map((entry) => ({
      entry,
      found: save.discoveredAnomalies.includes(entry.id),
    })).filter((item) => {
      if (archiveFilter === 'verified') return item.found;
      if (archiveFilter === 'pending') return !item.found;
      return true;
    });

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="K404 怪谈异常档案"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const shouldClose = backdropDownRef.current;
          backdropDownRef.current = false;
          if (shouldClose && e.target === e.currentTarget) setShowArchive(false);
        }}
      >
        <div
          className="px-modal max-h-[96%] w-full max-w-3xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="books" size={15} className="shrink-0" />
              <span className="truncate text-sm font-black tabular-nums">
                《K404 怪谈异常档案》（{foundAnomalies}/{totalAnomalies}）
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowArchive(false)}
              aria-label="关闭"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Pinned Archive Progress + Compact 1-Line Filter Bar */}
          <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 [@media(max-height:660px)]:py-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--px-fg)]">
                <PixelUiIcon name={allAnomaliesComplete ? 'check' : 'books'} size={12} />
                <span>
                  已收录证物 {foundAnomalies}/{totalAnomalies} · {archivePct}%
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                {allAnomaliesComplete && (
                  <span className="inline-flex items-center border border-emerald-400/70 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                    ✓ 全案证物齐备
                  </span>
                )}
                <div className="flex items-center gap-1" role="group" aria-label="档案筛选">
                  {(
                    [
                      { id: 'all', label: `全部 ${totalAnomalies}` },
                      { id: 'verified', label: `已查明 ${foundAnomalies}` },
                      { id: 'pending', label: `待勘查 ${pendingAnomalies}` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setArchiveFilter(f.id)}
                      data-active={archiveFilter === f.id}
                      className={`px-btn tabular-nums !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                        archiveFilter === f.id ? 'px-btn-accent' : ''
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-bar mt-1 h-2 w-full">
              <div
                className={`px-bar-fill transition-all duration-300 ${
                  allAnomaliesComplete
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-300'
                }`}
                style={{ width: `${archivePct}%` }}
              />
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 [@media(max-height:660px)]:p-2.5">
            {filteredAnomalies.length === 0 ? (
              <div className="px-card col-span-full p-4 text-center text-xs text-[var(--px-muted)]">
                {archiveFilter === 'pending'
                  ? '✓ 全案证物齐备，所有异常档案均已收录！'
                  : '尚未收录任何异常档案，请登车展开调查。'}
              </div>
            ) : (
              filteredAnomalies.map(({ entry, found }) => (
                <div
                  key={entry.id}
                  className={`px-card p-2.5 text-xs ${found ? '' : 'opacity-70'}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[var(--px-badge-fg)]">
                      <PixelUiIcon name={found ? 'warning' : 'lock'} size={12} />
                      <span>{found ? `${entry.code} · ${entry.title}` : `${entry.code} · 未知异常`}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {found ? (
                        <span className="inline-flex shrink-0 items-center border border-emerald-400/65 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                          ✓ 已核实
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center border border-amber-400/55 bg-amber-950/65 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                          待勘查
                        </span>
                      )}
                      <span className={`border px-1.5 py-0.5 text-[10px] font-bold ${dangerStyle[entry.danger]}`}>
                        {entry.danger}
                      </span>
                    </div>
                  </div>
                  <div className="mt-0.5 text-[10px] text-[var(--px-muted)]">{entry.carriage}</div>
                  {found ? (
                    <>
                      <p className="mt-1 text-[var(--px-fg)]">{entry.summary}</p>
                      <p className="mt-1 flex items-start gap-1 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="guide" size={11} className="mt-0.5 shrink-0" />
                        <span>调查记录：{entry.truth}</span>
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-[var(--px-muted)]">在 {entry.carriage} 调查发光线索后即可解锁档案。</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: LOBBY PHASE (Spoiler-Free Pure Story Exploration Lobby)
  // ============================================================================
  if (phase === 'lobby') {
    return (
      <div
        ref={rootRef}
        data-px-theme="train"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#070b14] via-[#0d1924] to-[#070b14] p-2 [@media(max-height:460px)]:p-1 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl [@media(max-height:460px)]:max-h-full">
          {/* Header with unmistakable Return button */}
          <div className="px-modal-head flex-nowrap [@media(min-height:461px)_and_(max-height:660px)]:!py-1.5 [@media(max-height:460px)]:!py-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="clock" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                  《{K404_LOBBY_META.title}》
                </h1>
                {save.clearedTrueEnding && (
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-xs !text-emerald-300">
                    <PixelUiIcon name="check" size={12} />
                    <span>已通关</span>
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenMap}
                className="px-btn"
                aria-label="世界地图"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">地图</span>
              </button>
              <button
                type="button"
                onClick={() => handleExitTrain(returnZone)}
                className="px-close"
                aria-label="返回"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(min-height:461px)_and_(max-height:660px)]:p-3 [@media(max-height:460px)]:p-2">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-3.5 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814] [@media(min-height:461px)_and_(max-height:660px)]:mb-2.5 [@media(max-height:460px)]:mb-1.5">
              <img
                src="./scenes/hd/mystery_midnight_train.webp"
                alt="《404 午夜专列 · 归途》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-40 w-full object-cover sm:h-48 [@media(min-height:461px)_and_(max-height:660px)]:h-32 [@media(min-height:361px)_and_(max-height:460px)]:h-24 [@media(max-height:360px)]:h-14"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2.5 left-3 flex items-end justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {K404_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise Premise */}
            <div className="px-card p-3.5 text-[13px] leading-relaxed [@media(min-height:461px)_and_(max-height:660px)]:p-2.5 [@media(max-height:460px)]:p-2 [@media(max-height:460px)]:text-xs [@media(max-height:460px)]:leading-snug">
              <p>{K404_LOBBY_META.premise}</p>
              {save.clearedTrueEnding && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)] pt-2.5 text-xs text-[var(--px-badge-fg)]">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>已解锁星穹观景车厢与海滨镇</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!mutedRef.current) soundEngine.playSecretUnlock();
                        setLoungeOpen(true);
                      }}
                      className="px-btn px-btn-accent !text-xs"
                    >
                      <span>观景车厢</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExitTrain('seaside')}
                      className="px-btn !text-xs"
                    >
                      <span>海滨镇 →</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Progressive Disclosure: Cast & Carriages Drawer (Default Collapsed) */}
            <details className="px-card mt-3.5 overflow-hidden [@media(min-height:461px)_and_(max-height:660px)]:mt-2.5 [@media(max-height:460px)]:mt-1.5">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="paw" size={13} />
                  <span>同行角色与 6 节车厢情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {K404_LOBBY_META.castPreview.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-center justify-between rounded border border-[var(--px-card-border)] px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-black text-[var(--px-badge-fg)]">{c.name}</span>
                      <span className="text-xs text-[var(--px-muted)]">{c.role}</span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {K404_CARRIAGE_CHAPTERS.map((ch) => (
                    <div
                      key={ch.index}
                      className="rounded border border-[var(--px-card-border)] px-1.5 py-1.5 text-center"
                    >
                      <div className="text-xs font-bold text-[var(--px-accent)]">{ch.code}</div>
                      <div className="mt-0.5 truncate text-xs text-[var(--px-fg)]">{ch.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          </div>

          {/* Pinned Primary CTA Footer */}
          <div className="shrink-0 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2 [@media(max-height:660px)]:px-3 [@media(max-height:660px)]:py-1.5">
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <button
                type="button"
                onClick={() => startStoryRun(save.checkpointCarriage > 0)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm [@media(max-height:660px)]:!min-h-[34px] [@media(max-height:660px)]:!py-1.5"
              >
                <TrainFront className="h-4 w-4" />
                <span>
                  {save.checkpointCarriage > 0
                    ? `继续第 0${save.checkpointCarriage + 1} 号车厢`
                    : '从 01 号车厢启程'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowArchive(true)}
                className="px-btn !min-h-[40px] !py-2 !text-xs [@media(max-height:660px)]:!min-h-[34px] [@media(max-height:660px)]:!py-1.5"
              >
                <BookOpen className="h-4 w-4" />
                <span>异常档案 ({save.discoveredAnomalies.length}/{TRAIN_ANOMALIES.length})</span>
              </button>
            </div>

            {save.checkpointCarriage > 0 && (
              <div className="mt-1.5 flex justify-end [@media(max-height:660px)]:mt-1">
                <button
                  type="button"
                  onClick={() => startStoryRun(false)}
                  className="text-xs font-bold text-[var(--px-muted)] underline-offset-4 hover:text-[var(--px-fg)] hover:underline"
                >
                  从 01 号车厢重新开始
                </button>
              </div>
            )}
          </div>
        </div>

        {renderArchiveModal()}
        {loungeOpen && (
          <K404LuxuryLoungeModal
            open={loungeOpen}
            character={character}
            pet={loadOrCreatePet()}
            currentZone="station"
            onClose={() => setLoungeOpen(false)}
            onTravelTo={(target) => {
              setLoungeOpen(false);
              handleExitTrain(target);
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER: DAWN FINALE CELEBRATION PHASE (Supports All 3 Endings)
  // ============================================================================
  if (phase === 'ending') {
    const ending = TRAIN_ENDINGS[activeEndingId] ?? TRAIN_ENDINGS.dawn;
    const isLoopEnding = ending.id === 'passenger404';
    return (
      <div
        ref={rootRef}
        data-px-theme="train"
        className={`game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b p-2 text-[var(--px-fg)] ${
          isLoopEnding
            ? 'from-[#14070d] via-[#260b16] to-[#0b060c]'
            : 'from-[#0b0e18] via-[#1a1a32] to-[#0b0e18]'
        }`}
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="px-plate !h-9 !w-9 shrink-0 justify-center !p-0">
                <PixelUiIcon name={isLoopEnding ? 'warning' : 'sunset'} size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-black sm:text-lg">{ending.title}</h2>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-[10px]">
                  <PixelUiIcon name={isLoopEnding ? 'skull' : 'trophy'} size={11} />
                  <span>{ending.badge}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleExitTrain(returnZone)}
              className="px-close shrink-0"
              aria-label="返回"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(max-height:660px)]:p-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 [@media(max-height:660px)]:mb-2">
              <p className="text-xs font-bold text-[var(--px-muted)]">{ending.subtitle}</p>
              <span className="px-plate !py-0.5 !text-[10px]">
                结局收录 {save.unlockedEndings.length} / 3
              </span>
            </div>
            <div className="px-card space-y-2 p-3 text-xs leading-relaxed sm:text-sm [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:p-2.5">
              {ending.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 [@media(max-height:660px)]:mt-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">收录批注</div>
                <div className="text-sm font-black text-[var(--px-badge-fg)]">
                  {collectedNotes.length} / {TRUTH_NOTES.length}
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">怪谈异常档案</div>
                <div className="text-sm font-black text-[var(--px-accent)]">
                  {save.discoveredAnomalies.length} / {TRAIN_ANOMALIES.length}
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">蜜罐币奖励</div>
                <div className="inline-flex items-center justify-center gap-1 text-sm font-black text-amber-300">
                  <span>+{endingCoinsEarned}</span>
                  <PixelUiIcon name="honey" size={13} />
                </div>
              </div>
            </div>

            {ending.unlocksRailway ? (
              <div className="px-card mt-3 p-3 [@media(max-height:660px)]:mt-2 [@media(max-height:660px)]:p-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[var(--px-badge-fg)] sm:text-sm">
                  <PixelUiIcon name="sparkle" size={14} />
                  <span>
                    {ending.id === 'conductor'
                      ? '已加冕【晨曦掌灯人】并永久解锁【K404 炫酷星穹专列皮肤】与【潮汐灯塔海滨镇】！'
                      : '已永久解锁【K404 炫酷星穹专列皮肤】与【潮汐灯塔海滨镇】！'}
                  </span>
                  {endingNewlyUnlocked && (
                    <span className="px-plate !py-0.5 !text-[10px]">首次解锁</span>
                  )}
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!mutedRef.current) soundEngine.playSecretUnlock();
                      setLoungeOpen(true);
                    }}
                    className="px-btn px-btn-accent !min-h-[38px] w-full !py-2 !text-sm"
                  >
                    <PixelUiIcon name="sparkle" size={14} />
                    <span>进入星穹豪华观景车厢</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExitTrain('seaside')}
                    className="px-btn !min-h-[38px] w-full !py-2 !text-sm"
                  >
                    <PixelUiIcon name="compass" size={14} />
                    <span>搭乘专列去海滨镇 →</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-card mt-3 border-rose-500/45 bg-rose-950/35 p-3 [@media(max-height:660px)]:mt-2 [@media(max-height:660px)]:p-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-black text-rose-200 sm:text-sm">
                  <PixelUiIcon name="warning" size={14} />
                  <span>你误拉了红色 404 号制动阀，被困在午夜循环站台——但命运仍可改写！</span>
                  {endingNewlyUnlocked && (
                    <span className="px-plate !py-0.5 !text-[10px]">伪结局已收录</span>
                  )}
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      liveRef.current.dawnAnimating = false;
                      liveRef.current.endingDawnProgress = 0;
                      liveRef.current.dawnIsLoopEnding = false;
                      liveRef.current.stageCue = 'none';
                      setPhase('playing');
                      setStageMode('explore');
                      setFinaleChoiceOpen(true);
                    }}
                    className="px-btn px-btn-accent !min-h-[38px] w-full !py-2 !text-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>回溯驾驶舱 · 重选制动阀</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startStoryRun(false)}
                    className="px-btn !min-h-[38px] w-full !py-2 !text-sm"
                  >
                    <PixelUiIcon name="compass" size={14} />
                    <span>从 01 号车厢重新启程</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4 [@media(max-height:660px)]:mt-2">
              <button
                type="button"
                onClick={() => {
                  liveRef.current.dawnAnimating = false;
                  liveRef.current.endingDawnProgress = 0;
                  liveRef.current.dawnIsLoopEnding = false;
                  liveRef.current.stageCue = 'none';
                  setPhase('playing');
                  setStageMode('explore');
                  setFinaleChoiceOpen(true);
                }}
                className="px-btn !min-h-[34px]"
              >
                <PixelUiIcon name="sparkle" size={13} />
                <span>重选终章结局</span>
              </button>
              <button
                type="button"
                onClick={() => startStoryRun(false)}
                className="px-btn !min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重温剧情
              </button>
              <button
                type="button"
                onClick={() => handleExitTrain('station')}
                className="px-btn !min-h-[34px]"
              >
                <PixelUiIcon name="map" size={13} />
                <span>返回森林车站</span>
              </button>
              <button
                type="button"
                onClick={() => handleExitTrain(returnZone)}
                className="px-btn !min-h-[34px]"
              >
                <Home className="h-3.5 w-3.5" />
                ← 返回上一场景
              </button>
            </div>
          </div>
        </div>
        {loungeOpen && (
          <K404LuxuryLoungeModal
            open={loungeOpen}
            character={character}
            pet={loadOrCreatePet()}
            currentZone="station"
            onClose={() => setLoungeOpen(false)}
            onTravelTo={(target) => {
              setLoungeOpen(false);
              handleExitTrain(target);
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (Pure Story Exploration & Floating-Bubble Theater)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  // Compute safe percentage coordinates for the floating speech bubble (never clipped!)
  const bubbleLeftPct = bubbleAnchor
    ? Math.max(24, Math.min(76, (bubbleAnchor.x / TRAIN_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(22, Math.min(64, ((TRAIN_H - bubbleAnchor.y) / TRAIN_H) * 100 + 2))
    : 36;

  return (
    <div
      ref={rootRef}
      data-px-theme="train"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#070a14] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <header className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="px-plate inline-flex min-w-0 shrink items-center gap-1 whitespace-nowrap">
            <PixelUiIcon name="clock" size={13} className="shrink-0" />
            <span className="truncate">{currentChapter.code} · {currentChapter.name}</span>
          </span>
          <span
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !text-[10px] ${
              doorUnlocked
                ? '!border-emerald-400/65 !bg-emerald-950/60 !text-emerald-300'
                : ''
            }`}
            title={
              doorUnlocked
                ? '当前车厢关键线索已全部查清'
                : `当前车厢线索进度 ${inspectedRequiredCount}/${requiredClues.length}`
            }
          >
            {doorUnlocked ? (
              <span>✓ 本节已查清</span>
            ) : (
              <>
                <PixelUiIcon name="notes" size={12} />
                <span>线索 {inspectedRequiredCount}/{requiredClues.length}</span>
              </>
            )}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {otherworldUnlocked && (
            <button
              type="button"
              onClick={handleToggleOtherworld}
              className={`px-btn shrink-0 ${inOtherworld ? 'px-btn-accent' : ''}`}
              title={inOtherworld ? '切回表世界' : '切入冥轨里世界'}
            >
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name={inOtherworld ? 'warning' : 'sun'} size={13} />
                <span>{inOtherworld ? '里世界' : '表世界'}</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleTriggerHint}
            className="px-btn px-btn-accent shrink-0"
            title="获取渐进式解谜提示并脉冲高亮下一处目标 (H)"
          >
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="sparkle" size={13} />
              <span>提示</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              toolsMenuRef.current?.removeAttribute('open');
              if (!muted) horrorAudio.playPaperRustle();
              setHighlightNoteId(null);
              setShowManual(true);
            }}
            className="px-btn shrink-0"
            title="规则与线索手账 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">手账</span>
            <span className="text-xs opacity-85">
              {collectedNotes.length}/{TRUTH_NOTES.length}
            </span>
          </button>

          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => {
              toolsMenuRef.current?.removeAttribute('open');
              setShowBacklog(true);
            }}
            variant="mystery"
          />

          <details ref={toolsMenuRef} className="relative z-40">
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
                <span className={trainDeathCount > 0 ? 'text-rose-300' : ''}>{trainDeathCount}/2</span>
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
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowArchive(true);
                }}
                className="px-btn !justify-start !text-xs"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>异常档案</span>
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
                  onOpenMap();
                }}
                className="px-btn !justify-start !text-xs"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>世界地图</span>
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

          <button
            type="button"
            onClick={handleRequestExitConfirm}
            title="退出确认（返回大厅或返回小镇）"
            className="px-btn shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        </div>
      </header>

      {/* SLIM INLINE CARRIAGE QUICK-JUMP STRIP + OBJECTIVE HINT (Desktop; hidden on mobile/compact fullscreen) */}
      <div className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 text-[11px] font-bold text-[var(--px-fg)] max-md:hidden [@media(max-height:540px)]:hidden">
        <div
          className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto"
          role="navigation"
          aria-label="车厢快捷切换"
        >
          {K404_CARRIAGE_CHAPTERS.map((ch, idx) => {
            const isCurrent = idx === carriageIndex;
            const isCleared = clearedCarriages.includes(idx);
            const maxUnlocked = Math.max(
              highestUnlockedCarriage,
              doorUnlocked ? Math.min(K404_CARRIAGE_CHAPTERS.length - 1, carriageIndex + 1) : carriageIndex
            );
            const isUnlocked = idx <= maxUnlocked || isCleared;
            const isTarget = !isCleared && idx === maxUnlocked;

            return (
              <button
                key={ch.index}
                type="button"
                disabled={stageMode === 'cutscene' || !isUnlocked}
                onClick={() => handleJumpToCarriage(idx)}
                data-active={isCurrent}
                title={
                  stageMode === 'cutscene'
                    ? '剧情演出中，结束后可切换车厢'
                    : isUnlocked
                      ? `${ch.code} · ${ch.name}${isCleared ? '（已通关，点击快捷切换）' : '（当前目标车厢）'}`
                      : `${ch.code} · ${ch.name}（查清前节线索后解锁）`
                }
                className={`px-btn shrink-0 !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] ${
                  isCurrent
                    ? 'px-btn-accent'
                    : isUnlocked
                      ? ''
                      : 'opacity-50'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <PixelUiIcon
                  name={isCleared ? 'check' : isTarget ? 'star' : 'lock'}
                  size={12}
                />
                <span>{CARRIAGE_SHORT_NAMES[idx]}</span>
              </button>
            );
          })}
        </div>

        <div className="min-w-0 truncate text-right text-[10px] text-[var(--px-badge-fg)] sm:text-[11px]">
          {stageMode === 'cutscene' ? (
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="play" size={12} />
              <span>剧情演出中 · 点击画面或按 Space 继续</span>
            </span>
          ) : doorUnlocked ? (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <PixelUiIcon name="sparkle" size={12} />
              <span>本节已查清！往右过门或点击「下一节车厢 →」</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="compass" size={12} />
              <span>{currentChapter.ambientHint}</span>
            </span>
          )}
        </div>
      </div>

      {/* MAIN 16:9 KOI-DENSITY TRAIN STAGE CONTAINER */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050811] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-amber-500/45 bg-[#070b14] shadow-[0_0_40px_rgba(0,0,0,0.75)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
            <canvas
              ref={canvasRef}
              data-webgl2-scene="horror_mystery"
              width={TRAIN_W * 2}
              height={TRAIN_H * 2}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                liveRef.current.hoveredClueId = null;
                liveRef.current.hoveredSpecialId = null;
              }}
              onClick={handleCanvasClick}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art h-full w-full cursor-pointer"
            />

            {/* Toast Pill (Shifts cleanly away from top-center narrator dialogue header when active) */}
            {toast && (
              <div
                className={`pointer-events-none absolute left-1/2 z-30 inline-flex max-w-[90cqw] -translate-x-1/2 items-center justify-center gap-1.5 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.8)] transition-all duration-150 ${
                  stageMode === 'cutscene' && currentBeat && bubbleMode && (isNarratorBeat || !bubbleAnchor)
                    ? 'bottom-3 max-md:portrait:bottom-auto max-md:portrait:top-2'
                    : 'top-2 max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
                } ${
                  toast.tone === 'good'
                    ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
                    : toast.tone === 'anomaly'
                      ? 'border-teal-400/70 bg-teal-950/90 text-teal-100'
                      : 'border-amber-400/60 bg-[#0c101c]/90 text-amber-100'
                }`}
              >
                <PixelUiIcon
                  name={toast.tone === 'good' ? 'check' : toast.tone === 'anomaly' ? 'warning' : 'guide'}
                  size={13}
                />
                <span>{stripTrainUiEmoji(toast.text)}</span>
              </div>
            )}

            {/* FLOATING SPEECH BUBBLE (100% Full Text Visible, Never Clipped!) */}
            {stageMode === 'cutscene' && currentBeat && bubbleMode && (
              <div
                onClick={advanceBeat}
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
                      ? 'border-amber-400/70 bg-[#121629]/94 text-amber-100'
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
                      tone={isNarratorBeat ? 'amber' : 'wood'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                            isNarratorBeat
                              ? 'bg-amber-500/20 text-amber-200'
                              : 'bg-[#3d2210] text-[#fef08a]'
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
                    className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#593318] bg-[#fffbeb]"
                    style={{ left: `${bubbleLeftPct}%` }}
                  />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE BAR (Full Text Visible, Never Clipped!) */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={advanceBeat}
                className="absolute right-3 bottom-2.5 left-3 z-20 max-h-[64cqh] cursor-pointer overflow-y-auto border-2 border-amber-400/80 bg-[#0a1310]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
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
                      className="mt-1 min-h-[2.6em] font-bold break-words whitespace-pre-wrap text-amber-50"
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
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-amber-400/75 bg-[#0b111c]/96 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-400/25 pb-2">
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
                    tone="amber"
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block max-w-full truncate rounded px-2 py-0.5 text-xs font-black ${
                        isNarratorBeat
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-[#3d2210] text-[#fef08a]'
                      }`}
                    >
                      {resolvedSpeakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-amber-200/70 tabular-nums">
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

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-amber-400/25 pt-2">
                <span className="text-[11px] font-bold text-amber-200/65">轻触推进剧情</span>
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
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col justify-start overflow-y-auto pb-14">
              <div className="flex flex-col gap-2 border-2 border-amber-500/50 bg-[#0b111c]/94 p-3 [@media(max-height:500px)]:p-2 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-amber-200">
                    {currentChapter.code} · {currentChapter.name}
                  </span>
                  <span
                    className={`px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] ${
                      doorUnlocked
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {doorUnlocked ? (
                      <>
                        <PixelUiIcon name="check" size={11} />
                        <span>本节已查清</span>
                      </>
                    ) : (
                      <span>
                        线索 {inspectedRequiredCount}/{requiredClues.length}
                      </span>
                    )}
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-amber-100/90">
                  <PixelUiIcon
                    name={doorUnlocked ? 'sparkle' : 'compass'}
                    size={13}
                    className="mt-0.5 shrink-0"
                  />
                  <span>
                    {doorUnlocked
                      ? '本节线索已全部查清！可步行至车门或点击右下角前往下一节车厢。'
                      : currentChapter.ambientHint}
                  </span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/20 pt-2 text-[10px] font-bold text-amber-200/70">
                  <span>
                    手账 {collectedNotes.length}/{TRUTH_NOTES.length} · 异常{' '}
                    {save.discoveredAnomalies.length}/{TRAIN_ANOMALIES.length}
                  </span>
                  <span>点击场景热点或使用下方按键移动</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* MOBILE / COMPACT FULLSCREEN FLOATING HUD + TOP-RIGHT ≡ 更多 MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact Exit + Carriage Badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-92px)] items-center gap-1">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-float-pill inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] font-black active:scale-95"
          >
            <span>← 返回</span>
          </button>
          {!(stageMode === 'cutscene' && currentBeat) && (
            <span className="px-plate min-w-0 truncate !py-1 !text-[10px]">
              <span className="truncate">
                {currentChapter.code} · {currentChapter.name}
              </span>
              <span className="inline-flex shrink-0 items-center opacity-85">
                {doorUnlocked ? (
                  <PixelUiIcon name="check" size={11} />
                ) : (
                  `${inspectedRequiredCount}/${requiredClues.length}`
                )}
              </span>
            </span>
          )}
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
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-44px)] w-[min(340px,calc(100%-16px))] overflow-x-hidden overflow-y-auto p-2 text-xs"
            >
              {/* Current Carriage Status & Objective Cue */}
              <div className="px-card mb-1.5 min-w-0 overflow-hidden px-2 py-1 text-[10px] leading-snug">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="truncate font-black text-[var(--px-badge-fg)]">
                    {currentChapter.code} · {currentChapter.name}
                  </span>
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] !text-rose-300">
                    <PixelUiIcon name="skull" size={11} />
                    <span>死局 {trainDeathCount}/2</span>
                  </span>
                </div>
                <p className="flex w-full min-w-0 items-start gap-1 text-[10px] text-[var(--px-fg)]">
                  <PixelUiIcon
                    name={stageMode === 'cutscene' ? 'play' : doorUnlocked ? 'sparkle' : 'compass'}
                    size={11}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {stageMode === 'cutscene'
                      ? '剧情演出中（点击画面或右下角继续）'
                      : doorUnlocked
                        ? '本节线索已查清！可前往下一节车厢'
                        : currentChapter.ambientHint}
                  </span>
                </p>
              </div>

              {/* 6-Carriage Switcher */}
              <div className="mb-1.5">
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                  <PixelUiIcon name="clock" size={11} />
                  <span>车厢快捷切换</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {K404_CARRIAGE_CHAPTERS.map((ch, idx) => {
                    const isCurrent = idx === carriageIndex;
                    const isCleared = clearedCarriages.includes(idx);
                    const maxUnlocked = Math.max(
                      highestUnlockedCarriage,
                      doorUnlocked
                        ? Math.min(K404_CARRIAGE_CHAPTERS.length - 1, carriageIndex + 1)
                        : carriageIndex
                    );
                    const isUnlocked = idx <= maxUnlocked || isCleared;
                    const isTarget = !isCleared && idx === maxUnlocked;
                    return (
                      <button
                        key={ch.index}
                        type="button"
                        disabled={stageMode === 'cutscene' || !isUnlocked}
                        onClick={() => {
                          handleJumpToCarriage(idx, true);
                          setMobileMenuOpen(false);
                        }}
                        data-active={isCurrent}
                        className={`px-btn min-w-0 w-full overflow-hidden !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] ${
                          isCurrent
                            ? 'px-btn-accent'
                            : isUnlocked
                              ? ''
                              : 'opacity-50'
                        } disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        <PixelUiIcon
                          name={isCleared ? 'check' : isTarget ? 'star' : 'lock'}
                          size={11}
                          className="shrink-0"
                        />
                        <span className="truncate">{CARRIAGE_SHORT_NAMES[idx]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exploration Aids & Display Toggles */}
              <div className="mb-1.5">
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                  <PixelUiIcon name="compass" size={11} />
                  <span>探索辅助与显示</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setShowWayfinder((v) => !v)}
                    data-active={showWayfinder}
                    className={`px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px] ${showWayfinder ? 'px-btn-accent' : ''}`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="compass" size={12} className="shrink-0" />
                      <span className="truncate">指引：{showWayfinder ? '开' : '关'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleTriggerHint();
                      setMobileMenuOpen(false);
                    }}
                    className="px-btn px-btn-accent min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="sparkle" size={12} className="shrink-0" />
                      <span className="truncate">渐进提示</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHints((v) => !v)}
                    data-active={showHints}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="notes" size={12} className="shrink-0" />
                      <span className="truncate">线索框：{showHints ? '开' : '关'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBubbleMode((v) => !v)}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="emote" size={12} className="shrink-0" />
                      <span className="truncate">{bubbleMode ? '气泡模式' : '字幕模式'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    data-bgm-mute-toggle="true"
                    onClick={handleToggleMute}
                    className={`px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px] ${
                      otherworldUnlocked ? '' : 'col-span-2'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name={muted ? 'mute' : 'volume'} size={12} className="shrink-0" />
                      <span className="truncate">{muted ? '声音：静音' : '声音：开启'}</span>
                    </span>
                  </button>
                  {otherworldUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleOtherworld();
                        setMobileMenuOpen(false);
                      }}
                      className={`px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-start !px-2 !py-0.5 !text-[10px] ${inOtherworld ? 'px-btn-accent' : ''}`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <PixelUiIcon name={inOtherworld ? 'warning' : 'sun'} size={12} className="shrink-0" />
                        <span className="truncate">{inOtherworld ? '切回表世界' : '切入里世界'}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Manual, Archive, Backlog, Map, Lobby & Exit */}
              <div className="space-y-1 border-t-2 border-[var(--px-ink)] pt-1.5">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setHighlightNoteId(null);
                      setMobileMenuOpen(false);
                      setShowManual(true);
                      if (!muted) horrorAudio.playPaperRustle();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-between !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="book" size={12} className="shrink-0" />
                      <span className="truncate">守则与线索手账</span>
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums opacity-85">
                      {collectedNotes.length}/{TRUTH_NOTES.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowArchive(true);
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !justify-between !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="books" size={12} className="shrink-0" />
                      <span className="truncate">怪谈异常档案</span>
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums opacity-85">
                      {save.discoveredAnomalies.length}/{TRAIN_ANOMALIES.length}
                    </span>
                  </button>
                </div>

                <StoryBacklogTriggerButton
                  count={backlog.count}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowBacklog(true);
                  }}
                  variant="mystery"
                  className="w-full justify-center !min-h-[26px] !py-0.5 !text-[10px]"
                />

                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenMap();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="map" size={12} className="shrink-0" />
                      <span className="truncate">地图</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmReturnToLobby()}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !px-2 !py-0.5 !text-[10px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="guide" size={12} className="shrink-0" />
                      <span className="truncate">目录</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
                      setMobileMenuOpen(false);
                      handleExitTrain(returnZone);
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !min-h-[26px] !px-2 !py-0.5 !text-[10px] !text-rose-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="quit" size={12} className="shrink-0" />
                      <span className="truncate">退出</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Floating Minimal Controls */}
        {!activeMinigame &&
          !showManual &&
          !showArchive &&
          !showBacklog &&
          !loungeOpen &&
          !finaleChoiceOpen &&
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
            {/* Bottom-Left Compact Floating Walk & Previous Carriage Pills */}
            <div className="fixed bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.5rem,var(--safe-left))] z-30 flex items-center gap-1 [@media(max-height:540px)_and_(orientation:landscape)]:flex-col-reverse [@media(max-height:540px)_and_(orientation:landscape)]:items-start">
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
              {carriageIndex > 0 && (
                <button
                  type="button"
                  onClick={handleGoPrevCarriage}
                  className="px-btn !h-8 !px-2 !text-[10px] active:scale-95 [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5"
                >
                  ← 上节
                </button>
              )}
            </div>

            {/* Bottom-Right Compact Floating Investigate / Next Carriage Pills */}
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(56%,calc(100%-176px))] flex-wrap items-center justify-end gap-1">
              {nearbyClue && (
                <button
                  type="button"
                  onClick={() => startClueCutscene(nearbyClue)}
                  className="px-btn px-btn-accent active:scale-95"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span className="max-w-[116px] truncate">
                    {inspectedClues.includes(nearbyClue.id) ? '重温' : '调查'}
                    {getCleanClueTitle(nearbyClue)}
                  </span>
                </button>
              )}
              {!nearbyClue && !doorUnlocked && nextTargetClue && (
                <button
                  type="button"
                  onClick={() => {
                    const nr = getClueHitRect(nextTargetClue);
                    liveRef.current.walkTargetX = Math.max(58, Math.min(578, nr.x + nr.w / 2));
                    liveRef.current.pendingClueId = nextTargetClue.id;
                  }}
                  className="px-btn active:scale-95"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="notes" size={13} />
                    <span className="max-w-[132px] truncate">
                      下处线索·{getCleanClueTitle(nextTargetClue)}
                    </span>
                  </span>
                </button>
              )}
              {(doorUnlocked || carriageIndex < highestUnlockedCarriage) && (
                <button
                  type="button"
                  onClick={handleGoNextCarriage}
                  className="px-btn px-btn-accent active:scale-95"
                >
                  {carriageIndex < K404_CARRIAGE_CHAPTERS.length - 1 ? (
                    <span>下一节 →</span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="sunset" size={13} />
                      <span>破晓 →</span>
                    </span>
                  )}
                </button>
              )}
            </div>
          </>
        ))}
      </div>
      )}

      {/* SLIM BOTTOM ACTION BAR (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">{resolvedSpeakerName || currentChapter.name}</span>
              <span className="shrink-0 text-[var(--px-muted)]">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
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
                {isTypewriterDone ? (
                  <span className="inline-flex items-center gap-1">
                    <span>继续</span>
                    <PixelUiIcon name="play" size={10} />
                  </span>
                ) : (
                  <span>显示全文</span>
                )}
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Compact Walk Arrows + Inline Previous Carriage Quick-Jump */}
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
              {carriageIndex > 0 && (
                <button
                  type="button"
                  onClick={handleGoPrevCarriage}
                  title={`返回 ${CARRIAGE_SHORT_NAMES[carriageIndex - 1]}`}
                  className="px-btn shrink-0"
                >
                  <span>← 上一节车厢</span>
                </button>
              )}
              <span className="hidden text-[11px] font-semibold text-[var(--px-muted)] sm:inline">
                A/D 漫步 · 点击发光线索
              </span>
            </div>

            {/* Contextual Investigate / Next Carriage Action Buttons */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyClue && (
                <button
                  type="button"
                  onClick={() => startClueCutscene(nearbyClue)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>
                    {inspectedClues.includes(nearbyClue.id) ? '重温' : '调查'}「
                    {getCleanClueTitle(nearbyClue)}」
                  </span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyClue && !doorUnlocked && nextTargetClue && (
                <button
                  type="button"
                  onClick={() => {
                    const nr = getClueHitRect(nextTargetClue);
                    liveRef.current.walkTargetX = Math.max(58, Math.min(578, nr.x + nr.w / 2));
                    liveRef.current.pendingClueId = nextTargetClue.id;
                  }}
                  className="px-btn"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="notes" size={13} />
                    <span>
                      下处线索：{getCleanClueTitle(nextTargetClue)}
                      {getClueMinigameId(
                        currentChapter.index,
                        nextTargetClue.id,
                        solvedMinigames
                      ) !== null
                        ? '·机关'
                        : ''}
                    </span>
                  </span>
                </button>
              )}

              {(doorUnlocked || carriageIndex < highestUnlockedCarriage) && (
                <button
                  type="button"
                  onClick={handleGoNextCarriage}
                  title={stripTrainUiEmoji(currentChapter.nextDoorLabel)}
                  className="px-btn px-btn-accent"
                >
                  {carriageIndex < K404_CARRIAGE_CHAPTERS.length - 1 ? (
                    <span>下一节车厢 →</span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="sunset" size={13} />
                      <span>步入破晓 →</span>
                    </span>
                  )}
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {renderManualModal()}
      {renderArchiveModal()}

      {/* Carriage 06 Finale 3-Ending Choice Modal (True Dawn / Secret Conductor / Loop 404) */}
      {finaleChoiceOpen && (() => {
        const foundAnomalyCount = save.discoveredAnomalies.length;
        const conductorUnlocked = collectedNotes.length >= 4 || foundAnomalyCount >= 12;
        const hasDawn = save.unlockedEndings.includes('dawn');
        const hasConductor = save.unlockedEndings.includes('conductor');
        const hasLoop = save.unlockedEndings.includes('passenger404');
        return (
          <div
            className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06050c]/85"
            role="dialog"
            aria-modal="true"
            aria-label="06号驾驶舱 · 终章制动抉择"
            onMouseDown={(e) => {
              backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const shouldClose = backdropDownRef.current;
              backdropDownRef.current = false;
              if (shouldClose && e.target === e.currentTarget) setFinaleChoiceOpen(false);
            }}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-[94%] w-full max-w-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head flex-nowrap">
                <div className="flex min-w-0 items-center gap-2">
                  <PixelUiIcon name="sunset" size={16} className="shrink-0" />
                  <span className="truncate text-sm font-black tracking-wide sm:text-base">
                    06 号驾驶舱 · 终章制动抉择
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="px-plate !py-0.5 !text-[10px]">
                    已收录结局 {save.unlockedEndings.length}/3
                  </span>
                  <button
                    type="button"
                    onClick={() => setFinaleChoiceOpen(false)}
                    aria-label="暂缓抉择"
                    className="px-close shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs sm:p-4">
                <p className="px-card p-2.5 leading-relaxed text-[var(--px-muted)]">
                  午夜 00:04 的浓雾正在前窗外剧烈翻涌。驾驶台前并列着蓝色晨曦制动阀、沈渡留下的原任黄铜哨，以及守则第 8 条大力鼓吹的猩红 404 号制动阀——请做出你的最终抉择：
                </p>

                {/* Option 1: True Dawn Ending */}
                <button
                  type="button"
                  onClick={() => triggerDawnFinale('dawn')}
                  className="px-card group flex w-full flex-col gap-1 border-sky-400/50 bg-sky-950/35 p-3 text-left transition hover:border-sky-300 hover:bg-sky-950/55"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-black text-sky-200">
                      <PixelUiIcon name="sunset" size={14} />
                      <span>拉下蓝色晨曦紧急制动</span>
                    </span>
                    <span className="px-plate !py-0.5 !text-[10px] !text-sky-200">
                      {hasDawn ? '真结局 · 已收录' : '真结局 · 破晓归途'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--px-muted)]">
                    遵循沈渡日志撕裂 00:04 血月循环，全速驶抵潮汐灯塔海滨镇并永久解锁森林车站专列。
                  </p>
                </button>

                {/* Option 2: Secret Conductor Ending */}
                <button
                  type="button"
                  disabled={!conductorUnlocked}
                  onClick={() => {
                    if (conductorUnlocked) triggerDawnFinale('conductor');
                  }}
                  className={`px-card flex w-full flex-col gap-1 p-3 text-left transition ${
                    conductorUnlocked
                      ? 'border-amber-400/60 bg-amber-950/35 hover:border-amber-300 hover:bg-amber-950/55'
                      : 'cursor-not-allowed border-stone-600/40 bg-[#161322]/70 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-black ${
                        conductorUnlocked ? 'text-amber-200' : 'text-[var(--px-muted)]'
                      }`}
                    >
                      <PixelUiIcon name={conductorUnlocked ? 'trophy' : 'lock'} size={14} />
                      <span>吹响乘务长黄铜哨 · 接管列车</span>
                    </span>
                    <span className="px-plate !py-0.5 !text-[10px] !text-amber-200">
                      {hasConductor
                        ? '隐藏结局 · 已收录'
                        : conductorUnlocked
                          ? '隐藏结局 · 已解锁'
                          : '隐藏结局 · 待解锁'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--px-muted)]">
                    {conductorUnlocked
                      ? '凭一路查明的真相吹响原任黄铜哨，涤净整趟午夜铁道并加冕「晨曦掌灯人」（奖励 +150 蜜罐币）！'
                      : `解锁条件：本局收录 ≥4 份真相批注（当前 ${collectedNotes.length}/4）或怪谈异常档案 ≥12 条（当前 ${foundAnomalyCount}/12）。`}
                  </p>
                </button>

                {/* Option 3: Mystery Loop / Bad Ending */}
                <button
                  type="button"
                  onClick={() => triggerDawnFinale('passenger404')}
                  className="px-card group flex w-full flex-col gap-1 border-rose-500/45 bg-rose-950/30 p-3 text-left transition hover:border-rose-400 hover:bg-rose-950/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-black text-rose-200">
                      <PixelUiIcon name="warning" size={14} />
                      <span>误拉红色 404 号制动阀</span>
                    </span>
                    <span className="px-plate !py-0.5 !text-[10px] !text-rose-200">
                      {hasLoop ? '伪结局 · 已收录' : '伪结局 · 第 404 号乘客'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--px-muted)]">
                    听信篡改后的第 8 条守则拉下猩红拉杆，停泊于午夜 00:00 幽灵站台（可随时回溯重选，用于收集 3/3 全结局）。
                  </p>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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
                    if (dawnTimerRef.current !== null || liveRef.current.dawnAnimating) return;
                    setExitConfirmOpen(false);
                    handleExitTrain(returnZone);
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

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        title="K404 午夜诡异列车"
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
        onRetry={handleDeathRetry}
        onExit={() => {
          setActiveDeathId(null);
          handleExitTrain(returnZone);
        }}
      />
    </div>
  );
}
