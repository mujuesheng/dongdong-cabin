import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Flame,
  Lock,
  MessageCircle,
  RotateCcw,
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
  ALTAR_UNLOCK_BEATS,
  LOWER_RULE_IDS,
  MAPLE_CHAPTERS,
  MAPLE_ENDING_META,
  MAPLE_FOLK_NOTES,
  MAPLE_INTRO_BEATS,
  MAPLE_LOBBY_META,
  MAPLE_RULES,
  MAPLE_SCENES,
  MAPLE_SCENE_ORDER,
  MOONLIT_PARADE_FINALE_BEATS,
  loadMapleParadeSave,
  recordMapleParadeClear,
  recordMapleParadeNote,
  recordMapleParadeRule,
  saveMapleParadeSave,
  type MapleHotspotDef,
  type MapleParadeSave,
  type MapleSceneDef,
  type MapleSceneId,
  type MapleSfxCue,
  type MapleStageCue,
  type MapleStoryBeat,
} from '../lib/mapleParadeScript';
import {
  MAPLE_FLOOR_Y,
  getMapleFloorY,
  MAPLE_H,
  MAPLE_MECHANISM_RECTS,
  MAPLE_PROP_RECTS,
  MAPLE_W,
  disposeMapleParadeRendererCaches,
  getMapleActorSpriteRect,
  renderMapleParadeScene,
  type MapleDoorIndicator,
  type MapleRenderActor,
  type MapleRenderHotspot,
  type MapleRenderState,
  type MapleSpriteRect,
} from '../lib/mapleParadeRenderer';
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
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';
import {
  horrorAudio,
  loadHorrorDeaths,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import {
  computeLinearDoorDirection,
  renderCanvasWayfinder,
  type WayfinderDoorSide,
  type WayfinderDoorTarget,
  type WayfinderPropTarget,
} from '../lib/mysteryWayfinder';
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

const MAPLE_DEATH_IDS: readonly HorrorDeathId[] = [
  'maple_100th_lantern',
  'maple_shadowless_cup',
];

const FLUTE_PREREQ_RULE_IDS = LOWER_RULE_IDS.filter((id) => id !== 'flute_guide_rule');

const MAPLE_TALISMAN_SEAL_STORAGE_KEY = 'dongdong_maple_talisman_seal_v1';

function loadTalismanSealSolved(): boolean {
  try {
    return localStorage.getItem(MAPLE_TALISMAN_SEAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readTalismanSealRaw(): string | null {
  try {
    return localStorage.getItem(MAPLE_TALISMAN_SEAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveTalismanSealSolved(): boolean {
  try {
    localStorage.setItem(MAPLE_TALISMAN_SEAL_STORAGE_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function restoreTalismanSealRaw(prev: string | null): void {
  try {
    if (prev === null) {
      localStorage.removeItem(MAPLE_TALISMAN_SEAL_STORAGE_KEY);
    } else {
      localStorage.setItem(MAPLE_TALISMAN_SEAL_STORAGE_KEY, prev);
    }
  } catch {
    // ignore storage errors
  }
}

interface MapleObjectiveMeta {
  id: string;
  sceneId: MapleSceneId;
  hotspotId: string;
  shortLabel: string;
  accentHex: string;
  tier1Hint: string;
  tier2Hint: string;
}

function getNextMapleObjective(discoveredRules: readonly string[]): MapleObjectiveMeta | null {
  if (!discoveredRules.includes('wind_chime_rule')) {
    return {
      id: 'wind_chime_rule',
      sceneId: 'torii_steps',
      hotspotId: 'hs_wind_chime',
      shortLabel: '逆响赤铜风铃',
      accentHex: '#fbbf24',
      tier1Hint:
        '线索提示①：无风之夜鸟居铜铃竟逆向连响三声，留神鸟居正中垂落的赤铜风铃与朱砂铃签！（别碰左侧惨白鬼灯！）',
      tier2Hint:
        '精准定位②：在「一境 · 朱红鸟居石阶」正中上方点击「逆响赤铜风铃」，查验灯绳上的暗红柿漆痕迹！',
    };
  }
  if (!discoveredRules.includes('amber_tea_rule')) {
    return {
      id: 'amber_tea_rule',
      sceneId: 'maple_teahouse',
      hotspotId: 'hs_amber_tea',
      shortLabel: '无影白盏茶案',
      accentHex: '#fbbf24',
      tier1Hint:
        '线索提示①：无影来客曾潜入古茶屋讨茶，细看暖灯下茶案上的瓷盏影子……（切忌误碰右桌角惨白毒茶！）',
      tier2Hint:
        '精准定位②：前往「二境 · 枫影古茶屋」，点击左侧矮茶案上的「无影白盏茶案」（热琥珀焙茶处）试探阿狸！',
    };
  }
  if (!discoveredRules.includes('lantern_count_rule')) {
    return {
      id: 'lantern_count_rule',
      sceneId: 'maple_teahouse',
      hotspotId: 'hs_lantern_count',
      shortLabel: '百年灯籍签卷',
      accentHex: '#fbbf24',
      tier1Hint:
        '线索提示①：茶屋说书案旁封存着记载九十九盏红灯真正用途的泛黄古籍，翻阅它可揭晓百灯守则之秘！',
      tier2Hint:
        '精准定位②：在「二境 · 枫影古茶屋」中央说书案点击「百年灯籍签卷」，查清九十九盏锚灯与第一百盏灯的秘密！',
    };
  }
  if (!discoveredRules.includes('red_umbrella_rule')) {
    return {
      id: 'red_umbrella_rule',
      sceneId: 'umbrella_workshop',
      hotspotId: 'hs_red_umbrella',
      shortLabel: '空心朱红伪伞',
      accentHex: '#fb7185',
      tier1Hint:
        '线索提示①：伞坊警铃骤响、空气满是焦竹与柿漆异味——烛光下有一柄朱红油纸伞的伞骨暗藏空心机关！',
      tier2Hint:
        '精准定位②：前往「三境 · 油纸伞画坊」，点击中央画架上的「空心朱红伪伞」与黑猫伞匠墨爪当面质证！',
    };
  }
  if (!discoveredRules.includes('flute_guide_rule')) {
    return {
      id: 'flute_guide_rule',
      sceneId: 'bamboo_fox_shrine',
      hotspotId: 'hs_flute_guide',
      shortLabel: '狐镜青竹笛',
      accentHex: '#34d399',
      tier1Hint:
        '线索提示①：秋雾可欺人眼，唯「狐镜五音古调」可震碎假月光、当众照出无影真身并升起通往山顶的云阶！',
      tier2Hint:
        '精准定位②：前往「四境 · 竹林狐面祠」，点击中央青石供案上的「狐镜青竹笛 · 吹奏照影」完成七音吹奏！',
    };
  }
  if (!discoveredRules.includes('heart_lantern_rule')) {
    return {
      id: 'heart_lantern_rule',
      sceneId: 'moonlit_altar',
      hotspotId: 'hs_heart_lantern',
      shortLabel: '归途主灯 · 绘符',
      accentHex: '#f97316',
      tier1Hint:
        '线索提示①：血月倒悬山巅，唯有亲执朱砂毛笔沿主灯星点一笔连缀「狐火归途符」，方能重锁九十九盏镇魂锚灯！',
      tier2Hint:
        '精准定位②：前往「五境 · 山顶月见祭坛」，点击中央青铜古坛上的「归途主灯 · 朱砂绘符」完成终幕绘符！',
    };
  }
  return null;
}

export interface MapleNightParadeGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'altar_unlock' | 'finale';

interface LiveFolkActorState extends MapleRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveMapleState {
  sceneId: MapleSceneId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingMechanism: 'left_fox_switch' | 'talisman_seal' | null;
  pendingExitScene: MapleSceneId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveFolkActorState[];
  stageCue: MapleStageCue;
  paradeProgress: number;
  paradeAnimating: boolean;
  mainLanternLit: boolean;
  cinematicCam: CinematicCameraState;
  otherworld: OtherworldState;
  foxStatueTurned: number;
  moonStepsRise: number;
  lanternBloom: number;
  scrollUnfurled: number;
  wagasaInspected: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'rule' | 'unlock';
}

function buildActorsForScene(scene: MapleSceneDef): LiveFolkActorState[] {
  return scene.cast.map((c) => ({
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

function createSceneLiveState(
  scene: MapleSceneDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  mainLanternLit = false,
  altarUnlocked = false,
  foxStatueActive = false,
  scrollExamined = false,
  wagasaExamined = false,
  existingOtherworld?: OtherworldState
): LiveMapleState {
  return {
    sceneId: scene.id,
    playerX: spawnX ?? scene.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingMechanism: null,
    pendingExitScene: null,
    pendingExitFromSide: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForScene(scene),
    stageCue: scene.id === 'torii_steps' ? 'maple_flurry' : 'none',
    paradeProgress: mainLanternLit ? 0.5 : 0,
    paradeAnimating: false,
    mainLanternLit,
    cinematicCam: createCinematicCameraState(),
    otherworld: existingOtherworld ?? createOtherworldState('maple'),
    foxStatueTurned: foxStatueActive ? 1 : 0,
    moonStepsRise: altarUnlocked ? 1 : 0,
    lanternBloom: mainLanternLit ? 1 : 0,
    scrollUnfurled: scrollExamined ? 1 : 0,
    wagasaInspected: wagasaExamined ? 1 : 0,
  };
}

const HITBOX_PAD = 7;

function hitTestRect2D(
  pt: { x: number; y: number },
  rect: MapleSpriteRect,
  pad = HITBOX_PAD
): boolean {
  return (
    pt.x >= rect.x - pad &&
    pt.x <= rect.x + rect.w + pad &&
    pt.y >= rect.y - pad &&
    pt.y <= rect.y + rect.h + pad
  );
}

function getHotspotSpriteRect(
  hs: MapleHotspotDef,
  actors: readonly LiveFolkActorState[],
  sceneId?: MapleSceneId
): MapleSpriteRect {
  if (hs.kind === 'folk' && hs.id.startsWith('hs_talk_')) {
    const actorId = hs.id.slice('hs_talk_'.length);
    const actor = actors.find((a) => a.id === actorId && a.visible);
    if (actor) {
      const floorDeltaY = sceneId ? getMapleFloorY(sceneId) - MAPLE_FLOOR_Y : 0;
      return getMapleActorSpriteRect(actor.x, actor.y + floorDeltaY);
    }
  }
  const exact = MAPLE_PROP_RECTS[hs.id];
  if (exact) return exact;
  return {
    x: Math.round(hs.x - hs.w / 2),
    y: Math.round(hs.y - hs.h / 2),
    w: Math.round(hs.w),
    h: Math.round(hs.h),
  };
}

export function MapleNightParadeGame({
  character,
  onExit,
  onCleared,
}: MapleNightParadeGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<MapleParadeSave>(() => loadMapleParadeSave());
  const [sceneId, setSceneId] = useState<MapleSceneId>('torii_steps');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<MapleStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<MapleHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Session rule & folklore cast note tracking (synced with persistent save)
  const [sessionRules, setSessionRules] = useState<string[]>(
    () => loadMapleParadeSave().discoveredRules
  );
  const [sessionNotes, setSessionNotes] = useState<string[]>(
    () => loadMapleParadeSave().collectedNotes
  );
  const [altarUnlockPlayed, setAltarUnlockPlayed] = useState(false);
  const [foxStatueActive, setFoxStatueActive] = useState(false);
  // Real-time Normal <-> Bloody Maple Otherworld toggle state (revealed once triggered)
  const [otherworldUnlocked, setOtherworldUnlocked] = useState(false);
  const [inOtherworld, setInOtherworld] = useState(false);
  const otherworldUnlockedRef = useRef(false);
  otherworldUnlockedRef.current = otherworldUnlocked;
  // Default-hidden hint boxes so players explore the 1280×720 pixel art with their eyes!
  const [showHints, setShowHints] = useState(false);
  // Wayfinder directional guidance (ON by default) + progressive hint pulse timer
  const [showWayfinder, setShowWayfinder] = useState(true);
  const showWayfinderRef = useRef(true);
  showWayfinderRef.current = showWayfinder;
  const hintPulseUntilRef = useRef(0);
  const hintTierMapRef = useRef<Record<string, number>>({});
  // Bonus folklore puzzle (`maple_talisman_seal` — 鸟居四象镇魂印)
  const [talismanSealSolved, setTalismanSealSolved] = useState<boolean>(() =>
    loadTalismanSealSolved()
  );
  const talismanSealSolvedRef = useRef<boolean>(talismanSealSolved);
  talismanSealSolvedRef.current = talismanSealSolved;
  const talismanRewardClaimedRef = useRef<boolean>(loadTalismanSealSolved());
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);

  // Interactive tactile mini-game modal state (`maple_bamboo_flute` & `maple_lantern_seal`)
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(null);
  const minigameIntroSeenRef = useRef<Set<string>>(new Set());

  // 16+ Taboo Jumpscare Death Trap modal & persistent Death Codex counter (死局 X/2)
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [unlockedDeaths, setUnlockedDeaths] = useState<HorrorDeathId[]>(() => loadHorrorDeaths());
  const mapleDeathCount = useMemo(
    () => MAPLE_DEATH_IDS.filter((id) => unlockedDeaths.includes(id)).length,
    [unlockedDeaths]
  );

  // Inspected visual transition flags for Teahouse Scroll & Workshop Hero Wagasa
  const scrollInspectedRef = useRef(loadMapleParadeSave().discoveredRules.includes('lantern_count_rule'));
  const wagasaInspectedRef = useRef(loadMapleParadeSave().discoveredRules.includes('red_umbrella_rule'));

  // Notebook modal, story backlog, escape confirm modal, mobile menu & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backdropDownRef = useRef<'notebook' | 'exit' | 'mobile' | null>(null);
  const backlog = useStoryBacklog(240);
  const { pushEntry: pushBacklogEntry, clearEntries: clearBacklogEntries } = backlog;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'chapters' | 'rules' | 'folk'>('chapters');
  const [clueFilter, setClueFilter] = useState<'all' | 'verified' | 'pending'>('all');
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
    if (nextMuted) {
      horrorAudio.stopAll();
    }
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
    const status = worldBgmEngine.getStatus();
    setInstanceAmbientMuted(nextMuted);
    bgmPlayerRef.current?.setMuted(Boolean(nextMuted || status.externalMuted), 0.12);
    if (!nextMuted) {
      unlockInstanceAmbient();
      bgmPlayerRef.current?.unlock();
    }
  }, []);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveMapleState>(createSceneLiveState(MAPLE_SCENES.torii_steps));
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
  const activeBeatsRef = useRef<MapleStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const sessionRulesRef = useRef<string[]>(sessionRules);
  sessionRulesRef.current = sessionRules;
  const sessionNotesRef = useRef<string[]>(sessionNotes);
  sessionNotesRef.current = sessionNotes;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDeathId !== null;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentScene = MAPLE_SCENES[sceneId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '提灯旅人';

  // Completing all 5 lower-mountain rules (ending with `flute_guide_rule`) unlocks the Mountaintop Altar!
  const altarUnlocked = LOWER_RULE_IDS.every((id) => sessionRules.includes(id));
  const finaleUnlocked = sessionRules.includes('heart_lantern_rule');

  const altarUnlockedRef = useRef(altarUnlocked);
  altarUnlockedRef.current = altarUnlocked;
  const foxStatueActiveRef = useRef(foxStatueActive);
  foxStatueActiveRef.current = foxStatueActive;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;

  // Dynamic 5-Act Chapter Progress & Golden Narrative Objective Banner
  const currentChapterIndex = useMemo(() => {
    if (finaleUnlocked || cutsceneOrigin === 'finale') return 4; // Act 5
    if (altarUnlocked) return 3; // Act 4
    if (
      sessionRules.includes('amber_tea_rule') ||
      sessionRules.includes('red_umbrella_rule') ||
      sceneId === 'umbrella_workshop' ||
      sceneId === 'bamboo_fox_shrine'
    ) {
      return 2; // Act 3
    }
    if (sessionRules.includes('wind_chime_rule') || sceneId === 'maple_teahouse') {
      return 1; // Act 2
    }
    return 0; // Act 1
  }, [altarUnlocked, cutsceneOrigin, finaleUnlocked, sceneId, sessionRules]);

  const currentChapter = MAPLE_CHAPTERS[currentChapterIndex] ?? MAPLE_CHAPTERS[0];

  const nextObjective = useMemo(
    () => getNextMapleObjective(sessionRules),
    [sessionRules]
  );

  const recommendedDoorSide: WayfinderDoorSide | null = useMemo(() => {
    if (!showWayfinder || !nextObjective || nextObjective.sceneId === sceneId) return null;
    return computeLinearDoorDirection(MAPLE_SCENE_ORDER, sceneId, nextObjective.sceneId);
  }, [nextObjective, sceneId, showWayfinder]);

  const goldenObjectiveText = useMemo(() => {
    if (finaleUnlocked) {
      return '狐火归途符已成！九十九盏镇魂锚灯归位、失落本影归身，共赏「第 5/5 幕 · 影归破晓百灯明」终幕！';
    }
    if (altarUnlocked) {
      return sceneId === 'moonlit_altar'
        ? '终幕决胜：在逢魔血枫里世界点击「归途主灯 · 朱砂绘符」，一笔重锚九十九灯、召回失落本影！'
        : '逢魔血枫里世界已降临！速往「五境 · 山顶月见祭坛」支援九曜长老，亲笔重绘镇魂归途符！';
    }
    if (!sessionRules.includes('wind_chime_rule')) {
      return '百年赤月异象：先查验鸟居下无风逆响的「逆响赤铜风铃」，追查混入队伍的第 100 盏无影灯！';
    }
    if (!sessionRules.includes('amber_tea_rule')) {
      return sceneId === 'maple_teahouse'
        ? '心理交锋：查验「无影白盏茶案」与「百年灯籍签卷」，在茶屋识破无影灯魅踪迹！'
        : '无影灯已潜入山道！向右前往「二境 · 枫影古茶屋」，试探狸猫说书人阿狸与茶案异象！';
    }
    if (!sessionRules.includes('lantern_count_rule')) {
      return sceneId === 'maple_teahouse'
        ? '翻阅案旁：查验说书案上的「百年灯籍签卷」，揭晓九十九盏红灯背后的真实用途！'
        : '返回「二境 · 枫影古茶屋」查验「百年灯籍签卷」，查清九十九盏镇魂锚灯的秘密！';
    }
    if (!sessionRules.includes('red_umbrella_rule')) {
      return sceneId === 'umbrella_workshop'
        ? '急铃响起：查验画架上那柄透着寒气的反常朱红油纸伞，与黑猫伞匠墨爪当面质证！'
        : '伞坊警铃骤响！前往「三境 · 油纸伞画坊」查清焦竹柿漆异味与空心伪伞之谜！';
    }
    return sceneId === 'bamboo_fox_shrine'
      ? '破局关键：点击「狐镜青竹笛 · 吹奏照影」，吹奏七音古调震碎假月光、揪出无影真身！'
      : '循空心伪伞线索前往「四境 · 竹林狐面祠」，借白羽的青竹笛吹奏狐镜五音照影破局！';
  }, [altarUnlocked, finaleUnlocked, sceneId, sessionRules]);

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentScene.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentScene, nearbyHotspotId]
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
    (cue?: MapleSfxCue) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'door':
          horrorAudio.playWoodDoorCreak();
          break;
        case 'chime':
          horrorAudio.playMetalClank();
          break;
        case 'flute':
          horrorAudio.playGlassChime();
          break;
        case 'parade':
        case 'sparkle':
          soundEngine.playSecretUnlock();
          break;
        case 'paper':
          horrorAudio.playPaperRustle();
          break;
        case 'click':
        default:
          soundEngine.playClick();
          break;
      }
    },
    []
  );

  // ---- Audio Player Lifecycle (16+ Haunting Folklore Horror BGM: Ghost Processional) ----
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
      disposeMapleParadeRendererCaches();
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
      startInstanceAmbient('maple_parade', scaledAmbientVol);
      const horrorTrack = STUDIO_WORLD_TRACKS.train;
      player.play(
        {
          id: 'maple-night-parade-ghost-processional',
          primaryUrl: horrorTrack.localPath,
          fallbackUrl: STUDIO_WORLD_TRACKS.hotspring.localPath,
        },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const handleExitParade = useCallback(() => {
    if (
      phaseRef.current === 'playing' &&
      (finaleTimerRef.current !== null || liveRef.current.paradeAnimating)
    ) {
      return;
    }
    clearAllWalkInputs();
    setExitConfirmOpen(false);
    clearTimers();
    horrorAudio.stopAll();
    bgmPlayerRef.current?.stop(0.18);
    stopInstanceAmbient(0.25);
    if (!mutedRef.current) soundEngine.playDoorOpen();
    onExit();
  }, [clearAllWalkInputs, clearTimers, onExit]);

  const handleRequestExitConfirm = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.paradeAnimating) return;
    clearAllWalkInputs();
    headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
      el.removeAttribute('open');
    });
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (finaleTimerRef.current !== null || liveRef.current.paradeAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.paradeAnimating = false;
      headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
        el.removeAttribute('open');
      });
      setExitConfirmOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      setShowBacklog(false);
      setShowNotebook(false);
      setMobileMenuOpen(false);
      setSave(loadMapleParadeSave());
      setPhase('lobby');
    },
    [clearAllWalkInputs, clearTimers]
  );

  onSaveSlotChangedRef.current = () => {
    horrorAudio.stopAll();
    handleConfirmReturnToLobby(true);
    const freshSave = loadMapleParadeSave();
    setSave(freshSave);
    setSessionRules(freshSave.discoveredRules);
    sessionRulesRef.current = freshSave.discoveredRules;
    setSessionNotes(freshSave.collectedNotes);
    sessionNotesRef.current = freshSave.collectedNotes;
    scrollInspectedRef.current = freshSave.discoveredRules.includes('lantern_count_rule');
    wagasaInspectedRef.current = freshSave.discoveredRules.includes('red_umbrella_rule');
    const nextSeal = loadTalismanSealSolved();
    setTalismanSealSolved(nextSeal);
    talismanSealSolvedRef.current = nextSeal;
    talismanRewardClaimedRef.current = nextSeal;
    setUnlockedDeaths(loadHorrorDeaths());
    setAltarUnlockPlayed(false);
    setFoxStatueActive(false);
    setOtherworldUnlocked(false);
    otherworldUnlockedRef.current = false;
    setInOtherworld(false);
    resetOtherworldState(liveRef.current.otherworld);
    minigameIntroSeenRef.current.clear();
    hintPulseUntilRef.current = 0;
    hintTierMapRef.current = {};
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

  // ---- Apply Beat Choreography & Compute Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: MapleStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.sceneId === 'torii_steps' ? 'maple_flurry' : 'none');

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

      const curFloorY = getMapleFloorY(s.sceneId);
      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: curFloorY - 90 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - MAPLE_FLOOR_Y) - 86 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  const activateMapleOtherworld = useCallback(
    (epicenterX = 320, epicenterY = 180) => {
      const s = liveRef.current;
      const shifted = triggerOtherworldShift(s.otherworld, {
        toOtherworld: true,
        variant: 'maple',
        epicenterX,
        epicenterY,
        bannerTitle: '【里世界降临 · 逢魔血枫夜】',
        bannerSub: '神龛铜铃震碎现世，咒符悬空飘荡，血月映出百鬼真身！',
        silent: mutedRef.current,
      });
      if (shifted || s.otherworld.active) {
        setOtherworldUnlocked(true);
        otherworldUnlockedRef.current = true;
        setInOtherworld(true);
        pushBacklogEntry({
          speaker: '异象记录',
          text: '逢魔血枫里世界降临：神龛铜铃震碎现世，咒符悬空飘荡，血月映出百鬼真身。',
          chapter: MAPLE_SCENES[s.sceneId].name,
          tag: 'system',
        });
      }
    },
    [pushBacklogEntry]
  );

  const resolveMapleOtherworldDawn = useCallback(
    (epicenterX = 320, epicenterY = 162) => {
      const s = liveRef.current;
      if (!s.otherworld.active && s.otherworld.targetLevel === 0) return;
      triggerOtherworldShift(s.otherworld, {
        toOtherworld: false,
        variant: 'maple',
        epicenterX,
        epicenterY,
        bannerTitle: '【表世界回归 · 破晓赤枫晴】',
        bannerSub: '血月裂解消散，九十九盏镇魂锚灯归位，赤枫古镇迎来破晓晨光！',
        silent: mutedRef.current,
      });
      setInOtherworld(false);
    },
    []
  );

  const handleToggleOtherworldView = useCallback(() => {
    const s = liveRef.current;
    const nextToOtherworld = !s.otherworld.active;
    const shifted = triggerOtherworldShift(s.otherworld, {
      toOtherworld: nextToOtherworld,
      variant: 'maple',
      epicenterX: 320,
      epicenterY: 180,
      bannerTitle: nextToOtherworld
        ? '【里世界降临 · 逢魔血枫夜】'
        : '【表世界回归 · 现世灯影明】',
      bannerSub: nextToOtherworld
        ? '神龛铜铃震碎现世，咒符悬空飘荡，血月映出百鬼真身！'
        : '血雾与悬空咒符缓缓散去，赤枫山道重归静谧夜色。',
      silent: mutedRef.current,
    });
    if (shifted) {
      setInOtherworld(nextToOtherworld);
    }
  }, []);

  // ---- Scene Transition ----
  const enterScene = useCallback(
    (
      nextSceneId: MapleSceneId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (
        stageModeRef.current === 'cutscene' ||
        finaleTimerRef.current !== null ||
        liveRef.current.paradeAnimating
      ) {
        return;
      }
      const target = MAPLE_SCENES[nextSceneId];
      if (target.lockedUntilLowerRules && !altarUnlockedRef.current) {
        pushToast(
          '先在「四境 · 竹林狐面祠」吹奏狐镜青竹笛照破无影真相，即可贯通山顶云阶！',
          'info',
          3400
        );
        return;
      }
      if (
        nextSceneId === liveRef.current.sceneId &&
        stageModeRef.current === 'explore' &&
        !opts.fromSide
      ) {
        return;
      }

      cancelCinematicShot(liveRef.current.cinematicCam);

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 548;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 92;
        facing = 'right';
      }

      const lit = sessionRulesRef.current.includes('heart_lantern_rule');
      const scrollDone =
        scrollInspectedRef.current || sessionRulesRef.current.includes('lantern_count_rule');
      const wagasaDone =
        wagasaInspectedRef.current || sessionRulesRef.current.includes('red_umbrella_rule');
      const preservedOtherworld = liveRef.current.otherworld;
      liveRef.current = createSceneLiveState(
        target,
        spawnX,
        facing,
        lit,
        altarUnlockedRef.current,
        foxStatueActiveRef.current,
        scrollDone,
        wagasaDone,
        preservedOtherworld
      );
      setSceneId(nextSceneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      // Ensure resumed runs stepping onto the summit altar before finale still experience the Otherworld shift!
      if (
        nextSceneId === 'moonlit_altar' &&
        altarUnlockedRef.current &&
        !lit &&
        !otherworldUnlockedRef.current
      ) {
        activateMapleOtherworld(320, 162);
      }

      if (!opts.silent) {
        if (!mutedRef.current) {
          horrorAudio.playWoodDoorCreak();
        }
        pushToast(`步入 ${target.fullTitle}`,'info', 2400);
      }
    },
    [activateMapleOtherworld, applyBeatChoreography, pushToast]
  );

  // ---- Start Story Exploration Run ----
  const startParadeJourney = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      clearAllWalkInputs();
      setExitConfirmOpen(false);
      cancelCinematicShot(liveRef.current.cinematicCam);
      headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
        el.removeAttribute('open');
      });
      setMobileMenuOpen(false);
      resetOtherworldState(liveRef.current.otherworld);

      const loaded = loadMapleParadeSave();
      setSave(loaded);

      const initialRules = resetSession ? [] : [...loaded.discoveredRules];
      const initialNotes = resetSession ? [] : [...loaded.collectedNotes];
      setSessionRules(initialRules);
      sessionRulesRef.current = initialRules;
      setSessionNotes(initialNotes);
      sessionNotesRef.current = initialNotes;

      const altarAlreadyUnlocked = LOWER_RULE_IDS.every((id) => initialRules.includes(id));
      const heartLanternDone = initialRules.includes('heart_lantern_rule');
      setAltarUnlockPlayed(altarAlreadyUnlocked);
      altarUnlockedRef.current = altarAlreadyUnlocked;
      setOtherworldUnlocked(altarAlreadyUnlocked);
      otherworldUnlockedRef.current = altarAlreadyUnlocked;
      setInOtherworld(false);
      setFoxStatueActive(false);
      foxStatueActiveRef.current = false;
      scrollInspectedRef.current = initialRules.includes('lantern_count_rule');
      wagasaInspectedRef.current = initialRules.includes('red_umbrella_rule');
      setActiveDeathId(null);
      setUnlockedDeaths(loadHorrorDeaths());
      setActiveMinigame(null);
      minigameIntroSeenRef.current.clear();
      hintPulseUntilRef.current = 0;
      hintTierMapRef.current = {};

      // Never reset persisted talisman seal reward state on resetSession!
      const sealPersisted = loadTalismanSealSolved();
      setTalismanSealSolved(sealPersisted);
      talismanSealSolvedRef.current = sealPersisted;
      talismanRewardClaimedRef.current = sealPersisted;

      const spawnSceneId: MapleSceneId = resetSession
        ? 'torii_steps'
        : (getNextMapleObjective(initialRules)?.sceneId ?? 'moonlit_altar');
      const spawnScene = MAPLE_SCENES[spawnSceneId];

      liveRef.current = createSceneLiveState(
        spawnScene,
        spawnScene.defaultSpawnX,
        'right',
        heartLanternDone,
        altarAlreadyUnlocked,
        false,
        scrollInspectedRef.current,
        wagasaInspectedRef.current
      );
      resetOtherworldState(liveRef.current.otherworld);
      setSceneId(spawnSceneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setShowBacklog(false);
      if (resetSession) {
        clearBacklogEntries();
        setClueFilter('all');
      }
      setPhase('playing');

      if (resetSession || (initialRules.length === 0 && initialNotes.length === 0)) {
        setCutsceneOrigin('intro');
        setActiveBeats(MAPLE_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(MAPLE_INTRO_BEATS[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(MAPLE_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        if (spawnSceneId === 'moonlit_altar' && altarAlreadyUnlocked && !heartLanternDone) {
          activateMapleOtherworld(320, 162);
        }
        pushToast(
          `继续赤枫五幕奇案 · ${spawnScene.name}（已破获 ${initialRules.length}/6 条线索）`,
          'info',
          3200
        );
      }
    },
    [activateMapleOtherworld, applyBeatChoreography, clearAllWalkInputs, clearBacklogEntries, clearTimers, pushToast]
  );

  // ---- Launch Act 5 Grand Moonlit Finale (13-Beat Climax & Shadow Reclaim!) ----
  const startMoonlitParadeFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.paradeAnimating) return;
    headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
      el.removeAttribute('open');
    });
    setExitConfirmOpen(false);
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setActiveMinigame(null);
    setActiveDeathId(null);
    const s = liveRef.current;
    cancelCinematicShot(s.cinematicCam);
    if (s.sceneId !== 'moonlit_altar') {
      const preservedOtherworld = s.otherworld;
      liveRef.current = createSceneLiveState(
        MAPLE_SCENES.moonlit_altar,
        282,
        'right',
        true,
        true,
        foxStatueActiveRef.current,
        scrollInspectedRef.current,
        wagasaInspectedRef.current,
        preservedOtherworld
      );
      setSceneId('moonlit_altar');
    } else {
      s.mainLanternLit = true;
    }
    liveRef.current.paradeAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitScene = null;

    setActiveHotspot(null);
    setCutsceneOrigin('finale');
    setActiveBeats(MOONLIT_PARADE_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(getInitialTypedChars(MOONLIT_PARADE_FINALE_BEATS[0]?.text.length ?? 0));
    setStageMode('cutscene');
    applyBeatChoreography(MOONLIT_PARADE_FINALE_BEATS[0]);
    koiRef.current?.burst(0.5, 0.34, '#ef4444', { count: 28, speed: 140 });
    koiRef.current?.burst(0.5, 0.32, '#fde047', { count: 22, speed: 120 });
  }, [applyBeatChoreography]);

  const finalizeVictoryEnding = useCallback(() => {
    if (finaleTimerRef.current !== null) return;
    resolveMapleOtherworldDawn(320, 162);
    const prevSave = loadMapleParadeSave();
    const { save: updated, isFirstClear, persisted } = recordMapleParadeClear();
    if (!persisted) {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次通关进度与奖励暂未入账，请清理空间后重试。',
        'info',
        4800
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(MAPLE_LOBBY_META.firstClearReward, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(updated);
        setEarnedFirstClearCoins(credit.appliedDelta);
      } else {
        const rolledBack = saveMapleParadeSave({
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
    koiRef.current?.victoryShower(0.5, 0.44, 44);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
        el.removeAttribute('open');
      });
      setExitConfirmOpen(false);
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      liveRef.current.paradeAnimating = false;
      setPhase('ending');
    }, 950);
  }, [onCleared, pushToast, resolveMapleOtherworldDawn]);

  // ---- Interactive Mechanism: Left Stone Fox Bronze-Bell Switch in bamboo_fox_shrine ----
  const handleToggleFoxStatueMechanism = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.paradeAnimating || modalOpenRef.current) return;
    const s = liveRef.current;
    if (s.sceneId !== 'bamboo_fox_shrine' || stageModeRef.current !== 'explore') return;

    const foxRect = MAPLE_MECHANISM_RECTS.leftFoxSwitch;
    const foxCenterX = Math.round(foxRect.x + foxRect.w / 2);
    const foxCenterY = Math.round(foxRect.y + foxRect.h / 2);

    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingMechanism = null;
    s.pendingExitScene = null;
    s.playerFacing = foxCenterX >= s.playerX ? 'right' : 'left';
    s.playerHopTimer = 0.24;
    s.playerHopDuration = 0.24;

    // Guard already-activated bronze bell so re-clicking NEVER resets progress back to 0 or repeats close-up!
    if (foxStatueActiveRef.current || s.foxStatueTurned >= 0.92) {
      if (!mutedRef.current) {
        horrorAudio.playMetalClank();
      }
      pushToast(
        '左石狐铜铃机关已激活，双狐金瞳与逢魔符环正持续共鸣（可用顶栏按钮切换表里世界）',
        'info',
        2800
      );
      return;
    }

    setFoxStatueActive(true);
    foxStatueActiveRef.current = true;
    if (!mutedRef.current) {
      horrorAudio.playButtonPress();
      horrorAudio.playMetalClank();
    }
    koiRef.current?.burst(foxCenterX / MAPLE_W, foxCenterY / MAPLE_H, '#fbbf24', { count: 24, speed: 120 });
    koiRef.current?.burst(foxCenterX / MAPLE_W, Math.max(0.2, (foxCenterY - 24) / MAPLE_H), '#ef4444', { count: 20, speed: 110 });
    triggerCinematicShot(s.cinematicCam, {
      focusX: foxCenterX,
      focusY: foxCenterY,
      zoom: 1.62,
      durationSec: 2.5,
      shakeAmp: 2.3,
      caption: '「喀哒——左石狐铜铃震碎现世，血月倒悬，逢魔血枫里世界轰然降临！」',
      accentHex: '#ef4444',
      shotKey: 'maple_fox_bell_switch',
    });
    activateMapleOtherworld(foxCenterX, foxCenterY);
    pushToast('石狐铜铃震碎现世！逢魔血枫里世界降临，双狐金瞳映出咒符真形！','unlock', 3400);
  }, [activateMapleOtherworld, pushToast]);

  // ---- Bonus Folklore Puzzle (`maple_talisman_seal` — 鸟居四象镇魂印) & Progressive Hints ----
  const handleOpenTalismanSeal = useCallback(() => {
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingHotspotId = null;
    s.pendingMechanism = null;
    s.pendingExitScene = null;
    s.pendingExitFromSide = null;
    if (!mutedRef.current) {
      soundEngine.playClick();
    }
    cancelCinematicShot(s.cinematicCam);
    setActiveMinigame('maple_talisman_seal');
  }, []);

  const handleProgressiveHint = useCallback(() => {
    if (!mutedRef.current) {
      soundEngine.playClick();
    }
    const obj = getNextMapleObjective(sessionRulesRef.current);
    if (!obj) {
      if (!talismanSealSolvedRef.current) {
        pushToast(
          '主线已破局！还可前往「一境 · 朱红鸟居石阶」点亮额外机关「鸟居四象镇魂印」领取 +30 蜜罐币 福报！',
          'info',
          4200
        );
      } else {
        pushToast(
          '五幕奇案与鸟居四象镇魂印皆已圆满破局！点击右下角即可随时重温第 5 幕终章。',
          'unlock',
          3600
        );
      }
      return;
    }
    const prevTier = hintTierMapRef.current[obj.id] ?? 0;
    const nextTier = prevTier >= 1 ? 2 : 1;
    hintTierMapRef.current[obj.id] = nextTier;
    hintPulseUntilRef.current = performance.now() + 7500;
    pushToast(nextTier === 1 ? obj.tier1Hint : obj.tier2Hint, 'info', 5200);
  }, [pushToast]);

  // ---- Handle Tactile Mini-Game Completion (`maple_bamboo_flute`, `maple_lantern_seal`, `maple_talisman_seal`) ----
  const handleMinigameComplete = useCallback(
    (completedGameId: MysteryMinigameId) => {
      setActiveMinigame(null);

      if (completedGameId === 'maple_talisman_seal') {
        const firstSolve = !loadTalismanSealSolved() && !talismanRewardClaimedRef.current;
        let awardedCoins = 0;
        if (firstSolve) {
          const prevRaw = readTalismanSealRaw();
          if (!saveTalismanSealSolved()) {
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '存档写入失败，鸟居四象镇魂印奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            setStageMode('explore');
            return;
          }
          const credit = tryAddTownHoneyCoins(30, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            restoreTalismanSealRaw(prevRaw);
            if (!mutedRef.current) soundEngine.playHurt();
            pushToast(
              '钱包存档写入失败，鸟居四象镇魂印奖励暂未入账，请清理存储空间后重试！',
              'info',
              4600
            );
            setStageMode('explore');
            return;
          }
          awardedCoins = credit.appliedDelta;
        } else {
          saveTalismanSealSolved();
        }
        setTalismanSealSolved(true);
        talismanSealSolvedRef.current = true;
        talismanRewardClaimedRef.current = true;
        if (!mutedRef.current) {
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.83, 0.54, '#fde047', { count: 28, speed: 130 });
        koiRef.current?.burst(0.83, 0.54, '#ef4444', { count: 22, speed: 115 });
        pushToast(
          firstSolve
            ?`四象镇魂印归位！枫火·秋水·狐风·月土齐鸣镇守鸟居，赤狐神龛赐福 +${awardedCoins} 蜜罐币！`
            :'鸟居四象镇魂印再度齐鸣！八卦阵眼清辉流转，护佑赤枫山道平安！',
          'unlock',
          4200
        );
        pushBacklogEntry({
          speaker: '机关线索',
          text: '鸟居四象镇魂印归位：枫火、秋水、狐风、月土四印齐鸣镇守赤枫山道。',
          chapter: '一境 · 朱红鸟居石阶',
          tag: 'clue',
        });
        setStageMode('explore');
        return;
      }

      if (completedGameId === 'maple_bamboo_flute') {
        let nextRules = sessionRulesRef.current;
        const firstTimeFlute = !nextRules.includes('flute_guide_rule');
        if (firstTimeFlute) {
          nextRules = [...nextRules, 'flute_guide_rule'];
          setSessionRules(nextRules);
          sessionRulesRef.current = nextRules;
          setSave(recordMapleParadeRule('flute_guide_rule'));
          const fluteRule = MAPLE_RULES.find((r) => r.id === 'flute_guide_rule');
          if (fluteRule) {
            pushBacklogEntry({
              speaker: '案卷线索',
              text: `已破获线索「${fluteRule.title}」：${fluteRule.summary}`,
              chapter: fluteRule.sceneLabel,
              tag: 'clue',
            });
          }
        }
        // Guard already-raised golden moon-cloud steps so replaying NEVER resets progress to 0 or repeats close-up!
        const allLowerReady = LOWER_RULE_IDS.every((id) => nextRules.includes(id));
        const stepsAlreadyRaised =
          altarUnlockedRef.current || liveRef.current.moonStepsRise >= 0.92;
        const willPlayAltarCutscene = allLowerReady && !altarUnlockPlayed;
        altarUnlockedRef.current = allLowerReady;
        if (allLowerReady && !stepsAlreadyRaised) {
          liveRef.current.moonStepsRise = 0;
          if (willPlayAltarCutscene) {
            cancelCinematicShot(liveRef.current.cinematicCam);
          } else {
            triggerCinematicShot(liveRef.current.cinematicCam, {
              focusX: 526,
              focusY: 204,
              zoom: 1.68,
              durationSec: 2.9,
              shakeAmp: 2.6,
              caption: '「叮铃——竹海血月裂空，隐匿的黄金石阶逐级破雾升起！」',
              accentHex: '#fbbf24',
              shotKey: 'maple_moon_steps_rise',
            });
          }
        }
        if (!liveRef.current.otherworld.active) {
          activateMapleOtherworld(526, 204);
        }
        if (!mutedRef.current) {
          horrorAudio.playHeavyStoneSlide(2.0);
          horrorAudio.playClockToll();
        }
        koiRef.current?.burst(0.5, 0.44, '#fde047', { count: 26, speed: 125 });
        koiRef.current?.burst(0.84, 0.48, '#fb7185', { count: 22, speed: 115 });

        if (allLowerReady && !altarUnlockPlayed) {
          setAltarUnlockPlayed(true);
          setActiveHotspot(null);
          setCutsceneOrigin('altar_unlock');
          setActiveBeats(ALTAR_UNLOCK_BEATS);
          setBeatIndex(0);
          setTypedChars(getInitialTypedChars(ALTAR_UNLOCK_BEATS[0]?.text.length ?? 0));
          setStageMode('cutscene');
          applyBeatChoreography(ALTAR_UNLOCK_BEATS[0]);
        } else if (allLowerReady) {
          pushToast('狐镜五音清辉再现！竹林月镜映彻山道，可随时登顶月见祭坛','unlock', 3600);
          setStageMode('explore');
        } else {
          pushToast('山下仍有守则线索尚未查齐，请先返回山下集齐前四条守则再登顶！', 'info', 3600);
          setStageMode('explore');
        }
        return;
      }

      if (completedGameId === 'maple_lantern_seal') {
        let nextRules = sessionRulesRef.current;
        if (!nextRules.includes('heart_lantern_rule')) {
          nextRules = [...nextRules, 'heart_lantern_rule'];
          setSessionRules(nextRules);
          sessionRulesRef.current = nextRules;
          setSave(recordMapleParadeRule('heart_lantern_rule'));
          const lanternRule = MAPLE_RULES.find((r) => r.id === 'heart_lantern_rule');
          if (lanternRule) {
            pushBacklogEntry({
              speaker: '案卷线索',
              text: `已破获线索「${lanternRule.title}」：${lanternRule.summary}`,
              chapter: lanternRule.sceneLabel,
              tag: 'clue',
            });
          }
        }
        const bloomAlreadyDone =
          liveRef.current.mainLanternLit || liveRef.current.lanternBloom >= 0.92;
        liveRef.current.mainLanternLit = true;
        if (!bloomAlreadyDone) {
          liveRef.current.lanternBloom = 0;
        }
        cancelCinematicShot(liveRef.current.cinematicCam);
        pushToast('狐火归途符落成！九十九盏镇魂锚灯齐燃破界！','unlock', 3400);
        startMoonlitParadeFinale();
      }
    },
    [
      activateMapleOtherworld,
      altarUnlockPlayed,
      applyBeatChoreography,
      pushBacklogEntry,
      pushToast,
      startMoonlitParadeFinale,
    ]
  );

  // ---- Trigger 16+ Taboo Jumpscare Death Trap ----
  const triggerTabooDeath = useCallback(
    (deathId: HorrorDeathId) => {
      const s = liveRef.current;
      cancelCinematicShot(s.cinematicCam);
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingMechanism = null;
      s.pendingExitScene = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      clearAllWalkInputs();
      if (!mutedRef.current) {
        horrorAudio.playTabooWarning();
      }
      setActiveDeathId(deathId);
      setUnlockedDeaths((prev) => (prev.includes(deathId) ? prev : [...prev, deathId]));
      pushBacklogEntry({
        speaker: '禁忌记录',
        text:
          deathId === 'maple_100th_lantern'
            ? '触犯禁忌死局：误触鸟居左侧第 100 盏惨白鬼灯。'
            : '触犯禁忌死局：误饮茶屋右桌角无影白瓷毒茶。',
        chapter: MAPLE_SCENES[s.sceneId].name,
        tag: 'system',
      });
    },
    [clearAllWalkInputs, pushBacklogEntry]
  );

  const handleMinigameClose = useCallback(() => {
    const closingId = activeMinigame;
    setActiveMinigame(null);
    setStageMode('explore');
    if (closingId === 'maple_bamboo_flute') {
      pushToast('随时再次点击「狐镜青竹笛」，继续吹奏五音古调照影破局','info', 2800);
    } else if (closingId === 'maple_lantern_seal') {
      pushToast('随时再次点击「归途主灯」，以朱砂毛笔一笔绘成狐火归途符','info', 2800);
    } else if (closingId === 'maple_talisman_seal') {
      pushToast('随时点击「鸟居四象镇魂印」，转动四枚符石令四象归位镇魂（+30 蜜罐币）','info', 2800);
    }
  }, [activeMinigame, pushToast]);

  // ---- Trigger Hotspot (Folklore Clue Inspection, Cast Dialogue, or Mini-Game Lead-In) ----
  const startHotspotCutscene = useCallback(
    (hs: MapleHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.paradeAnimating || modalOpenRef.current) return;
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      const box = getHotspotSpriteRect(hs, s.actors, s.sceneId);
      const centerX = box.x + box.w / 2;
      const centerY = box.y + box.h / 2;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitScene = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      clearAllWalkInputs();
      s.playerFacing = centerX >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      // Strict material-accurate Foley SFX & animated inspected visual state transitions!
      if (!mutedRef.current) {
        if (hs.id === 'hs_wind_chime') {
          horrorAudio.playMetalClank();
        } else if (hs.id === 'hs_amber_tea') {
          horrorAudio.playGlassChime();
        } else if (hs.id === 'hs_lantern_count' || hs.id === 'hs_red_umbrella') {
          horrorAudio.playPaperRustle();
        } else if (hs.id === 'hs_flute_guide') {
          horrorAudio.playGlassChime();
        } else if (hs.id === 'hs_heart_lantern') {
          horrorAudio.playClockToll();
        }
      }
      if (hs.id === 'hs_lantern_count') {
        scrollInspectedRef.current = true;
      } else if (hs.id === 'hs_red_umbrella') {
        wagasaInspectedRef.current = true;
      }

      koiRef.current?.burst(
        centerX / MAPLE_W,
        Math.max(0.2, centerY / MAPLE_H),
        hs.kind === 'folk' ? '#fb923c' : '#ef4444',
        { count: 16, speed: 110 }
      );

      // Gate Bamboo Flute照影破局 on all 4 prior rules so players cannot skip Acts 1-3!
      if (
        hs.id === 'hs_flute_guide' &&
        !FLUTE_PREREQ_RULE_IDS.every((id) => sessionRulesRef.current.includes(id))
      ) {
        const missingNames = FLUTE_PREREQ_RULE_IDS.filter(
          (id) => !sessionRulesRef.current.includes(id)
        )
          .map((id) => MAPLE_RULES.find((r) => r.id === id))
          .filter((r): r is NonNullable<typeof r> => Boolean(r))
          .map((r) => `${r.sceneLabel.split(' · ')[0]}「${r.title.split('：')[0]}」`);
        const firstNext = getNextMapleObjective(sessionRulesRef.current);
        const reminderBeats: MapleStoryBeat[] = [
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: `且慢——狐镜五音需凭山下四重物证共鸣方可照出无影真身，你尚缺${missingNames.slice(0, 2).join('、')}${missingNames.length > 2 ? '等线索' : ''}！`,
            actions: [{ actorId: 'qingyu', facing: 'left', emote: 'sweat' }],
            sfxCue: 'flute',
          },
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: firstNext
              ? `请先前往「${MAPLE_SCENES[firstNext.sceneId].fullTitle}」查验「${firstNext.shortLabel}」，待前四条百灯守则齐备后再来吹奏青竹笛！`
              : '请先查齐山下鸟居、茶屋与油纸伞画坊的四条守则线索，再来此处吹奏狐镜青竹笛！',
            actions: [{ actorId: 'qingyu', facing: 'left', pose: 'wave', emote: 'idea' }],
          },
        ];
        setActiveHotspot(null);
        setCutsceneOrigin('hotspot');
        setActiveBeats(reminderBeats);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(reminderBeats[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(reminderBeats[0]);
        return;
      }

      // If this hotspot launches a mini-game AND the player has already seen its intro (or completed it),
      // jump straight into the tactile mini-game modal!
      if (
        hs.minigameId &&
        (minigameIntroSeenRef.current.has(hs.id) ||
          (hs.ruleId && sessionRulesRef.current.includes(hs.ruleId)))
      ) {
        if (!mutedRef.current) soundEngine.playClick();
        cancelCinematicShot(s.cinematicCam);
        setActiveMinigame(hs.minigameId);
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
    [applyBeatChoreography, clearAllWalkInputs]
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

    if (!mutedRef.current) soundEngine.playClick();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(getInitialTypedChars(activeBeats[nextIdx]?.text.length ?? 0));
      applyBeatChoreography(activeBeats[nextIdx]);
      // Finale dawn resolution: shatter Otherworld back into Normal World right as the blood moon clears!
      if (cutsceneOrigin === 'finale' && nextIdx === activeBeats.length - 3) {
        resolveMapleOtherworldDawn(320, 162);
      }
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

      // Interactive tactile mini-game handoff (`maple_bamboo_flute` or `maple_lantern_seal`)!
      if (finishedHs.minigameId) {
        minigameIntroSeenRef.current.add(finishedHs.id);
        setStageMode('explore');
        cancelCinematicShot(liveRef.current.cinematicCam);
        setActiveMinigame(finishedHs.minigameId);
        return;
      }

      let nextRules = sessionRulesRef.current;
      if (finishedHs.ruleId && !nextRules.includes(finishedHs.ruleId)) {
        nextRules = [...nextRules, finishedHs.ruleId];
        setSessionRules(nextRules);
        sessionRulesRef.current = nextRules;
        setSave(recordMapleParadeRule(finishedHs.ruleId));
        const ruleMeta = MAPLE_RULES.find((r) => r.id === finishedHs.ruleId);
        if (ruleMeta) {
          pushToast(`已破获线索：${ruleMeta.title}`,'rule', 3600);
          pushBacklogEntry({
            speaker: '案卷线索',
            text: `已破获线索「${ruleMeta.title}」：${ruleMeta.summary}`,
            chapter: ruleMeta.sceneLabel,
            tag: 'clue',
          });
        }
      }

      if (finishedHs.folkNoteId && !sessionNotesRef.current.includes(finishedHs.folkNoteId)) {
        const nextNotes = [...sessionNotesRef.current, finishedHs.folkNoteId];
        setSessionNotes(nextNotes);
        sessionNotesRef.current = nextNotes;
        setSave(recordMapleParadeNote(finishedHs.folkNoteId));
        const fMeta = MAPLE_FOLK_NOTES.find((f) => f.id === finishedHs.folkNoteId);
        if (fMeta) {
          pushToast(`已记录证言：${fMeta.name}（${fMeta.role}）`,'info', 2800);
          pushBacklogEntry({
            speaker: fMeta.name,
            text: `已记录证言（${fMeta.role}）：${fMeta.whisper}`,
            chapter: fMeta.sceneLabel,
            tag: 'clue',
          });
        }
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'altar_unlock') {
      pushToast('「五境 · 山顶月见祭坛」已解锁！沿着竹林右侧云阶或顶部场景栏登顶','unlock', 4400);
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
    resolveMapleOtherworldDawn,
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
      chapter: `${currentChapter.pillLabel} · ${currentScene.name}`,
      tag: 'dialogue',
    });
  }, [
    character.species,
    currentBeat,
    currentChapter.pillLabel,
    currentScene.name,
    phase,
    playerDisplayName,
    pushBacklogEntry,
    stageMode,
  ]);

  const closeHeaderDetails = useCallback(() => {
    headerRef.current?.querySelectorAll('details[open]').forEach((el) => {
      el.removeAttribute('open');
    });
  }, []);

  // Pause held walk keys during cutscenes or when opening Notebook, Story Backlog, Minigame, Mobile Menu, or Escape Confirm modal
  useEffect(() => {
    const modalOpen =
      showBacklog ||
      showNotebook ||
      mobileMenuOpen ||
      activeMinigame !== null ||
      activeDeathId !== null;
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
  }, [
    stageMode,
    exitConfirmOpen,
    showBacklog,
    showNotebook,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    clearAllWalkInputs,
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
            (liveRef.current.paradeAnimating || finaleTimerRef.current !== null))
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
          handleExitParade();
          return;
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;
      if (inInput) return;
      const inInteractiveControl = Boolean(
        target?.closest('button, a[href], summary, [role="button"]')
      );

      if (activeDeathId !== null || activeMinigame !== null || finaleTimerRef.current !== null) return;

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
        (e.key === 'h' || e.key === 'H' || e.key === 'l' || e.key === 'L' || e.key === 'Tab') &&
        (liveRef.current.paradeAnimating || finaleTimerRef.current !== null)
      ) {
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
        activeMinigame === null &&
        activeDeathId === null
      ) {
        e.preventDefault();
        closeHeaderDetails();
        handleProgressiveHint();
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
        activeMinigame === null &&
        activeDeathId === null
      ) {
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
        !showNotebook &&
        !mobileMenuOpen &&
        !showBacklog &&
        activeMinigame === null &&
        activeDeathId === null
      ) {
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

      if (finaleTimerRef.current !== null || liveRef.current.paradeAnimating) return;

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingMechanism = null;
        s.pendingExitScene = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingMechanism = null;
        s.pendingExitScene = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if (e.key === 'Enter' && inInteractiveControl) {
          return;
        }
        if (e.key === ' ' && inInteractiveControl && !hudControlFocused) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        const sc = MAPLE_SCENES[s.sceneId];
        if (s.nearbyHotspotId) {
          const hs = sc.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
        const nextHs = sc.hotspots.find((h) =>
          h.ruleId
            ? !sessionRulesRef.current.includes(h.ruleId)
            : h.folkNoteId
              ? !sessionNotesRef.current.includes(h.folkNoteId)
              : false
        );
        if (nextHs) {
          const box = getHotspotSpriteRect(nextHs, s.actors, s.sceneId);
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
    getFocusedHudControl,
    handleConfirmReturnToLobby,
    handleExitParade,
    handleProgressiveHint,
    handleRequestExitConfirm,
    hasFreshExternalDialog,
    mobileMenuOpen,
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
      const sc = MAPLE_SCENES[s.sceneId];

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
            if (s.pendingExitScene) {
              const nextS = s.pendingExitScene;
              const fromSide = s.pendingExitFromSide;
              s.pendingExitScene = null;
              s.pendingExitFromSide = null;
              enterScene(nextS, { fromSide });
            } else if (s.pendingMechanism === 'left_fox_switch') {
              s.pendingMechanism = null;
              handleToggleFoxStatueMechanism();
            } else if (s.pendingMechanism === 'talisman_seal') {
              s.pendingMechanism = null;
              handleOpenTalismanSeal();
            } else if (s.pendingHotspotId) {
              const targetHs = sc.hotspots.find((h) => h.id === s.pendingHotspotId);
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

      // 2. Smooth folklore actor kinematics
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
        for (const h of sc.hotspots) {
          const box = getHotspotSpriteRect(h, s.actors, s.sceneId);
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

      // 4. Grand Parade moonlight progression & Cinematic Camera / Physical Mechanisms
      if (s.paradeAnimating) {
        s.paradeProgress = Math.min(1, s.paradeProgress + dt * 0.24);
      }
      stepCinematicCamera(s.cinematicCam, dt);
      stepOtherworldState(s.otherworld, dt);
      s.foxStatueTurned = approachMechanismProgress(
        s.foxStatueTurned,
        foxStatueActiveRef.current,
        dt,
        0.85
      );
      s.moonStepsRise = approachMechanismProgress(
        s.moonStepsRise,
        altarUnlockedRef.current,
        dt,
        0.46
      );
      s.lanternBloom = approachMechanismProgress(
        s.lanternBloom,
        s.mainLanternLit,
        dt,
        0.48
      );
      s.scrollUnfurled = approachMechanismProgress(
        s.scrollUnfurled,
        scrollInspectedRef.current || sessionRulesRef.current.includes('lantern_count_rule'),
        dt,
        1.1
      );
      s.wagasaInspected = approachMechanismProgress(
        s.wagasaInspected,
        wagasaInspectedRef.current || sessionRulesRef.current.includes('red_umbrella_rule'),
        dt,
        1.1
      );

      // 5. Render crisp 1280x720 (640x360 @ 2x) Koi-Density autumn folklore canvas
      const drawStage = () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        try {
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: MapleRenderActor[] = s.actors.filter((a) => a.visible);
          const liveBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(liveBeat && liveBeat.speakerId === 'player');

          const activeObj = getNextMapleObjective(sessionRulesRef.current);
          const strongPulse = now < hintPulseUntilRef.current;
          const wayfinderActive = showWayfinderRef.current || strongPulse;
          const objDoorDir =
            activeObj && activeObj.sceneId !== s.sceneId
              ? computeLinearDoorDirection(MAPLE_SCENE_ORDER, s.sceneId, activeObj.sceneId)
              : null;

          const doors: MapleDoorIndicator[] = sc.exits.map((ex) => {
            const locked = Boolean(ex.requiresLowerRules && !altarUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: Boolean(
                (ex.targetScene === 'moonlit_altar' && altarUnlockedRef.current) ||
                  (wayfinderActive && objDoorDir === ex.side && !locked)
              ),
            };
          });

          const renderHotspots: MapleRenderHotspot[] =
            stageModeRef.current === 'explore'
              ? sc.hotspots.map((h) => {
                  const box = getHotspotSpriteRect(h, s.actors, s.sceneId);
                  return {
                    id: h.id,
                    kind: h.kind,
                    x: box.x,
                    y: box.y,
                    w: box.w,
                    h: box.h,
                    emoji: h.kind === 'folk' ? '✦' : '◆',
                    label: h.label,
                    completed: Boolean(
                      (h.ruleId && sessionRulesRef.current.includes(h.ruleId)) ||
                        (h.folkNoteId && sessionNotesRef.current.includes(h.folkNoteId))
                    ),
                  };
                })
              : [];

          if (stageModeRef.current === 'explore' && s.sceneId === 'torii_steps') {
            const lanternNeutralized = sessionRulesRef.current.includes('flute_guide_rule');
            renderHotspots.push({
              id: 'taboo_100th_lantern',
              kind: lanternNeutralized ? 'mech' : 'taboo',
              ...MAPLE_MECHANISM_RECTS.taboo100thLantern,
              emoji: lanternNeutralized ? '✦' : '◆',
              label: lanternNeutralized ? '第100盏伪灯 · 诡火已镇散' : '禁忌 · 第100盏惨白鬼灯',
              completed: lanternNeutralized,
            });
            renderHotspots.push({
              id: 'mech_talisman_seal',
              kind: 'mech',
              ...MAPLE_MECHANISM_RECTS.talismanSealStone,
              emoji: '✦',
              label: talismanSealSolvedRef.current ? '四象镇印已成' : '鸟居四象镇魂印',
              completed: talismanSealSolvedRef.current,
            });
          } else if (stageModeRef.current === 'explore' && s.sceneId === 'maple_teahouse') {
            renderHotspots.push({
              id: 'taboo_shadowless_cup',
              kind: 'taboo',
              ...MAPLE_MECHANISM_RECTS.tabooShadowlessCup,
              emoji: '◆',
              label: '禁忌 · 无影白瓷毒茶',
              completed: false,
            });
          } else if (stageModeRef.current === 'explore' && s.sceneId === 'bamboo_fox_shrine') {
            renderHotspots.push({
              id: 'mech_left_fox_switch',
              kind: 'mech',
              ...MAPLE_MECHANISM_RECTS.leftFoxSwitch,
              emoji: '✦',
              label: foxStatueActiveRef.current ? '左石狐铜铃 · 已启' : '转动左石狐铜铃机关',
              completed: foxStatueActiveRef.current,
            });
          }

          const renderState: MapleRenderState = {
            sceneId: s.sceneId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character: characterRef.current,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            hasRedUmbrella: sessionRulesRef.current.includes('red_umbrella_rule'),
            actors: visibleActors,
            // Exact 1:1 sprite boxes; drawn ONLY when player toggles 线索框 ON!
            hotspots: renderHotspots,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
            doors: stageModeRef.current === 'explore' ? doors : [],
            altarUnlocked: altarUnlockedRef.current,
            mainLanternLit: s.mainLanternLit,
            stageCue: s.stageCue,
            paradeProgress: s.paradeProgress,
            cinematicCam: s.cinematicCam,
            foxStatueTurned: s.foxStatueTurned,
            moonStepsRise: s.moonStepsRise,
            lanternBloom: s.lanternBloom,
            scrollUnfurled: s.scrollUnfurled,
            wagasaInspected: s.wagasaInspected,
            showHints: showHintsRef.current,
            cluesFound: sessionRulesRef.current.length,
            otherworldLevel: s.otherworld.level,
            talismanSealSolved: talismanSealSolvedRef.current,
          };

          renderMapleParadeScene(ctx, renderState);
          renderOtherworldOverlay(ctx, MAPLE_W, MAPLE_H, tSec, s.otherworld);

          if (stageModeRef.current === 'explore' && activeObj && wayfinderActive) {
            let doorTarget: WayfinderDoorTarget | null = null;
            let propTarget: WayfinderPropTarget | null = null;
            if (activeObj.sceneId !== s.sceneId && objDoorDir) {
              doorTarget = {
                side: objDoorDir,
                targetRoomName: MAPLE_SCENES[activeObj.sceneId].name,
              };
            } else if (activeObj.sceneId === s.sceneId) {
              const propBox = MAPLE_PROP_RECTS[activeObj.hotspotId];
              if (propBox) {
                propTarget = {
                  x: propBox.x + propBox.w / 2,
                  y: propBox.y,
                  label: activeObj.shortLabel,
                  accentHex: activeObj.accentHex,
                };
              }
            }
            renderCanvasWayfinder(ctx, MAPLE_W, MAPLE_H, tSec, {
              enabled: true,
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
    enterScene,
    handleOpenTalismanSeal,
    handleToggleFoxStatueMechanism,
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
    const sx = ((e.clientX - rect.left) / rect.width) * MAPLE_W;
    const sy = ((e.clientY - rect.top) / rect.height) * MAPLE_H;
    return screenToCinematicWorld(liveRef.current.cinematicCam, sx, sy, MAPLE_W, MAPLE_H);
  };

  // ---- Priority-Aware 2D Canvas Hit Resolver (Unsolved Mechanisms & Mini-Games Always Win Overlaps!) ----
  const resolveCanvasTarget = (
    pt: { x: number; y: number },
    s: LiveMapleState,
    sc: MapleSceneDef
  ):
    | { kind: 'taboo'; hoverId: string; deathId: HorrorDeathId; priority: number; dist: number }
    | { kind: 'moon_portal'; hoverId: string; priority: number; dist: number }
    | { kind: 'left_fox_switch'; hoverId: string; priority: number; dist: number }
    | { kind: 'talisman_seal'; hoverId: string; priority: number; dist: number }
    | { kind: 'exit'; hoverId: string; exit: MapleSceneDef['exits'][number]; priority: number; dist: number }
    | { kind: 'hotspot'; hoverId: string; hotspot: MapleHotspotDef; box: MapleSpriteRect; priority: number; dist: number }
    | null => {
    type Candidate =
      | { kind: 'taboo'; hoverId: string; deathId: HorrorDeathId; priority: number; dist: number }
      | { kind: 'moon_portal'; hoverId: string; priority: number; dist: number }
      | { kind: 'left_fox_switch'; hoverId: string; priority: number; dist: number }
      | { kind: 'talisman_seal'; hoverId: string; priority: number; dist: number }
      | { kind: 'exit'; hoverId: string; exit: MapleSceneDef['exits'][number]; priority: number; dist: number }
      | { kind: 'hotspot'; hoverId: string; hotspot: MapleHotspotDef; box: MapleSpriteRect; priority: number; dist: number };

    const candidates: Candidate[] = [];
    const distToRectCenter = (r: MapleSpriteRect) =>
      Math.hypot(pt.x - (r.x + r.w / 2), pt.y - (r.y + r.h / 2));

    // 1. Folklore hotspots & active mini-game triggers
    for (const h of sc.hotspots) {
      const box = getHotspotSpriteRect(h, s.actors, s.sceneId);
      const isCompleted = Boolean(
        (h.ruleId && sessionRulesRef.current.includes(h.ruleId)) ||
          (h.folkNoteId && sessionNotesRef.current.includes(h.folkNoteId))
      );
      const pad =
        h.id === 'hs_amber_tea' ? 2 : h.minigameId ? HITBOX_PAD + 3 : HITBOX_PAD;
      if (hitTestRect2D(pt, box, pad)) {
        let priority = 1;
        if (h.minigameId && !isCompleted) {
          priority = 4; // Active unsolved mini-game trigger always gets top priority
        } else if (h.minigameId) {
          priority = 3; // Replayable mini-game trigger stays easy to click
        } else if (h.kind === 'rule' && !isCompleted) {
          priority = 3; // Unsolved clue prop beats examined props/NPCs/exits
        } else if (!isCompleted) {
          priority = 2; // Unmet NPC
        } else {
          priority = 1; // Already examined prop or spoken NPC
        }
        candidates.push({
          kind: 'hotspot',
          hoverId: h.id,
          hotspot: h,
          box,
          priority,
          dist: distToRectCenter(box),
        });
      }
    }

    // 2. Left Stone Fox Bronze-Bell one-shot mechanism in bamboo_fox_shrine
    if (
      s.sceneId === 'bamboo_fox_shrine' &&
      hitTestRect2D(pt, MAPLE_MECHANISM_RECTS.leftFoxSwitch, HITBOX_PAD)
    ) {
      const alreadyDone = foxStatueActiveRef.current || s.foxStatueTurned >= 0.92;
      candidates.push({
        kind: 'left_fox_switch',
        hoverId: 'mech_left_fox_switch',
        priority: alreadyDone ? 1 : 4, // Unsolved mechanism gets top priority; once locked open, yields to flute minigame!
        dist: distToRectCenter(MAPLE_MECHANISM_RECTS.leftFoxSwitch),
      });
    }

    // 2b. Bonus Four-Element Talisman Seal pedestal in torii_steps (`maple_talisman_seal`)
    if (
      s.sceneId === 'torii_steps' &&
      hitTestRect2D(pt, MAPLE_MECHANISM_RECTS.talismanSealStone, HITBOX_PAD)
    ) {
      candidates.push({
        kind: 'talisman_seal',
        hoverId: 'mech_talisman_seal',
        priority: talismanSealSolvedRef.current ? 1 : 3,
        dist: distToRectCenter(MAPLE_MECHANISM_RECTS.talismanSealStone),
      });
    }

    // 3. Unlocked Moonlit Altar cloud portal in bamboo_fox_shrine
    if (
      s.sceneId === 'bamboo_fox_shrine' &&
      altarUnlockedRef.current &&
      hitTestRect2D(pt, MAPLE_MECHANISM_RECTS.moonStepsPortal, HITBOX_PAD)
    ) {
      candidates.push({
        kind: 'moon_portal',
        hoverId: 'portal_moon_steps',
        priority: 2,
        dist: distToRectCenter(MAPLE_MECHANISM_RECTS.moonStepsPortal),
      });
    }

    // 4. 16+ Taboo Jumpscare Death Traps (lower priority than unsolved main clues so adjacent tea table never mis-kills!)
    if (
      s.sceneId === 'torii_steps' &&
      hitTestRect2D(pt, MAPLE_MECHANISM_RECTS.taboo100thLantern, 4)
    ) {
      candidates.push({
        kind: 'taboo',
        hoverId: 'taboo_100th_lantern',
        deathId: 'maple_100th_lantern',
        priority: 2,
        dist: distToRectCenter(MAPLE_MECHANISM_RECTS.taboo100thLantern),
      });
    }
    if (
      s.sceneId === 'maple_teahouse' &&
      hitTestRect2D(pt, MAPLE_MECHANISM_RECTS.tabooShadowlessCup, 1)
    ) {
      candidates.push({
        kind: 'taboo',
        hoverId: 'taboo_shadowless_cup',
        deathId: 'maple_shadowless_cup',
        priority: 2,
        dist: distToRectCenter(MAPLE_MECHANISM_RECTS.tabooShadowlessCup),
      });
    }

    // 5. Left & Right doorway archway portals
    for (const ex of sc.exits) {
      const doorRect =
        ex.side === 'left' ? MAPLE_MECHANISM_RECTS.leftDoor : MAPLE_MECHANISM_RECTS.rightDoor;
      if (hitTestRect2D(pt, doorRect, HITBOX_PAD)) {
        candidates.push({
          kind: 'exit',
          hoverId: `exit_${ex.side}`,
          exit: ex,
          priority: 2,
          dist: distToRectCenter(doorRect),
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.priority - a.priority || a.dist - b.dist);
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
    const sc = MAPLE_SCENES[s.sceneId];
    const best = resolveCanvasTarget(pt, s, sc);
    s.hoveredHotspotId =
      best && best.kind !== 'exit' && best.kind !== 'moon_portal' ? best.hoverId : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;
    closeHeaderDetails();
    blurFocusedHudControl();

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    if (liveRef.current.paradeAnimating) return;

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const sc = MAPLE_SCENES[s.sceneId];

    const best = resolveCanvasTarget(pt, s, sc);
    if (best) {
      if (best.kind === 'taboo') {
        if (
          best.deathId === 'maple_100th_lantern' &&
          sessionRulesRef.current.includes('flute_guide_rule')
        ) {
          if (!mutedRef.current) {
            horrorAudio.playGlassChime();
          }
          pushToast('青竹笛五音已照破惨白伪灯真影，其诡火已被狐镜镇散！', 'info', 3400);
          return;
        }
        triggerTabooDeath(best.deathId);
        return;
      }

      if (best.kind === 'moon_portal') {
        s.pendingMechanism = null;
        s.pendingHotspotId = null;
        if (Math.abs(s.playerX - 540) <= 78) {
          enterScene('moonlit_altar', { fromSide: 'right' });
        } else {
          s.walkTargetX = 540;
          s.pendingExitScene = 'moonlit_altar';
          s.pendingExitFromSide = 'right';
        }
        return;
      }

      if (best.kind === 'left_fox_switch') {
        s.pendingHotspotId = null;
        s.pendingExitScene = null;
        const foxCenterX =
          MAPLE_MECHANISM_RECTS.leftFoxSwitch.x + MAPLE_MECHANISM_RECTS.leftFoxSwitch.w / 2;
        if (Math.abs(s.playerX - foxCenterX) <= 84) {
          s.pendingMechanism = null;
          handleToggleFoxStatueMechanism();
        } else {
          s.walkTargetX = Math.round(foxCenterX);
          s.pendingMechanism = 'left_fox_switch';
        }
        return;
      }

      if (best.kind === 'talisman_seal') {
        s.pendingHotspotId = null;
        s.pendingExitScene = null;
        const sealCenterX =
          MAPLE_MECHANISM_RECTS.talismanSealStone.x + MAPLE_MECHANISM_RECTS.talismanSealStone.w / 2;
        if (Math.abs(s.playerX - sealCenterX) <= 86) {
          s.pendingMechanism = null;
          handleOpenTalismanSeal();
        } else {
          s.walkTargetX = Math.round(sealCenterX);
          s.pendingMechanism = 'talisman_seal';
        }
        return;
      }

      if (best.kind === 'exit') {
        const ex = best.exit;
        if (ex.requiresLowerRules && !altarUnlockedRef.current) {
          pushToast(
            '先在「四境 · 竹林狐面祠」吹奏狐镜青竹笛照破无影真相，即可贯通山顶云阶！',
            'info',
            3200
          );
          return;
        }
        s.pendingHotspotId = null;
        s.pendingMechanism = null;
        const doorX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - doorX) <= 76) {
          enterScene(ex.targetScene, { fromSide: ex.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingExitScene = ex.targetScene;
          s.pendingExitFromSide = ex.side;
        }
        return;
      }

      if (best.kind === 'hotspot') {
        const targetX = Math.max(66, Math.min(574, Math.round(best.box.x + best.box.w / 2)));
        s.pendingMechanism = null;
        s.pendingExitScene = null;
        if (Math.abs(s.playerX - targetX) <= 78) {
          startHotspotCutscene(best.hotspot);
        } else {
          s.walkTargetX = targetX;
          s.pendingHotspotId = best.hotspot.id;
        }
        return;
      }
    }

    // Empty floor/wall click: ONLY walk cleanly to clicked x-coordinate (never accidentally trigger clues/switches)
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingMechanism = null;
    s.pendingExitScene = null;
  };

  // ---- Shared 五幕剧情卷宗 & 民俗线索 (5-Act Case & Folklore Dossier Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const activeRules = phase === 'lobby' ? save.discoveredRules : sessionRules;
    const activeNotes = phase === 'lobby' ? save.collectedNotes : sessionNotes;
    const notebookFinaleUnlocked = activeRules.includes('heart_lantern_rule');
    const notebookAltarUnlocked = activeRules.includes('flute_guide_rule');
    const notebookChapterIndex =
      phase === 'lobby'
        ? notebookFinaleUnlocked
          ? 4
          : notebookAltarUnlocked
            ? 3
            : activeRules.includes('amber_tea_rule') || activeRules.includes('red_umbrella_rule')
              ? 2
              : activeRules.includes('wind_chime_rule')
                ? 1
                : 0
        : currentChapterIndex;
    const notebookChapter = MAPLE_CHAPTERS[notebookChapterIndex] ?? MAPLE_CHAPTERS[0];
    const totalClues = MAPLE_RULES.length;
    const verifiedClueCount = MAPLE_RULES.filter((r) => activeRules.includes(r.id)).length;
    const pendingClueCount = Math.max(0, totalClues - verifiedClueCount);
    const cluePct = totalClues > 0 ? Math.round((verifiedClueCount / totalClues) * 100) : 0;
    const allCluesCollected = totalClues > 0 && verifiedClueCount >= totalClues;
    const filteredRules = MAPLE_RULES.filter((rule) => {
      const found = activeRules.includes(rule.id);
      if (clueFilter === 'verified') return found;
      if (clueFilter === 'pending') return !found;
      return true;
    });

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="赤枫五幕剧情卷宗"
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
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
              <span className="truncate text-sm font-black tracking-wide">
                赤枫五幕剧情卷宗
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

          <div className="flex flex-wrap gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('chapters')}
              data-active={notebookTab === 'chapters'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'chapters' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="book" size={13} />
              <span>五幕进度（第 {notebookChapter.act}/5 幕）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('rules')}
              data-active={notebookTab === 'rules'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'rules' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="autumn" size={13} />
              <span>民俗守则与物证（{verifiedClueCount}/{totalClues}）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('folk')}
              data-active={notebookTab === 'folk'}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${notebookTab === 'folk' ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name="paw" size={13} />
              <span>引路人证言（{activeNotes.length}/{MAPLE_FOLK_NOTES.length}）</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs sm:p-3">
            {notebookTab === 'chapters'
              ? MAPLE_CHAPTERS.map((chap, idx) => {
                  const unlocked = idx <= notebookChapterIndex;
                  const completed =
                    idx < notebookChapterIndex || (idx === 4 && notebookFinaleUnlocked);
                  const active = idx === notebookChapterIndex && !completed;
                  return (
                    <div
                      key={chap.act}
                      className={`px-card p-2.5 ${active || completed ? '' : 'opacity-60'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                          <PixelUiIcon
                            name={completed ? 'check' : active ? 'play' : 'lock'}
                            size={12}
                          />
                          <span>{unlocked ? chap.pillLabel : `第 ${chap.act} 幕 · ？？？`}</span>
                        </span>
                        <span
                          className={`px-plate !py-0.5 !text-[10px] ${
                            completed ? '!text-emerald-300' : ''
                          }`}
                        >
                          {completed ? '已破局' : active ? '进行中' : '待展开'}
                        </span>
                      </div>
                      {unlocked ? (
                        <p className="mt-1 leading-relaxed text-[var(--px-fg)]">{chap.summary}</p>
                      ) : (
                        <p className="mt-1 text-[var(--px-muted)]">推进当前章节调查，即可揭晓后续幕次真相。</p>
                      )}
                    </div>
                  );
                })
              : notebookTab === 'rules'
                ? (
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
                    {filteredRules.length === 0 ? (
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
                            : '尚未查明任何守则物证，前往各境勘查发光线索即可录入。'}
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
                      filteredRules.map((rule) => {
                        const found = activeRules.includes(rule.id);
                        return (
                          <div
                            key={rule.id}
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
                                  线索 {String(rule.index).padStart(2, '0')}
                                </span>
                                <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                                  <PixelUiIcon name={found ? 'notes' : 'lock'} size={12} />
                                  <span>
                                    {found ? rule.title : `守则${rule.numeral} · 待查证`}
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
                                  {rule.sceneLabel}
                                </span>
                              </div>
                            </div>
                            {found ? (
                              <>
                                <p className="mt-1.5 leading-relaxed text-[var(--px-fg)]">{rule.summary}</p>
                                <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/55 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                                  <PixelUiIcon name="autumn" size={12} className="mt-0.5 shrink-0" />
                                  <span>民俗注记：{rule.folkloreNote}</span>
                                </p>
                              </>
                            ) : (
                              <p className="mt-1.5 text-[var(--px-muted)]">
                                前往「{rule.sceneLabel}」查验发光物证或完成古器交互即可载入卷宗。
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </>
                )
                : MAPLE_FOLK_NOTES.map((f) => {
                    const met = activeNotes.includes(f.id);
                    return (
                      <div
                        key={f.id}
                        className={`px-card p-2.5 !border-2 ${
                          met
                            ? '!border-emerald-400/60 shadow-[inset_3px_0_0_0_rgba(52,211,153,0.75)]'
                            : '!border-[var(--px-card-border)]/85 opacity-85'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 font-black text-[var(--px-badge-fg)]">
                            <PixelUiIcon name="paw" size={12} />
                            <span>
                              {f.name} · {f.role}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            <span
                              className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${
                                met
                                  ? 'border-emerald-400/75 bg-emerald-950/80 text-emerald-300'
                                  : 'border-amber-400/75 bg-amber-950/75 text-amber-200'
                              }`}
                            >
                              {met ? '✓ 已核实' : '待勘查'}
                            </span>
                            <span className="px-plate !py-0.5 !text-[10px]">
                              {f.speciesLabel}
                            </span>
                            <span className="px-plate !py-0.5 !text-[10px]">
                              {f.sceneLabel}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-[var(--px-fg)]">{f.bio}</p>
                        {met ? (
                          <p className="mt-1.5 flex items-start gap-1 rounded border border-[var(--px-accent)]/50 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                            <PixelUiIcon name="emote" size={12} className="mt-0.5 shrink-0" />
                            <span>关键证言：{f.whisper}</span>
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                            在「{f.sceneLabel}」与其交谈对质即可记录证言。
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
  // RENDER: LOBBY PHASE (Spoiler-Free Maple Night Parade Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredRules.length;
    const savedNoteCount = save.collectedNotes.length;
    const hasMidRun = !save.cleared && (savedClueCount > 0 || savedNoteCount > 0);
    return (
      <div
        ref={rootRef}
        data-px-theme="parade"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#130815] via-[#210d1b] to-[#0f0711] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          {/* Header with Prominent Top-Left 返回 Button */}
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitParade}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="autumn" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                  《{MAPLE_LOBBY_META.title}》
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

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-2.5 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814]">
              <img
                src="./scenes/hd/mystery_maple_parade.webp"
                alt="《赤枫百灯夜行 · 狐面祭》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-36 w-full object-cover sm:h-40 [@media(min-height:461px)_and_(max-height:640px)]:h-32 [@media(max-height:460px)]:h-24"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2 left-3">
                <span className="text-xs font-bold tracking-wide text-rose-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {MAPLE_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise Premise */}
            <div className="px-card p-2.5 text-[13px] leading-relaxed sm:p-3">
              <p>{MAPLE_LOBBY_META.premise}</p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startParadeJourney(save.cleared || !hasMidRun)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Flame className="h-4 w-4" />
                <span>
                  {hasMidRun
                    ? `继续调查 (${savedClueCount}/${MAPLE_RULES.length})`
                    : save.cleared
                      ? '重温赤枫五幕'
                      : '提灯入镇 · 开始调查'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotebookTab('chapters');
                  setShowNotebook(true);
                }}
                className="px-btn !min-h-[40px] !py-2 !text-xs"
              >
                <BookOpen className="h-4 w-4" />
                <span>剧情卷宗 ({save.discoveredRules.length}/6)</span>
              </button>
            </div>

            {/* Progressive Disclosure: Cast & 5 Scenes Drawer (Default Collapsed) */}
            <details className="px-card mt-2.5 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[var(--px-accent)]" />
                  <span>同行角色与 5 处民俗场景情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MAPLE_FOLK_NOTES.map((member) => (
                    <div
                      key={member.id}
                      className="rounded border border-[var(--px-card-border)] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[var(--px-badge-fg)]">{member.name}</span>
                        <span className="text-xs text-[var(--px-accent)]">
                          {member.role} · {member.speciesLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-snug text-[var(--px-muted)]">{member.bio}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {MAPLE_SCENE_ORDER.map((sid) => {
                    const sc = MAPLE_SCENES[sid];
                    return (
                      <div
                        key={sid}
                        className="rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center"
                      >
                        <div className="text-xs font-bold text-[var(--px-accent)]">{sc.stageTag}</div>
                        <div className="truncate text-xs text-[var(--px-fg)]">{sc.name}</div>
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
  // RENDER: MOONLIT HUNDRED-LANTERN PARADE ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="parade"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#1e0b1a] via-[#2c121e] to-[#110814] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitParade}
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
                  {MAPLE_ENDING_META.title}
                </h2>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px]">
                  <PixelUiIcon name="crown" size={11} />
                  <span>{MAPLE_ENDING_META.badge}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            <p className="mb-2 text-xs font-bold text-[var(--px-muted)]">
              {MAPLE_ENDING_META.subtitle}
            </p>
            <div className="px-card space-y-1.5 p-2.5 text-xs leading-relaxed sm:p-3 sm:text-sm">
              {MAPLE_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">红灯笼守则</div>
                <div className="text-sm font-black text-[var(--px-badge-fg)]">
                  {sessionRules.length} / {MAPLE_RULES.length}
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">秋夜同行者</div>
                <div className="text-sm font-black text-[var(--px-accent)]">
                  {sessionNotes.length} / {MAPLE_FOLK_NOTES.length}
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
                      <span>{MAPLE_LOBBY_META.firstClearReward}</span>
                    </>
                  )}
                  <PixelUiIcon name="honey" size={13} />
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startParadeJourney(true)}
                className="px-btn !min-h-[36px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重温赤枫百灯夜行
              </button>
              <button
                type="button"
                onClick={handleExitParade}
                className="px-btn px-btn-accent !min-h-[36px] !py-2 !text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回赤枫古镇
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (Pure Story-Driven Exploration & Floating Bubbles)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(24, Math.min(76, (bubbleAnchor.x / MAPLE_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.min(64, Math.max(22, ((MAPLE_H - bubbleAnchor.y) / MAPLE_H) * 100 + 4))
    : 42;

  const leftExit = currentScene.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentScene.exits.find((e) => e.side === 'right') ?? null;

  const currentSceneRules = MAPLE_RULES.filter((r) => r.sceneId === sceneId);
  const currentSceneFoundCount = currentSceneRules.filter((r) => sessionRules.includes(r.id)).length;
  const currentSceneCleared =
    currentSceneRules.length > 0 && currentSceneFoundCount >= currentSceneRules.length;

  return (
    <div
      ref={rootRef}
      data-px-theme="parade"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#0e0712] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (返回 + Scene Strip + Rule Notebook) */}
      <header
        ref={headerRef}
        className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 max-md:hidden [@media(max-height:540px)]:hidden"
      >
        {/* Left: 返回 + Current Scene Badge + Current-Scene Clue Progress */}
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

          <span className="px-plate inline-flex min-w-0 shrink items-center gap-1">
            <PixelUiIcon name="autumn" size={13} />
            <span className="truncate">{currentScene.fullTitle}</span>
          </span>

          <span
            title={
              currentSceneCleared
                ? `${currentScene.name}核心线索已全部查清（${currentSceneFoundCount}/${currentSceneRules.length}）`
                : `${currentScene.name}当前已查明线索 ${currentSceneFoundCount}/${currentSceneRules.length}`
            }
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${
              currentSceneCleared
                ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                : ''
            }`}
          >
            {currentSceneCleared
              ? '✓ 本境已查清'
              : `线索 ${currentSceneFoundCount}/${currentSceneRules.length}`}
          </span>
        </div>

        {/* Center: Quick 5-Scene Interconnected Autumn Trail Strip (Desktop 1280+) */}
        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          {MAPLE_SCENE_ORDER.map((sid) => {
            const sc = MAPLE_SCENES[sid];
            const locked = Boolean(sc.lockedUntilLowerRules && !altarUnlocked);
            const active = sid === sceneId;
            const isNextObjective = Boolean(nextObjective && nextObjective.sceneId === sid && !locked);
            const sceneRules = MAPLE_RULES.filter((r) => r.sceneId === sid);
            const allSceneRulesFound =
              sceneRules.length > 0 && sceneRules.every((r) => sessionRules.includes(r.id));
            return (
              <button
                key={sid}
                type="button"
                disabled={locked || stageMode === 'cutscene'}
                onClick={() => enterScene(sid)}
                data-active={active}
                className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                  active
                    ? 'px-btn-accent'
                    : locked
                      ? 'opacity-50'
                      : ''
                } disabled:cursor-not-allowed disabled:opacity-55`}
                title={
                  stageMode === 'cutscene'
                    ? '剧场演出中，请先看完当前剧情'
                    : locked
                      ? '在竹林狐面祠吹奏狐镜青竹笛解锁山顶月见祭坛'
                      : isNextObjective
                        ? `下一步主线目标：前往 ${sc.fullTitle}`
                        : `前往 ${sc.fullTitle}`
                }
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : allSceneRulesFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isNextObjective ? 'bg-amber-300' : 'bg-red-400'
                    }`}
                  />
                )}
                <span className="inline-flex items-center gap-0.5">
                  <span>{sc.name}</span>
                  {isNextObjective && <PixelUiIcon name="star" size={11} />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Otherworld + 提示 + 手账 + 回放 + 工具菜单 */}
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          {otherworldUnlocked && (
            <button
              type="button"
              onClick={() => {
                closeHeaderDetails();
                handleToggleOtherworldView();
              }}
              title={inOtherworld ? '切回表世界' : '切入逢魔血枫里世界'}
              className={`px-btn shrink-0 ${inOtherworld ? 'px-btn-accent' : ''}`}
            >
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name={inOtherworld ? 'warning' : 'sun'} size={13} />
                <span>{inOtherworld ? '里世界' : '表世界'}</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              closeHeaderDetails();
              handleProgressiveHint();
            }}
            title="获取渐进式解谜提示并高亮目标位置 (H)"
            className="px-btn px-btn-accent shrink-0"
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
              setNotebookTab('chapters');
              setShowNotebook(true);
            }}
            className="px-btn shrink-0"
            title="打开五幕剧情卷宗与物证档案 (Tab)"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">手账</span>
            <span className="text-xs opacity-85">{currentChapter.act}/5</span>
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
                <span className={mapleDeathCount > 0 ? 'text-rose-300' : ''}>{mapleDeathCount}/2</span>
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

      {/* GOLDEN NARRATIVE OBJECTIVE BANNER (Zero Stage Overlap) */}
      <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-center text-[11px] font-black text-[var(--px-badge-fg)] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="play" size={12} />
            <span>{currentChapter.pillLabel} · 剧场演出中（点击画面或按 Space 继续）</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="sparkle" size={12} />
            <span>{goldenObjectiveText}</span>
          </span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT SCENE SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2 py-1 xl:hidden max-md:hidden [@media(max-height:540px)]:hidden">
        {MAPLE_SCENE_ORDER.map((sid) => {
          const sc = MAPLE_SCENES[sid];
          const locked = Boolean(sc.lockedUntilLowerRules && !altarUnlocked);
          const active = sid === sceneId;
          const isNextObjective = Boolean(nextObjective && nextObjective.sceneId === sid && !locked);
          const sceneRules = MAPLE_RULES.filter((r) => r.sceneId === sid);
          const allSceneRulesFound =
            sceneRules.length > 0 && sceneRules.every((r) => sessionRules.includes(r.id));
          return (
            <button
              key={sid}
              type="button"
              disabled={locked || stageMode === 'cutscene'}
              onClick={() => enterScene(sid)}
              data-active={active}
              className={`px-btn shrink-0 !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
              } disabled:cursor-not-allowed disabled:opacity-55`}
            >
              <PixelUiIcon
                name={locked ? 'lock' : allSceneRulesFound ? 'check' : isNextObjective ? 'star' : 'autumn'}
                size={12}
              />
              <span>{sc.name}</span>
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 KOI-DENSITY AUTUMN FOLKLORE STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0a050d] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-red-500/50 bg-[#130916] shadow-[0_0_40px_rgba(0,0,0,0.82)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="horror_mystery"
            width={MAPLE_W * 2}
            height={MAPLE_H * 2}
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
                  ? 'border-amber-300/80 bg-amber-950/92 text-amber-100'
                  : toast.tone === 'rule'
                    ? 'border-red-400/80 bg-red-950/94 text-amber-100'
                    : 'border-rose-400/60 bg-[#1f0f22]/92 text-rose-100'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* SPEECH BUBBLE & SUBTITLE OVERLAY (containerType: size enables exact cqw + cqh sizing!) */}
          <div className="pointer-events-none absolute inset-0 z-20" style={{ containerType: 'size' }}>
            {/* CRISP FLOATING SPEECH BUBBLE ABOVE ACTIVE SPEAKER (Zero Overlap, Never Clips!) */}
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
                  className={`no-scrollbar max-h-[64cqh] overflow-y-auto border-2 px-3 py-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] ${
                    isNarratorBeat
                      ? 'border-red-400/75 bg-[#200d1c]/95 text-amber-100'
                      : 'border-[#7c2d12] bg-[#fffbeb]/97 text-[#29170a]'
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
                      <div className="mb-0.5 flex items-center justify-between gap-1.5">
                        <span
                          className={`truncate rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                            isNarratorBeat
                              ? 'bg-red-500/25 text-amber-200'
                              : 'bg-[#7f1d1d] text-[#fef08a]'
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
                      <p className="min-h-[2.6em] font-bold whitespace-pre-wrap break-words">{typedText}</p>
                    </div>
                  </div>
                </div>
                {!isNarratorBeat && bubbleAnchor && (
                  <div
                    className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#7c2d12] bg-[#fffbeb]"
                    style={{ left: `${bubbleLeftPct}%` }}
                  />
                )}
              </div>
            )}

            {/* OPTIONAL CLASSIC SUBTITLE MODE */}
            {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
              <div
                onClick={advanceBeat}
                className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-red-400/80 bg-[#190a18]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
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
                        <span className="text-[10px] text-rose-200/75">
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
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-red-400/75 bg-[#190a18]/96 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-red-400/25 pb-2">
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
                          ? 'bg-red-500/25 text-amber-200'
                          : 'bg-[#7f1d1d] text-[#fef08a]'
                      }`}
                    >
                      {resolvedSpeakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-rose-200/75 tabular-nums">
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

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-red-400/25 pt-2">
                <span className="text-[11px] font-bold text-rose-200/70">轻触推进剧情</span>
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
              <div className="flex flex-col gap-2 border-2 border-red-500/55 bg-[#190a18]/94 p-3 [@media(max-height:500px)]:p-2 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-amber-200">
                    {currentScene.name} · {currentChapter.pillLabel}
                  </span>
                  <span
                    className={`px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] ${
                      currentSceneCleared
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    {currentSceneCleared ? (
                      <>
                        <PixelUiIcon name="check" size={11} />
                        <span>本境已查清</span>
                      </>
                    ) : (
                      <span>
                        线索 {currentSceneFoundCount}/{currentSceneRules.length}
                      </span>
                    )}
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-amber-100/90">
                  <PixelUiIcon name="sparkle" size={13} className="mt-0.5 shrink-0" />
                  <span>{goldenObjectiveText}</span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-400/20 pt-2 text-[10px] font-bold text-rose-200/75">
                  <span>
                    铁律手账 {sessionRules.length}/{MAPLE_RULES.length} · 死局 {mapleDeathCount}/2
                  </span>
                  <span>点击画面热点或使用下方按键前行</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Desktop only; mobile uses fullscreen floating controls) */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">{resolvedSpeakerName || currentScene.name}</span>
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
            {/* Left: Touch Walk D-Pad + Left/Right Gateway Transitions */}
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
                  liveRef.current.pendingHotspotId = null;
                  liveRef.current.pendingMechanism = null;
                  liveRef.current.pendingExitScene = null;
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
                  liveRef.current.pendingHotspotId = null;
                  liveRef.current.pendingMechanism = null;
                  liveRef.current.pendingExitScene = null;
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
                  onClick={() => enterScene(leftExit.targetScene, { fromSide: 'left' })}
                  className={`px-btn ${
                    recommendedDoorSide === 'left' ? 'px-btn-accent' : ''
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    {recommendedDoorSide === 'left' && <PixelUiIcon name="star" size={12} />}
                    <span>← {leftExit.label}</span>
                  </span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterScene(rightExit.targetScene, { fromSide: 'right' })}
                  className={`px-btn ${
                    rightExit.requiresLowerRules && !altarUnlocked
                      ? 'opacity-50'
                      : recommendedDoorSide === 'right'
                        ? 'px-btn-accent'
                        : ''
                  }`}
                >
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    {rightExit.requiresLowerRules && !altarUnlocked ? (
                      <PixelUiIcon name="lock" size={12} />
                    ) : recommendedDoorSide === 'right' ? (
                      <PixelUiIcon name="star" size={12} />
                    ) : null}
                    <span>{rightExit.label} →</span>
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right: Bonus Puzzle / Contextual Inspect / Quick-Jump Wayfinder / Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {sceneId === 'torii_steps' && (
                <button
                  type="button"
                  onClick={handleOpenTalismanSeal}
                  className={`px-btn ${talismanSealSolved ? '' : 'px-btn-accent'}`}
                  title="额外民俗机关：转动四枚神社朱砂符石，令枫火·秋水·狐风·月土四印指向阵眼（+30 蜜罐币）"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name={talismanSealSolved ? 'check' : 'wand'} size={13} />
                    <span>{talismanSealSolved ? '四象镇印已成' : '鸟居四象镇魂印'}</span>
                  </span>
                </button>
              )}

              {showHints && sceneId === 'bamboo_fox_shrine' && (
                <button
                  type="button"
                  onClick={handleToggleFoxStatueMechanism}
                  className={`px-btn ${foxStatueActive ? '' : 'px-btn-accent'}`}
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{foxStatueActive ? '石狐铜铃已启 · 逢魔共鸣' : '转动左石狐铜铃机关'}</span>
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
                nextObjective.sceneId !== sceneId &&
                !(MAPLE_SCENES[nextObjective.sceneId].lockedUntilLowerRules && !altarUnlocked) && (
                  <button
                    type="button"
                    onClick={() => enterScene(nextObjective.sceneId)}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="compass" size={13} />
                      <span>前往「{MAPLE_SCENES[nextObjective.sceneId].name}」→</span>
                    </span>
                  </button>
                )}

              {finaleUnlocked && (
                <button
                  type="button"
                  onClick={startMoonlitParadeFinale}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="firework" size={13} />
                  <span>重温第 5 幕 · 百灯破界重逢</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / LANDSCAPE COMPACT FULLSCREEN FLOATING CONTROLS + TOP-RIGHT ≡ 更多 MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact ← 返回 + Chapter/Zone Badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-88px)] items-center gap-1">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-float-pill inline-flex shrink-0 items-center gap-1 px-2 py-1 text-[11px] font-black"
          >
            <span>← 返回</span>
          </button>
          <span className="px-plate inline-flex min-w-0 items-center gap-1 truncate !py-1 !text-[10px]">
            <PixelUiIcon name="autumn" size={12} />
            <span className="truncate">{currentScene.name} · 第{currentChapter.act}/5幕</span>
          </span>
        </div>

        {/* Top-Right Single ≡ 更多 Button */}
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

        {/* Expandable Mobile Menu Backdrop + Scrollable Dropdown */}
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
              {/* Group 1: Narrative Cue + Death Count + Otherworld Toggle */}
              <div className="px-card min-w-0 space-y-1.5 overflow-hidden p-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="px-plate !py-0.5 !text-[10px]">
                    {currentChapter.pillLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] ${
                        currentSceneCleared
                          ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                          : ''
                      }`}
                    >
                      {currentSceneCleared
                        ? '✓ 本境已查清'
                        : `线索 ${currentSceneFoundCount}/${currentSceneRules.length}`}
                    </span>
                    <span
                      className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] ${
                        mapleDeathCount > 0 ? '!text-rose-300' : ''
                      }`}
                    >
                      <PixelUiIcon name="skull" size={12} />
                      <span>死局 {mapleDeathCount}/2</span>
                    </span>
                    {otherworldUnlocked && (
                      <button
                        type="button"
                        onClick={handleToggleOtherworldView}
                        className={`px-btn !min-h-[22px] !px-1.5 !py-0.5 !text-[10px] ${
                          inOtherworld ? 'px-btn-accent' : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name={inOtherworld ? 'warning' : 'sun'} size={12} />
                          <span>{inOtherworld ? '里世界' : '表世界'}</span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                <p className="flex w-full min-w-0 items-start gap-1 text-[11px] leading-snug font-bold text-[var(--px-fg)]">
                  <PixelUiIcon
                    name={stageMode === 'cutscene' ? 'play' : 'sparkle'}
                    size={12}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {stageMode === 'cutscene'
                      ? '剧场演出中 · 点击画面或右下角继续剧情'
                      : goldenObjectiveText}
                  </span>
                </p>
              </div>

              {/* Group 2: All 5 Scene/Zone Fast-Travel Buttons */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="autumn" size={12} />
                  <span>赤枫五境快速通行</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MAPLE_SCENE_ORDER.map((sid) => {
                    const sc = MAPLE_SCENES[sid];
                    const locked = Boolean(sc.lockedUntilLowerRules && !altarUnlocked);
                    const active = sid === sceneId;
                    const isNextObjective = Boolean(
                      nextObjective && nextObjective.sceneId === sid && !locked
                    );
                    const sceneRules = MAPLE_RULES.filter((r) => r.sceneId === sid);
                    const allSceneRulesFound =
                      sceneRules.length > 0 &&
                      sceneRules.every((r) => sessionRules.includes(r.id));
                    return (
                      <button
                        key={sid}
                        type="button"
                        disabled={locked || stageMode === 'cutscene'}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          enterScene(sid);
                        }}
                        data-active={active}
                        className={`px-btn min-w-0 w-full overflow-hidden !justify-between ${
                          active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        } disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          {locked ? (
                            <PixelUiIcon name="lock" size={12} className="shrink-0" />
                          ) : allSceneRulesFound ? (
                            <PixelUiIcon name="check" size={12} className="shrink-0" />
                          ) : null}
                          <span className="truncate">{sc.name}</span>
                        </span>
                        {isNextObjective && !active && (
                          <PixelUiIcon name="star" size={12} className="shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Group 3: Secondary Controls */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="settings" size={12} />
                  <span>探索辅助与设置</span>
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
                      setMobileMenuOpen(false);
                      handleProgressiveHint();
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
                      setNotebookTab('chapters');
                      setShowNotebook(true);
                    }}
                    className="px-btn min-w-0 w-full overflow-hidden !justify-start"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <PixelUiIcon name="book" size={13} className="shrink-0" />
                      <span className="truncate">手账 ({sessionRules.length}/{MAPLE_RULES.length})</span>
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
                      <span className="truncate">{muted ? '声音：关' : '声音：开'}</span>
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
                      handleExitParade();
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

        {/* Bottom Floating Minimal Controls (Overlaying bottom edge without taking vertical space) */}
        {!activeMinigame && !showNotebook && !showBacklog && !exitConfirmOpen && !activeDeathId && (
          stageMode === 'cutscene' ? (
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
              {/* Bottom-Left: Walk Arrows + Left/Right Exits */}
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
                      liveRef.current.pendingHotspotId = null;
                      liveRef.current.pendingMechanism = null;
                      liveRef.current.pendingExitScene = null;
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
                      liveRef.current.pendingHotspotId = null;
                      liveRef.current.pendingMechanism = null;
                      liveRef.current.pendingExitScene = null;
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
                        onClick={() => enterScene(leftExit.targetScene, { fromSide: 'left' })}
                        className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                          recommendedDoorSide === 'left' ? 'px-btn-accent' : ''
                        }`}
                      >
                        {recommendedDoorSide === 'left' ? (
                          <span className="inline-flex items-center gap-0.5">
                            <PixelUiIcon name="star" size={11} />
                            <span>←</span>
                          </span>
                        ) : (
                          '←'
                        )}
                      </button>
                    )}
                    {rightExit && (
                      <button
                        type="button"
                        aria-label={
                          rightExit.requiresLowerRules && !altarUnlocked
                            ? `${rightExit.label}（未解锁）`
                            : `前往${rightExit.label}`
                        }
                        onClick={() => enterScene(rightExit.targetScene, { fromSide: 'right' })}
                        className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                          rightExit.requiresLowerRules && !altarUnlocked
                            ? 'opacity-50'
                            : recommendedDoorSide === 'right'
                              ? 'px-btn-accent'
                              : ''
                        }`}
                      >
                        {rightExit.requiresLowerRules && !altarUnlocked ? (
                          <PixelUiIcon name="lock" size={12} />
                        ) : recommendedDoorSide === 'right' ? (
                          <span className="inline-flex items-center gap-0.5">
                            <PixelUiIcon name="star" size={11} />
                            <span>→</span>
                          </span>
                        ) : (
                          '→'
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom-Right: Contextual Inspect / Bonus Puzzle / Objective Jump / Finale */}
              <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(54%,calc(100%-192px))] flex-wrap items-center justify-end gap-1">
                {finaleUnlocked ? (
                  <button
                    type="button"
                    onClick={startMoonlitParadeFinale}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="firework" size={13} />
                      <span>重温终幕</span>
                    </span>
                  </button>
                ) : nearbyHotspot ? (
                  <button
                    type="button"
                    onClick={() => startHotspotCutscene(nearbyHotspot)}
                    className="px-btn px-btn-accent max-w-full"
                  >
                    <PixelUiIcon name="sparkle" size={13} />
                    <span className="truncate">{nearbyHotspot.label}</span>
                  </button>
                ) : sceneId === 'torii_steps' && !talismanSealSolved ? (
                  <button
                    type="button"
                    onClick={handleOpenTalismanSeal}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="wand" size={13} />
                      <span>四象镇魂印</span>
                    </span>
                  </button>
                ) : showHints && sceneId === 'bamboo_fox_shrine' && !foxStatueActive ? (
                  <button
                    type="button"
                    onClick={handleToggleFoxStatueMechanism}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>石狐铜铃</span>
                    </span>
                  </button>
                ) : nextObjective &&
                  nextObjective.sceneId !== sceneId &&
                  !(MAPLE_SCENES[nextObjective.sceneId].lockedUntilLowerRules && !altarUnlocked) ? (
                  <button
                    type="button"
                    onClick={() => enterScene(nextObjective.sceneId)}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="compass" size={13} />
                      <span>去{MAPLE_SCENES[nextObjective.sceneId].name} →</span>
                    </span>
                  </button>
                ) : null}
              </div>
            </>
          )
        )}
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
                  onClick={handleExitParade}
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
        title="赤枫百灯夜行 · 狐面祭"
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
          setUnlockedDeaths(loadHorrorDeaths());
          setActiveDeathId(null);
        }}
        onExit={() => handleExitParade()}
      />
    </div>
  );
}
