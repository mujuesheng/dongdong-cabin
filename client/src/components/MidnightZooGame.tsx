import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Lock,
  MessageCircle,
  Moon,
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
  OUTER_ZOO_CLUE_IDS,
  STAFF_ARCHIVE_UNLOCK_BEATS,
  SUNRISE_TRUTH_FINALE_BEATS,
  ZOO_CHAPTERS,
  ZOO_CLUES,
  ZOO_ENDING_META,
  ZOO_INTRO_BEATS,
  ZOO_LOBBY_META,
  ZOO_STAFF_RECORDS,
  ZOO_ZONES,
  ZOO_ZONE_ORDER,
  getActiveZooChapter,
  isMidnightZooCleared,
  loadMidnightZooSave,
  recordMidnightZooClear,
  recordMidnightZooClue,
  recordMidnightZooTestimony,
  saveMidnightZooSave,
  type MidnightZooSave,
  type ZooHotspotDef,
  type ZooRuleVerdict,
  type ZooSfxCue,
  type ZooStageCue,
  type ZooStoryBeat,
  type ZooZoneDef,
  type ZooZoneId,
} from '../lib/midnightZooScript';
import {
  ZOO_FLOOR_Y,
  ZOO_H,
  ZOO_MECHANISM_RECTS,
  ZOO_PROP_RECTS,
  ZOO_TABOO_TRAP_RECTS,
  ZOO_W,
  disposeMidnightZooRendererCaches,
  getZooActorHitRect,
  getZooFloorY,
  renderMidnightZooZone,
  type ZooGateIndicator,
  type ZooRect,
  type ZooRenderActor,
  type ZooRenderHotspot,
  type ZooRenderState,
} from '../lib/midnightZooRenderer';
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
  createHorrorChaseState,
  disposeHorrorChaseAudio,
  renderHorrorChaseOverlay,
  resetHorrorChase,
  spawnHorrorChaser,
  stepHorrorChase,
  stopActiveHorrorChaseVoices,
  type HorrorChaseState,
} from '../lib/horrorChaseEngine';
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
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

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

export { loadMidnightZooSave, isMidnightZooCleared };

export interface MidnightZooGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'minigame_reveal' | 'staff_unlock' | 'finale';

interface LiveZooActorState extends ZooRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveZooState {
  zoneId: ZooZoneId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitZone: ZooZoneId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveZooActorState[];
  stageCue: ZooStageCue;
  dawnProgress: number;
  dawnAnimating: boolean;
  projectorLit: boolean;
  cinematicCam: CinematicCameraState;
  otherworld: OtherworldState;
  chase: HorrorChaseState;
  sonarBreakerOpen: boolean;
  sonarBreakerPulled: number;
  lionPedestalOpen: boolean;
  lionPedestalSlide: number;
  archiveGateLift: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
}

const MIRROR_MAZE_STORAGE_KEY = 'dongdong_zoo_mirror_maze_v1';

function loadMirrorMazeSolved(): boolean {
  try {
    return localStorage.getItem(MIRROR_MAZE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readMirrorMazeRaw(): string | null {
  try {
    return localStorage.getItem(MIRROR_MAZE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveMirrorMazeSolved(): boolean {
  try {
    localStorage.setItem(MIRROR_MAZE_STORAGE_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function restoreMirrorMazeRaw(prev: string | null): void {
  try {
    if (prev === null) {
      localStorage.removeItem(MIRROR_MAZE_STORAGE_KEY);
    } else {
      localStorage.setItem(MIRROR_MAZE_STORAGE_KEY, prev);
    }
  } catch {
    // ignore storage errors
  }
}

function buildActorsForZone(zone: ZooZoneDef): LiveZooActorState[] {
  return zone.cast.map((c) => ({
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
    squashY: 1,
  }));
}

function createZoneLiveState(
  zone: ZooZoneDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  projectorLit = false,
  mechanisms?: {
    sonarBreakerOpen?: boolean;
    lionPedestalOpen?: boolean;
    archiveGateOpen?: boolean;
  },
  existingOtherworld?: OtherworldState
): LiveZooState {
  const sonarOpen = Boolean(mechanisms?.sonarBreakerOpen);
  const lionOpen = Boolean(mechanisms?.lionPedestalOpen);
  const gateOpen = Boolean(mechanisms?.archiveGateOpen);
  return {
    zoneId: zone.id,
    playerX: spawnX ?? zone.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingExitZone: null,
    pendingExitFromSide: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForZone(zone),
    stageCue: zone.id === 'gate_plaza' ? 'neon_flicker' : 'none',
    dawnProgress: 0,
    dawnAnimating: false,
    projectorLit,
    cinematicCam: createCinematicCameraState(),
    otherworld: existingOtherworld ?? createOtherworldState('zoo'),
    chase: createHorrorChaseState(),
    sonarBreakerOpen: sonarOpen,
    sonarBreakerPulled: sonarOpen ? 1 : 0,
    lionPedestalOpen: lionOpen,
    lionPedestalSlide: lionOpen ? 1 : 0,
    archiveGateLift: gateOpen ? 1 : 0,
  };
}

const HIT_PAD = 7;

const ZOO_DEATH_IDS: readonly HorrorDeathId[] = [
  'zoo_whale_abyss',
  'zoo_black_cloak',
  'zoo_abyss_stalker',
];

/** Center inset brass floor drain in whale_aquarium (logical 640×360) that awakens the Abyss Stalker chase */
const ZOO_ABYSS_DRAIN_RECT: ZooRect = { x: 300, y: 282, w: 40, h: 28 };

function countZooDeaths(): number {
  const deaths = loadHorrorDeaths();
  return ZOO_DEATH_IDS.filter((id) => deaths.includes(id)).length;
}

function hitTestRect(x: number, y: number, r: ZooRect, pad = HIT_PAD): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

function getHotspotRenderedRect(
  hs: ZooHotspotDef,
  actors: readonly LiveZooActorState[],
  zoneId?: ZooZoneId
): ZooRect | null {
  if (hs.kind === 'staff') {
    const actorId = hs.id.startsWith('hs_talk_') ? hs.id.slice('hs_talk_'.length) : '';
    const actor = actors.find((a) => a.id === actorId);
    if (!actor || !actor.visible) return null;
    const floorDeltaY = zoneId ? getZooFloorY(zoneId) - ZOO_FLOOR_Y : 0;
    return getZooActorHitRect(actor.x, actor.y + floorDeltaY);
  }
  const exact = ZOO_PROP_RECTS[hs.id];
  if (exact) return exact;
  return {
    x: Math.round(hs.x - hs.w / 2),
    y: Math.round(hs.y - hs.h / 2),
    w: Math.round(hs.w),
    h: Math.round(hs.h),
  };
}

function getVerdictBadgeStyle(verdict: ZooRuleVerdict): string {
  switch (verdict) {
    case 'tampered':
      return 'border-rose-400/75 bg-rose-950/80 text-rose-200';
    case 'verified':
      return 'border-emerald-400/75 bg-emerald-950/80 text-emerald-200';
    case 'secret_key':
      return 'border-sky-400/75 bg-sky-950/80 text-sky-200';
    case 'truth_file':
      return 'border-amber-300/80 bg-amber-900/80 text-amber-100';
    case 'half_true':
    default:
      return 'border-amber-400/75 bg-amber-950/80 text-amber-200';
  }
}

interface ZooWayfinderObjective {
  key: string;
  zoneId: ZooZoneId;
  prop: WayfinderPropTarget;
  tier1Hint: string;
  tier2Hint: string;
}

function computeZooNextObjective(clues: readonly string[]): ZooWayfinderObjective | null {
  if (clues.includes('midnight_projector_reel')) {
    return null;
  }
  if (!clues.includes('visitor_rules_board')) {
    const r = ZOO_PROP_RECTS.hs_visitor_rules_board;
    return {
      key: 'visitor_rules_board',
      zoneId: 'gate_plaza',
      prop: {
        x: Math.round(r.x + r.w / 2),
        y: r.y,
        label: '矛盾守则告示牌',
        accentHex: '#fbbf24',
      },
      tier1Hint:
        '线索提示：检票大厅雾气中立着一块被暴力划毁的告示牌，留心黑红印刷字与页边蓝墨批注的矛盾。',
      tier2Hint:
        '精确位置：在「一区 · 午夜检票大厅」中央点击《矛盾守则告示牌》查验！',
    };
  }
  if (!clues.includes('altered_zoo_map')) {
    const r = ZOO_PROP_RECTS.hs_altered_zoo_map;
    return {
      key: 'altered_zoo_map',
      zoneId: 'rabbit_deer_lane',
      prop: {
        x: Math.round(r.x + r.w / 2),
        y: r.y,
        label: '被涂毁的园区地图',
        accentHex: '#fbbf24',
      },
      tier1Hint:
        '线索提示：向右前往二区林荫小径，某块三区坐标被黑漆涂抹的木牌地图藏着两派守则暗战的内幕！',
      tier2Hint:
        '精确位置：在「二区 · 兔鹿林荫小径」左侧点击《被涂毁的园区地图》勘察！',
    };
  }
  if (!clues.includes('pinecone_badge')) {
    const r = ZOO_PROP_RECTS.hs_pinecone_badge;
    return {
      key: 'pinecone_badge',
      zoneId: 'rabbit_deer_lane',
      prop: {
        x: Math.round(r.x + r.w / 2),
        y: r.y - 6,
        label: '银松果权限徽章',
        accentHex: '#34d399',
      },
      tier1Hint:
        '线索提示：二区林荫道地图木牌后方的三叶草草坡里，藏着一枚被胶带封存的银色信物！',
      tier2Hint:
        '精确位置：在「二区 · 兔鹿林荫小径」中右侧草地点击发光的《银松果权限徽章》拾取！',
    };
  }
  if (!clues.includes('aquarium_log')) {
    const r = ZOO_PROP_RECTS.hs_aquarium_log;
    return {
      key: 'aquarium_log',
      zoneId: 'whale_aquarium',
      prop: {
        x: Math.round(r.x + r.w / 2),
        y: r.y,
        label: '深海声呐黑匣子',
        accentHex: '#38bdf8',
      },
      tier1Hint:
        '线索提示：带着银松果徽章闯入地图上被抹去的三区，调谐深海声呐频率即可唤醒七年前的蓝鲸黑匣子！',
      tier2Hint:
        '精确位置：在「三区 · 幽蓝鲸鱼水族馆」中央点击《深海声呐黑匣子》，校准全息声呐波形！',
    };
  }
  if (!clues.includes('lion_pedestal_note')) {
    const r = ZOO_PROP_RECTS.hs_lion_pedestal_note;
    return {
      key: 'lion_pedestal_note',
      zoneId: 'lion_statue_square',
      prop: {
        x: Math.round(r.x + r.w / 2),
        y: r.y,
        label: '紫光验真 · 档案铜锁',
        accentHex: '#a78bfa',
      },
      tier1Hint:
        '线索提示：四区白狮石像底座上的涂黑守则藏有紫外线暗纹，照穿伪令并拨开青铜密码锁即可破门！',
      tier2Hint:
        '精确位置：在「四区 · 白狮石雕广场」点击石像底座《紫光验真 · 档案铜锁》，扫出紫外线暗纹密码并拨开密码锁！',
    };
  }
  const r = ZOO_PROP_RECTS.hs_midnight_projector_reel;
  return {
    key: 'midnight_projector_reel',
    zoneId: 'staff_archive',
    prop: {
      x: Math.round(r.x + r.w / 2),
      y: r.y,
      label: '黄铜天幕放映机',
      accentHex: '#fbbf24',
    },
    tier1Hint:
      '线索提示：步入「五区 · 园长档案室」，装入黑匣子母带与原始台风总账，即可向滨海夜空公映真相！',
    tier2Hint:
      '精确位置：在「五区 · 园长档案室」中央点击《黄铜天幕放映机》，开启天幕破雾黎明终章！',
  };
}

export function MidnightZooGame({
  character,
  onExit,
  onCleared,
}: MidnightZooGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<MidnightZooSave>(() => loadMidnightZooSave());
  const [zoneId, setZoneId] = useState<ZooZoneId>('gate_plaza');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<ZooStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<ZooHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Session rule-clue & staff-testimony tracking (synced with persistent save)
  const [sessionClues, setSessionClues] = useState<string[]>(() => loadMidnightZooSave().discoveredClues);
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadMidnightZooSave().collectedTestimonies
  );
  const [staffUnlockPlayed, setStaffUnlockPlayed] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [sonarBreakerOpenUI, setSonarBreakerOpenUI] = useState<boolean>(() =>
    loadMidnightZooSave().discoveredClues.includes('aquarium_log')
  );
  const [lionPedestalOpenUI, setLionPedestalOpenUI] = useState<boolean>(() =>
    loadMidnightZooSave().discoveredClues.includes('lion_pedestal_note')
  );
  const [otherworldUnlocked, setOtherworldUnlocked] = useState(false);
  const [otherworldActive, setOtherworldActive] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showWayfinder, setShowWayfinder] = useState(true);
  const [mirrorMazeSolved, setMirrorMazeSolved] = useState<boolean>(() => loadMirrorMazeSolved());

  // Rule Notebook modal, Story Backlog, Mobile Fullscreen Menu, Interactive Minigame modal, Taboo Death Sequence & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backdropDownRef = useRef<'notebook' | 'exit' | 'mobile' | null>(null);
  const backlog = useStoryBacklog(240);
  const { pushEntry: pushBacklogEntry, clearEntries: clearBacklogEntries } = backlog;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'rules' | 'staff'>('rules');
  const [clueFilter, setClueFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [activeMinigameId, setActiveMinigameId] = useState<MysteryMinigameId | null>(null);
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [zooDeathCount, setZooDeathCount] = useState<number>(() => countZooDeaths());
  const pendingMinigameHotspotRef = useRef<ZooHotspotDef | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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
    const status = worldBgmEngine.getStatus();
    setInstanceAmbientMuted(nextMuted);
    bgmPlayerRef.current?.setMuted(Boolean(nextMuted || status.externalMuted), 0.12);
    if (nextMuted) {
      horrorAudio.stopAll();
      stopActiveHorrorChaseVoices();
    } else {
      unlockInstanceAmbient();
      bgmPlayerRef.current?.unlock();
    }
  }, []);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas, header & animation refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const windowBlurredRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const headerRef = useRef<HTMLElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveZooState>(createZoneLiveState(ZOO_ZONES.gate_plaza));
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

  // Live synced refs for 60fps loop
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const activeBeatsRef = useRef<ZooStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigameId !== null ||
    activeDeathId !== null;

  // Keep 死局 X/3 HUD counter synced whenever a fatal taboo death triggers or closes
  useEffect(() => {
    const id = window.setTimeout(() => {
      setZooDeathCount(countZooDeaths());
    }, 60);
    return () => window.clearTimeout(id);
  }, [activeDeathId]);

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentZone = ZOO_ZONES[zoneId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '午夜访客';

  const outerCluesFoundCount = useMemo(
    () => OUTER_ZOO_CLUE_IDS.filter((id) => sessionClues.includes(id)).length,
    [sessionClues]
  );
  const staffRoomUnlocked = OUTER_ZOO_CLUE_IDS.every((id) => sessionClues.includes(id));
  const projectorUnlocked = sessionClues.includes('midnight_projector_reel');
  const allSixCluesFound = projectorUnlocked || ZOO_CLUES.every((c) => sessionClues.includes(c.id));
  const activeChapter = useMemo(() => getActiveZooChapter(sessionClues), [sessionClues]);

  const staffRoomUnlockedRef = useRef(staffRoomUnlocked);
  staffRoomUnlockedRef.current = staffRoomUnlocked;
  const sonarBreakerOpenRef = useRef(sonarBreakerOpenUI);
  sonarBreakerOpenRef.current = sonarBreakerOpenUI;
  const lionPedestalOpenRef = useRef(lionPedestalOpenUI);
  lionPedestalOpenRef.current = lionPedestalOpenUI;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef(showWayfinder);
  showWayfinderRef.current = showWayfinder;
  const hintPulseUntilRef = useRef<number>(0);
  const hintProgressRef = useRef<{ key: string; tier: number }>({ key: '', tier: 0 });
  const mirrorMazeSolvedRef = useRef(mirrorMazeSolved);
  mirrorMazeSolvedRef.current = mirrorMazeSolved;

  const nextObjective = useMemo(() => computeZooNextObjective(sessionClues), [sessionClues]);
  const recommendedDoorSide = useMemo(
    () =>
      nextObjective
        ? computeLinearDoorDirection(ZOO_ZONE_ORDER, zoneId, nextObjective.zoneId, false)
        : null,
    [nextObjective, zoneId]
  );

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentZone.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentZone, nearbyHotspotId]
  );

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
    if (finaleTimerRef.current !== null) {
      window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = null;
    }
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3200) => {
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
    (cue?: ZooSfxCue) => {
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

  // ---- Audio Player Lifecycle (16+ Horror BGM: Ghost Processional) ----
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
      disposeOtherworldAudio();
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
      disposeMidnightZooRendererCaches();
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
      startInstanceAmbient('midnight_zoo', scaledAmbientVol);
      const zooTrack = STUDIO_WORLD_TRACKS.train;
      player.play(
        {
          id: 'midnight-zoo-moonlight',
          primaryUrl: zooTrack.localPath,
          fallbackUrl: STUDIO_WORLD_TRACKS.market.localPath,
        },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const handleExitZoo = useCallback(() => {
    if (
      phaseRef.current === 'playing' &&
      (finaleTimerRef.current !== null || liveRef.current.dawnAnimating)
    ) {
      return;
    }
    clearAllWalkInputs();
    setExitConfirmOpen(false);
    clearTimers();
    horrorAudio.stopAll();
    resetHorrorChase(liveRef.current.chase, false);
    disposeHorrorChaseAudio();
    bgmPlayerRef.current?.stop(0.18);
    stopInstanceAmbient(0.25);
    if (!mutedRef.current) soundEngine.playDoorOpen();
    onExit();
  }, [clearAllWalkInputs, clearTimers, onExit]);

  const handleRequestExitConfirm = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    clearAllWalkInputs();
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  // ---- Apply Beat Choreography & Compute Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: ZooStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.zoneId === 'gate_plaza' ? 'neon_flicker' : 'none');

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

      const curFloorY = getZooFloorY(s.zoneId);
      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: curFloorY - 90 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - ZOO_FLOOR_Y) - 86 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  // ---- Zone Transition ----
  const enterZone = useCallback(
    (
      nextZoneId: ZooZoneId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (
        stageModeRef.current === 'cutscene' ||
        finaleTimerRef.current !== null ||
        liveRef.current.dawnAnimating
      ) {
        return;
      }
      const target = ZOO_ZONES[nextZoneId];
      if (target.lockedUntilFiveClues && !staffRoomUnlockedRef.current) {
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pushToast(
          '档案室青铜锁尚未破除！请前往「四区 · 白狮石雕广场」完成紫外线验真并拨开密码锁！',
          'info',
          3600
        );
        return;
      }

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 546;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 94;
        facing = 'right';
      }

      const reelSeen = sessionCluesRef.current.includes('midnight_projector_reel');
      const preservedOtherworld = liveRef.current.otherworld;
      const escapedChase = resetHorrorChase(liveRef.current.chase, !opts.silent && !mutedRef.current);
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current = createZoneLiveState(
        target,
        spawnX,
        facing,
        reelSeen,
        {
          sonarBreakerOpen: sonarBreakerOpenRef.current,
          lionPedestalOpen: lionPedestalOpenRef.current,
          archiveGateOpen: staffRoomUnlockedRef.current,
        },
        preservedOtherworld
      );
      setZoneId(nextZoneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setMobileMenuOpen(false);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (!opts.silent) {
        if (!mutedRef.current && !escapedChase) {
          if (nextZoneId === 'staff_archive' || nextZoneId === 'rabbit_deer_lane') {
            horrorAudio.playWoodDoorCreak();
          } else {
            horrorAudio.playMetalClank();
          }
        }
        pushToast(
          escapedChase
            ? `甩上通道铁门！成功摆脱暗渠血影追逐，步入 ${target.fullTitle}`
            : `步入 ${target.fullTitle}`,
          escapedChase ? 'unlock' : 'info',
          escapedChase ? 3200 : 2400
        );
      }
    },
    [applyBeatChoreography, pushToast]
  );

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (finaleTimerRef.current !== null || liveRef.current.dawnAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      stopActiveHorrorChaseVoices();
      resetHorrorChase(liveRef.current.chase, false);
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.dawnAnimating = false;
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
      setExitConfirmOpen(false);
      setActiveMinigameId(null);
      setActiveDeathId(null);
      pendingMinigameHotspotRef.current = null;
      setShowBacklog(false);
      setShowNotebook(false);
      setMobileMenuOpen(false);
      setPhase('lobby');
    },
    [clearAllWalkInputs, clearTimers]
  );

  onSaveSlotChangedRef.current = () => {
    handleConfirmReturnToLobby(true);
    horrorAudio.stopAll();
    disposeHorrorChaseAudio();
    const freshSave = loadMidnightZooSave();
    setSave(freshSave);
    setSessionClues(freshSave.discoveredClues);
    sessionCluesRef.current = freshSave.discoveredClues;
    setSessionTestimonies(freshSave.collectedTestimonies);
    sessionTestimoniesRef.current = freshSave.collectedTestimonies;
    const nextSonarOpen = freshSave.discoveredClues.includes('aquarium_log');
    const nextLionOpen = freshSave.discoveredClues.includes('lion_pedestal_note');
    setSonarBreakerOpenUI(nextSonarOpen);
    sonarBreakerOpenRef.current = nextSonarOpen;
    setLionPedestalOpenUI(nextLionOpen);
    lionPedestalOpenRef.current = nextLionOpen;
    const nextMirror = loadMirrorMazeSolved();
    setMirrorMazeSolved(nextMirror);
    mirrorMazeSolvedRef.current = nextMirror;
    setZooDeathCount(countZooDeaths());
    setStaffUnlockPlayed(false);
    setOtherworldUnlocked(false);
    setOtherworldActive(false);
    resetOtherworldState(liveRef.current.otherworld);
    hintPulseUntilRef.current = 0;
    hintProgressRef.current = { key: '', tier: 0 };
    setActiveHotspot(null);
    liveRef.current.nearbyHotspotId = null;
    setNearbyHotspotId(null);
    setActiveBeats([]);
    setBeatIndex(0);
    setTypedChars(0);
    setEarnedFirstClearCoins(0);
    clearBacklogEntries();
    setClueFilter('all');
    setToast(null);
  };

  // ---- Start Story Exploration Run ----
  const startExploration = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      clearAllWalkInputs();
      resetHorrorChase(liveRef.current.chase, false);
      cancelCinematicShot(liveRef.current.cinematicCam);
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
      setExitConfirmOpen(false);
      const loaded = loadMidnightZooSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;

      const outerAlreadyDone = OUTER_ZOO_CLUE_IDS.every((id) => initialClues.includes(id));
      const initialSonarOpen = !resetSession && initialClues.includes('aquarium_log');
      const initialLionOpen = !resetSession && initialClues.includes('lion_pedestal_note');
      setStaffUnlockPlayed(outerAlreadyDone);
      setSonarBreakerOpenUI(initialSonarOpen);
      sonarBreakerOpenRef.current = initialSonarOpen;
      setLionPedestalOpenUI(initialLionOpen);
      lionPedestalOpenRef.current = initialLionOpen;
      setActiveMinigameId(null);
      setActiveDeathId(null);
      pendingMinigameHotspotRef.current = null;
      hintPulseUntilRef.current = 0;
      hintProgressRef.current = { key: '', tier: 0 };
      const persistedMirrorSolved = loadMirrorMazeSolved();
      setMirrorMazeSolved(persistedMirrorSolved);
      mirrorMazeSolvedRef.current = persistedMirrorSolved;

      const isFreshRun = resetSession || initialClues.length === 0;
      const spawnZoneId: ZooZoneId = isFreshRun
        ? 'gate_plaza'
        : (computeZooNextObjective(initialClues)?.zoneId ?? 'staff_archive');
      const spawnZone = ZOO_ZONES[spawnZoneId];

      const nextLive = createZoneLiveState(
        spawnZone,
        spawnZone.defaultSpawnX,
        'right',
        initialClues.includes('midnight_projector_reel'),
        {
          sonarBreakerOpen: initialSonarOpen,
          lionPedestalOpen: initialLionOpen,
          archiveGateOpen: outerAlreadyDone,
        }
      );
      resetOtherworldState(nextLive.otherworld);
      liveRef.current = nextLive;
      const hadOtherworldTrigger =
        !resetSession && (initialSonarOpen || initialLionOpen || outerAlreadyDone);
      setOtherworldUnlocked(hadOtherworldTrigger);
      setOtherworldActive(false);
      setZoneId(spawnZoneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setShowBacklog(false);
      if (resetSession) {
        clearBacklogEntries();
        setClueFilter('all');
      }
      setMobileMenuOpen(false);
      setPhase('playing');

      if (isFreshRun) {
        setCutsceneOrigin('intro');
        setActiveBeats(ZOO_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(ZOO_INTRO_BEATS[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(ZOO_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumedChapter = getActiveZooChapter(initialClues);
        pushToast(`继续调查 · ${resumedChapter.badge}`,'info', 3200);
      }
    },
    [applyBeatChoreography, clearAllWalkInputs, clearBacklogEntries, clearTimers, pushToast]
  );

  // ----表里世界实时蜕变切换 Helper (Normal World <-> Blood-Algae Abyss Otherworld) ----
  const shiftZooOtherworld = useCallback(
    (
      toOtherworld: boolean,
      opts?: {
        epicenterX?: number;
        epicenterY?: number;
        bannerTitle?: string;
        bannerSub?: string;
      }
    ) => {
      const ow = liveRef.current.otherworld;
      triggerOtherworldShift(ow, {
        toOtherworld,
        variant: 'zoo',
        epicenterX: opts?.epicenterX ?? 320,
        epicenterY: opts?.epicenterY ?? 180,
        bannerTitle:
          opts?.bannerTitle ??
          (toOtherworld
            ? '【里世界降临 · 血藻深渊园】'
            : '【表世界回归 · 晨曦破雾】'),
        bannerSub:
          opts?.bannerSub ??
          (toOtherworld
            ? '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……'
            : '天幕金光斩断深渊褶皱，血藻裂纹随朝阳彻底消散！'),
        silent: mutedRef.current,
      });
      if (toOtherworld) {
        setOtherworldUnlocked(true);
        pushBacklogEntry({
          speaker: '异象记录',
          text: '血藻深渊里世界降临：玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒。',
          chapter: ZOO_ZONES[liveRef.current.zoneId].name,
          tag: 'system',
        });
      }
      setOtherworldActive(ow.active);
    },
    [pushBacklogEntry]
  );

  const handleToggleOtherworldView = useCallback(() => {
    const nextToOtherworld = !liveRef.current.otherworld.active;
    shiftZooOtherworld(nextToOtherworld, {
      epicenterX: 320,
      epicenterY: 180,
      bannerTitle: nextToOtherworld
        ? '【里世界降临 · 血藻深渊园】'
        : '【表世界回归 · 滨海月夜园】',
      bannerSub: nextToOtherworld
        ? '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……'
        : '深渊血藻与裂纹暂时退潮，月光重新照亮表层园区。',
    });
  }, [shiftZooOtherworld]);

  // ---- Launch Sunrise Opening Truth Finale (6/6 Clues Complete!) ----
  const startSunriseFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
    setExitConfirmOpen(false);
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setActiveMinigameId(null);
    setActiveDeathId(null);
    pendingMinigameHotspotRef.current = null;
    const s = liveRef.current;
    resetHorrorChase(s.chase, false);
    const preservedOtherworld = s.otherworld;
    cancelCinematicShot(s.cinematicCam);
    if (s.zoneId !== 'staff_archive') {
      liveRef.current = createZoneLiveState(
        ZOO_ZONES.staff_archive,
        286,
        'right',
        true,
        {
          sonarBreakerOpen: sonarBreakerOpenRef.current,
          lionPedestalOpen: lionPedestalOpenRef.current,
          archiveGateOpen: true,
        },
        preservedOtherworld
      );
      setZoneId('staff_archive');
    } else {
      s.projectorLit = true;
    }
    shiftZooOtherworld(false, {
      epicenterX: 320,
      epicenterY: 180,
      bannerTitle: '【表世界回归 · 破雾黎明】',
      bannerSub: '天幕金光斩断深渊褶皱，血藻裂纹随朝阳彻底消散！',
    });
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitZone = null;

    setActiveHotspot(null);
    setCutsceneOrigin('finale');
    setActiveBeats(SUNRISE_TRUTH_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(getInitialTypedChars(SUNRISE_TRUTH_FINALE_BEATS[0]?.text.length ?? 0));
    setStageMode('cutscene');
    applyBeatChoreography(SUNRISE_TRUTH_FINALE_BEATS[0]);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 26, speed: 130 });
  }, [applyBeatChoreography, shiftZooOtherworld]);

  const finalizeVictoryEnding = useCallback(() => {
    if (finaleTimerRef.current !== null) return;
    shiftZooOtherworld(false, {
      epicenterX: 320,
      epicenterY: 180,
      bannerTitle: '【表世界回归 · 破雾黎明】',
      bannerSub: '维度巨鲸退入晨曦海平线，血藻里世界彻底瓦解。',
    });
    const prevSave = loadMidnightZooSave();
    const { save: updated, isFirstClear, persisted } = recordMidnightZooClear();
    if (!persisted) {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次通关进度与奖励暂未入账，请清理空间后重试。',
        'info',
        4800
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(ZOO_LOBBY_META.firstClearReward, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(updated);
        setEarnedFirstClearCoins(credit.appliedDelta);
      } else {
        const rolledBack = saveMidnightZooSave({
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
    koiRef.current?.victoryShower(0.5, 0.45, 42);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
      setExitConfirmOpen(false);
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setActiveMinigameId(null);
      setActiveDeathId(null);
      pendingMinigameHotspotRef.current = null;
      liveRef.current.dawnAnimating = false;
      setPhase('ending');
    }, 950);
  }, [onCleared, pushToast, shiftZooOtherworld]);

  const handleOpenMirrorMaze = useCallback(() => {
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
      pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
      return;
    }
    cancelCinematicShot(s.cinematicCam);
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingExitZone = null;
    s.pendingExitFromSide = null;
    s.playerWalking = false;
    pendingMinigameHotspotRef.current = null;
    setActiveMinigameId('zoo_mirror_maze');
  }, [pushToast]);

  // ---- Trigger Hotspot (Rule Clue Inspection or Staff Conversation) ----
  const startHotspotCutscene = useCallback(
    (hs: ZooHotspotDef) => {
      if (
        stageModeRef.current !== 'explore' ||
        finaleTimerRef.current !== null ||
        liveRef.current.dawnAnimating ||
        modalOpenRef.current
      ) {
        return;
      }
      const s = liveRef.current;
      if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
        pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
        return;
      }

      const hsRect = getHotspotRenderedRect(hs, s.actors, s.zoneId);
      const hsCenterX = hsRect ? hsRect.x + hsRect.w / 2 : hs.x;
      const hsCenterY = hsRect ? hsRect.y + hsRect.h / 2 : hs.y;

      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitZone = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      clearAllWalkInputs();
      s.playerFacing = hsCenterX >= s.playerX ? 'right' : 'left';

      // Strict Act progression gates: prevent skipping Acts 1-3 directly to sonar or UV keypad
      if (
        hs.id === 'hs_aquarium_log' &&
        !sessionCluesRef.current.includes('pinecone_badge')
      ) {
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pushToast('控制台需要二区「银松果权限徽章」才能接入声呐黑匣子！', 'info', 3600);
        return;
      }
      if (
        hs.id === 'hs_lion_pedestal_note' &&
        !sessionCluesRef.current.includes('aquarium_log')
      ) {
        if (!mutedRef.current) horrorAudio.playMetalClank();
        pushToast('需要三区海豚馆员蔚蓝交予的「紫外线验真灯」才能照穿黑墨守则！', 'info', 3600);
        return;
      }

      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (hs.clueId === 'midnight_projector_reel') {
        s.projectorLit = true;
      }

      // Material-accurate foley SFX when inspecting props
      if (!mutedRef.current) {
        if (
          hs.id === 'hs_visitor_rules_board' ||
          hs.id === 'hs_altered_zoo_map' ||
          hs.id === 'hs_aquarium_log' ||
          hs.id === 'hs_lion_pedestal_note'
        ) {
          horrorAudio.playPaperRustle();
        } else if (
          hs.id === 'hs_pinecone_badge' ||
          hs.id === 'hs_midnight_projector_reel'
        ) {
          horrorAudio.playGlassChime();
        }
      }

      koiRef.current?.burst(
        hsCenterX / ZOO_W,
        Math.max(0.2, hsCenterY / ZOO_H),
        hs.kind === 'staff' ? '#38bdf8' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      // If this hotspot's interactive mini-game was already solved in this run, replay the dramatic reveal beats!
      if (
        hs.minigameId &&
        hs.clueId &&
        sessionCluesRef.current.includes(hs.clueId) &&
        hs.postMinigameBeats &&
        hs.postMinigameBeats.length > 0
      ) {
        setActiveHotspot(null);
        setCutsceneOrigin('minigame_reveal');
        setActiveBeats(hs.postMinigameBeats);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(hs.postMinigameBeats[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(hs.postMinigameBeats[0]);
        return;
      }

      setActiveHotspot(hs);
      setCutsceneOrigin('hotspot');
      setActiveBeats(hs.beats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(hs.beats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(hs.beats[0] ?? null);
    },
    [applyBeatChoreography, clearAllWalkInputs, pushToast]
  );

  // ---- Interactive Physical Environmental Mechanisms (Strictly One-Shot Locked Open!) ----
  const toggleSonarBreakerMechanism = useCallback(
    (forcePull?: boolean) => {
      const s = liveRef.current;
      if (s.zoneId !== 'whale_aquarium') return;
      if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
        pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
        return;
      }
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitZone = null;

      // One-shot mechanism lock: once pulled, it stays permanently engaged — never resets to 0 or re-zooms!
      if (s.sonarBreakerOpen || sonarBreakerOpenRef.current || s.sonarBreakerPulled >= 0.92) {
        s.sonarBreakerOpen = true;
        sonarBreakerOpenRef.current = true;
        setSonarBreakerOpenUI(true);
        if (!forcePull) {
          pushToast('青铜声呐总闸已锁死合拢，全息黑匣子穹壁持续展开中！','info', 2600);
        }
        return;
      }

      s.sonarBreakerOpen = true;
      sonarBreakerOpenRef.current = true;
      setSonarBreakerOpenUI(true);

      triggerCinematicShot(s.cinematicCam, {
        focusX: 320,
        focusY: 168,
        zoom: 1.56,
        durationSec: 2.7,
        shakeAmp: 3.0,
        caption: '「嗡——声呐总闸合拢，蓝鲸馆全息黑匣子影像与深渊鲸影在龟裂幕墙轰然展开！」',
        accentHex: '#38bdf8',
        shotKey: 'zoo_sonar_breaker',
      });
      shiftZooOtherworld(true, {
        epicenterX: 380,
        epicenterY: 228,
        bannerTitle: '【里世界降临 · 血藻深渊园】',
        bannerSub: '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……',
      });
      if (!mutedRef.current) {
        horrorAudio.playLeverPull();
        horrorAudio.playStaticBurst(0.32);
      }
      koiRef.current?.burst(0.58, 0.56, '#38bdf8', { count: 24, speed: 130 });
      if (!forcePull) {
        pushToast('青铜声呐总闸已永久合拢！星光蓝鲸全息数据幕墙展开，血藻里世界降临！','clue', 3600);
      }
    },
    [pushToast, shiftZooOtherworld]
  );

  const toggleLionPedestalMechanism = useCallback(
    (forceOpen?: boolean) => {
      const s = liveRef.current;
      if (s.zoneId !== 'lion_statue_square') return;
      if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
        pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
        return;
      }
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitZone = null;

      // One-shot mechanism lock: once slid open, it stays permanently open — never resets to 0 or re-zooms!
      if (s.lionPedestalOpen || lionPedestalOpenRef.current || s.lionPedestalSlide >= 0.92) {
        s.lionPedestalOpen = true;
        lionPedestalOpenRef.current = true;
        setLionPedestalOpenUI(true);
        if (!forceOpen) {
          pushToast('白狮石座暗屉已永久锁开，紫外验真原件与荧光暗纹清晰显影！','info', 2600);
        }
        return;
      }

      s.lionPedestalOpen = true;
      lionPedestalOpenRef.current = true;
      setLionPedestalOpenUI(true);

      triggerCinematicShot(s.cinematicCam, {
        focusX: 284,
        focusY: 226,
        zoom: 1.65,
        durationSec: 2.6,
        shakeAmp: 3.1,
        caption: '「咔嗒——白狮石爪暗钮旋动，大理石底座暗屉滑出，老园长紫光铁证泛起幽蓝微光！」',
        accentHex: '#38bdf8',
        shotKey: 'zoo_lion_pedestal',
      });
      shiftZooOtherworld(true, {
        epicenterX: 284,
        epicenterY: 226,
        bannerTitle: '【里世界降临 · 血藻深渊园】',
        bannerSub: '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……',
      });
      if (!mutedRef.current) {
        horrorAudio.playButtonPress();
        horrorAudio.playHeavyStoneSlide(1.6);
      }
      koiRef.current?.burst(0.45, 0.62, '#38bdf8', { count: 22, speed: 120 });
      pushToast('白狮石爪暗钮已永久锁开！大理石底座暗屉滑出，血藻里世界异象撕裂夜空！','clue', 3600);
    },
    [pushToast, shiftZooOtherworld]
  );

  // ---- Progressive 2-Tier Puzzle Hint & Wayfinder Pulse ----
  const handleRequestHint = useCallback(() => {
    if (allSixCluesFound) {
      if (!mutedRef.current) soundEngine.playClick();
      pushToast(
        '终极铁证已齐备！点击右下角「天幕破雾黎明终章」即可开启结局！',
        'unlock',
        4200
      );
      return;
    }
    const obj = computeZooNextObjective(sessionCluesRef.current);
    if (!obj) return;

    const prev = hintProgressRef.current;
    const nextTier = prev.key === obj.key ? Math.min(2, prev.tier + 1) : 1;
    hintProgressRef.current = { key: obj.key, tier: nextTier };
    hintPulseUntilRef.current = performance.now() / 1000 + (nextTier === 1 ? 6.5 : 10);

    if (!showWayfinderRef.current) {
      setShowWayfinder(true);
      showWayfinderRef.current = true;
    }
    if (!mutedRef.current) {
      horrorAudio.playGlassChime();
    }

    if (zoneId !== obj.zoneId) {
      const destName = ZOO_ZONES[obj.zoneId].name;
      pushToast(
        nextTier === 1
          ?`目标位于「${destName}」——跟随金色门廊箭头或点底部「前往」按钮直达！`
          :`${obj.tier2Hint}（可点底部「前往「${destName}」→」直达）`,
        'clue',
        4600
      );
    } else {
      pushToast(nextTier === 1 ? obj.tier1Hint : obj.tier2Hint, 'clue', 4600);
    }
  }, [allSixCluesFound, pushToast, zoneId]);

  // ---- Interactive Mini-Game Callbacks (zoo_whale_sonar, zoo_uv_keypad & zoo_mirror_maze) ----
  const handleMinigameComplete = useCallback(
    (completedGameId: MysteryMinigameId) => {
      const hs = pendingMinigameHotspotRef.current;
      pendingMinigameHotspotRef.current = null;
      setActiveMinigameId(null);

      // Bonus Puzzle: Zone 1 检票镜廊 · 紫外光路折射 (zoo_mirror_maze)
      if (completedGameId === 'zoo_mirror_maze') {
        const firstSolve = !loadMirrorMazeSolved() && !mirrorMazeSolvedRef.current;
        let awardedCoins = 0;
        if (firstSolve) {
          const prevRaw = readMirrorMazeRaw();
          if (!saveMirrorMazeSolved()) {
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '存档写入失败，检票镜廊紫外光路奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            setStageMode('explore');
            return;
          }
          const credit = tryAddTownHoneyCoins(30, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            restoreMirrorMazeRaw(prevRaw);
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '钱包存档写入失败，检票镜廊紫外光路奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            setStageMode('explore');
            return;
          }
          awardedCoins = credit.appliedDelta;
        } else {
          saveMirrorMazeSolved();
        }
        setMirrorMazeSolved(true);
        mirrorMazeSolvedRef.current = true;
        if (!mutedRef.current) {
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.5, 0.45, '#e879f9', { count: 28, speed: 135 });
        pushToast(
          firstSolve
            ?`检票镜廊紫外光路贯通！解锁隐藏《老园长密档 · 04号封存备忘》并获赠 +${awardedCoins} 蜜罐币！`
            :'检票镜廊紫外光路再次贯通！隐藏馆长密档已完整归档于档案袋！',
          'unlock',
          4600
        );
        pushBacklogEntry({
          speaker: '隐藏密档',
          text: '检票镜廊紫外光路贯通：解锁隐藏《老园长密档 · 04号封存备忘》。',
          chapter: '一区 · 午夜检票大厅',
          tag: 'clue',
        });
        setStageMode('explore');
        return;
      }

      let nextClues = sessionCluesRef.current;
      const clueIdToRecord =
        hs?.clueId ??
        (completedGameId === 'zoo_whale_sonar'
          ? 'aquarium_log'
          : completedGameId === 'zoo_uv_keypad'
            ? 'lion_pedestal_note'
            : undefined);

      if (clueIdToRecord && !nextClues.includes(clueIdToRecord)) {
        nextClues = [...nextClues, clueIdToRecord];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordMidnightZooClue(clueIdToRecord));
        const clueMeta = ZOO_CLUES.find((c) => c.id === clueIdToRecord);
        if (clueMeta) {
          pushBacklogEntry({
            speaker: '铁证归档',
            text: `已归档铁证 #${clueMeta.index}「${clueMeta.title}」：${clueMeta.summary}`,
            chapter: clueMeta.zoneLabel,
            tag: 'clue',
          });
        }
      }

      const revealBeats = hs?.postMinigameBeats;
      const hasRevealBeats = Boolean(revealBeats && revealBeats.length > 0);

      if (completedGameId === 'zoo_whale_sonar') {
        const s = liveRef.current;
        const alreadyPulled =
          s.sonarBreakerOpen || sonarBreakerOpenRef.current || s.sonarBreakerPulled >= 0.92;
        s.sonarBreakerOpen = true;
        sonarBreakerOpenRef.current = true;
        setSonarBreakerOpenUI(true);
        if (!mutedRef.current) {
          horrorAudio.playLeverPull();
          horrorAudio.playStaticBurst(0.32);
        }
        if (hasRevealBeats) {
          cancelCinematicShot(s.cinematicCam);
        } else if (!alreadyPulled) {
          triggerCinematicShot(s.cinematicCam, {
            focusX: 320,
            focusY: 168,
            zoom: 1.56,
            durationSec: 2.7,
            shakeAmp: 3.0,
            caption: '「嗡——声呐总闸合拢，不存在的深渊鲸影与黑匣子录像在龟裂幕墙轰然展开！」',
            accentHex: '#38bdf8',
            shotKey: 'zoo_sonar_breaker',
          });
        }
        shiftZooOtherworld(true, {
          epicenterX: 320,
          epicenterY: 168,
          bannerTitle: '【里世界降临 · 血藻深渊园】',
          bannerSub: '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……',
        });
        koiRef.current?.burst(0.5, 0.42, '#38bdf8', { count: 28, speed: 135 });
        pushToast('深海声呐共振成功！黑匣子解封，血藻深渊里世界降临！','clue', 4000);
      } else if (completedGameId === 'zoo_uv_keypad') {
        const s = liveRef.current;
        const allOuterNow = OUTER_ZOO_CLUE_IDS.every((id) => nextClues.includes(id));
        const alreadyLifted = staffRoomUnlockedRef.current || s.archiveGateLift >= 0.92;
        if (allOuterNow) {
          setStaffUnlockPlayed(true);
          staffRoomUnlockedRef.current = true;
        }
        s.lionPedestalOpen = true;
        lionPedestalOpenRef.current = true;
        setLionPedestalOpenUI(true);
        if (!mutedRef.current) {
          horrorAudio.playLockUnlock();
          if (allOuterNow) {
            horrorAudio.playMetalGateLift(2.1);
          }
        }
        if (hasRevealBeats) {
          cancelCinematicShot(s.cinematicCam);
        } else if (allOuterNow && !alreadyLifted) {
          triggerCinematicShot(s.cinematicCam, {
            focusX: 548,
            focusY: 208,
            zoom: 1.72,
            durationSec: 2.9,
            shakeAmp: 3.7,
            caption: '「咔嚓——轰隆隆！0404 档案室铁闸门缓缓升起，尘封七年的空间褶皱随之洞开！」',
            accentHex: '#fbbf24',
            shotKey: 'zoo_archive_gate_0404',
          });
        }
        shiftZooOtherworld(true, {
          epicenterX: 548,
          epicenterY: 208,
          bannerTitle: '【里世界降临 · 血藻深渊园】',
          bannerSub: '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……',
        });
        koiRef.current?.burst(0.84, 0.52, '#fbbf24', { count: 32, speed: 145 });
        pushToast(
          allOuterNow
            ? '紫外验真完成 & 0404 青铜锁开启！「五区 · 园长档案室」已解封！'
            : '紫外验真完成 & 0404 密码已破译！请补齐前四区全部 5 条核心线索以开启五区档案室铁门！',
          allOuterNow ? 'unlock' : 'clue',
          4200
        );
      }

      if (hasRevealBeats && revealBeats) {
        setActiveHotspot(null);
        setCutsceneOrigin('minigame_reveal');
        setActiveBeats(revealBeats);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(revealBeats[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(revealBeats[0]);
      } else {
        setStageMode('explore');
      }
    },
    [applyBeatChoreography, pushBacklogEntry, pushToast, shiftZooOtherworld]
  );

  const handleMinigameClose = useCallback(() => {
    pendingMinigameHotspotRef.current = null;
    setActiveMinigameId(null);
    setStageMode('explore');
    pushToast('已暂离机关校准，随时可再次点击机关继续！','info', 2600);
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

    if (cutsceneOrigin === 'hotspot' && activeHotspot) {
      const finishedHs = activeHotspot;
      setActiveHotspot(null);

      // Launch bespoke interactive mini-game right after pre-dialogue if unsolved!
      if (
        finishedHs.minigameId &&
        (!finishedHs.clueId || !sessionCluesRef.current.includes(finishedHs.clueId))
      ) {
        cancelCinematicShot(liveRef.current.cinematicCam);
        pendingMinigameHotspotRef.current = finishedHs;
        setActiveMinigameId(finishedHs.minigameId);
        setStageMode('explore');
        return;
      }

      let nextClues = sessionCluesRef.current;
      if (finishedHs.clueId && !nextClues.includes(finishedHs.clueId)) {
        nextClues = [...nextClues, finishedHs.clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordMidnightZooClue(finishedHs.clueId));
        const clueMeta = ZOO_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(
            `已归档铁证 #${clueMeta.index}：${clueMeta.title}`,
            'clue',
            3400
          );
          pushBacklogEntry({
            speaker: '铁证归档',
            text: `已归档铁证 #${clueMeta.index}「${clueMeta.title}」：${clueMeta.summary}`,
            chapter: clueMeta.zoneLabel,
            tag: 'clue',
          });
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordMidnightZooTestimony(finishedHs.testimonyId));
        const tMeta = ZOO_STAFF_RECORDS.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`已记录证词：${tMeta.name}（${tMeta.role}）`,'info', 2800);
          pushBacklogEntry({
            speaker: tMeta.name,
            text: `证言收录（${tMeta.role}）：${tMeta.testimony}`,
            chapter: tMeta.zoneLabel,
            tag: 'clue',
          });
        }
      }

      // Check 1: Activated the Brass Hologram Projector inside Staff Archive? Launch Act 5 Sky-Projection Dawn Finale!
      if (finishedHs.clueId === 'midnight_projector_reel') {
        startSunriseFinale();
        return;
      }

      // Check 2: Collected all 5 outer zoo clues? Unlock Staff Archive if not already unlocked!
      const allOuterNow = OUTER_ZOO_CLUE_IDS.every((id) => nextClues.includes(id));
      if (allOuterNow && !staffUnlockPlayed) {
        setStaffUnlockPlayed(true);
        staffRoomUnlockedRef.current = true;
        if (liveRef.current.zoneId === 'lion_statue_square') {
          if (!mutedRef.current) {
            horrorAudio.playLockUnlock();
            horrorAudio.playMetalGateLift(2.1);
          }
          cancelCinematicShot(liveRef.current.cinematicCam);
          shiftZooOtherworld(true, {
            epicenterX: 548,
            epicenterY: 208,
            bannerTitle: '【里世界降临 · 血藻深渊园】',
            bannerSub: '玻璃幕墙浮现裂纹，守则渗出红字，不存在的鲸影苏醒……',
          });
        }
        setCutsceneOrigin('staff_unlock');
        setActiveBeats(STAFF_ARCHIVE_UNLOCK_BEATS);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(STAFF_ARCHIVE_UNLOCK_BEATS[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(STAFF_ARCHIVE_UNLOCK_BEATS[0]);
        koiRef.current?.burst(0.86, 0.52, '#34d399', { count: 24, speed: 120 });
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'minigame_reveal') {
      if (liveRef.current.zoneId === 'lion_statue_square' && staffRoomUnlockedRef.current) {
        pushToast(
          '白鬃已亲手推开铁门！前往右侧「五区 · 园长档案室」开启终章破雾投影！',
          'unlock',
          4400
        );
      } else if (liveRef.current.zoneId === 'whale_aquarium') {
        pushToast(
          '带着黑匣子母带与紫光灯前往「四区 · 白狮石雕广场」，当面撕穿伪守则！',
          'clue',
          4000
        );
      }
      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'staff_unlock') {
      pushToast('「五区 · 园长档案室」门禁已开！点击顶部园区栏或从白狮广场右侧进入','unlock', 4200);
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
    pushBacklogEntry,
    pushToast,
    shiftZooOtherworld,
    staffUnlockPlayed,
    startSunriseFinale,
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
      chapter: `${activeChapter.badge} · ${currentZone.name}`,
      tag: 'dialogue',
    });
  }, [
    activeChapter.badge,
    character.species,
    currentBeat,
    currentZone.name,
    phase,
    playerDisplayName,
    pushBacklogEntry,
    stageMode,
  ]);

  const hasCachedExternalDialog = useCallback(() => {
    const root = rootRef.current;
    const dialogs = getCachedVisibleDialogs(true);
    for (let i = 0; i < dialogs.length; i += 1) {
      const dialog = dialogs[i];
      if (root && (root.contains(dialog) || dialog.contains(root))) continue;
      if (
        dialog.getAttribute('aria-modal') === 'false' ||
        dialog.hasAttribute('data-no-scrim') ||
        dialog.hasAttribute('data-cameo-dialog') ||
        Boolean(dialog.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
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
      const dialog = dialogs[i];
      if (root && (root.contains(dialog) || dialog.contains(root))) continue;
      if (
        dialog.getAttribute('aria-modal') === 'false' ||
        dialog.hasAttribute('data-no-scrim') ||
        dialog.hasAttribute('data-cameo-dialog') ||
        Boolean(dialog.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
      ) {
        continue;
      }
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    backdropDownRef.current = null;
  }, [showNotebook, mobileMenuOpen, exitConfirmOpen]);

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
      if (target >= textLen) {
        reachedEnd = true;
        stopTimer();
      }
      setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, target)));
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

  // Close any open header <details> dropdown & clear held walk keys during cutscenes or when a modal/overlay opens
  useEffect(() => {
    const modalOpen =
      showNotebook ||
      showBacklog ||
      mobileMenuOpen ||
      activeMinigameId !== null ||
      activeDeathId !== null;
    if (modalOpen || exitConfirmOpen) {
      closeHeaderDetails();
    }
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
  }, [
    stageMode,
    clearAllWalkInputs,
    closeHeaderDetails,
    showNotebook,
    showBacklog,
    exitConfirmOpen,
    mobileMenuOpen,
    activeMinigameId,
    activeDeathId,
  ]);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / H / Tab / L / Esc) ----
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
            window.dispatchEvent(new Event('resize'));
          }
          return;
        }
        if (
          activeDeathId !== null ||
          (phaseRef.current === 'playing' &&
            (liveRef.current.dawnAnimating || finaleTimerRef.current !== null))
        ) {
          return;
        }
        if (activeMinigameId !== null) return;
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
          handleExitZoo();
          return;
        }
        return;
      }

      if (activeMinigameId !== null || activeDeathId !== null || finaleTimerRef.current !== null) {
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

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'h' || e.key === 'H') &&
        !showNotebook &&
        !showBacklog &&
        !mobileMenuOpen &&
        !liveRef.current.dawnAnimating
      ) {
        e.preventDefault();
        closeHeaderDetails();
        handleRequestHint();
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
        !liveRef.current.dawnAnimating
      ) {
        e.preventDefault();
        closeHeaderDetails();
        setShowBacklog((v) => !v);
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Tab') {
        if (showNotebook || showBacklog || mobileMenuOpen || liveRef.current.dawnAnimating) return;
        e.preventDefault();
        if (e.repeat) return;
        closeHeaderDetails();
        setShowNotebook(true);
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

      const s = liveRef.current;
      if (s.dawnAnimating || finaleTimerRef.current !== null) return;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitZone = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitZone = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if (e.key === 'Enter' && inInteractiveControl) {
          return;
        }
        if (e.key === ' ' && inInteractiveControl && !hudControlFocused) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (s.chase.phase === 'emerging' || s.chase.phase === 'chasing') {
          pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
          return;
        }
        const zone = ZOO_ZONES[s.zoneId];
        if (s.nearbyHotspotId) {
          const hs = zone.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
        const nextHs = zone.hotspots.find((h) =>
          h.clueId
            ? !sessionCluesRef.current.includes(h.clueId)
            : h.testimonyId
              ? !sessionTestimoniesRef.current.includes(h.testimonyId)
              : false
        );
        if (nextHs) {
          const nextRect = getHotspotRenderedRect(nextHs, s.actors, s.zoneId);
          const nextCenterX = nextRect ? nextRect.x + nextRect.w / 2 : nextHs.x;
          s.walkTargetX = Math.max(66, Math.min(574, nextCenterX));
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
    activeMinigameId,
    advanceBeat,
    blurFocusedHudControl,
    clearAllWalkInputs,
    closeHeaderDetails,
    exitConfirmOpen,
    getFocusedHudControl,
    handleConfirmReturnToLobby,
    handleExitZoo,
    handleRequestExitConfirm,
    handleRequestHint,
    hasFreshExternalDialog,
    mobileMenuOpen,
    pushToast,
    showBacklog,
    showNotebook,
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
        windowBlurredRef.current ||
        (chaseActive &&
          (modalOpenRef.current ||
            stageModeRef.current !== 'explore'));
      const worldPaused =
        document.hidden ||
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
      const zone = ZOO_ZONES[s.zoneId];

      // 1. Player movement & hop arc (panic sprint boost when fleeing Abyss Stalker!)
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
            if (s.pendingExitZone) {
              const nextZ = s.pendingExitZone;
              const fromS = s.pendingExitFromSide;
              s.pendingExitZone = null;
              s.pendingExitFromSide = null;
              enterZone(nextZ, { fromSide: fromS });
            } else if (s.pendingHotspotId) {
              const targetHs = zone.hotspots.find((h) => h.id === s.pendingHotspotId);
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

      // Auto-escape through left/right zone gate via keyboard OR click-to-walk while chased!
      const stillChased =
        liveRef.current.chase.phase === 'emerging' ||
        liveRef.current.chase.phase === 'chasing';
      if (stillChased && movedThisFrame && stageModeRef.current === 'explore' && !modalOpenRef.current) {
        for (const ex of zone.exits) {
          if (ex.requiresStaffUnlock && !staffRoomUnlockedRef.current) continue;
          const gateX = ex.side === 'left' ? 68 : 572;
          if (Math.abs(s.playerX - gateX) <= 14) {
            enterZone(ex.targetZone, { fromSide: ex.side });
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
        let bestDist = 76;
        for (const h of zone.hotspots) {
          const r = getHotspotRenderedRect(h, s.actors, s.zoneId);
          if (!r) continue;
          const d = Math.abs(s.playerX - (r.x + r.w / 2));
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

      // 4. Sunrise finale light progression + Cinematic Camera, Otherworld Shift & Architectural Mechanisms
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.24);
      }
      stepCinematicCamera(s.cinematicCam, dt);
      stepOtherworldState(s.otherworld, dt);
      const chaseTargetY = getZooFloorY(s.zoneId) - 46;
      if (chaseDt > 0 && stageModeRef.current === 'explore' && !modalOpenRef.current) {
        const chaseRes = stepHorrorChase(s.chase, chaseDt, s.playerX, chaseTargetY, s.zoneId, {
          muted: mutedRef.current,
        });
        if (chaseRes === 'caught') {
          cancelCinematicShot(s.cinematicCam);
          s.walkTargetX = null;
          clearAllWalkInputs();
          s.playerWalking = false;
          pushBacklogEntry({
            speaker: '禁忌记录',
            text: '触犯禁忌死局：未能在血眼暗渠诡异扑上之前逃出蓝鲸水族长廊。',
            chapter: zone.name,
            tag: 'system',
          });
          setActiveDeathId('zoo_abyss_stalker');
        }
      }
      s.sonarBreakerPulled = approachMechanismProgress(
        s.sonarBreakerPulled,
        s.sonarBreakerOpen,
        dt,
        0.72
      );
      s.lionPedestalSlide = approachMechanismProgress(
        s.lionPedestalSlide,
        s.lionPedestalOpen,
        dt,
        0.65
      );
      s.archiveGateLift = approachMechanismProgress(
        s.archiveGateLift,
        staffRoomUnlockedRef.current,
        dt,
        0.45
      );

      // 5. Render crisp 1280x720 (640x360 @ 2x) midnight zoo canvas
      const drawStage = () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        try {
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: ZooRenderActor[] = s.actors.filter((a) => a.visible);
          const liveBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(liveBeat && liveBeat.speakerId === 'player');

          const gates: ZooGateIndicator[] = zone.exits.map((ex) => {
            const locked = Boolean(ex.requiresStaffUnlock && !staffRoomUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetZone === 'staff_archive' && staffRoomUnlockedRef.current,
            };
          });

          const renderHotspots: ZooRenderHotspot[] = [];
          if (stageModeRef.current === 'explore') {
            for (const h of zone.hotspots) {
              const r = getHotspotRenderedRect(h, s.actors, s.zoneId);
              if (!r) continue;
              renderHotspots.push({
                id: h.id,
                kind: h.kind,
                x: r.x,
                y: r.y,
                w: r.w,
                h: r.h,
                emoji: '◆',
                label: h.label,
                completed: Boolean(
                  (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                    (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId))
                ),
              });
            }
          }

          const cluesFoundCount = sessionCluesRef.current.length;
          const owLevel = s.otherworld.level;
          const dawnClear = 1 - Math.max(0, Math.min(1, s.dawnProgress));
          const clueBaseHorror =
            cluesFoundCount === 0
              ? 0
              : cluesFoundCount === 1
                ? 0.16
                : cluesFoundCount === 2
                  ? 0.28
                  : cluesFoundCount === 3
                    ? 0.44
                    : 0.56;
          // Peaceful start (0 horror in Act 1 with 0 clues & no Otherworld), creeping with clues, exploding to 1.0 in Otherworld!
          const horrorIntensity = Math.min(1, Math.max(clueBaseHorror, owLevel)) * dawnClear;

          const renderState: ZooRenderState = {
            zoneId: s.zoneId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character: characterRef.current,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            actors: visibleActors,
            // Hide clue/staff beacons during active cutscenes so floating speech bubbles stay 100% clean!
            hotspots: renderHotspots,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
            gates: stageModeRef.current === 'explore' ? gates : [],
            staffRoomUnlocked: staffRoomUnlockedRef.current,
            projectorLit: s.projectorLit,
            stageCue: s.stageCue,
            dawnProgress: s.dawnProgress,
            cinematicCam: s.cinematicCam,
            sonarBreakerPulled: s.sonarBreakerPulled,
            lionPedestalSlide: s.lionPedestalSlide,
            archiveGateLift: s.archiveGateLift,
            whaleSonarSolved: sessionCluesRef.current.includes('aquarium_log'),
            showHints: showHintsRef.current,
            horrorIntensity,
          };

          renderMidnightZooZone(ctx, renderState);
          // Subtle crisp pixel-art abyssal drain eyes & hover omen in whale_aquarium (zero shadowBlur)
          if (
            s.zoneId === 'whale_aquarium' &&
            stageModeRef.current === 'explore' &&
            !chaseActive &&
            !s.cinematicCam.active
          ) {
            const drainHovered = s.hoveredHotspotId === 'haunt_abyss_drain';
            const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.2);
            const r = ZOO_ABYSS_DRAIN_RECT;
            ctx.fillStyle = drainHovered
              ? 'rgba(225, 29, 72, 0.34)'
              : `rgba(159, 18, 57, ${(0.12 + pulse * 0.14).toFixed(3)})`;
            ctx.fillRect(r.x + 6, r.y + 7, r.w - 12, r.h - 12);
            // Twin blood-red pixel eyes peeking from beneath the brass floor grate
            const eyeAlpha = drainHovered ? 0.96 : 0.45 + pulse * 0.45;
            ctx.fillStyle = `rgba(244, 63, 94, ${eyeAlpha.toFixed(3)})`;
            ctx.fillRect(r.x + 15, r.y + 12, 3, 2);
            ctx.fillRect(r.x + 22, r.y + 12, 3, 2);
            if (drainHovered || showHintsRef.current) {
              const tagW = 86;
              const tagX = Math.round(r.x + r.w / 2 - tagW / 2);
              const tagY = r.y - 16;
              ctx.fillStyle = 'rgba(24, 5, 14, 0.9)';
              ctx.fillRect(tagX, tagY, tagW, 13);
              ctx.fillStyle = 'rgba(244, 63, 94, 0.9)';
              ctx.fillRect(tagX, tagY, tagW, 1);
              ctx.fillRect(tagX, tagY + 12, tagW, 1);
              ctx.fillStyle = '#fda4af';
              ctx.font = 'bold 8px "Microsoft YaHei", monospace';
              ctx.textAlign = 'center';
              ctx.fillText('暗渠格栅 · 异响', tagX + tagW / 2, tagY + 9);
              ctx.textAlign = 'left';
            }
          }
          renderOtherworldOverlay(ctx, ZOO_W, ZOO_H, tSec, s.otherworld);
          renderHorrorChaseOverlay(ctx, ZOO_W, ZOO_H, tSec, s.chase, s.playerX, chaseTargetY);

          // Shared Diegetic 16-bit Canvas Wayfinder (Explore Mode only, hidden during chases & close-up shots)
          if (stageModeRef.current === 'explore' && !chaseActive && !s.cinematicCam.active) {
            const strongPulse = now / 1000 < hintPulseUntilRef.current;
            if (showWayfinderRef.current || strongPulse) {
              const nextObj = computeZooNextObjective(sessionCluesRef.current);
              if (nextObj) {
                const doorSide = computeLinearDoorDirection(
                  ZOO_ZONE_ORDER,
                  s.zoneId,
                  nextObj.zoneId,
                  false
                );
                const doorTarget: WayfinderDoorTarget | null = doorSide
                  ? {
                      side: doorSide,
                      targetRoomName: ZOO_ZONES[nextObj.zoneId].name,
                    }
                  : null;
                const propTarget: WayfinderPropTarget | null =
                  s.zoneId === nextObj.zoneId ? nextObj.prop : null;
                renderCanvasWayfinder(ctx, ZOO_W, ZOO_H, tSec, {
                  enabled: true,
                  doorTarget,
                  propTarget,
                  strongPulse,
                });
              }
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
  }, [clearAllWalkInputs, enterZone, hasCachedExternalDialog, phase, playerDisplayName, pushBacklogEntry, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * ZOO_W;
    const sy = ((e.clientY - rect.top) / rect.height) * ZOO_H;
    return screenToCinematicWorld(liveRef.current.cinematicCam, sx, sy, ZOO_W, ZOO_H);
  };

  // ---- Priority-Ranked Unified Canvas Hit-Testing (Unsolved Mechanisms & Mini-Games ALWAYS Win!) ----
  const pickCanvasTarget = (pt: { x: number; y: number }, s: LiveZooState, zone: ZooZoneDef) => {
    type HitCandidate =
      | {
          kind: 'hotspot';
          hoverId: string;
          priority: number;
          dist: number;
          hotspot: ZooHotspotDef;
          rect: ZooRect;
        }
      | {
          kind: 'mechanism';
          hoverId: 'mech_sonar_breaker' | 'mech_lion_paw_switch';
          priority: number;
          dist: number;
          mech: 'sonar_breaker' | 'lion_paw_switch';
        }
      | {
          kind: 'taboo';
          hoverId: 'taboo_whale_valve' | 'taboo_black_cloak_door';
          priority: number;
          dist: number;
          taboo: 'whale_pressure_valve' | 'black_cloak_door';
        }
      | {
          kind: 'haunt_drain';
          hoverId: 'haunt_abyss_drain';
          priority: number;
          dist: number;
        }
      | {
          kind: 'exit';
          hoverId: string;
          priority: number;
          dist: number;
          exit: ZooZoneDef['exits'][number];
        };

    const clues = sessionCluesRef.current;
    const testimonies = sessionTestimoniesRef.current;
    const staffUnlocked = staffRoomUnlockedRef.current;
    const candidates: HitCandidate[] = [];

    const distToRectCenter = (r: ZooRect) =>
      Math.hypot(pt.x - (r.x + r.w / 2), pt.y - (r.y + r.h / 2));

    // 1. Hotspots (active mini-game triggers = 400, unsolved clues = 300, unheard NPCs = 200, examined = 100)
    for (const h of zone.hotspots) {
      const baseRect = getHotspotRenderedRect(h, s.actors, s.zoneId);
      if (!baseRect) continue;
      const isUnsolvedMinigame = Boolean(h.minigameId && (!h.clueId || !clues.includes(h.clueId)));
      // Once lion pedestal drawer is already open, clicking either the upper plaque OR the glowing UV drawer triggers zoo_uv_keypad!
      const rect: ZooRect =
        h.id === 'hs_lion_pedestal_note' &&
        isUnsolvedMinigame &&
        (s.lionPedestalOpen || s.lionPedestalSlide >= 0.35)
          ? { x: 196, y: 170, w: 88, h: 106 }
          : baseRect;
      const pad = isUnsolvedMinigame || rect.w < 30 || rect.h < 30 ? 12 : HIT_PAD;
      if (!hitTestRect(pt.x, pt.y, rect, pad)) continue;

      const isUnsolvedClue = Boolean(h.clueId && !clues.includes(h.clueId));
      const isUnheardStaff = Boolean(h.testimonyId && !testimonies.includes(h.testimonyId));
      const priority = isUnsolvedMinigame
        ? 400
        : isUnsolvedClue
          ? 300
          : isUnheardStaff
            ? 200
            : 100;

      candidates.push({
        kind: 'hotspot',
        hoverId: h.id,
        priority,
        dist: distToRectCenter(rect),
        hotspot: h,
        rect,
      });
    }

    // 2. Physical one-shot mechanisms (unsolved = 400, already locked open = 60 so they never block mini-games/clues!)
    if (s.zoneId === 'whale_aquarium') {
      const r = ZOO_MECHANISM_RECTS.sonar_breaker;
      if (hitTestRect(pt.x, pt.y, r, 10)) {
        const unsolved = !s.sonarBreakerOpen && s.sonarBreakerPulled < 0.92;
        candidates.push({
          kind: 'mechanism',
          hoverId: 'mech_sonar_breaker',
          priority: unsolved ? 400 : 60,
          dist: distToRectCenter(r),
          mech: 'sonar_breaker',
        });
      }
    }
    if (s.zoneId === 'lion_statue_square') {
      const pawRect =
        s.lionPedestalSlide > 0.35
          ? ZOO_MECHANISM_RECTS.lion_paw_switch_open
          : ZOO_MECHANISM_RECTS.lion_paw_switch_closed;
      if (hitTestRect(pt.x, pt.y, pawRect, 9)) {
        const unsolved = !s.lionPedestalOpen && s.lionPedestalSlide < 0.92;
        candidates.push({
          kind: 'mechanism',
          hoverId: 'mech_lion_paw_switch',
          priority: unsolved ? 400 : 60,
          dist: distToRectCenter(pawRect),
          mech: 'lion_paw_switch',
        });
      }
    }

    // 3. 16+ Taboo Traps (armed = 250, disarmed = 50) & Abyss Stalker Floor Drain Haunt
    if (s.zoneId === 'whale_aquarium') {
      const r = ZOO_TABOO_TRAP_RECTS.whale_pressure_valve;
      if (hitTestRect(pt.x, pt.y, r, 8)) {
        const armed = !clues.includes('aquarium_log');
        candidates.push({
          kind: 'taboo',
          hoverId: 'taboo_whale_valve',
          priority: armed ? 250 : 50,
          dist: distToRectCenter(r),
          taboo: 'whale_pressure_valve',
        });
      }
      if (
        s.chase.phase === 'idle' &&
        hitTestRect(pt.x, pt.y, ZOO_ABYSS_DRAIN_RECT, 6)
      ) {
        candidates.push({
          kind: 'haunt_drain',
          hoverId: 'haunt_abyss_drain',
          priority: 120,
          dist: distToRectCenter(ZOO_ABYSS_DRAIN_RECT),
        });
      }
    }
    if (s.zoneId === 'lion_statue_square') {
      const r = ZOO_TABOO_TRAP_RECTS.black_cloak_door;
      if (hitTestRect(pt.x, pt.y, r, 7)) {
        const armed = !staffUnlocked && !clues.includes('lion_pedestal_note');
        candidates.push({
          kind: 'taboo',
          hoverId: 'taboo_black_cloak_door',
          priority: armed ? 250 : 50,
          dist: distToRectCenter(r),
          taboo: 'black_cloak_door',
        });
      }
    }

    // 4. Zone exits & gates (priority = 150)
    for (const ex of zone.exits) {
      const gateRect: ZooRect =
        ex.side === 'left'
          ? { x: 8, y: 128, w: 36, h: 140 }
          : { x: ZOO_W - 44, y: 128, w: 36, h: 140 };
      const archRect: ZooRect | null =
        s.zoneId === 'lion_statue_square' && ex.side === 'right'
          ? { x: 548, y: 152, w: 48, h: 104 }
          : null;
      const hitGate = hitTestRect(pt.x, pt.y, gateRect);
      const hitArch = archRect ? hitTestRect(pt.x, pt.y, archRect) : false;
      if (hitGate || hitArch) {
        const d =
          hitGate && hitArch && archRect
            ? Math.min(distToRectCenter(gateRect), distToRectCenter(archRect))
            : hitArch && archRect
              ? distToRectCenter(archRect)
              : distToRectCenter(gateRect);
        candidates.push({
          kind: 'exit',
          hoverId: `exit_${ex.side}`,
          priority: 150,
          dist: d,
          exit: ex,
        });
      }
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
    const zone = ZOO_ZONES[s.zoneId];
    const picked = pickCanvasTarget(pt, s, zone);
    s.hoveredHotspotId = picked && picked.kind !== 'exit' ? picked.hoverId : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;
    closeHeaderDetails();
    blurFocusedHudControl();

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    if (liveRef.current.dawnAnimating) return;

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const zone = ZOO_ZONES[s.zoneId];

    const picked = pickCanvasTarget(pt, s, zone);
    const chaseActive = s.chase.phase === 'emerging' || s.chase.phase === 'chasing';
    if (picked) {
      if (chaseActive && picked.kind !== 'exit') {
        pushToast('血眼暗渠诡异正在逼近！快逃向左右通道出口！', 'info', 2400);
        return;
      }
      if (picked.kind === 'mechanism') {
        if (picked.mech === 'sonar_breaker') {
          toggleSonarBreakerMechanism();
        } else {
          toggleLionPedestalMechanism();
        }
        return;
      }

      if (picked.kind === 'taboo') {
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitZone = null;
        if (picked.taboo === 'whale_pressure_valve') {
          if (!sessionCluesRef.current.includes('aquarium_log')) {
            cancelCinematicShot(s.cinematicCam);
            if (!muted) horrorAudio.playTabooWarning();
            pushBacklogEntry({
              speaker: '禁忌记录',
              text: '触犯禁忌死局：擅动蓝鲸水族馆紧急泄压阀，深渊鲸影撞碎幕墙。',
              chapter: zone.name,
              tag: 'system',
            });
            setActiveDeathId('zoo_whale_abyss');
          } else {
            if (!muted) horrorAudio.playMetalClank();
            pushToast('蓝鲸声呐已校准稳压，紧急泄压阀处于安全锁止状态！','info', 2800);
          }
        } else {
          if (!staffRoomUnlockedRef.current && !sessionCluesRef.current.includes('lion_pedestal_note')) {
            cancelCinematicShot(s.cinematicCam);
            if (!muted) horrorAudio.playTabooWarning();
            pushBacklogEntry({
              speaker: '禁忌记录',
              text: '触犯禁忌死局：未拆穿伪守则便强推禁闭铁门，遭遇黑衣诡影。',
              chapter: zone.name,
              tag: 'system',
            });
            setActiveDeathId('zoo_black_cloak');
          } else {
            if (!muted) horrorAudio.playMetalClank();
            pushToast('紫外验真已拆穿伪守则，禁闭铁门后的诡影早已消散！','info', 2800);
          }
        }
        return;
      }

      if (picked.kind === 'haunt_drain') {
        if (Math.abs(s.playerX - 320) < 62) {
          s.playerX = s.playerX < 320 ? 236 : 404;
        }
        s.playerX = Math.max(96, Math.min(544, s.playerX));
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitZone = null;
        s.pendingExitFromSide = null;
        spawnHorrorChaser(s.chase, {
          kind: 'abyss_crawler',
          roomId: 'whale_aquarium',
          originX: 320,
          originY: getZooFloorY('whale_aquarium') - 46,
          playerX: s.playerX,
          speed: 102,
          bannerText: '血眼暗渠诡异爬出水族长廊！快逃向左右通道出口！',
          muted: mutedRef.current,
        });
        pushToast(
          '铜格栅剧烈震颤！血眼暗渠诡异正嘶吼着向你扑来——快跑向左右通道出口甩上铁门！',
          'info',
          3600
        );
        pushBacklogEntry({
          speaker: '异象记录',
          text: '查看水族长廊中央铜格栅暗渠，惊动血眼暗渠诡异展开实时追逐。',
          chapter: zone.name,
          tag: 'system',
        });
        return;
      }

      if (picked.kind === 'exit') {
        const ex = picked.exit;
        if (ex.requiresStaffUnlock && !staffRoomUnlockedRef.current) {
          if (!muted) horrorAudio.playMetalClank();
          pushToast(
            '档案室青铜锁尚未破除！请查验四区白狮底座守则并拨开紫外线暗纹密码锁！',
            'info',
            3400
          );
          return;
        }
        const gateX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - gateX) <= 74) {
          enterZone(ex.targetZone, { fromSide: ex.side });
        } else {
          s.walkTargetX = gateX;
          s.pendingExitZone = ex.targetZone;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
        }
        return;
      }

      if (picked.kind === 'hotspot') {
        const targetX = Math.max(66, Math.min(574, Math.round(picked.rect.x + picked.rect.w / 2)));
        if (Math.abs(s.playerX - targetX) <= 76) {
          startHotspotCutscene(picked.hotspot);
        } else {
          s.walkTargetX = targetX;
          s.pendingHotspotId = picked.hotspot.id;
          s.pendingExitZone = null;
        }
        return;
      }
    }

    // Clicking empty floor/wall simply walks the player there (never triggers clues/switches)
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitZone = null;
  };

  // ---- Shared 动物园守则手账 (Rule & Clue Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : sessionClues;
    const displayTestimonies = phase === 'lobby' ? save.collectedTestimonies : sessionTestimonies;
    const totalClues = ZOO_CLUES.length;
    const verifiedClueCount = ZOO_CLUES.filter((c) => displayClues.includes(c.id)).length;
    const pendingClueCount = Math.max(0, totalClues - verifiedClueCount);
    const cluePct = totalClues > 0 ? Math.round((verifiedClueCount / totalClues) * 100) : 0;
    const allCluesCollected = totalClues > 0 && verifiedClueCount >= totalClues;
    const filteredClues = ZOO_CLUES.filter((clue) => {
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
        aria-label="00:04 迷案调查档案袋"
        onMouseDown={(e) => {
          backdropDownRef.current =
            e.button === 0 && e.target === e.currentTarget ? 'notebook' : null;
        }}
        onClick={(e) => {
          const armed = backdropDownRef.current === 'notebook';
          backdropDownRef.current = null;
          if (armed && e.target === e.currentTarget) setShowNotebook(false);
        }}
      >
        <div
          className="px-modal max-h-[96%] w-full max-w-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="notes" size={16} />
              <span className="truncate text-sm font-black tracking-wide">
                00:04 迷案调查档案袋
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
              onClick={() => setNotebookTab('rules')}
              data-active={notebookTab === 'rules'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'rules' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="notes" size={13} />
              <span>守则铁证档案（{verifiedClueCount}/{totalClues}）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('staff')}
              data-active={notebookTab === 'staff'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'staff' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="paw" size={13} />
              <span>园区证人笔录（{displayTestimonies.length}/{ZOO_STAFF_RECORDS.length}）</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'rules' ? (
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
                        ? '✓ 全案证物齐备，已无待勘查守则。'
                        : '尚未查明任何守则线索，前往各园区点击发光物证即可收录辨真。'}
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
                              档案 #{String(clue.index).padStart(2, '0')}
                            </span>
                            <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                              <PixelUiIcon name={found ? 'notes' : 'lock'} size={12} />
                              <span>{found ? clue.title : '待勘查物证'}</span>
                            </span>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${
                                found
                                  ? 'border-emerald-400/75 bg-emerald-950/80 text-emerald-300'
                                  : 'border-amber-400/75 bg-amber-950/75 text-amber-200'
                              }`}
                            >
                              {found ? '✓ 已核实' : '待勘查'}
                            </span>
                            {found && (
                              <span
                                className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${getVerdictBadgeStyle(clue.verdict)}`}
                              >
                                {clue.verdictLabel}
                              </span>
                            )}
                            <span className="px-plate !py-0.5 !text-[10px]">
                              {clue.zoneLabel}
                            </span>
                          </div>
                        </div>
                        {found ? (
                          <>
                            <p className="mt-1.5 rounded border-2 border-[var(--px-accent)]/60 bg-[var(--px-badge-bg)] px-2 py-1 font-bold text-[var(--px-fg)]">
                              {clue.ruleQuote}
                            </p>
                            <p className="mt-1.5 leading-relaxed text-[var(--px-fg)]">{clue.summary}</p>
                            <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/55 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                              <PixelUiIcon name="sparkle" size={12} className="mt-0.5 shrink-0" />
                              <span>真假辨析：{clue.deductionNote}</span>
                            </p>
                          </>
                        ) : (
                          <p className="mt-1.5 text-[var(--px-muted)]">
                            前往「{clue.zoneLabel}」点击发光线索即可自动收录并辨别真假守则。
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
                {mirrorMazeSolved && clueFilter !== 'pending' && (
                  <div className="px-card p-2.5 !border-2 !border-fuchsia-400/75 shadow-[inset_3px_0_0_0_rgba(232,121,249,0.85)]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="inline-flex shrink-0 items-center rounded-sm border border-fuchsia-400/75 bg-fuchsia-950/80 px-1.5 py-0.5 text-[10px] font-black tracking-wider whitespace-nowrap text-fuchsia-200 tabular-nums">
                          密档 04
                        </span>
                        <span className="inline-flex items-center gap-1 font-black text-fuchsia-200">
                          <PixelUiIcon name="wand" size={12} />
                          <span>隐藏馆长密档 · 检票镜廊紫外备忘（04 号封存）</span>
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="inline-flex shrink-0 items-center rounded-sm border border-emerald-400/75 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap text-emerald-300">
                          ✓ 已核实
                        </span>
                        <span className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] !text-emerald-300 tabular-nums">
                          <PixelUiIcon name="check" size={11} />
                          <span>已获 +30</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 rounded border-2 border-fuchsia-400/55 bg-[var(--px-badge-bg)] px-2 py-1 font-bold text-fuchsia-100">
                      「检票镜廊三棱镜校准备忘：若 00:04 迷雾再度锁死海岸，唯有紫光折返之眼能照出未被涂改的建园初衷——老园长夜鸮亲笔。」
                    </p>
                  </div>
                )}
              </>
            ) : (
              ZOO_STAFF_RECORDS.map((t) => {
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
                            {t.zoneLabel}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-[var(--px-fg)]">{t.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/50 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                          <PixelUiIcon name="emote" size={12} className="mt-0.5 shrink-0" />
                          <span>午夜证言：{t.testimony}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                          在「{t.zoneLabel}」与这位园区职员对话即可记录其手账留言。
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
  // RENDER: LOBBY PHASE (Spoiler-Free 404 Midnight Zoo Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    const completedMinigames: string[] = [
      ...(save.discoveredClues.includes('aquarium_log') ? ['zoo_whale_sonar'] : []),
      ...(save.discoveredClues.includes('lion_pedestal_note') ? ['zoo_uv_keypad'] : []),
      ...(mirrorMazeSolved ? ['zoo_mirror_maze'] : []),
    ];
    const hasMidRun = !save.cleared && (savedClueCount > 0 || completedMinigames.length > 0);
    return (
      <div
        ref={rootRef}
        data-px-theme="zoo"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#060a18] via-[#0d1934] to-[#060c1a] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          {/* Header with Prominent Top-Left 返回 Button */}
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitZoo}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="paw" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                  《{ZOO_LOBBY_META.title}》
                </h1>
                {save.cleared && (
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-xs !text-emerald-300">
                    <PixelUiIcon name="check" size={12} />
                    <span>已通关</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-3 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814]">
              <img
                src="./scenes/hd/mystery_midnight_zoo.webp"
                alt="《404 午夜动物园 · 怪谈守则》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-36 w-full object-cover sm:h-44 [@media(min-height:461px)_and_(max-height:660px)]:h-32 [@media(max-height:460px)]:h-24"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2.5 left-3">
                <span className="text-xs font-bold tracking-wide text-sky-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {ZOO_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise Premise */}
            <div className="px-card p-3 text-[13px] leading-relaxed">
              <p>{ZOO_LOBBY_META.premise}</p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startExploration(save.cleared || !hasMidRun)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Moon className="h-4 w-4" />
                <span>
                  {hasMidRun
                    ? `继续调查 · ${getActiveZooChapter(save.discoveredClues).badge}`
                    : save.cleared
                      ? '重温午夜五幕'
                      : '步入迷雾铁门 · 开始调查'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotebookTab('rules');
                  setShowNotebook(true);
                }}
                className="px-btn !min-h-[40px] !py-2 !text-xs"
              >
                <ScrollText className="h-4 w-4" />
                <span>调查档案袋 ({savedClueCount}/{ZOO_CLUES.length})</span>
              </button>
            </div>

            {/* Progressive Disclosure: Staff & 5 Zones Drawer (Default Collapsed) */}
            <details className="px-card mt-3 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[var(--px-accent)]" />
                  <span>值守职员与 5 大园区情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ZOO_STAFF_RECORDS.map((member) => (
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
                  {ZOO_ZONE_ORDER.map((zid) => {
                    const z = ZOO_ZONES[zid];
                    return (
                      <div
                        key={zid}
                        className="rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center"
                      >
                        <div className="text-xs font-bold text-[var(--px-accent)]">{z.zoneTag}</div>
                        <div className="truncate text-xs text-[var(--px-fg)]">{z.name}</div>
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
  // RENDER: SUNRISE OPENING TRUTH FINALE PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="zoo"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#161530] via-[#2b2038] to-[#0d1222] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitZoo}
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
                  {ZOO_ENDING_META.title}
                </h2>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px]">
                  <PixelUiIcon name="crown" size={11} />
                  <span>{ZOO_ENDING_META.badge}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
            <div className="px-card space-y-1.5 p-3 text-xs leading-relaxed sm:text-sm">
              <p className="text-xs font-bold text-[var(--px-accent)]">{ZOO_ENDING_META.subtitle}</p>
              {ZOO_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">真假守则线索</div>
                <div className="text-sm font-black text-[var(--px-badge-fg)]">
                  {sessionClues.length} / {ZOO_CLUES.length}
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">园区职员对话</div>
                <div className="text-sm font-black text-[var(--px-accent)]">
                  {sessionTestimonies.length} / {ZOO_STAFF_RECORDS.length}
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
                重温 404 午夜动物园
              </button>
              <button
                type="button"
                onClick={handleExitZoo}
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
  // RENDER: PLAYING PHASE (Pure Story Exploration & Floating Speech Bubbles)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const rawBubbleLeftPct = bubbleAnchor ? (bubbleAnchor.x / ZOO_W) * 100 : 50;
  const bubbleLeftPct = Math.max(24, Math.min(76, rawBubbleLeftPct));
  const rawBubbleBottomPct = bubbleAnchor
    ? ((ZOO_H - bubbleAnchor.y) / ZOO_H) * 100 + 6
    : 36;
  const bubbleBottomPct = Math.min(64, Math.max(22, rawBubbleBottomPct));

  const leftExit = currentZone.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentZone.exits.find((e) => e.side === 'right') ?? null;

  const currentZoneClues = ZOO_CLUES.filter((c) => c.zoneId === zoneId);
  const currentZoneFoundCount = currentZoneClues.filter((c) => sessionClues.includes(c.id)).length;
  const currentZoneCleared =
    currentZoneClues.length > 0 && currentZoneFoundCount >= currentZoneClues.length;

  return (
    <div
      ref={rootRef}
      data-px-theme="zoo"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#050915] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM SINGLE-ROW TOP THEATER HUD (Compact, never wraps or clips audio/简介 at 1280×800 or 1024×768) */}
      <header
        ref={headerRef}
        className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 overflow-visible px-2 py-1.5 text-[11px] sm:px-2.5 max-md:hidden [@media(max-height:540px)]:hidden"
      >
        {/* Left: 返回 + Single-Icon 5-Act Chapter Progress Plate + Current-Zone Clue Progress */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            title="返回大厅或小镇 (Esc)"
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>

          {/* 剧情章节进度牌 */}
          <div
            className="px-plate min-w-0 shrink"
            title={`当前章节：${activeChapter.badge} — ${activeChapter.title}`}
          >
            <BookOpen className="h-3 w-3 shrink-0 text-[var(--px-accent)]" />
            <span className="truncate font-black tracking-wide">
              {activeChapter.badge}
            </span>
            <span className="hidden items-center gap-0.5 md:inline-flex">
              {ZOO_CHAPTERS.map((ch) => (
                <span
                  key={ch.act}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    ch.act < activeChapter.act
                      ? 'bg-emerald-400'
                      : ch.act === activeChapter.act
                        ? 'bg-amber-300'
                        : 'bg-slate-600'
                  }`}
                />
              ))}
            </span>
          </div>

          <span
            title={
              currentZoneCleared
                ? `${currentZone.name}守则线索已全部查清（${currentZoneFoundCount}/${currentZoneClues.length}）`
                : `${currentZone.name}当前已查明线索 ${currentZoneFoundCount}/${currentZoneClues.length}`
            }
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${
              currentZoneCleared
                ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                : ''
            }`}
          >
            {currentZoneCleared
              ? '✓ 本区已查清'
              : `线索 ${currentZoneFoundCount}/${currentZoneClues.length}`}
          </span>
        </div>

        {/* Right: 里世界 + 提示 + 手账 + 回放 + 工具菜单 */}
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          {otherworldUnlocked && (
            <button
              type="button"
              onClick={() => {
                closeHeaderDetails();
                handleToggleOtherworldView();
              }}
              aria-label="里世界视角"
              aria-pressed={otherworldActive}
              className={`px-btn shrink-0 ${otherworldActive ? 'px-btn-accent' : ''}`}
              title={otherworldActive ? '切回表世界' : '切入血藻深渊里世界'}
            >
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name={otherworldActive ? 'warning' : 'sun'} size={13} />
                <span>{otherworldActive ? '里世界' : '表世界'}</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              handleRequestHint();
            }}
            className="px-btn px-btn-accent shrink-0"
            title="获取渐进式解谜提示并高亮目标位置（连点两次查看精确坐标） (H)"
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
              setShowNotebook(true);
            }}
            className="px-btn shrink-0"
            title="打开 00:04 调查档案袋 (Tab)"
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
                <span className={zooDeathCount > 0 ? 'text-rose-300' : ''}>
                  {zooDeathCount}/{ZOO_DEATH_IDS.length}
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

      {/* UNIFIED SLIM 5-ZONE NAVIGATOR STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center justify-start gap-1.5 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2.5 py-1 sm:justify-center max-md:hidden [@media(max-height:540px)]:hidden">
        {ZOO_ZONE_ORDER.map((zid) => {
          const z = ZOO_ZONES[zid];
          const locked = Boolean(z.lockedUntilFiveClues && !staffRoomUnlocked);
          const active = zid === zoneId;
          const isTargetZone = Boolean(
            nextObjective && nextObjective.zoneId === zid && !allSixCluesFound
          );
          const zoneClues = ZOO_CLUES.filter((c) => c.zoneId === zid);
          const allZoneCluesFound =
            zoneClues.length > 0 && zoneClues.every((c) => sessionClues.includes(c.id));
          return (
            <button
              key={zid}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterZone(zid)}
              data-active={active}
              className={`px-btn shrink-0 !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                active
                  ? 'px-btn-accent'
                  : locked
                    ? 'opacity-50'
                    : ''
              } disabled:opacity-60`}
                title={
                  locked
                    ? '完成四区紫外验真与青铜密码锁即可解锁园长档案室'
                    : isTargetZone
                      ? `当前主线目标园区：前往 ${z.fullTitle}`
                      : `自由前往 ${z.fullTitle}`
                }
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5 shrink-0" />
                ) : isTargetZone ? (
                  <PixelUiIcon name="star" size={11} className="animate-pulse" />
                ) : allZoneCluesFound ? (
                <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
              ) : (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/70" />
              )}
              <span>{z.name}</span>
            </button>
          );
        })}
      </div>

      {/* CRISP GOLDEN NEXT-STEP NARRATIVE CUE STRIP (Zero Stage Overlap) */}
      <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-0.5 text-center text-[11px] font-bold [@media(max-height:460px)]:text-[10px] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="inline-flex items-center gap-1 text-[var(--px-fg)]">
            <PixelUiIcon name="play" size={12} />
            <span>{activeChapter.title} · 点击画面或按 Space 继续剧情</span>
          </span>
        ) : allSixCluesFound ? (
          <span className="inline-flex items-center gap-1 text-[var(--px-badge-fg)]">
            <PixelUiIcon name="sunset" size={12} />
            <span>终极铁证已齐备！点击右下角按钮开启「天幕破雾黎明终章」</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[var(--px-badge-fg)]">
            <PixelUiIcon name="sparkle" size={12} />
            <span>剧情指引 · {activeChapter.nextStepCue}</span>
          </span>
        )}
      </div>

      {/* MAIN 16:9 MOONLIGHT ZOO PIXEL THEATER STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040812] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-sky-400/45 bg-[#060b16] shadow-[0_0_40px_rgba(0,0,0,0.8)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="horror_mystery"
            width={ZOO_W * 2}
            height={ZOO_H * 2}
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
                    : 'border-sky-400/60 bg-[#09101f]/90 text-sky-100'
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
                      ? 'border-sky-400/70 bg-[#0d1934]/95 text-sky-100'
                      : 'border-[#1e3a5f] bg-[#f8fafc]/97 text-[#0f172a]'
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
                      <div className="mb-0.5 flex items-center justify-between gap-1.5">
                        <span
                          className={`truncate rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                            isNarratorBeat
                              ? 'bg-sky-500/20 text-sky-200'
                              : 'bg-[#1e3a5f] text-[#bae6fd]'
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
                    className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#1e3a5f] bg-[#f8fafc]"
                    style={{ left: `${bubbleLeftPct}%` }}
                  />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={advanceBeat}
                className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-sky-400/80 bg-[#08101a]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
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
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-sky-300">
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
                    <p className="mt-1 min-h-[2.6em] text-xs leading-relaxed font-bold text-slate-50 sm:text-sm">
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
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-sky-400/75 bg-[#08101a]/96 p-3 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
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
                    tone="sky"
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block max-w-full truncate rounded px-2 py-0.5 text-xs font-black ${
                        isNarratorBeat
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-[#1e3a5f] text-[#bae6fd]'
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
                <p className="text-[13px] leading-relaxed font-bold break-words whitespace-pre-wrap text-slate-50">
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
              <div className="flex flex-col gap-2 border-2 border-sky-400/50 bg-[#08101a]/94 p-3 [@media(max-height:500px)]:p-2 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-sky-200">
                    {activeChapter.badge} · {currentZone.name}
                  </span>
                  <span
                    className={`px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] ${
                      currentZoneCleared
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {currentZoneCleared ? (
                      <>
                        <PixelUiIcon name="check" size={11} />
                        <span>本区已查清</span>
                      </>
                    ) : (
                      <span>
                        线索 {currentZoneFoundCount}/{currentZoneClues.length}
                      </span>
                    )}
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-sky-100/90">
                  <PixelUiIcon
                    name={allSixCluesFound ? 'sunset' : 'sparkle'}
                    size={13}
                    className="mt-0.5 shrink-0"
                  />
                  <span>
                    {allSixCluesFound
                      ? '终极铁证已齐备！点击右下角开启「天幕破雾黎明终章」。'
                      : activeChapter.nextStepCue}
                  </span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/20 pt-2 text-[10px] font-bold text-sky-200/70">
                  <span>
                    总线索 {sessionClues.length}/{ZOO_CLUES.length} · 死局 {zooDeathCount}/
                    {ZOO_DEATH_IDS.length}
                  </span>
                  <span>点击展区热点或使用下方按键漫步</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Gate Buttons + Contextual Inspect) */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">{resolvedSpeakerName || currentZone.name}</span>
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
            {/* Left: Touch Walk D-Pad + Left/Right Gate Transitions */}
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
                  onClick={() => enterZone(leftExit.targetZone, { fromSide: 'left' })}
                  className={`px-btn ${
                    showWayfinder && recommendedDoorSide === 'left'
                      ? 'px-btn-accent'
                      : ''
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
                  onClick={() => enterZone(rightExit.targetZone, { fromSide: 'right' })}
                  className={`px-btn ${
                    rightExit.requiresStaffUnlock && !staffRoomUnlocked
                      ? 'opacity-50'
                      : showWayfinder && recommendedDoorSide === 'right'
                        ? 'px-btn-accent'
                        : ''
                  }`}
                >
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    {rightExit.requiresStaffUnlock && !staffRoomUnlocked && (
                      <PixelUiIcon name="lock" size={12} />
                    )}
                    <span>{rightExit.label} →</span>
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right: Zone 1 Mirror Maze Bonus Puzzle + Contextual Mechanisms + Inspect + One-Click Wayfinder Jump + Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {zoneId === 'gate_plaza' && (
                <button
                  type="button"
                  onClick={handleOpenMirrorMaze}
                  className={`px-btn ${mirrorMazeSolved ? '' : 'px-btn-accent'}`}
                  title="彩蛋机关：检票镜廊 · 紫外光路折射（解开奖励 +30 蜜罐币 与隐藏馆长密档）"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={mirrorMazeSolved ? 'check' : 'wand'} size={13} />
                    <span>{mirrorMazeSolved ? '镜廊密档已开' : '镜廊紫外折射'}</span>
                  </span>
                </button>
              )}

              {showHints && zoneId === 'whale_aquarium' && (
                <button
                  type="button"
                  disabled={sonarBreakerOpenUI}
                  onClick={() => toggleSonarBreakerMechanism(true)}
                  className={`px-btn ${sonarBreakerOpenUI ? 'opacity-75' : 'px-btn-accent'}`}
                >
                  <PixelUiIcon name={sonarBreakerOpenUI ? 'check' : 'sparkle'} size={13} />
                  <span>{sonarBreakerOpenUI ? '声呐总闸已合拢' : '拉下声呐全息总闸'}</span>
                </button>
              )}

              {showHints && zoneId === 'lion_statue_square' && (
                <button
                  type="button"
                  disabled={lionPedestalOpenUI}
                  onClick={() => toggleLionPedestalMechanism(true)}
                  className={`px-btn ${lionPedestalOpenUI ? 'opacity-75' : 'px-btn-accent'}`}
                >
                  <PixelUiIcon name={lionPedestalOpenUI ? 'check' : 'paw'} size={13} />
                  <span>{lionPedestalOpenUI ? '白狮暗屉已开启' : '转动白狮石爪暗钮'}</span>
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

              {nextObjective &&
                nextObjective.zoneId !== zoneId &&
                !allSixCluesFound &&
                !(ZOO_ZONES[nextObjective.zoneId].lockedUntilFiveClues && !staffRoomUnlocked) && (
                  <button
                    type="button"
                    onClick={() => enterZone(nextObjective.zoneId)}
                    className="px-btn px-btn-accent"
                  >
                    <PixelUiIcon name="compass" size={13} />
                    <span>前往「{ZOO_ZONES[nextObjective.zoneId].name}」→</span>
                  </button>
                )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startSunriseFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>天幕破雾黎明终章</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / COMPACT LANDSCAPE FULLSCREEN FLOATING HUD + ≡ 更多 DROPDOWN MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left minimal floating pill: ← 返回 + active chapter/zone badge */}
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
            {activeChapter.badge} · {currentZone.name}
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

        {/* Expandable Top-Right Secondary Controls & Fast-Travel Menu */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-[#06050c]/75"
              onMouseDown={(e) => {
                backdropDownRef.current =
                  e.button === 0 && e.target === e.currentTarget ? 'mobile' : null;
              }}
              onClick={(e) => {
                const armed = backdropDownRef.current === 'mobile';
                backdropDownRef.current = null;
                if (armed && e.target === e.currentTarget) setMobileMenuOpen(false);
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="快捷菜单"
              onMouseDown={() => {
                backdropDownRef.current = null;
              }}
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-48px)] w-[min(320px,calc(100%-16px))] space-y-2.5 overflow-x-hidden overflow-y-auto p-2.5 text-xs"
            >
              {/* Narrative Cue + Death Count + Otherworld Toggle */}
              <div className="px-card min-w-0 overflow-hidden p-2">
                <div className="flex w-full min-w-0 items-start gap-1 text-[11px] leading-snug font-bold text-[var(--px-badge-fg)]">
                  <PixelUiIcon
                    name={stageMode === 'cutscene' ? 'play' : allSixCluesFound ? 'sunset' : 'sparkle'}
                    size={12}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {stageMode === 'cutscene'
                      ? `${activeChapter.title} · 点击画面继续剧情`
                      : allSixCluesFound
                        ? '终极铁证已齐备！点击右下角开启「天幕破雾黎明终章」'
                        : activeChapter.nextStepCue}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] ${
                      currentZoneCleared
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {currentZoneCleared
                      ? '✓ 本区已查清'
                      : `线索 ${currentZoneFoundCount}/${currentZoneClues.length}`}
                  </span>
                  <span className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] !text-rose-300">
                    <PixelUiIcon name="skull" size={12} />
                    <span>
                      死局 {zooDeathCount}/{ZOO_DEATH_IDS.length}
                    </span>
                  </span>
                  {otherworldUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleOtherworldView();
                        setMobileMenuOpen(false);
                      }}
                      className={`px-btn !min-h-[22px] !px-2 !py-0.5 !text-[10px] ${
                        otherworldActive ? 'px-btn-accent' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name={otherworldActive ? 'warning' : 'sun'} size={12} />
                        <span>{otherworldActive ? '切回表世界' : '切入里世界'}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Zone Fast-Travel Grid */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                  <PixelUiIcon name="map" size={12} />
                  <span>园区快速传送</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {ZOO_ZONE_ORDER.map((zid) => {
                    const z = ZOO_ZONES[zid];
                    const locked = Boolean(z.lockedUntilFiveClues && !staffRoomUnlocked);
                    const active = zid === zoneId;
                    const isTargetZone = Boolean(
                      nextObjective && nextObjective.zoneId === zid && !allSixCluesFound
                    );
                    const zoneClues = ZOO_CLUES.filter((c) => c.zoneId === zid);
                    const allZoneCluesFound =
                      zoneClues.length > 0 && zoneClues.every((c) => sessionClues.includes(c.id));
                    return (
                      <button
                        key={zid}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => {
                          enterZone(zid);
                          setMobileMenuOpen(false);
                        }}
                        data-active={active}
                        className={`px-btn min-w-0 w-full overflow-hidden !justify-start ${
                          active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        } disabled:opacity-55`}
                      >
                        {locked ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : isTargetZone ? (
                          <PixelUiIcon name="star" size={12} className="shrink-0" />
                        ) : allZoneCluesFound ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                        ) : (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/70" />
                        )}
                        <span className="truncate">{z.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Secondary Controls Grid */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                  <PixelUiIcon name="settings" size={12} />
                  <span>调查工具与设置</span>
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
                      handleRequestHint();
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
                      setShowNotebook(true);
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="book" size={13} className="shrink-0" />
                      <span className="truncate">手账（{sessionClues.length}/{ZOO_CLUES.length}）</span>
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
                      setMobileMenuOpen(false);
                      handleExitZoo();
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start !text-rose-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="door" size={13} className="shrink-0" />
                      <span className="truncate">离开副本</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Floating Minimal Controls (overlaying bottom edge without taking vertical space) */}
        {!activeMinigameId &&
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
            {/* Bottom-Left: Compact Floating Walk & Exit Pills */}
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
                      onClick={() => enterZone(leftExit.targetZone, { fromSide: 'left' })}
                      className={`px-btn !h-8 !px-2 [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:!text-[10px] ${
                        showWayfinder && recommendedDoorSide === 'left'
                          ? 'px-btn-accent'
                          : ''
                      }`}
                    >
                      <DoorOpen className="h-3 w-3" />
                      <span>←</span>
                    </button>
                  )}

                  {rightExit && (
                    <button
                      type="button"
                      aria-label={
                        rightExit.requiresStaffUnlock && !staffRoomUnlocked
                          ? `${rightExit.label}（未解锁）`
                          : `前往${rightExit.label}`
                      }
                      onClick={() => enterZone(rightExit.targetZone, { fromSide: 'right' })}
                      className={`px-btn !h-8 !px-2 [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:!text-[10px] ${
                        rightExit.requiresStaffUnlock && !staffRoomUnlocked
                          ? 'opacity-50'
                          : showWayfinder && recommendedDoorSide === 'right'
                            ? 'px-btn-accent'
                            : ''
                      }`}
                    >
                      {rightExit.requiresStaffUnlock && !staffRoomUnlocked ? (
                        <PixelUiIcon name="lock" size={12} />
                      ) : (
                        <span>→</span>
                      )}
                      <DoorOpen className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom-Right: Contextual Inspect / Mechanism / Wayfinder Jump / Finale CTA */}
            <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(58%,calc(100%-212px))] max-sm:portrait:max-w-[calc(100%-116px)] flex-wrap items-center justify-end gap-1">
              {zoneId === 'gate_plaza' && (
                <button
                  type="button"
                  onClick={handleOpenMirrorMaze}
                  className={`px-btn ${mirrorMazeSolved ? '' : 'px-btn-accent'}`}
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={mirrorMazeSolved ? 'check' : 'wand'} size={13} />
                    <span>{mirrorMazeSolved ? '镜廊' : '镜廊折射'}</span>
                  </span>
                </button>
              )}

              {showHints && zoneId === 'whale_aquarium' && !sonarBreakerOpenUI && (
                <button
                  type="button"
                  onClick={() => toggleSonarBreakerMechanism(true)}
                  className="px-btn px-btn-accent"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>声呐总闸</span>
                  </span>
                </button>
              )}

              {showHints && zoneId === 'lion_statue_square' && !lionPedestalOpenUI && (
                <button
                  type="button"
                  onClick={() => toggleLionPedestalMechanism(true)}
                  className="px-btn px-btn-accent"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="paw" size={13} />
                    <span>石爪暗钮</span>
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

              {nextObjective &&
                nextObjective.zoneId !== zoneId &&
                !allSixCluesFound &&
                !(ZOO_ZONES[nextObjective.zoneId].lockedUntilFiveClues && !staffRoomUnlocked) && (
                  <button
                    type="button"
                    onClick={() => enterZone(nextObjective.zoneId)}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="compass" size={13} />
                      <span>{ZOO_ZONES[nextObjective.zoneId].name} →</span>
                    </span>
                  </button>
                )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startSunriseFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sunset" size={13} />
                  <span>黎明终章</span>
                </button>
              )}
            </div>
          </>
        ))}
      </div>
      )}

      {renderNotebookModal()}

      {/* Safe Escape Confirm Overlay (Return to Lobby / Town) */}
      {exitConfirmOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06050c]/80"
          role="dialog"
          aria-modal="true"
          aria-label="确认返回大厅"
          onMouseDown={(e) => {
            backdropDownRef.current =
              e.button === 0 && e.target === e.currentTarget ? 'exit' : null;
          }}
          onClick={(e) => {
            const armed = backdropDownRef.current === 'exit';
            backdropDownRef.current = null;
            if (armed && e.target === e.currentTarget) setExitConfirmOpen(false);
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
                返回大厅或返回小镇？当前房间的未结算线索进度将暂存/重置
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
                  onClick={handleExitZoo}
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
        title="404 午夜动物园 · 怪谈守则"
        entries={backlog.entries}
        theme="mystery"
      />

      <MysteryMinigameModal
        gameId={activeMinigameId}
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
          const wasChaseDeath = activeDeathId === 'zoo_abyss_stalker';
          resetHorrorChase(liveRef.current.chase, false);
          if (wasChaseDeath) {
            liveRef.current.playerX = 112;
            liveRef.current.playerFacing = 'right';
            liveRef.current.walkTargetX = null;
          }
          setActiveDeathId(null);
          setZooDeathCount(countZooDeaths());
        }}
        onExit={handleExitZoo}
      />
    </div>
  );
}
